// ======================================================================
// Redstone Engine (modelled on Java Edition behaviour)
//   game tick = 50 ms, redstone tick = 2 game ticks
//   phases per game tick: scheduled ticks -> block events (pistons) -> moving blocks finish -> entities
// ======================================================================
const DUST = BI.dust, TORCH = BI.torch, REP = BI.repeater, COMP = BI.comparator, OBS = BI.observer, HEAD = BI.piston_head;
let gameTime = 0;
const KIND = new Array(B.length).fill('');
for (const d of B){
  if (d.name==='dust') KIND[d.id]='dust'; else if (d.name==='torch') KIND[d.id]='torch'; else if (d.name==='lever') KIND[d.id]='lever';
  else if (d.pressLen) KIND[d.id]='button'; else if (d.plate) KIND[d.id]='plate'; else if (d.name==='sig_block') KIND[d.id]='sig';
  else if (d.name==='repeater') KIND[d.id]='repeater'; else if (d.name==='comparator') KIND[d.id]='comparator'; else if (d.name==='observer') KIND[d.id]='observer';
  else if (d.name==='daylight') KIND[d.id]='daylight'; else if (d.piston) KIND[d.id]='piston'; else if (d.name==='lamp') KIND[d.id]='lamp';
  else if (d.name==='copper_bulb') KIND[d.id]='bulb'; else if (d.name==='note_block') KIND[d.id]='note'; else if (d.tnt) KIND[d.id]='tnt';
  else if (d.name==='chest') KIND[d.id]='chest'; else if (d.name==='hopper') KIND[d.id]='hopper'; else if (d.name==='dispenser') KIND[d.id]='dispenser'; else if (d.name==='dropper') KIND[d.id]='dropper';
  else if (d.rail) KIND[d.id] = d.rail==='rail' ? 'rail' : d.rail==='powered' ? 'prail' : d.rail==='detector' ? 'drail' : 'arail';
  else if (d.name==='calibrated_sculk') KIND[d.id]='sculk'; else if (d.name==='crafter') KIND[d.id]='crafter'; else if (d.name==='lightning_rod') KIND[d.id]='rod'; else if (d.name==='item_frame') KIND[d.id]='frame';
  else if (d.name==='tripwire_hook') KIND[d.id]='hook'; else if (d.name==='tripwire') KIND[d.id]='string'; else if (d.name==='sculk_sensor') KIND[d.id]='sculk'; else if (d.name==='target') KIND[d.id]='target';
  else if (d.door) KIND[d.id]='door'; else if (d.trap) KIND[d.id]='trap'; else if (d.gate) KIND[d.id]='gate'; else if (d.name==='bell') KIND[d.id]='bell';
}
const isDiode = id => id===REP || id===COMP;

// ---------- scheduled ticks (binary heap ordered by time, priority, insertion) ----------
const heap = []; const schedSet = new Set(); let schedSeq = 0;
const hless = (a,b) => a.t!==b.t ? a.t<b.t : a.p!==b.p ? a.p<b.p : a.s<b.s;
function hpush(e){ heap.push(e); let i = heap.length-1; while (i>0){ const p = (i-1)>>1; if (!hless(heap[i],heap[p])) break; [heap[i],heap[p]]=[heap[p],heap[i]]; i=p; } }
function hpop(){ const top = heap[0]; const last = heap.pop(); if (heap.length){ heap[0]=last; let i=0; for(;;){ const l=2*i+1, r=l+1; let m=i; if (l<heap.length&&hless(heap[l],heap[m])) m=l; if (r<heap.length&&hless(heap[r],heap[m])) m=r; if (m===i) break; [heap[i],heap[m]]=[heap[m],heap[i]]; i=m; } } return top; }
function scheduleTick(x,y,z,delay,pri=0){ if (!inB(x,y,z)) return; const i = IX(x,y,z); if (schedSet.has(i)) return; schedSet.add(i); hpush({t:gameTime+Math.max(1,delay), p:pri, s:schedSeq++, i, id:ids[i]}); }
const isScheduled = (x,y,z) => schedSet.has(IX(x,y,z));

