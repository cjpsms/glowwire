// ======================================================================
// Interaction, Input, Save, Example worlds, Main loop
// ======================================================================
function lookVec(){ return new THREE.Vector3(-Math.sin(P.yaw)*Math.cos(P.pitch), Math.sin(P.pitch), -Math.cos(P.yaw)*Math.cos(P.pitch)); }
function horizFacing(){ const fx = -Math.sin(P.yaw), fz = -Math.cos(P.yaw); return Math.abs(fx) > Math.abs(fz) ? (fx>0?E:Wd) : (fz>0?S:Nn); }
function look6(){ const v = lookVec(); if (Math.abs(v.y) > 0.78) return v.y > 0 ? UP : DOWN; return horizFacing(); }
let eyeH = 1.62;
function eyePos(){ return [P.x, P.y + eyeH, P.z]; }

// ---------- picking ----------
const _bv = new THREE.Vector3();
function pickBoxes(x,y,z){
  const id = getId(x,y,z); const d = B[id]; if (id===AIR || id===MOVING) return null;
  if (d.shape==='cube') return [[0,0,0,1,1,1]];
  if (KIND[id]==='dust') return [[0,0,0,1,1/16,1]];
  const st = getSt(x,y,z) || defaultState(id); const out = [];
  for (const b of d.model(st, x,y,z)){
    let mn = [1e9,1e9,1e9], mx = [-1e9,-1e9,-1e9];
    for (let k=0;k<8;k++){ _bv.set(k&1?b.b[0]:b.a[0], k&2?b.b[1]:b.a[1], k&4?b.b[2]:b.a[2]); if (b.m) _bv.applyMatrix4(b.m); mn = [Math.min(mn[0],_bv.x),Math.min(mn[1],_bv.y),Math.min(mn[2],_bv.z)]; mx = [Math.max(mx[0],_bv.x),Math.max(mx[1],_bv.y),Math.max(mx[2],_bv.z)]; }
    out.push([...mn, ...mx]);
  }
  if (KIND[id]==='torch' || KIND[id]==='lever' || KIND[id]==='button'){ // one merged box is easier to hit
    const u = out.reduce((a,b)=>[Math.min(a[0],b[0]),Math.min(a[1],b[1]),Math.min(a[2],b[2]),Math.max(a[3],b[3]),Math.max(a[4],b[4]),Math.max(a[5],b[5])]); return [u.map(v=>clamp(v,0,1))];
  }
  return out;
}
function rayBox(o, d, b){
  let tmin = -Infinity, tmax = Infinity, ax = -1, sg = 0;
  for (let a=0;a<3;a++){
    if (Math.abs(d[a]) < 1e-9){ if (o[a] < b[a] || o[a] > b[a+3]) return null; continue; }
    let t1 = (b[a]-o[a])/d[a], t2 = (b[a+3]-o[a])/d[a], s = -1; if (t1 > t2){ [t1,t2] = [t2,t1]; s = 1; }
    if (t1 > tmin){ tmin = t1; ax = a; sg = s; } if (t2 < tmax) tmax = t2;
  }
  if (tmax < tmin || tmin < 0) return null;
  return {t:tmin, face: ax*2 + (sg>0?0:1)};
}
function raycast(maxD=6){
  const o = eyePos(); const dv = lookVec(); const d = [dv.x, dv.y, dv.z];
  const c = [Math.floor(o[0]), Math.floor(o[1]), Math.floor(o[2])];
  const st = d.map(v=>v>0?1:-1); const tMax = d.map((v,i)=>Math.abs(v)<1e-9?Infinity:((v>0?c[i]+1-o[i]:o[i]-c[i])/Math.abs(v))); const tD = d.map(v=>Math.abs(v)<1e-9?Infinity:1/Math.abs(v));
  for (let i=0;i<40;i++){
    if (inB(c[0],c[1],c[2])){
      const bs = pickBoxes(c[0],c[1],c[2]);
      if (bs){ let best = null; for (const b of bs){ const h = rayBox(o, d, [c[0]+b[0],c[1]+b[1],c[2]+b[2],c[0]+b[3],c[1]+b[4],c[2]+b[5]]); if (h && h.t <= maxD && (!best || h.t < best.t)){ best = h; best.box = b; } }
        if (best){ const hp = [o[0]+d[0]*best.t, o[1]+d[1]*best.t, o[2]+d[2]*best.t]; return {x:c[0], y:c[1], z:c[2], face:best.face, box:best.box, point:hp, hy: hp[1]-Math.floor(hp[1]+ (best.face===UP?-1e-6:best.face===DOWN?1e-6:0))}; } }
    }
    const a = tMax[0] < tMax[1] ? (tMax[0] < tMax[2] ? 0 : 2) : (tMax[1] < tMax[2] ? 1 : 2);
    if (tMax[a] > maxD) break; c[a] += st[a]; tMax[a] += tD[a];
  }
  return null;
}

function hitDist(h){ const o = eyePos(); return Math.hypot(h.point[0]-o[0], h.point[1]-o[1], h.point[2]-o[2]); }
function rayEntity(maxD){
  const o = eyePos(); const v = lookVec(); const d = [v.x,v.y,v.z]; let best = null;
  for (const e of entities){ if (e.type!=='cart' || e.dead || e===P.riding) continue; const h = rayBox(o, d, [e.x-e.hw, e.y, e.z-e.hw, e.x+e.hw, e.y+e.h, e.z+e.hw]); if (h && h.t <= maxD && (!best || h.t < best.t)) best = {t:h.t, e}; }
  return best;
}

// ---------- undo ----------
const undoStack = [];
function pushUndo(rec){ if (rec.length){ undoStack.push(rec); if (undoStack.length > 200) undoStack.shift(); } }
function snap(x,y,z){ return [IX(x,y,z), ids[IX(x,y,z)], getSt(x,y,z) ? JSON.parse(JSON.stringify(getSt(x,y,z))) : null]; }
function undo(){
  const rec = undoStack.pop(); if (!rec){ msg('ไม่มีอะไรให้ย้อนแล้ว'); return; }
  for (let k=rec.length-1;k>=0;k--){ const [i,id,st] = rec[k]; const [x,y,z] = unIX(i); setBlock(x,y,z,id,st ? {...st} : null); if (B[id].sign) updateSignMesh(i); else removeSignMesh(i); }
  drain(); msg('ย้อนแล้ว');
}