// ---------- neighbor updates ----------
const updQ = []; let updHead = 0; const dustDirty = new Set();
const UPD_ORDER = [Wd, E, DOWN, UP, Nn, S];   // Java neighbour update order
let updOverflow = false;
function enqueue(x,y,z){ if (inB(x,y,z)) updQ.push(IX(x,y,z)); }
function notifyNeighbors(x,y,z){ for (const d of UPD_ORDER) enqueue(x+DIRS[d][0], y+DIRS[d][1], z+DIRS[d][2]); }
function updateAround(x,y,z){ notifyNeighbors(x,y,z); for (const d of UPD_ORDER) notifyNeighbors(x+DIRS[d][0], y+DIRS[d][1], z+DIRS[d][2]); }
function notifyObservers(x,y,z){
  for (let d=0; d<6; d++){ const nx=x+DIRS[d][0], ny=y+DIRS[d][1], nz=z+DIRS[d][2]; if (getId(nx,ny,nz)!==OBS) continue;
    const st = getSt(nx,ny,nz); if (st && st.f === opp(d) && !st.on && !isScheduled(nx,ny,nz)) scheduleTick(nx,ny,nz,2); }
}
// set a block with full redstone side effects
function setBlock(x,y,z,id,st,quiet){
  if (!inB(x,y,z)) return;
  setRaw(x,y,z,id,st);
  notifyObservers(x,y,z);
  if (!quiet) updateAround(x,y,z);
}
const setState = (x,y,z,st) => setBlock(x,y,z,ids[IX(x,y,z)],st);
function drain(){
  let guard = 0;
  for (;;){
    while (updHead < updQ.length){
      if (++guard > 300000){ updOverflow = true; updQ.length = 0; updHead = 0; break; }
      neighborChanged(updQ[updHead++]);
    }
    updQ.length = 0; updHead = 0;
    if (!dustDirty.size) break;
    recomputeDust();
    if (guard > 300000) break;
  }
}

// ---------- support rules ----------
function solidTop(x,y,z){ const id = getId(x,y,z); if (isOpaque[id]) return true; const t = B[id].topSolid; return typeof t === 'function' ? t(getSt(x,y,z)||{}) : !!t; }
function supported(x,y,z,id,st){
  const need = B[id].needs; if (!need) return true;
  if (need==='top') return solidTop(x,y-1,z);
  if (need==='attach'){ const a = DIRS[st.a]; return opaqueAt(x+a[0],y+a[1],z+a[2]); }
  if (need==='below'){ if (B[id].door && st.top) return getId(x,y-1,z)===id; return solidTop(x,y-1,z); }
  if (need==='signsup'){ if (st.wall>=0){ const a = DIRS[opp(st.wall)]; return getId(x+a[0],y+a[1],z+a[2])!==AIR; } return getId(x,y-1,z)!==AIR; }
  return true;
}

// ---------- power functions ----------
function dustConnectable(id, st, d){
  if (id===DUST) return true;
  const k = KIND[id];
  if (k==='sig'||k==='torch'||k==='lever'||k==='button'||k==='plate'||k==='daylight'||k==='target'||k==='hook'||k==='drail'||k==='sculk'||k==='rod') return true;
  if (k==='repeater'||k==='comparator') return axisOf(st.f)===axisOf(d);
  if (k==='observer') return st.f === d;
  return false;
}
function dustConn(x,y,z){
  const c = [0,0,0,0,0,0]; const coverAbove = opaqueAt(x,y+1,z);
  for (const d of HORIZ){
    const nx=x+DIRS[d][0], nz=z+DIRS[d][2]; const nid = getId(nx,y,nz);
    if (dustConnectable(nid, getSt(nx,y,nz), d)) { c[d] = 1; continue; }
    if (!coverAbove && getId(nx,y+1,nz)===DUST && solidTop(nx,y,nz)) { c[d] = 2; continue; }
    if (!isOpaque[nid] && getId(nx,y-1,nz)===DUST) c[d] = 1;
  }
  return c;
}
function dustPoints(x,y,z,d,st){
  const c = dustConn(x,y,z); const n = HORIZ.filter(k=>c[k]>0);
  if (n.length===0) return !(st && st.dot);
  if (n.length===1) return axisOf(n[0])===axisOf(d);
  return c[d] > 0;
}
function weakP(x,y,z,d,noDust){
  const id = getId(x,y,z); const k = KIND[id]; if (!k) return 0; const st = getSt(x,y,z);
  switch (k){
    case 'dust': if (noDust || !st.p) return 0; if (d===DOWN) return st.p; if (d===UP) return 0; return dustPoints(x,y,z,d,st) ? st.p : 0;
    case 'torch': return st.lit && d!==st.a ? 15 : 0;
    case 'lever': case 'button': return st.on ? 15 : 0;
    case 'plate': return st.p;
    case 'sig': return 15;
    case 'repeater': return st.on && d===st.f ? 15 : 0;
    case 'comparator': return d===st.f ? st.out : 0;
    case 'observer': return st.on && d===opp(st.f) ? 15 : 0;
    case 'daylight': return st.p;
    case 'drail': case 'hook': case 'rod': return st.on ? 15 : 0;
    case 'sculk': return st.on ? st.p : 0;
    case 'target': return st.p || 0;
  }
  return 0;
}
function strongP(x,y,z,d,noDust){
  const id = getId(x,y,z); const k = KIND[id]; if (!k) return 0; const st = getSt(x,y,z);
  switch (k){
    case 'dust': return noDust ? 0 : weakP(x,y,z,d,false);
    case 'torch': return st.lit && d===UP ? 15 : 0;
    case 'lever': case 'button': return st.on && d===st.a ? 15 : 0;
    case 'plate': return d===DOWN ? st.p : 0;
    case 'repeater': case 'comparator': case 'observer': return weakP(x,y,z,d,false);
    case 'drail': return st.on && d===DOWN ? 15 : 0;
    case 'hook': case 'rod': return st.on && d===st.a ? 15 : 0;
    case 'sculk': return st.on && d===DOWN ? st.p : 0;
  }
  return 0;
}
// power held by a conductive block (from strong sources around it)
function blockPower(x,y,z,noDust){
  if (!isCond[getId(x,y,z)]) return 0; let m = 0;
  for (let d=0; d<6; d++){ const v = strongP(x+DIRS[d][0],y+DIRS[d][1],z+DIRS[d][2],opp(d),noDust); if (v>m){ m=v; if (m>=15) break; } }
  return m;
}
// power that neighbour n sends into the cell next to it in direction dToTarget
function emitted(nx,ny,nz,dToTarget,noDust){ const id = getId(nx,ny,nz); if (isCond[id]){ const b = blockPower(nx,ny,nz,noDust); return KIND[id]==='target' ? Math.max(b, weakP(nx,ny,nz,dToTarget,noDust)) : b; } return weakP(nx,ny,nz,dToTarget,noDust); }
function received(x,y,z,skip=-1){ let m = 0; for (let d=0; d<6; d++){ if (d===skip) continue; const v = emitted(x+DIRS[d][0],y+DIRS[d][1],z+DIRS[d][2],opp(d),false); if (v>m){ m=v; if (m>=15) break; } } return m; }

// ---------- dust networks ----------
function dustLinks(x,y,z){
  const out = []; const c = dustConn(x,y,z);
  for (const d of HORIZ){
    const nx=x+DIRS[d][0], nz=z+DIRS[d][2];
    if (c[d]===2) out.push(IX(nx,y+1,nz));
    else if (c[d]===1){ if (getId(nx,y,nz)===DUST) out.push(IX(nx,y,nz)); else if (!opaqueAt(nx,y,nz) && inB(nx,y-1,nz) && getId(nx,y-1,nz)===DUST) out.push(-1-IX(nx,y-1,nz)); }
  }
  return out;
}
function dustInput(x,y,z){
  let m = 0;
  for (let d=0; d<6; d++){ const nx=x+DIRS[d][0], ny=y+DIRS[d][1], nz=z+DIRS[d][2]; if (getId(nx,ny,nz)===DUST) continue; const v = emitted(nx,ny,nz,opp(d),true); if (v>m){ m=v; if (m>=15) break; } }
  return m;
}
function recomputeDust(){
  const seeds = [...dustDirty]; dustDirty.clear();
  const seen = new Set(); const comps = [];
  for (const s of seeds){
    if (ids[s]!==DUST || seen.has(s)) continue;
    const comp = []; const stack = [s]; seen.add(s);
    while (stack.length){ const i = stack.pop(); comp.push(i); const [x,y,z] = unIX(i); for (let l of dustLinks(x,y,z)){ if (l<0) l = -1-l; if (!seen.has(l) && ids[l]===DUST){ seen.add(l); stack.push(l); } } }
    comps.push(comp);
  }
  for (const comp of comps){
    const lvl = new Map(); const bk = Array.from({length:16}, ()=>[]);
    for (const i of comp){ const [x,y,z] = unIX(i); const v = dustInput(x,y,z); if (v>0){ lvl.set(i,v); bk[v].push(i); } }
    for (let L=15; L>1; L--) for (const i of bk[L]){ if (lvl.get(i)!==L) continue; const [x,y,z] = unIX(i); const solidUnder = isOpaque[getId(x,y-1,z)]; for (let l of dustLinks(x,y,z)){ if (l<0){ if (!solidUnder) continue; l = -1-l; } if (ids[l]!==DUST) continue; if ((lvl.get(l)||0) < L-1){ lvl.set(l,L-1); bk[L-1].push(l); } } }
    for (const i of comp){ const st = states.get(i); const v = lvl.get(i)||0; if (st.p !== v){ const [x,y,z] = unIX(i); setBlock(x,y,z,DUST,{p:v, dot:st.dot}); } }
  }
}