// ---------- place / use / break ----------
function playerIntersects(x,y,z,id,st){
  const c = B[id].collide; if (c==='none') return false;
  const bs = c==='full' ? [[0,0,0,1,1,1]] : (c(st||{})==='full' ? [[0,0,0,1,1,1]] : c(st||{}));
  return bs.some(b => P.x+P.hw > x+b[0] && P.x-P.hw < x+b[3] && P.y+P.h > y+b[1] && P.y < y+b[4] && P.z+P.hw > z+b[2] && P.z-P.hw < z+b[5]);
}
function place(hit, key){
  if (!key) return false;
  if (key.endsWith('minecart_item')){ if (B[getId(hit.x,hit.y,hit.z)].rail){ spawnCart(hit.x,hit.y,hit.z, key==='tnt_minecart_item' ? 'tnt' : key==='hopper_minecart_item' ? 'hopper' : 'normal'); sfx('rail',hit.x,hit.y,hit.z); return true; } return false; }
  if (key==='snowball_item') return false;
  if (key==='igniter_item'){ if (KIND[getId(hit.x,hit.y,hit.z)]==='tnt'){ pushUndo([snap(hit.x,hit.y,hit.z)]); setBlock(hit.x,hit.y,hit.z,AIR,null); primeTNT(hit.x,hit.y,hit.z,80); drain(); return true; } return false; }
  const id = BI[key]; const def = B[id];
  // slab onto slab of the same kind -> full block
  if (def.slabOf){
    const hid = getId(hit.x,hit.y,hit.z), hst = getSt(hit.x,hit.y,hit.z);
    if (hid===id && ((hit.face===UP && !hst.top) || (hit.face===DOWN && hst.top))){ pushUndo([snap(hit.x,hit.y,hit.z)]); setBlock(hit.x,hit.y,hit.z,BI[def.slabOf],null); sfxPlace(id); drain(); return true; }
  }
  const n = DIRS[hit.face]; const x = hit.x+n[0], y = hit.y+n[1], z = hit.z+n[2];
  if (!inB(x,y,z)) return false;
  const cur = getId(x,y,z);
  if (cur !== AIR){
    if (def.slabOf && cur===id){ const cs = getSt(x,y,z); const wantTop = hit.face===DOWN || (hit.face!==UP && hit.hy>0.5); if (cs.top !== wantTop){ pushUndo([snap(x,y,z)]); setBlock(x,y,z,BI[def.slabOf],null); sfxPlace(id); drain(); return true; } }
    return false;
  }
  const ctx = {face:hit.face, hf:horizFacing(), look6:look6(), yaw:P.yaw, hy:hit.hy};
  let st = defaultState(id);
  if (def.place){ const r = def.place(ctx); if (r === null) return false; st = Object.assign(st || {}, r); }
  if (def.door){
    if (!inB(x,y+1,z) || getId(x,y+1,z)!==AIR) return false;
    st.f = ctx.hf; st.top = false;
    if (!supported(x,y,z,id,st) || playerIntersects(x,y,z,id,st) || playerIntersects(x,y+1,z,id,{...st, top:true})) return false;
    pushUndo([snap(x,y,z), snap(x,y+1,z)]);
    setBlock(x,y,z,id,st); setBlock(x,y+1,z,id,{...st, top:true}); sfxPlace(id); drain(); return true;
  }
  if (!supported(x,y,z,id,st || {})) return false;
  if (playerIntersects(x,y,z,id,st)) return false;
  pushUndo([snap(x,y,z)]);
  setBlock(x,y,z,id,st); sfxPlace(id); vibrate(x+0.5,y+0.5,z+0.5,13); if (id===BI.chest && !P.sneak) tryPairChest(x,y,z); drain();
  if (def.sign) openSign(IX(x,y,z));
  return true;
}
function use(hit){
  const {x,y,z} = hit; const id = getId(x,y,z); const st = getSt(x,y,z); const d = B[id]; const k = KIND[id];
  if (isContainer(id)){ openContainer(x,y,z); return true; }
  if (k==='frame'){ const held = hotbar[sel]; if (!st.item){ if (!held) return false; setBlock(x,y,z,id,{...st, item:held, rot:0}); } else setBlock(x,y,z,id,{...st, rot:(st.rot+1)%8}); updateFrameMesh(IX(x,y,z)); sfx('click_on',x,y,z); drain(); return true; }
  if (['lever','button','door','trap','gate','note','bell'].includes(k)) vibrate(x+0.5,y+0.5,z+0.5,10);
  if (k==='lever'){ setBlock(x,y,z,id,{...st, on:!st.on}); sfx('lever',x,y,z,!st.on); drain(); return true; }
  if (k==='button'){ if (!st.on){ setBlock(x,y,z,id,{...st, on:true}); scheduleTick(x,y,z,d.pressLen); sfx('click_on',x,y,z); drain(); } return true; }
  if (k==='repeater'){ setBlock(x,y,z,id,{...st, d: st.d%4+1}); sfx('click_on',x,y,z); drain(); return true; }
  if (k==='comparator'){ setBlock(x,y,z,id,{...st, sub:!st.sub}); sfx('click_on',x,y,z); drain(); return true; }
  if (k==='note'){ const nn = (st.n+1)%25; states.set(IX(x,y,z), {...st, n:nn}); notifyObservers(x,y,z); playNoteBlock(x,y,z,nn); worldDirty = true; msg(`โน้ต ${NOTE_NAMES[nn%12]} (${nn}) · ${INSTR_TH[instrumentFor(getId(x,y-1,z))]}`); drain(); return true; }
  if (k==='daylight'){ setBlock(x,y,z,id,{...st, inv:!st.inv}); drain(); return true; }
  if ((k==='door') && !d.iron){ const by = st.top ? y-1 : y; const lo = getSt(x,by,z), up = getSt(x,by+1,z); if (lo && up){ setBlock(x,by,z,id,{...lo, open:!lo.open}); setBlock(x,by+1,z,id,{...up, open:!lo.open}); sfx('door',x,y,z,!lo.open); drain(); } return true; }
  if ((k==='trap' && !d.iron) || k==='gate'){ setBlock(x,y,z,id,{...st, open:!st.open}); sfx('door',x,y,z,!st.open); drain(); return true; }
  if (k==='bell'){ ringBell(x,y,z); return true; }
  if (k==='dust'){ const c = dustConn(x,y,z); if (!HORIZ.some(dd=>c[dd]>0)){ setBlock(x,y,z,id,{...st, dot:!st.dot}); drain(); return true; } return false; }
  if (d.sign){ openSign(IX(x,y,z)); return true; }
  return false;
}
function breakAt(hit){
  const {x,y,z} = hit; const id = getId(x,y,z); if (id===AIR) return;
  if (y===0 && id===BI.bedrock) return;
  const st = getSt(x,y,z);
  if (id===BI.item_frame && st.item){ setBlock(x,y,z,id,{...st, item:null, rot:0}); removeFrameMesh(IX(x,y,z)); sfx('click_off',x,y,z); drain(); return; }
  const rec = [snap(x,y,z)];
  if (B[id].door) rec.push(snap(x, st.top ? y-1 : y+1, z));
  if (B[id].piston && st.ext){ const f = DIRS[st.f]; rec.push(snap(x+f[0],y+f[1],z+f[2])); }
  if (id===HEAD){ const f = DIRS[opp(st.f)]; rec.push(snap(x+f[0],y+f[1],z+f[2])); }
  for (let d=0; d<6; d++){ const nx=x+DIRS[d][0], ny=y+DIRS[d][1], nz=z+DIRS[d][2]; if (inB(nx,ny,nz) && B[getId(nx,ny,nz)].needs) rec.push(snap(nx,ny,nz)); }
  breakBlock(x,y,z,true); drain(); pushUndo(rec);
}
function pickBlock(hit){
  let id = getId(hit.x,hit.y,hit.z); const st = getSt(hit.x,hit.y,hit.z);
  if (id===HEAD) id = st.sticky ? BI.sticky_piston : BI.piston;
  const key = B[id].name; if (!ITEM_BY[key]) return;
  const i = hotbar.indexOf(key); if (i >= 0) selectSlot(i); else { hotbar[sel] = key; selectSlot(sel); }
}