// ---------- per-component update logic ----------
const torchHist = new Map();  // idx -> recent turn-off game times
function torchPowered(x,y,z,st){ const a = DIRS[st.a]; return emitted(x+a[0],y+a[1],z+a[2],opp(st.a),false) > 0; }
function burnedOut(i, add){ let h = torchHist.get(i) || []; h = h.filter(t => gameTime - t < 60); if (add) h.push(gameTime); torchHist.set(i,h); return h.length >= 8; }
function repInput(x,y,z,st){ const b = DIRS[opp(st.f)]; const bx=x+b[0], bz=z+b[2]; let v = emitted(bx,y,bz,st.f,false); if (getId(bx,y,bz)===DUST) v = Math.max(v, getSt(bx,y,bz).p); return v; }
function diodeSidePower(x,y,z,st,onlyDiodes){
  let m = 0;
  for (const sd of HORIZ){ if (axisOf(sd)===axisOf(st.f)) continue;
    const nx=x+DIRS[sd][0], nz=z+DIRS[sd][2]; const nid = getId(nx,y,nz), ns = getSt(nx,y,nz);
    if (nid===REP && ns.f===opp(sd)) m = Math.max(m, ns.on?15:0);
    else if (nid===COMP && ns.f===opp(sd)) m = Math.max(m, ns.out);
    else if (!onlyDiodes){ if (nid===DUST) m = Math.max(m, ns.p); else if (KIND[nid]==='sig') m = 15; }
  }
  return m;
}
function comparatorRead(x,y,z){ const id = getId(x,y,z); if (KIND[id]==='bulb') return getSt(x,y,z).lit ? 15 : 0; if (isContainer(id)) return contSignal(x,y,z); if (KIND[id]==='frame'){ const st = getSt(x,y,z); return st.item ? st.rot+1 : 0; } if (KIND[id]==='drail'){ const c = cartInRail(x,y,z); if (c && c.inv) return invSignal(c.inv); } if (KIND[id]==='sculk'){ const st = getSt(x,y,z); return st.on ? st.freq : 0; } return -1; }
function compRear(x,y,z,st){
  let v = repInput(x,y,z,st); const b = DIRS[opp(st.f)];
  const r = comparatorRead(x+b[0],y,z+b[2]);
  if (r >= 0) v = r;
  else if (v < 15 && isOpaque[getId(x+b[0],y,z+b[2])]){ const r2 = comparatorRead(x+2*b[0],y,z+2*b[2]); if (r2 >= 0) v = r2; }
  return v;
}
function compCalc(x,y,z,st){ const r = compRear(x,y,z,st), s = diodeSidePower(x,y,z,st,false); return st.sub ? Math.max(r-s,0) : (s > r ? 0 : r); }
function frontIsOtherDiode(x,y,z,st){ const f = DIRS[st.f]; const nid = getId(x+f[0],y,z+f[2]); if (!isDiode(nid)) return false; return getSt(x+f[0],y,z+f[2]).f !== st.f; }
function pistonShould(x,y,z,f){
  for (let d=0; d<6; d++){ if (d===f) continue; if (emitted(x+DIRS[d][0],y+DIRS[d][1],z+DIRS[d][2],opp(d),false)>0) return true; }
  // quasi-connectivity: powered as if the piston were one block higher
  for (let d=0; d<6; d++){ if (d===DOWN) continue; if (emitted(x+DIRS[d][0],y+1+DIRS[d][1],z+DIRS[d][2],opp(d),false)>0) return true; }
  return false;
}

function neighborChanged(i){
  const id = ids[i]; if (id===AIR || id===MOVING) return;
  const [x,y,z] = unIX(i); const st = states.get(i); const def = B[id];
  if (def.needs && !supported(x,y,z,id,st)){ breakBlock(x,y,z,true); return; }
  if (def.gravity && !isOpaque[getId(x,y-1,z)] && y>0 && (getId(x,y-1,z)===AIR || B[getId(x,y-1,z)].push==='destroy')){ startFalling(x,y,z,id); return; }
  switch (KIND[id]){
    case 'dust': dustDirty.add(i); break;
    case 'torch': { if (st.burnt) break; const pw = torchPowered(x,y,z,st); if (st.lit === pw && !isScheduled(x,y,z)) scheduleTick(x,y,z,2); break; }
    case 'repeater': {
      const lock = diodeSidePower(x,y,z,st,true) > 0;
      if (lock !== !!st.lock){ setBlock(x,y,z,REP,{...st, lock}); return; }
      if (lock) break;
      const pw = repInput(x,y,z,st) > 0;
      if (pw !== st.on && !isScheduled(x,y,z)) scheduleTick(x,y,z, st.d*2, frontIsOtherDiode(x,y,z,st) ? -3 : st.on ? -2 : -1);
      break; }
    case 'comparator': { if (isScheduled(x,y,z)) break; const o = compCalc(x,y,z,st); if (o !== st.out) scheduleTick(x,y,z,2, frontIsOtherDiode(x,y,z,st) ? -1 : 0); break; }
    case 'lamp': { const pw = received(x,y,z) > 0; if (pw && !st.on) setBlock(x,y,z,id,{on:true}); else if (!pw && st.on && !isScheduled(x,y,z)) scheduleTick(x,y,z,4); break; }
    case 'bulb': { const pw = received(x,y,z) > 0; if (pw !== st.pw){ setBlock(x,y,z,id,{pw, lit: pw ? !st.lit : st.lit}); if (pw) sfx('bulb', x,y,z); } break; }
    case 'note': { const pw = received(x,y,z) > 0; if (pw !== st.pw){ states.set(i, {...st, pw}); if (pw) playNoteBlock(x,y,z,st.n); } break; }
    case 'tnt': if (received(x,y,z) > 0){ setBlock(x,y,z,AIR,null); primeTNT(x,y,z,80); } break;
    case 'door': {
      const by = st.top ? y-1 : y; const lo = getSt(x,by,z), up = getSt(x,by+1,z); if (!lo || !up) break;
      const pw = received(x,by,z) > 0 || received(x,by+1,z) > 0;
      if (pw !== lo.pw){ const open = pw; if (open !== lo.open) sfx(def.iron ? 'iron_door' : 'door', x,by,z, open); setBlock(x,by,z,id,{...lo, pw, open}); setBlock(x,by+1,z,id,{...up, pw, open}); }
      break; }
    case 'trap': case 'gate': { const pw = received(x,y,z) > 0; if (pw !== st.pw){ if (pw !== st.open) sfx(def.iron ? 'iron_door' : 'door', x,y,z, pw); setBlock(x,y,z,id,{...st, pw, open:pw}); } break; }
    case 'bell': { const pw = received(x,y,z) > 0; if (pw !== st.pw){ states.set(i,{...st, pw}); if (pw) ringBell(x,y,z); } break; }
    case 'piston': pistonCheck(x,y,z,st); break;
    case 'hopper': { const lock = received(x,y,z) > 0; if (lock !== !!st.lock) setBlock(x,y,z,id,{...st, lock}); break; }
    case 'dispenser': case 'dropper': { const pw = received(x,y,z) > 0 || qcPowered(x,y,z); if (pw && !st.trig){ states.set(i,{...st, trig:true}); scheduleTick(x,y,z,4); } else if (!pw && st.trig) states.set(i,{...st, trig:false}); break; }
    case 'rail': case 'prail': case 'drail': case 'arail': railNeighbor(x,y,z,id,st); break;
    case 'chest': chestNeighbor(x,y,z,st); break;
    case 'crafter': { const pw = received(x,y,z) > 0; if (pw && !st.trig){ states.set(i,{...st, trig:true}); scheduleTick(x,y,z,4); } else if (!pw && st.trig) states.set(i,{...st, trig:false}); break; }
  }
}