// ---------- input ----------
let mouseL = false, mouseR = false, actCool = 0, lastSpace = 0, lastW = 0;
canvas.addEventListener('click', ()=>{ if (!locked && !invOpen && !chatOpen && !signOpen && !contOpen) lock(); });
document.addEventListener('mousemove', e=>{ if (!locked) return; const s = 0.0022 * settings.sens/100; P.yaw -= e.movementX*s; P.pitch = clamp(P.pitch - e.movementY*s, -1.57, 1.57); });
document.addEventListener('mousedown', e=>{
  if (!locked) return; audio();
  if (e.button===0){ mouseL = true; actCool = 0; }
  else if (e.button===2){ mouseR = true; actCool = 0; }
  else if (e.button===1){ e.preventDefault(); const h = raycast(); if (h) pickBlock(h); }
});
document.addEventListener('mouseup', e=>{ if (e.button===0) mouseL = false; if (e.button===2) mouseR = false; });
document.addEventListener('contextmenu', e=>e.preventDefault());
document.addEventListener('wheel', e=>{ if (locked) selectSlot(sel + (e.deltaY > 0 ? 1 : -1)); }, {passive:true});
document.addEventListener('keydown', e=>{
  if (chatOpen || signOpen) return;
  if (contOpen){ if (e.code==='KeyE'){ e.preventDefault(); closeCont(true); } else if (e.code==='Escape') closeCont(false); return; }
  if (invOpen){
    if (e.target === $('search') && e.code !== 'Escape') return;
    if (e.code==='KeyE'){ e.preventDefault(); closeInv(true); } else if (e.code==='Escape'){ closeInv(false); }
    return;
  }
  if (!locked) return;
  const c = e.code;
  if (['Space','F1','F3','F5','Slash','Tab'].includes(c) || (e.ctrlKey && c==='KeyZ')) e.preventDefault();
  if (c==='Space' && !e.repeat){ const now = performance.now(); if (now - lastSpace < 300){ P.fly = !P.fly; P.vy = 0; lastSpace = 0; } else lastSpace = now; }
  if (c==='KeyW' && !e.repeat){ const now = performance.now(); if (now - lastW < 300) P.sprint = true; lastW = now; }
  if (c==='ControlLeft' || c==='ControlRight') P.sprint = true;
  if (c.startsWith('Digit')){ const n = +c.slice(5); if (n>=1 && n<=9) selectSlot(n-1); }
  if (c==='KeyE'){ openInv(); return; }
  if (c==='KeyT'){ e.preventDefault(); openChat(''); return; }
  if (c==='Slash'){ openChat('/'); return; }
  if (c==='F1'){ hudHidden = !hudHidden; updateHudVis(); }
  if (c==='F3'){ showF3 = !showF3; updateHudVis(); }
  if (c==='F5'){ camMode = (camMode+1)%3; updateHudVis(); }
  if (c==='KeyG'){ settings.nums = !settings.nums; applySettings(); msg('ตัวเลขระดับไฟ: ' + (settings.nums ? 'เปิด' : 'ปิด')); }
  if (c==='KeyP'){ tickFrozen = !tickFrozen; msg(tickFrozen ? 'หยุดเวลาวงจร (N = เดินทีละ tick)' : 'เวลาวงจรเดินต่อ'); }
  if (c==='KeyN' && tickFrozen) stepQueue++;
  if (c==='KeyQ' && hotbar[sel]){ const o = eyePos(), v = lookVec(); dropItem(hotbar[sel], o[0]+v.x*0.6, o[1]-0.3+v.y*0.6, o[2]+v.z*0.6, v.x*6, v.y*6+2, v.z*6); }
  if (e.ctrlKey && c==='KeyZ'){ undo(); return; }
  keys.add(c);
});
document.addEventListener('keyup', e=>{ keys.delete(e.code); if (e.code==='KeyW') P.sprint = false; });
function readInput(){
  input.fw = (keys.has('KeyW')?1:0) - (keys.has('KeyS')?1:0);
  input.st = (keys.has('KeyD')?1:0) - (keys.has('KeyA')?1:0);
  input.jump = keys.has('Space');
}