function scheduledTick(i){
  const id = ids[i]; const [x,y,z] = unIX(i); const st = states.get(i);
  switch (KIND[id]){
    case 'torch': {
      const pw = torchPowered(x,y,z,st);
      if (st.lit){ if (pw){ const out = burnedOut(i, true); setBlock(x,y,z,id,{...st, lit:false, burnt:out}); if (out){ sfx('fizz',x,y,z); for (let k=0;k<6;k++) spawnP(x+0.5,y+0.7,z+0.5,(Math.random()-0.5)*0.4,0.8,(Math.random()-0.5)*0.4,[0.5,0.5,0.5],0.12,1.2,-0.3); scheduleTick(x,y,z,160); } } }
      else if (!pw && !burnedOut(i,false)) setBlock(x,y,z,id,{...st, lit:true, burnt:false});
      else if (st.burnt && !burnedOut(i,false)) { setBlock(x,y,z,id,{...st, burnt:false}); }
      break; }
    case 'repeater': {
      if (st.lock) break; const pw = repInput(x,y,z,st) > 0;
      if (st.on && !pw) setBlock(x,y,z,id,{...st, on:false});
      else if (!st.on){ setBlock(x,y,z,id,{...st, on:true}); if (!pw) scheduleTick(x,y,z, st.d*2, -3); }
      break; }
    case 'comparator': { const o = compCalc(x,y,z,st); if (o !== st.out) setBlock(x,y,z,id,{...st, out:o}); break; }
    case 'observer': if (st.on) setBlock(x,y,z,id,{...st, on:false}); else { setBlock(x,y,z,id,{...st, on:true}); scheduleTick(x,y,z,2); } break;
    case 'lamp': if (st.on && received(x,y,z)===0) setBlock(x,y,z,id,{on:false}); break;
    case 'button': if (st.on){ setBlock(x,y,z,id,{...st, on:false}); sfx('click_off',x,y,z); } break;
    case 'dispenser': fireDispenser(x,y,z,st,true); break;
    case 'dropper': fireDispenser(x,y,z,st,false); break;
    case 'sculk': if (st.on){ setBlock(x,y,z,id,{...st, on:false, cool:true, p:0}); scheduleTick(x,y,z,10); } else if (st.cool) setBlock(x,y,z,id,{...st, cool:false}); break;
    case 'target': if (st.p) setBlock(x,y,z,id,{...st, p:0}); break;
    case 'crafter': if (st.lit) setBlock(x,y,z,id,{...st, lit:false}); else craftNow(x,y,z,st); break;
    case 'rod': if (st.on) setBlock(x,y,z,id,{...st, on:false}); break;
  }
}

// ---------- pistons ----------
const blockEvents = [];
const movingJobs = [];   // {cells:[idx], at}
function pistonCheck(x,y,z,st){
  if (st.busy && st.busy > gameTime) return;
  const should = pistonShould(x,y,z,st.f);
  if (should !== st.ext && !blockEvents.some(e=>e.i===IX(x,y,z))) blockEvents.push({i:IX(x,y,z), ext:should});
}
function movable(x,y,z, canBreak){
  if (!inB(x,y,z)) return false;
  const id = getId(x,y,z); if (id===AIR) return true;
  const d = B[id];
  if (d.push==='block' || id===MOVING) return false;
  if (d.piston){ const st = getSt(x,y,z); return !st.ext && !(st.busy > gameTime); }
  if (d.push==='destroy') return canBreak;
  return true;
}
const isStickyB = id => !!B[id].stickyBlock;
function stuck(a, b){ const sa = B[a].stickyBlock, sb = B[b].stickyBlock; if ((sa==='honey'&&sb==='slime')||(sa==='slime'&&sb==='honey')) return false; return !!(sa || sb); }
function resolvePush(px,py,pz,facing,extend){
  const motion = extend ? facing : opp(facing); const md = DIRS[motion], back = DIRS[opp(motion)];
  const P0 = IX(px,py,pz);
  const sx = px + DIRS[facing][0]*(extend?1:2), sy = py + DIRS[facing][1]*(extend?1:2), sz = pz + DIRS[facing][2]*(extend?1:2);
  const moved = [], broken = [];
  const key = (x,y,z) => IX(x,y,z);
  const has = (x,y,z) => moved.includes(key(x,y,z));
  function tryMove(x,y,z){
    if (!inB(x,y,z)) return true;
    let id = getId(x,y,z); if (id===AIR) return true;
    if (!movable(x,y,z,false)) return true;
    if (key(x,y,z)===P0 || has(x,y,z)) return true;
    let i = 1; if (i + moved.length > 12) return false;
    while (isStickyB(id)){
      const bx=x+back[0]*i, by=y+back[1]*i, bz=z+back[2]*i; const prev = id; id = getId(bx,by,bz);
      if (id===AIR || !stuck(prev,id) || !movable(bx,by,bz,false) || key(bx,by,bz)===P0) break;
      if (++i + moved.length > 12) return false;
    }
    for (let k=i-1; k>=0; k--) moved.push(key(x+back[0]*k, y+back[1]*k, z+back[2]*k));
    let k = 1;
    for (;;){
      const fx=x+md[0]*k, fy=y+md[1]*k, fz=z+md[2]*k;
      if (has(fx,fy,fz)){ for (const m of moved.slice()){ if (isStickyB(ids[m]) && !tryAdj(m)) return false; } return true; }
      if (!inB(fx,fy,fz)) return false;
      const fid = getId(fx,fy,fz); if (fid===AIR) return true;
      if (!movable(fx,fy,fz,true) || key(fx,fy,fz)===P0) return false;
      if (B[fid].push==='destroy'){ broken.push(key(fx,fy,fz)); return true; }
      if (moved.length >= 12) return false;
      moved.push(key(fx,fy,fz)); k++;
    }
  }
  function tryAdj(m){
    const [x,y,z] = unIX(m); const id = ids[m];
    for (let d=0; d<6; d++){ if (axisOf(d)===axisOf(motion)) continue; const nx=x+DIRS[d][0], ny=y+DIRS[d][1], nz=z+DIRS[d][2];
      if (!inB(nx,ny,nz)) continue; const nid = getId(nx,ny,nz); if (nid!==AIR && stuck(nid,id) && !tryMove(nx,ny,nz)) return false; }
    return true;
  }
  if (!inB(sx,sy,sz)) return extend ? null : {moved, broken};
  const sid = getId(sx,sy,sz);
  if (!movable(sx,sy,sz,false)){
    if (extend && B[sid].push==='destroy'){ broken.push(key(sx,sy,sz)); return {moved, broken, motion}; }
    return extend ? null : {moved:[], broken:[], motion};
  }
  if (!tryMove(sx,sy,sz)) return extend ? null : {moved:[], broken:[], motion};
  for (const m of moved.slice()) if (isStickyB(ids[m]) && !tryAdj(m)) return extend ? null : {moved:[], broken:[], motion};
  for (const m of moved){ const [x,y,z] = unIX(m); if (!inB(x+md[0],y+md[1],z+md[2])) return extend ? null : {moved:[], broken:[], motion}; }
  return {moved, broken, motion};
}
function applyMove(res, pistonPos, facing, extend, sticky){
  const md = DIRS[res.motion]; const [px,py,pz] = pistonPos;
  for (const b of res.broken){ const [x,y,z] = unIX(b); breakBlock(x,y,z,true); }
  const data = res.moved.map(i=>({i, id:ids[i], st:states.get(i)}));
  const dest = new Set(data.map(m=>{ const [x,y,z] = unIX(m.i); return IX(x+md[0],y+md[1],z+md[2]); }));
  const cells = [];
  for (const m of data){ const [x,y,z] = unIX(m.i); if (!dest.has(m.i)) setRaw(x,y,z,AIR,null); }
  for (const m of data){ const [x,y,z] = unIX(m.i); const tx=x+md[0], ty=y+md[1], tz=z+md[2];
    setRaw(tx,ty,tz,MOVING,{blk:{id:m.id, st:m.st}}); cells.push(IX(tx,ty,tz)); addMoveVisual(m.id, m.st, x,y,z, md); }
  if (extend){ const hx=px+DIRS[facing][0], hy=py+DIRS[facing][1], hz=pz+DIRS[facing][2];
    setRaw(hx,hy,hz,MOVING,{blk:{id:HEAD, st:{f:facing, sticky}}}); cells.push(IX(hx,hy,hz)); addMoveVisual(HEAD, {f:facing, sticky}, px,py,pz, DIRS[facing]); }
  movingJobs.push({cells, at: gameTime + 2});
  for (const m of data){ const [x,y,z] = unIX(m.i); if (!dest.has(m.i)){ notifyObservers(x,y,z); updateAround(x,y,z); } }
  for (const c of cells){ const [x,y,z] = unIX(c); notifyObservers(x,y,z); updateAround(x,y,z); }
}
function processBlockEvents(){
  const evs = blockEvents.splice(0);
  for (const e of evs){
    const id = ids[e.i]; if (!B[id].piston) continue;
    const [x,y,z] = unIX(e.i); const st = states.get(e.i); if (st.busy > gameTime) continue;
    const should = pistonShould(x,y,z,st.f); if (should !== e.ext || st.ext === should) continue;
    const sticky = !!B[id].sticky;
    if (should){
      const res = resolvePush(x,y,z,st.f,true); if (!res) continue;
      setRaw(x,y,z,id,{...st, ext:true, busy:gameTime+2}); notifyObservers(x,y,z);
      applyMove(res, [x,y,z], st.f, true, sticky); updateAround(x,y,z);
      sfx('piston_out', x,y,z);
    } else {
      const f = DIRS[st.f]; const hx=x+f[0], hy=y+f[1], hz=z+f[2];
      setRaw(x,y,z,id,{...st, ext:false, busy:gameTime+2}); notifyObservers(x,y,z);
      if (getId(hx,hy,hz)===HEAD || getId(hx,hy,hz)===MOVING){ setRaw(hx,hy,hz,AIR,null); addMoveVisual(HEAD, {f:st.f, sticky}, hx,hy,hz, DIRS[opp(st.f)]); notifyObservers(hx,hy,hz); updateAround(hx,hy,hz); }
      if (sticky){ const res = resolvePush(x,y,z,st.f,false); if (res && res.moved.length) applyMove(res, [x,y,z], st.f, false, sticky); }
      updateAround(x,y,z);
      sfx('piston_in', x,y,z);
    }
  }
}
function finishMoving(){
  for (let j=movingJobs.length-1; j>=0; j--){
    const job = movingJobs[j]; if (job.at > gameTime) continue; movingJobs.splice(j,1);
    for (const c of job.cells){ if (ids[c]!==MOVING) continue; const [x,y,z] = unIX(c); const b = states.get(c).blk; setBlock(x,y,z,b.id,b.st); pushEntitiesOut(x,y,z,b.id); }
  }
  for (const c of [...movingVisuals]) if (c.until <= gameTime) removeMoveVisual(c);
}