// ---------- save / load ----------
const SAVE_KEY = 'glowwire.world.v2';
function serialize(){
  for (const job of movingJobs){ for (const c of job.cells){ if (ids[c]===MOVING){ const b = states.get(c).blk; ids[c] = b.id; if (b.st) states.set(c, b.st); else states.delete(c); } } }
  movingJobs.length = 0;
  const blocks = [];
  for (let y=0;y<H;y++) for (let z=0;z<W;z++) for (let x=0;x<W;x++){
    const i = IX(x,y,z); const id = ids[i]; const base = baseId(y);
    if (id === base && !states.has(i)) continue;
    const st = states.get(i); blocks.push(st ? [i, B[id].name, st] : [i, B[id].name]);
  }
  const sched = heap.map(e=>[e.t-gameTime, e.p, e.i]);
  const carts = entities.filter(e=>e.type==='cart' && !e.dead).map(e=>({kind:e.kind, x:e.x, y:e.y, z:e.z, inv:e.inv||null}));
  return {game:'glowwire', v:2, blocks, sched, carts, weather, gameTime, timeOfDay, player:{x:P.x,y:P.y,z:P.z,yaw:P.yaw,pitch:P.pitch,fly:P.fly}, hotbar, storage};
}
function baseId(y){ return y===0 ? BI.bedrock : y<3 ? BI.dirt : y===3 ? BI.grass_block : AIR; }
function saveWorld(show){ try { localStorage.setItem(SAVE_KEY, JSON.stringify(serialize())); worldDirty = false; if (show) msg('บันทึกโลกแล้ว'); } catch(e){ msg('บันทึกไม่ได้: พื้นที่ในเบราว์เซอร์เต็มหรือถูกปิดไว้'); } }
function loadWorld(){ try { const j = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); if (!j) return false; applySave(j); return true; } catch(e){ return false; } }
function exportWorld(){ const blob = new Blob([JSON.stringify(serialize())], {type:'application/json'}); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'glowwire-world.json'; a.click(); setTimeout(()=>URL.revokeObjectURL(a.href), 2000); msg('ส่งออกไฟล์ glowwire-world.json แล้ว'); }
function clearRuntime(){
  heap.length = 0; schedSet.clear(); blockEvents.length = 0; movingJobs.length = 0; torchHist.clear(); activePlates.clear(); dustDirty.clear(); updQ.length = 0; updHead = 0;
  for (const e of entities) scene.remove(e.mesh); entities.length = 0;
  for (const v of [...movingVisuals]) removeMoveVisual(v);
  for (const i of [...signMeshes.keys()]) removeSignMesh(i);
  for (const i of [...frameMeshes.keys()]) removeFrameMesh(i);
  weather = 'clear';
  undoStack.length = 0; pendingVib.length = 0; activeDetectors.clear(); P.riding = null;
}
function fillBase(){ ids.fill(AIR); states.clear(); for (let y=0;y<GROUND;y++){ const b = baseId(y); for (let z=0;z<W;z++) for (let x=0;x<W;x++) ids[IX(x,y,z)] = b; } }
function finishLoad(){ rebuildBeSets(); relightAll(); for (let i=0;i<NSX*NSX*NSY;i++) secDirty.add(i); for (const [i,st] of states){ if (B[ids[i]].sign) updateSignMesh(i); if (ids[i]===BI.item_frame) updateFrameMesh(i); } worldDirty = true; }
function applySave(j){
  if (!j || j.game!=='glowwire' || !Array.isArray(j.blocks)) throw new Error('bad save');
  clearRuntime(); fillBase();
  for (const b of j.blocks){ const id = BI[b[1]]; if (id===undefined) continue; ids[b[0]] = id; if (b[2]) states.set(b[0], b[2]); }
  gameTime = j.gameTime || 0; timeOfDay = j.timeOfDay ?? 1000;
  for (const [dt,p,i] of (j.sched||[])) { if (!schedSet.has(i)){ schedSet.add(i); hpush({t:gameTime+dt, p, s:schedSeq++, i, id:ids[i]}); } }
  if (j.player) Object.assign(P, j.player, {px:j.player.x, py:j.player.y, pz:j.player.z, vx:0, vy:0, vz:0});
  if (Array.isArray(j.hotbar)) j.hotbar.forEach((k,i)=>hotbar[i] = ITEM_BY[k] ? k : null);
  if (Array.isArray(j.storage)) j.storage.forEach((k,i)=>storage[i] = ITEM_BY[k] ? k : null);
  finishLoad(); drawHotbar();
  for (const c of (j.carts||[])){ const e = spawnCart(Math.floor(c.x), Math.floor(c.y), Math.floor(c.z), c.kind||'normal'); e.x = e.px = c.x; e.y = e.py = c.y; e.z = e.pz = c.z; if (c.inv) e.inv = c.inv; }
  setWeather(j.weather || 'clear');
}
function newWorld(){ clearRuntime(); fillBase(); gameTime = 0; timeOfDay = 1000; Object.assign(P, {x:64.5, y:GROUND, z:60.5, px:64.5, py:GROUND, pz:60.5, vx:0, vy:0, vz:0, yaw:0, pitch:-0.2, fly:false}); finishLoad(); }
setInterval(()=>{ if (worldDirty) saveWorld(false); }, 30000);
addEventListener('beforeunload', ()=>{ if (worldDirty) saveWorld(false); });

// ---------- example worlds ----------
const G = GROUND;
function W_(x,y,z,name,st){ const id = BI[name]; ids[IX(x,y,z)] = id; const s = Object.assign(defaultState(id) || {}, st || {}); if (Object.keys(s).length) states.set(IX(x,y,z), s); else states.delete(IX(x,y,z)); }
function sign(x,y,z,lines,r=8){ W_(x,y,z,'sign',{r, wall:-1, text:[...lines, '', '', ''].slice(0,4)}); }
function settleAll(){
  finishLoad();
  for (const [i] of states){ const [x,y,z] = unIX(i); enqueue(x,y,z); if (KIND[ids[i]]==='dust') dustDirty.add(i); }
  drain();
}
const DEMOS = {
  showroom: {th:'ห้องโชว์วงจร', build(){
    // 1. lever -> 15 dust -> lamp lit; 16 dust -> lamp stays dark
    let z = 40;
    W_(30,G,z,'stone'); W_(30,G+1,z,'lever',{a:DOWN, f:E});
    for (let i=0;i<15;i++) W_(31+i,G,z,'dust'); W_(46,G,z,'lamp');
    W_(30,G,z+3,'stone'); W_(30,G+1,z+3,'lever',{a:DOWN, f:E});
    for (let i=0;i<16;i++) W_(31+i,G,z+3,'dust'); W_(47,G,z+3,'lamp');
    sign(29,G,z+1,['คันโยก -> ฝุ่น 15','โคมติด']); sign(29,G,z+4,['ฝุ่น 16 ช่อง','โคมไม่ติด']);
    // 2. torch + repeater clock with lamp
    const cx = 52, cz = 40;
    W_(cx,G,cz,'stone'); W_(cx+1,G,cz,'torch',{a:Wd, lit:true}); W_(cx+1,G,cz-1,'lamp');
    for (const [x,zz] of [[cx+2,cz],[cx+2,cz+1],[cx+2,cz+2],[cx+1,cz+2],[cx,cz+2],[cx-1,cz+2],[cx-2,cz+2],[cx-2,cz+1],[cx-2,cz]]) W_(x,G,zz,'dust');
    W_(cx-1,G,cz,'repeater',{f:E, d:4});
    sign(cx,G,cz+4,['นาฬิกา','คบ + ตัวทวน']);
    // 3. observer clock: two observers facing each other + lamp
    W_(60,G,40,'observer',{f:E}); W_(61,G,40,'observer',{f:Wd}); W_(59,G,40,'lamp'); W_(62,G,40,'lamp');
    sign(60,G,42,['นาฬิกาตัวสังเกต','2 ตัวหันหน้าชนกัน']);
    // 4. copper bulb T flip-flop: button -> bulb, comparator reads it -> lamp
    W_(66,G,40,'stone'); W_(66,G+1,40,'stone_button',{a:DOWN, f:E}); W_(67,G,40,'dust'); W_(68,G,40,'copper_bulb'); W_(69,G,40,'comparator',{f:E}); W_(70,G,40,'dust'); W_(71,G,40,'lamp');
    sign(67,G,42,['T flip-flop','กดปุ่ม = สลับ']);
    // 5. comparator subtract: rear 15, side 5 -> 10
    W_(76,G,40,'sig_block'); W_(77,G,40,'comparator',{f:E, sub:true}); for (let i=0;i<4;i++) W_(78+i,G,40,'dust');
    W_(77,G,41,'dust'); for (let i=0;i<10;i++) W_(77,G,42+i,'dust'); W_(77,G,52,'sig_block');
    sign(75,G,42,['ตัวเปรียบเทียบ','โหมดลบ 15-5=10']);
    // 6. torch burnout: torch feeding itself
    W_(84,G,40,'stone'); W_(85,G,40,'torch',{a:Wd, lit:true}); W_(85,G+1,40,'stone'); W_(84,G+1,40,'dust');
    sign(84,G,43,['คบป้อนกลับตัวเอง','จะไหม้']);
    // 7. 2x2 sticky piston door, lever on the left
    const dx = 92, dz = 40;
    for (const y of [G, G+1]){ W_(dx-2,y,dz,'sticky_piston',{f:E}); W_(dx-1,y,dz,'stone_bricks'); W_(dx+3,y,dz,'sticky_piston',{f:Wd}); W_(dx+2,y,dz,'stone_bricks'); }
    for (let x=dx-3; x<=dx+3; x++){ W_(x,G+2,dz,'stone_bricks'); if (x>dx-3) W_(x,G+3,dz,'dust'); }
    W_(dx-3,G+3,dz,'lever',{a:DOWN, f:E}); for (const y of [G,G+1]) { W_(dx-3,y,dz,'stone_bricks'); W_(dx+4,y,dz,'stone_bricks'); } W_(dx+4,G+2,dz,'stone_bricks');
    sign(dx,G,dz+2,['ประตูลูกสูบ 2x2','โยกคันโยกด้านบน']);
    // 8. note block melody: button -> repeaters -> note blocks
    const mz = 50; const tune = [6,8,10,11,13,11,10,8,6]; const under = ['gold_block','gold_block','planks_oak','gold_block','iron_block','gold_block','planks_oak','gold_block','stone'];
    W_(30,G,mz,'stone'); W_(30,G+1,mz,'stone_button',{a:DOWN, f:E}); W_(31,G,mz,'dust');
    for (let i=0;i<tune.length;i++){ W_(32+i*2,G,mz,'repeater',{f:E, d:2}); W_(33+i*2,G,mz,'note_block',{n:tune[i]}); W_(33+i*2,G-1,mz,under[i]); }
    sign(29,G,mz+2,['เพลงจากกล่องดนตรี','กดปุ่ม']);
    // 9. slime flying machine (moves +x when the lever block is broken/placed? starts by observer)
    buildFlyer(40, G+5, 52);
    sign(41,G,54,['เครื่องบินเมือก','ทุบกระจกด้านหน้า','แล้วมันจะบินไป +X']);
    // 10. TNT field
    for (let x=0;x<3;x++) for (let zz=0;zz<3;zz++) W_(80+x,G,56+zz,'tnt');
    W_(79,G,57,'stone'); W_(79,G+1,57,'stone_button',{a:DOWN, f:E}); W_(78,G,57,'stone');
    sign(77,G,59,['ทดสอบ TNT','กดปุ่ม แล้วถอยไกลๆ']);
    // 11. lamps for the night
    for (let i=0;i<5;i++){ W_(40+i*3,G,62,'lamp',{on:true}); W_(40+i*3,G-1,62,'sig_block'); }
    W_(55,G,62,'glowstone'); W_(57,G,62,'sea_lantern');
    sign(39,G,64,['โคมไฟตอนกลางคืน','ลอง /time set night']);
    // 12. daylight sensor -> lamp (inverted: lamp on at night)
    W_(62,G,62,'daylight',{inv:true}); W_(63,G,62,'dust'); W_(64,G,62,'lamp');
    // 13. doors, trapdoor, gate, bell with plates
    W_(70,G,62,'stone_plate'); W_(70,G,63,'iron_door',{f:S}); W_(70,G+1,63,'iron_door',{f:S, top:true});
    W_(73,G,62,'oak_plate'); W_(73,G,63,'bell',{f:S});
    W_(76,G,62,'light_plate'); W_(77,G,62,'dust'); W_(78,G,62,'lamp');
    sign(70,G,60,['แผ่นเหยียบ','ประตูเหล็ก / ระฆัง / โคม']);
    // ---------- phase 3 demos (z 72 and beyond) ----------
    const carts = (n) => { const inv = Array(9).fill(null); for (let i=0;i<n;i++) inv[i] = {k:'minecart_item', n:1}; return inv; };
    // 14. comparator counter: each press moves one minecart from the dropper into a locked hopper
    W_(29,G,72,'stone'); W_(29,G+1,72,'stone_button',{a:DOWN, f:E}); W_(30,G,72,'dropper',{f:E, inv:carts(5)});
    W_(31,G,72,'hopper',{f:DOWN, lock:true}); W_(31,G,73,'sig_block'); W_(32,G,72,'comparator',{f:E});
    for (let x=33;x<=47;x++) W_(x,G,72,'dust'); W_(48,G,72,'lamp');
    sign(29,G,74,['ตัวนับ (comparator)','กดปุ่ม 1 ครั้ง = ของ 1 ชิ้น','ไฟวิ่งไกลขึ้นทีละ 3']);
    // 15. rail line: powered start, hill, booster, detector rail -> lamp
    W_(50,G,76,'stone'); W_(71,G,76,'stone'); W_(58,G,76,'stone');
    for (let x=51;x<=70;x++){ if (x===58) { W_(58,G+1,76,'rail'); continue; } const t = (x<=53 || x===61) ? 'powered_rail' : x===65 ? 'detector_rail' : 'rail'; W_(x,G,76,t); if (t==='powered_rail') W_(x,G-1,76,'sig_block'); }
    W_(65,G,77,'lamp');
    sign(51,G,78,['รถราง','ราง + รางเร่ง + รางตรวจจับ','คลิกขวาที่รถเพื่อนั่ง']);
    // 16. tripwire -> lamp
    W_(79,G,76,'stone'); W_(80,G,76,'tripwire_hook',{a:Wd}); for (let x=81;x<=83;x++) W_(x,G,76,'tripwire'); W_(84,G,76,'tripwire_hook',{a:E}); W_(85,G,76,'stone'); W_(78,G,76,'lamp');
    sign(81,G,78,['สายสะดุด','เดินข้ามเส้นด้าย']);
    // 17. sculk sensor -> lamp
    W_(90,G,76,'sculk_sensor'); W_(91,G,76,'lamp');
    sign(90,G,78,['เซ็นเซอร์สั่นสะเทือน','เดินใกล้ๆ หรือวาง/ทุบบล็อก']);
    // 18. hopper into chest, comparator reads the chest
    W_(60,G,84,'chest',{f:Nn, inv:[{k:'stone',n:64},{k:'planks_oak',n:64},{k:'glass',n:32}, ...Array(24).fill(null)]}); W_(60,G+1,84,'hopper',{f:DOWN});
    W_(61,G,84,'comparator',{f:E}); W_(62,G,84,'dust'); W_(63,G,84,'dust'); W_(64,G,84,'lamp');
    sign(60,G,86,['ฮอปเปอร์ลงหีบ','กด Q โยนของใส่ฮอปเปอร์']);
    // 19. dispenser shoots snowballs at a target
    W_(70,G,84,'stone'); W_(70,G+1,84,'dispenser',{f:E, inv:[{k:'snowball_item',n:16}, ...Array(8).fill(null)]}); W_(70,G+2,84,'stone_button',{a:DOWN, f:E});
    W_(78,G,84,'stone'); W_(78,G+1,84,'target'); W_(79,G,84,'stone'); W_(79,G+1,84,'dust'); W_(80,G,84,'stone'); W_(80,G+1,84,'lamp');
    sign(71,G,86,['ดิสเพนเซอร์ยิงเป้า','กดปุ่มบนดิสเพนเซอร์','หรือปาก้อนหิมะเอง']);
    // 20. TNT cannon (obsidian barrel). The propellant dispenser fires first; the side dispenser drops the projectile ~1.5 s later
    const cz2 = 90; const tnt = n => { const inv = Array(9).fill(null); inv[0] = {k:'tnt', n}; return inv; };
    for (let x=40;x<=42;x++) for (let z=cz2-1;z<=cz2+1;z++) W_(x,G-1,z,'obsidian');
    W_(41,G,cz2-1,'obsidian'); W_(41,G,cz2+1,'obsidian'); W_(42,G,cz2+1,'obsidian'); W_(42,G,cz2-1,'obsidian'); W_(42,G,cz2,'obsidian'); W_(42,G+1,cz2+1,'obsidian');
    W_(39,G,cz2,'stone'); W_(39,G+1,cz2,'stone_button',{a:DOWN, f:E}); W_(40,G,cz2,'dispenser',{f:E, inv:tnt(16)});
    W_(42,G+1,cz2-1,'dispenser',{f:S, inv:tnt(16)});
    for (const z of [cz2-1,cz2-2,cz2-3]){ W_(39,G,z,'stone'); W_(39,G+1,z,'dust'); }
    for (const x of [40,41,42]) W_(x,G,cz2-3,'stone'); W_(42,G,cz2-2,'stone');
    W_(40,G+1,cz2-3,'repeater',{f:E, d:4}); W_(41,G+1,cz2-3,'repeater',{f:E, d:4}); W_(42,G+1,cz2-3,'dust'); W_(42,G+1,cz2-2,'repeater',{f:S, d:4});
    sign(38,G,cz2+2,['ปืน TNT','กดปุ่มแล้วถอยไป','ยิงไปทาง +X']);
    // ---------- phase 4 demos (z 94 and beyond) ----------
    const stacks = (list, size) => { const inv = Array(size).fill(null); list.forEach((x,i)=>inv[i] = x); return inv; };
    // 21. double chest read by a comparator
    W_(30,G,98,'chest',{f:Nn, pair:E, inv:stacks([{k:'stone',n:64},{k:'stone',n:64},{k:'bricks',n:64},{k:'glass',n:64},{k:'planks_oak',n:64},{k:'sand',n:64},{k:'gravel',n:64},{k:'clay',n:64},{k:'dirt',n:64},{k:'obsidian',n:64}],27)});
    W_(31,G,98,'chest',{f:Nn, pair:Wd, inv:Array(27).fill(null)});
    W_(30,G,97,'comparator',{f:Nn}); for (let z=96;z>=94;z--) W_(30,G,z,'dust'); W_(30,G,93,'lamp');
    sign(32,G,100,['หีบใหญ่ 54 ช่อง','comparator อ่านความเต็ม']);
    // 22. item frame lock: rotate the frame until the lamp lights (needs 6+)
    W_(36,G,98,'stone'); W_(36,G,99,'item_frame',{a:Nn, item:'dust', rot:0}); W_(36,G,97,'comparator',{f:Nn});
    for (let z=96;z>=92;z--) W_(36,G,z,'dust'); W_(36,G,91,'lamp');
    sign(37,G,101,['กรอบรูปล็อก','คลิกขวาหมุนกรอบ','หมุนจนโคมติด']);
    // 23. calibrated sculk sensor tuned to 10 (levers and buttons only)
    W_(44,G,98,'calibrated_sculk',{f:Nn}); W_(44,G,105,'sig_block'); for (let z=104;z>=99;z--) W_(44,G,z,'dust'); W_(45,G,98,'lamp');
    W_(41,G,98,'stone'); W_(41,G+1,98,'stone_button',{a:DOWN, f:E});
    sign(42,G,100,['เซ็นเซอร์ปรับคลื่น 10','ฟังแค่เสียงกดปุ่ม/โยก','เสียงเดินไม่ทำงาน']);
    // 24. crafter: 9 dust -> signal block into the chest
    W_(52,G,98,'crafter',{f:E, inv:Array(9).fill(0).map(()=>({k:'dust', n:64}))}); W_(52,G+1,98,'stone_button',{a:DOWN, f:E}); W_(53,G,98,'chest',{f:Wd});
    sign(52,G,100,['เครื่องคราฟต์','ฝุ่น 9 กอง = บล็อกสัญญาณ','กดปุ่มด้านบน']);
    // 25. lightning rod -> lamp
    W_(60,G,98,'stone'); W_(60,G+1,98,'lightning_rod',{a:DOWN}); W_(61,G,98,'lamp');
    sign(60,G,100,['สายล่อฟ้า','พิมพ์ /weather thunder','แล้วรอฟ้าผ่า']);
    // 26. TNT minecart: lever starts it, the powered activator rail lights the fuse
    W_(69,G,98,'stone'); W_(69,G+1,98,'lever',{a:DOWN, f:E});
    for (let x=70;x<=80;x++){ const t = x===70 ? 'powered_rail' : x===78 ? 'activator_rail' : 'rail'; W_(x,G,98,t); if (x===78) W_(x,G-1,98,'sig_block'); }
    W_(81,G,98,'obsidian');
    sign(70,G,100,['รถราง TNT','โยกคันโยกแล้วถอยไกลๆ','รางสั่งงานจุดชนวน']);
    // 27. hopper minecart on a detector rail fills from the chest above; comparator reads the cart
    W_(90,G,98,'detector_rail'); W_(90,G+1,98,'chest',{f:Nn, inv:stacks([{k:'stone',n:64},{k:'stone',n:64},{k:'bricks',n:64},{k:'glass',n:64},{k:'sand',n:64}],27)});
    W_(91,G,98,'comparator',{f:E}); for (let x=92;x<=99;x++) W_(x,G,98,'dust'); W_(100,G,98,'lamp');
    sign(90,G,100,['รถรางฮอปเปอร์','ดูดของจากหีบด้านบน','ไฟยาวขึ้นตามของในรถ']);
    Object.assign(P, {x:56.5, y:G, z:32.5, px:56.5, py:G, pz:32.5, yaw:Math.PI, pitch:-0.25});
  }, after(){ scheduleTick(60,G,40,2); spawnCart(51,G,76); spawnCart(70,G,98,'tnt'); spawnCart(90,G,98,'hopper'); }},
  flat: {th:'โลกแบนว่างๆ', build(){ Object.assign(P, {x:64.5, y:G, z:64.5, px:64.5, py:G, pz:64.5, yaw:0, pitch:-0.2}); }},
};
// slime flying machine heading +x (layout found by simulating every 6-block arrangement in this engine)
//   y+1: observer(face up) | slime | observer(face east)
//   y  : piston(east)      | slime | sticky piston(west)
// breaking the glass in front of the east observer starts it
function buildFlyer(x,y,z){
  W_(x,y,z,'piston',{f:E}); W_(x+1,y,z,'slime'); W_(x+2,y,z,'sticky_piston',{f:Wd});
  W_(x,y+1,z,'observer',{f:UP}); W_(x+1,y+1,z,'slime'); W_(x+2,y+1,z,'observer',{f:E});
  W_(x+3,y+1,z,'glass');
}
function loadDemo(key){ clearRuntime(); fillBase(); gameTime = 0; timeOfDay = 1000; DEMOS[key].build(); settleAll(); if (DEMOS[key].after){ DEMOS[key].after(); drain(); } saveWorld(false); msg('โหลด "' + DEMOS[key].th + '" แล้ว'); }
$('worldlist').innerHTML = Object.entries(DEMOS).map(([k,d])=>`<button class="mcb" data-world="${k}">${d.th}</button>`).join('');
$('worldlist').addEventListener('click', e=>{ const b = e.target.closest('[data-world]'); if (!b) return; if (confirm('โหลด "' + DEMOS[b.dataset.world].th + '"? โลกตอนนี้จะถูกแทนที่')){ loadDemo(b.dataset.world); lock(); } });