// ---------- periodic things: plates, daylight ----------
const activePlates = new Set();
function tickPlates(ents){
  const touched = new Map();
  for (const e of ents){
    const fy = Math.floor(e.y + 0.01); const r = e.hw;
    for (let x=Math.floor(e.x-r); x<=Math.floor(e.x+r); x++) for (let z=Math.floor(e.z-r); z<=Math.floor(e.z+r); z++){
      const id = getId(x,fy,z); if (KIND[id]!=='plate') continue;
      if (e.x+r <= x+1/16 || e.x-r >= x+15/16 || e.z+r <= z+1/16 || e.z-r >= z+15/16 || e.y > fy + 0.25) continue;
      const k = IX(x,fy,z); const t = touched.get(k) || {mob:0, all:0}; t.all++; if (e.mob) t.mob++; touched.set(k,t);
    }
  }
  for (const k of new Set([...touched.keys(), ...activePlates])){
    if (KIND[ids[k]]!=='plate'){ activePlates.delete(k); continue; }
    const [x,y,z] = unIX(k); const st = states.get(k); const kind = B[ids[k]].plate; const t = touched.get(k) || {mob:0, all:0};
    const p = kind==='mob' ? (t.mob?15:0) : kind==='all' ? (t.all?15:0) : kind==='light' ? Math.ceil(Math.min(t.all,60)*15/60) : Math.ceil(Math.min(t.all,640)*15/640);
    if (p > 0){ activePlates.add(k); if (p !== st.p){ if (!st.p) sfx('click_on',x,y,z); setBlock(x,y,z,ids[k],{p, last:gameTime}); } else st.last = gameTime; }
    else if (st.p > 0 && gameTime - (st.last||0) >= (kind==='light'||kind==='heavy' ? 10 : 20)){ setBlock(x,y,z,ids[k],{p:0}); activePlates.delete(k); sfx('click_off',x,y,z); }
  }
}
function daylightPower(x,y,z,inv){
  const sky = inB(x,y,z) ? skyL[IX(x,y,z)] : 15;
  const ang = (timeOfDay/24000)*Math.PI*2; const sun = Math.sin(ang);
  let v = Math.round(sky * clamp(sun*1.6+0.15, 0, 1));
  if (inv) v = 15 - v;
  return clamp(v,0,15);
}
function tickDaylight(){
  for (const [i,st] of states){ if (KIND[ids[i]]!=='daylight') continue; const [x,y,z] = unIX(i); const p = daylightPower(x,y,z,st.inv); if (p !== st.p) setBlock(x,y,z,ids[i],{...st, p}); }
}

// ---------- one game tick ----------
let tpsCount = 0;
function gameTick(){
  gameTime++; tpsCount++;
  if (dayCycle) timeOfDay = (timeOfDay + 1) % 24000;
  // 1. scheduled ticks due now
  let n = 0;
  while (heap.length && heap[0].t <= gameTime && n < 65536){ const e = hpop(); schedSet.delete(e.i); n++; if (ids[e.i] !== e.id) continue; scheduledTick(e.i); drain(); }
  // 2. block events (pistons)
  processBlockEvents(); drain();
  // 3. moving blocks finish
  finishMoving(); drain();
  tickHoppers(); processVibrations(); tickWeather(); drain();
  // 4. entities (player, tnt, falling blocks, items) and things that react to them
  tickEntities(); drain();
  if (gameTime % 20 === 0){ tickDaylight(); drain(); }
}