// ---------- sky + time ----------
const _c1 = new THREE.Color(), _c2 = new THREE.Color();
function updateSky(){
  const ang = (timeOfDay/24000)*Math.PI*2; const sh = Math.sin(ang);
  const day = clamp((sh + 0.12) / 0.4, 0, 1); const dd = day*day*(3-2*day);
  const storm = weather==='thunder' ? 0.45 : 1; UNI.uDay.value = (0.16 + 0.84*dd) * (weather==='thunder' ? 0.6 : 1) + flashT*1.2;
  UNI.uSkyTint.value.set(lerp(0.55,1,dd), lerp(0.62,1,dd), lerp(0.95,1,dd));
  const top = _c1.setRGB(lerp(0.02,0.36,dd), lerp(0.03,0.60,dd), lerp(0.08,1.0,dd));
  const hor = _c2.setRGB(lerp(0.05,0.66,dd), lerp(0.06,0.82,dd), lerp(0.12,1.0,dd));
  if (storm < 1){ const gr = (top.r+top.g+top.b)/3; top.setRGB(lerp(gr,top.r,storm), lerp(gr,top.g,storm), lerp(gr,top.b,storm)).multiplyScalar(0.6); const gh = (hor.r+hor.g+hor.b)/3; hor.setRGB(lerp(gh,hor.r,storm), lerp(gh,hor.g,storm), lerp(gh,hor.b,storm)).multiplyScalar(0.65); }
  if (flashT > 0){ top.addScalar(flashT); hor.addScalar(flashT); }
  const sunset = Math.max(0, 1 - Math.abs(sh)/0.28) * (Math.cos(ang) > -2 ? 1 : 0);
  skyMat.uniforms.top.value.copy(top); skyMat.uniforms.hor.value.copy(hor).lerp(new THREE.Color(1.0,0.55,0.3), sunset*0.55);
  skyMat.uniforms.glow.value.setRGB(1.0*sunset, 0.45*sunset, 0.15*sunset);
  const sd = new THREE.Vector3(Math.cos(ang), Math.sin(ang), 0.18).normalize(); skyMat.uniforms.sunDir.value.copy(sd);
  UNI.uFog.value.copy(skyMat.uniforms.hor.value);
  sunMesh.position.copy(sd).multiplyScalar(300); sunMesh.lookAt(0,0,0);
  moonMesh.position.copy(sd).multiplyScalar(-300); moonMesh.lookAt(0,0,0);
  stars.material.opacity = clamp(1 - dd*1.6, 0, 1) * (storm < 1 ? 0.1 : 1);
  const cl = lerp(0.12, 1, dd) * (storm < 1 ? 0.55 : 1); cloudMat.color.setRGB(cl, cl, cl*1.02);
}

// ---------- ambient particles from circuits ----------
let nearDust = [], nearTorch = [], scanT = 0;
function scanNear(){
  nearDust = []; nearTorch = [];
  const cx = Math.floor(P.x), cz = Math.floor(P.z), R = 24;
  for (const [i,st] of states){ const id = ids[i]; const k = KIND[id]; if (k!=='dust' && k!=='torch' && k!=='repeater') continue; const [x,y,z] = unIX(i); if (Math.abs(x-cx)>R || Math.abs(z-cz)>R) continue;
    if (k==='dust' && st.p>0) nearDust.push([x,y,z,st.p]); else if (k==='torch' && st.lit) nearTorch.push([x,y,z,st.a]); }
}
function ambientParticles(dt){
  if ((scanT -= dt) <= 0){ scanNear(); scanT = 0.3; }
  let n = nearDust.length*dt*0.9;
  while (n > 0 && nearDust.length){ if (Math.random() > n) break; n -= 1; const d = nearDust[Math.floor(Math.random()*nearDust.length)];
    const c = DUST_COL[d[3]]; spawnP(d[0]+0.25+Math.random()*0.5, d[1]+0.08, d[2]+0.25+Math.random()*0.5, (Math.random()-0.5)*0.15, 0.25+Math.random()*0.3, (Math.random()-0.5)*0.15, [c[0]*1.3,c[1]*1.3,c[2]*1.3], 0.05, 0.6+Math.random()*0.5, 0, 0.9); }
  let m = nearTorch.length*dt*0.8;
  while (m > 0 && nearTorch.length){ if (Math.random() > m) break; m -= 1; const t = nearTorch[Math.floor(Math.random()*nearTorch.length)];
    let px = t[0]+0.5, pz = t[2]+0.5, py = t[1]+0.75; if (t[3]!==DOWN){ px -= DIRS[t[3]][0]*0.1; pz -= DIRS[t[3]][2]*0.1; py = t[1]+0.85; }
    spawnP(px, py, pz, (Math.random()-0.5)*0.1, 0.5, (Math.random()-0.5)*0.1, [0.32,0.32,0.32], 0.07, 1.0, -0.2);
    spawnP(px, py, pz, (Math.random()-0.5)*0.1, 0.3, (Math.random()-0.5)*0.1, [1,0.25,0.1], 0.04, 0.4, 0, 1); }
}

// ---------- main loop ----------
let accT = 0, accP = 0, lastF = performance.now(), fpsN = 0, fpsT = 0, tpsT = 0, ready = false;
function frame(now){
  requestAnimationFrame(frame);
  const dtMs = Math.min(250, now - lastF); lastF = now; const dt = dtMs/1000;
  if (!ready) return;
  // circuit ticks (can be frozen / sped up)
  if (!tickFrozen){ accT += dtMs * tickRate; let n = 0; while (accT >= TICK && n < 12){ gameTick(); accT -= TICK; n++; } if (n >= 12) accT = 0; }
  while (stepQueue > 0){ gameTick(); stepQueue--; }
  // player ticks (always 20 TPS)
  accP += dtMs; let pn = 0;
  while (accP >= TICK && pn < 5){
    readInput(); if (locked) tickPlayer(); else { P.px = P.x; P.py = P.y; P.pz = P.z; }
    if (locked){ actCool--; const h = raycast(); const eh = rayEntity(6);
      if (eh && actCool <= 0 && (!h || eh.t < hitDist(h)) && (mouseL || mouseR)){ if (mouseL){ removeEntity(eh.e); sfxMat('metal',1,1); } else if (eh.e.kind==='hopper'){ openCartContainer(eh.e); mouseR = false; } else if (eh.e.kind==='normal' && !P.riding){ P.riding = eh.e; mouseR = false; } else mouseR = false; actCool = 5; handSwing = 1; }
      else if (mouseR && actCool <= 0 && hotbar[sel]==='snowball_item'){ const o = eyePos(), v = lookVec(); throwSnowball(o[0]+v.x*0.4, o[1]+v.y*0.4-0.1, o[2]+v.z*0.4, v.x*30, v.y*30, v.z*30); sfx('throw'); actCool = 4; handSwing = 1; }
      else if (h && actCool <= 0){ if (mouseL || mouseR) handSwing = 1; if (mouseL){ breakAt(h); actCool = 5; } else if (mouseR){ const sneak = P.sneak; if (sneak || !use(h)) place(h, hotbar[sel]); actCool = 4; const k = KIND[getId(h.x,h.y,h.z)]; if (!sneak && ['lever','button','repeater','comparator','note','door','trap','gate','daylight','dust'].includes(k)) mouseR = false; } } }
    accP -= TICK; pn++;
  }
  if (pn >= 5) accP = 0;
  const a = accP / TICK, ae = tickFrozen ? 0 : clamp(accT / TICK, 0, 1);
  eyeH = lerp(eyeH, P.sneak && !P.fly ? 1.27 : 1.62, 0.3);
  let ex = lerp(P.px, P.x, a), ey = lerp(P.py, P.y, a) + eyeH, ez = lerp(P.pz, P.z, a);
  if (P.riding){ const c = P.riding; ex = lerp(c.px,c.x,ae); ey = lerp(c.py,c.y,ae) + 0.3 + eyeH; ez = lerp(c.pz,c.z,ae); }
  // camera
  const lv = lookVec();
  if (camMode===0){ camera.position.set(ex, ey, ez); camera.rotation.set(P.pitch, P.yaw, 0); }
  else { const back = camMode===1 ? -1 : 1; camera.position.set(ex + lv.x*4*back, ey + lv.y*4*back, ez + lv.z*4*back); camera.lookAt(ex, ey, ez); }
  playerModel.visible = camMode !== 0;
  if (playerModel.visible){ playerModel.position.set(ex, ey-eyeH, ez); playerModel.rotation.y = P.yaw; const sw = Math.sin(P.walkDist*4)*0.7*Math.min(1, Math.hypot(P.vx,P.vz)/4); const pp = playerModel.userData.parts; pp.armL.rotation.x = sw; pp.armR.rotation.x = -sw; pp.legL.rotation.x = -sw; pp.legR.rotation.x = sw; pp.head.rotation.x = -P.pitch*0.5; }
  // world updates
  processLight(); rebuildSections(7);
  updateSky(); skyMesh.position.copy(camera.position); celestial.position.copy(camera.position);
  const span = clouds.userData.span; clouds.position.x = ((now*0.0016) % span) - span/2 + 64; clouds.position.z = -span/2 + 64;
  for (const e of entities){ e.mesh.position.set(lerp(e.px,e.x,ae), lerp(e.py,e.y,ae), lerp(e.pz,e.z,ae)); if (e.type==='tnt') e.flash.visible = Math.floor(e.fuse/4)%2===0; if (e.type==='item') e.mesh.position.y += 0.15 + Math.sin(now/400)*0.05; if (e.type==='cart') e.mesh.rotation.y = Math.atan2(e.dir[0], e.dir[1]); }
  for (const v of movingVisuals){ const t = clamp((gameTime - v.t0 + ae)/2, 0, 1); v.mesh.position.set(v.x + v.md[0]*t, v.y + v.md[1]*t, v.z + v.md[2]*t); }
  ambientParticles(dt); updateWeatherFx(dt); updateParticles(dt);
  // target outline
  const hit = locked ? raycast() : null;
  if (hit && !hudHidden){ const b = hit.box; outline.visible = true; outline.position.set(hit.x+(b[0]+b[3])/2, hit.y+(b[1]+b[4])/2, hit.z+(b[2]+b[5])/2); outline.scale.set(b[3]-b[0]+0.004, Math.max(b[4]-b[1],0.01)+0.004, b[5]-b[2]+0.004); }
  else outline.visible = false;
  renderFrame(settings.bloom);
  if (camMode===0 && !hudHidden && locked) renderHand(dt, Math.hypot(P.vx,P.vz) > 0.5 && P.onGround);
  drawPowerNumbers();
  fpsN++; fpsT += dt; tpsT += dt; if (fpsT >= 0.5){ fps = Math.round(fpsN/fpsT); fpsN = 0; fpsT = 0; } if (tpsT >= 1){ tps = tpsCount; tpsCount = 0; tpsT = 0; }
  if (showF3) drawF3(hit);
  $('tickinfo').textContent = tickFrozen ? 'วงจรหยุด · N = เดิน 1 tick' : (tickRate !== 1 ? `วงจร ${tickRate}x` : '');
  if (updOverflow){ updOverflow = false; msg('มีการอัปเดตวนไม่รู้จบ เกมตัดรอบนี้ทิ้งเพื่อไม่ให้ค้าง'); }
}

// ---------- start ----------
function init(){
  renderIcons(); applySettings(); onResize();
  if (!loadWorld()) loadDemo('showroom');
  selectSlot(0, false); drawHotbar(); updateHudVis();
  $('loading').classList.add('hidden'); ready = true;
  if ('ontouchstart' in window && !matchMedia('(pointer:fine)').matches) msg('เกมนี้ต้องใช้เมาส์และคีย์บอร์ด');
}
document.fonts.ready.then(()=>{ init(); requestAnimationFrame(frame); });
window.__gw = {openContainer, spawnCart, selectSlot, get locked(){return locked;}, set locked(v){locked=v;}, get tickFrozen(){return tickFrozen;}, set tickFrozen(v){tickFrozen=v;}, B, BI, getId, getSt, setBlock, drain, gameTick, P, raycast, place, use, breakAt, loadDemo, newWorld, runCommand, received, blockPower, states, ids, IX, get gameTime(){return gameTime;}, get timeOfDay(){return timeOfDay;}, set timeOfDay(v){timeOfDay=v;}, entities, settings, keys, tickPlayer, input, readInput, skyL, blkL, scheduleTick, hotbar, openInv, drawInv, W_, settleAll, clearRuntime, fillBase, finishLoad, resolvePush, secDirty, rebuildSections, renderFrame};
