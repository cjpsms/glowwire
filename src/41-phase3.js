// ======================================================================
// Redstone Engine, phase 3: containers, hoppers, droppers/dispensers, rails + minecarts,
// tripwire, sculk sensor (vibrations), target block + snowballs
// ======================================================================
const beSets = {hopper:new Set(), hook:new Set(), sculk:new Set()};
function onRawSet(i, id){
  for (const k in beSets) beSets[k].delete(i);
  const n = B[id].name;
  if (n==='hopper') beSets.hopper.add(i); else if (n==='tripwire_hook') beSets.hook.add(i); else if (n==='sculk_sensor' || n==='calibrated_sculk') beSets.sculk.add(i);
}
function rebuildBeSets(){ for (const k in beSets) beSets[k].clear(); for (const [i] of states) onRawSet(i, ids[i]); }
const isContainer = id => !!B[id].container;
function invOf(x,y,z){ const st = getSt(x,y,z); return st && st.inv ? st.inv : null; }
function invInsert(inv, k, n=1){
  const max = MAXSTACK(k); let left = n;
  for (const s of inv) if (left && s && s.k===k && s.n<max){ const a = Math.min(max-s.n, left); s.n += a; left -= a; }
  for (let i=0;i<inv.length && left;i++) if (!inv[i]){ const a = Math.min(max, left); inv[i] = {k, n:a}; left -= a; }
  return n - left;
}
function invSignal(inv){ let any = false, f = 0; for (const s of inv) if (s){ any = true; f += s.n / MAXSTACK(s.k); } return any ? Math.floor(1 + f/inv.length*14) : 0; }
function invChanged(x,y,z){ worldDirty = true; updateAround(x,y,z); const pr = getId(x,y,z)===BI.chest ? chestPartner(x,y,z) : null; if (pr) updateAround(...pr); if (contOpen && contOpen.p && ((contOpen.p[0]===x && contOpen.p[1]===y && contOpen.p[2]===z) || (pr && contOpen.p[0]===pr[0] && contOpen.p[2]===pr[2] && contOpen.p[1]===pr[1]))) drawCont(); }
function takeOne(inv, si){ const it = inv[si]; const k = it.k; it.n--; if (it.n <= 0) inv[si] = null; return k; }

// ---------- vibrations (sculk sensor) ----------
const pendingVib = [];
function vibrate(x,y,z,freq){
  for (const i of beSets.sculk){
    const st = states.get(i); if (!st || st.on || st.cool) continue;
    const [sx,sy,sz] = unIX(i); const cx = sx+0.5, cy = sy+0.5, cz = sz+0.5; const cal = ids[i]===BI.calibrated_sculk; const range = cal ? 16 : 8;
    const d = Math.hypot(cx-x, cy-y, cz-z); if (d > range || d < 0.5) continue;
    if (cal){ const b = DIRS[opp(st.f)]; const inp = emitted(sx+b[0],sy,sz+b[2],st.f,false); if (inp > 0 && inp !== freq) continue; }
    let blocked = false; for (let t=0.1;t<0.95;t+=0.08){ const id = getId(Math.floor(lerp(x,cx,t)), Math.floor(lerp(y,cy,t)), Math.floor(lerp(z,cz,t))); if (B[id].name.startsWith('wool_')){ blocked = true; break; } }
    if (blocked) continue;
    pendingVib.push({i, at: gameTime + Math.max(1, Math.floor(d)), p: Math.max(1, 15 - Math.floor(15/range*d)), freq});
  }
}
function processVibrations(){
  for (let k=pendingVib.length-1;k>=0;k--){ const v = pendingVib[k]; if (v.at > gameTime) continue; pendingVib.splice(k,1);
    const st = states.get(v.i); const sid = ids[v.i]; if (!st || KIND[sid]!=='sculk' || st.on || st.cool) continue;
    const [x,y,z] = unIX(v.i); setBlock(x,y,z,sid,{...st, on:true, p:v.p, freq:v.freq}); scheduleTick(x,y,z, sid===BI.calibrated_sculk ? 10 : 30); sfx('sculk',x,y,z);
    for (let n=0;n<6;n++) spawnP(x+0.5,y+0.6,z+0.5,(Math.random()-0.5)*1.5,1+Math.random(),(Math.random()-0.5)*1.5,[0.3,0.95,0.95],0.06,0.6,0,0.8);
  }
}

// ---------- dispensers / droppers ----------
function qcPowered(x,y,z){ for (let d=0; d<6; d++){ if (d===DOWN) continue; if (emitted(x+DIRS[d][0],y+1+DIRS[d][1],z+DIRS[d][2],opp(d),false)>0) return true; } return false; }
function fireDispenser(x,y,z,st,isDisp){
  const slots = []; st.inv.forEach((s,i)=>{ if (s) slots.push(i); });
  if (!slots.length){ sfx('click_off',x,y,z); return; }
  const si = slots[Math.floor(Math.random()*slots.length)]; const it = st.inv[si]; const f = DIRS[st.f]; const fx=x+f[0], fy=y+f[1], fz=z+f[2];
  vibrate(x+0.5,y+0.5,z+0.5,10);
  if (!isDisp && isContainer(getId(fx,fy,fz))){ if (insertInto(fx,fy,fz, it.k, 1)){ takeOne(st.inv, si); invChanged(fx,fy,fz); invChanged(x,y,z); sfx('click_on',x,y,z); } else sfx('click_off',x,y,z); return; }
  if (isDisp){
    if (it.k==='tnt' && getId(fx,fy,fz)===AIR){ takeOne(st.inv, si); invChanged(x,y,z); primeTNT(fx,fy,fz,80); return; }
    if (it.k.endsWith('minecart_item') && B[getId(fx,fy,fz)].rail){ takeOne(st.inv, si); invChanged(x,y,z); spawnCart(fx,fy,fz, it.k==='tnt_minecart_item' ? 'tnt' : it.k==='hopper_minecart_item' ? 'hopper' : 'normal'); return; }
    if (it.k==='snowball_item'){ takeOne(st.inv, si); invChanged(x,y,z); throwSnowball(x+0.5+f[0]*0.7, y+0.5+f[1]*0.7, z+0.5+f[2]*0.7, f[0]*22+(Math.random()-0.5)*0.6, f[1]*22+1, f[2]*22+(Math.random()-0.5)*0.6); sfx('throw',x,y,z); return; }
  }
  const k = takeOne(st.inv, si); invChanged(x,y,z);
  dropItem(k, x+0.5+f[0]*0.7, y+0.5+f[1]*0.7-0.125, z+0.5+f[2]*0.7, f[0]*4+(Math.random()-0.5)*0.6, f[1]*4+(f[1]?0:1.2), f[2]*4+(Math.random()-0.5)*0.6);
  sfx('click_on',x,y,z);
}

// ---------- hoppers (block entity phase) ----------
function tickHoppers(){
  for (const i of beSets.hopper){
    const st = states.get(i); if (!st || ids[i]!==BI.hopper) continue;
    if (st.cd > 0){ st.cd--; continue; } if (st.lock) continue;
    const [x,y,z] = unIX(i); let did = false;
    const f = DIRS[st.f]; const tx=x+f[0], ty=y+f[1], tz=z+f[2];
    if (isContainer(getId(tx,ty,tz))){
      for (let s=0;s<st.inv.length;s++){ const it = st.inv[s]; if (!it) continue; if (insertInto(tx,ty,tz, it.k, 1)){ takeOne(st.inv, s); did = true; invChanged(tx,ty,tz); break; } } }
    if (isContainer(getId(x,y+1,z))){ if (getId(x,y+1,z)!==BI.crafter) outer: for (const ain of contInvs(x,y+1,z))
      for (let s=0;s<ain.length;s++){ const it = ain[s]; if (!it || it==='X') continue; if (invInsert(st.inv, it.k, 1)){ takeOne(ain, s); did = true; invChanged(x,y+1,z); break outer; } } }
    else if (!opaqueAt(x,y+1,z)){
      if (hopperPullFromCart(x,y,z,st.inv)) did = true;
      for (const e of entities){ if (e.type!=='item' || e.dead || e.x<x || e.x>=x+1 || e.z<z || e.z>=z+1 || e.y<y+0.6 || e.y>=y+2) continue;
        const n = invInsert(st.inv, e.key, e.n||1); if (n){ e.n = (e.n||1) - n; if (e.n <= 0) removeEntity(e); did = true; } }
    }
    if (did){ st.cd = 8; invChanged(x,y,z); }
  }
}

// ---------- rails ----------
const isRail = id => !!B[id].rail;
const DLET = {[E]:'e',[Wd]:'w',[S]:'s',[Nn]:'n'};
function railConns(x,y,z){
  const c = [];
  for (const d of HORIZ){ const nx=x+DIRS[d][0], nz=z+DIRS[d][2];
    if (isRail(getId(nx,y,nz))) c.push([d,0]); else if (isRail(getId(nx,y+1,nz))) c.push([d,1]); else if (isRail(getId(nx,y-1,nz))) c.push([d,-1]); }
  return c;
}
function railShape(x,y,z,id,cur){
  const c = railConns(x,y,z); const ds = c.map(e=>e[0]); const has = d => ds.includes(d);
  const up = c.find(e=>e[1]===1); if (up) return 'asc_' + DLET[up[0]];
  if (has(Nn) && has(S)) return 'ns'; if (has(E) && has(Wd)) return 'ew';
  if (B[id].rail==='rail' && c.length >= 2){ if (has(S)&&has(E)) return 'se'; if (has(S)&&has(Wd)) return 'sw'; if (has(Nn)&&has(E)) return 'ne'; if (has(Nn)&&has(Wd)) return 'nw'; }
  if (c.length) return (c[0][0]===E || c[0][0]===Wd) ? 'ew' : 'ns';
  return cur || 'ns';
}
function railAxisDirs(shape){ return (shape==='ew' || shape==='asc_e' || shape==='asc_w') ? [E,Wd] : [S,Nn]; }
function poweredChain(x,y,z,id,shape){
  if (received(x,y,z) > 0) return true;
  for (const d of railAxisDirs(shape)){
    let cx=x, cy=y, cz=z;
    for (let k=0;k<8;k++){
      const nx=cx+DIRS[d][0], nz=cz+DIRS[d][2]; let ny = -1;
      for (const dy of [0,1,-1]) if (getId(nx,cy+dy,nz)===id){ ny = cy+dy; break; }
      if (ny < 0) break; const s = getSt(nx,ny,nz); if (axisOf(railAxisDirs(s.shape)[0]) !== axisOf(d) || s.shape.length===2 && !['ns','ew'].includes(s.shape)) break;
      if (received(nx,ny,nz) > 0) return true; cx=nx; cy=ny; cz=nz;
    }
  }
  return false;
}
function railNeighbor(x,y,z,id,st){
  const shape = railShape(x,y,z,id,st.shape); let on = st.on;
  const kind = B[id].rail;
  if (kind==='powered' || kind==='activator') on = poweredChain(x,y,z,id,shape);
  if (shape !== st.shape || on !== st.on){
    setBlock(x,y,z,id,{...st, shape, on});
    if (on !== st.on) for (const d of railAxisDirs(shape)) for (let k=1;k<=9;k++) for (const dy of [-1,0,1]) enqueue(x+DIRS[d][0]*k, y+dy, z+DIRS[d][2]*k);
  }
}

// ---------- minecarts ----------
const DV2 = {[E]:[1,0],[Wd]:[-1,0],[S]:[0,1],[Nn]:[0,-1]};
const RAIL_ENDS = {ns:[Nn,S], ew:[E,Wd], asc_n:[Nn,S], asc_s:[S,Nn], asc_e:[E,Wd], asc_w:[Wd,E], se:[S,E], sw:[S,Wd], ne:[Nn,E], nw:[Nn,Wd]};
function spawnCart(x,y,z,kind='normal'){
  const e = {type:'cart', kind, x:x+0.5, y, z:z+0.5, px:x+0.5, py:y, pz:z+0.5, vx:0, vy:0, vz:0, hw:0.49, h:0.7, mob:false, dir:[0,1], cd:0, fuse:0};
  if (kind==='hopper') e.inv = Array(5).fill(null);
  const g = singleBlockGeometry(cartKindModel(kind), null, [1,0]); g.translate(-0.5,0,-0.5);
  e.mesh = new THREE.Mesh(g, matEntity); scene.add(e.mesh); entities.push(e);
  if (kind==='tnt'){ e.flash = new THREE.Mesh(new THREE.BoxGeometry(0.75,0.75,0.65), new THREE.MeshBasicMaterial({color:0xffffff, transparent:true, opacity:0.55, depthWrite:false})); e.flash.position.y = 0.48; e.flash.visible = false; e.mesh.add(e.flash); }
  return e;
}
const cartCells = new Map();
function tickCart(e){
  let cx = Math.floor(e.x), cy = Math.floor(e.y + 0.05), cz = Math.floor(e.z);
  let rid = getId(cx,cy,cz); if (!isRail(rid) && isRail(getId(cx,cy-1,cz))){ cy--; rid = getId(cx,cy,cz); }
  if (!isRail(rid)){ e.vy -= 32*DT; moveEntity(e, e.vx*DT, e.vy*DT, e.vz*DT, false); if (e.onGround){ e.vx *= 0.8; e.vz *= 0.8; } return; }
  const st = getSt(cx,cy,cz); const sh = st.shape; const kind = B[rid].rail; const ends = RAIL_ENDS[sh] || [Nn,S];
  cartCells.set(IX(cx,cy,cz), e);
  let speed = Math.hypot(e.vx, e.vz); let m = speed > 1e-4 ? [e.vx/speed, e.vz/speed] : e.dir;
  const dot = d => DV2[d][0]*m[0] + DV2[d][1]*m[1];
  let ex = dot(ends[0]) >= dot(ends[1]) ? 0 : 1;
  const asc = sh.startsWith('asc_') ? ends[0] : null;
  if (asc !== null){ speed += (ex===0 ? -1 : 1) * 4.5 * DT; if (speed < 0){ speed = -speed; ex = 1-ex; } }
  if (kind==='powered'){
    if (st.on){
      if (speed < 0.05){ for (const k of [0,1]){ const back = DV2[ends[1-k]]; if (opaqueAt(cx+back[0],cy,cz+back[1])){ ex = k; speed = 0.2; } } }
      if (speed > 0.01) speed = Math.min(8, speed + 14*DT);
    } else { speed *= 0.5; if (speed < 0.05) speed = 0; }
  }
  if (kind==='activator' && st.on && P.riding===e) dismount();
  if (P.riding===e && input.fw > 0){ const lx = -Math.sin(P.yaw), lz = -Math.cos(P.yaw); const ev = DV2[ends[ex]]; const along = lx*ev[0] + lz*ev[1]; if (Math.abs(along) > 0.2){ if (along < 0 && speed < 0.3){ ex = 1-ex; } speed = Math.min(8, speed + 2.5*DT); } }
  speed = Math.min(8, speed * 0.995);
  const ev = DV2[ends[ex]];
  const tx = cx + 0.5 + ev[0]*0.5, tz = cz + 0.5 + ev[1]*0.5;
  let dx = tx - e.x, dz = tz - e.z; let dl = Math.hypot(dx,dz);
  if (dl < 1e-4){ dx = ev[0]; dz = ev[1]; dl = 1; }
  const step = speed * DT; let nx = e.x + dx/dl*step, nz = e.z + dz/dl*step;
  if (sh==='ns' || sh==='asc_n' || sh==='asc_s') nx = cx + 0.5; if (sh==='ew' || sh==='asc_e' || sh==='asc_w') nz = cz + 0.5;
  // blocked by a solid block ahead?
  const ncx = Math.floor(nx), ncz = Math.floor(nz);
  if ((ncx!==cx || ncz!==cz) && opaqueAt(ncx,cy,ncz) && !isRail(getId(ncx,cy+1,ncz))){ speed = 0; nx = e.x; nz = e.z; }
  e.px = e.x; e.py = e.y; e.pz = e.z;
  e.x = nx; e.z = nz;
  e.y = railHeight(nx, nz, cy);
  e.vx = dx/dl*speed; e.vz = dz/dl*speed; e.vy = 0; e.dir = [dx/dl, dz/dl];
  if (speed > 0.5 && Math.random() < speed*0.02) sfx('rail', cx,cy,cz);
}
function railHeight(x, z, cy){
  const cx = Math.floor(x), cz = Math.floor(z);
  for (const y of [cy, cy+1, cy-1]){ const id = getId(cx,y,cz); if (!isRail(id)) continue; const sh = getSt(cx,y,cz).shape;
    if (!sh.startsWith('asc_')) return y; const a = RAIL_ENDS[sh][0]; const t = a===E ? x-cx : a===Wd ? cx+1-x : a===S ? z-cz : cz+1-z; return y + clamp(t,0,1); }
  return cy;
}
function dismount(){ const e = P.riding; if (!e) return; P.riding = null; P.x = P.px = e.x; P.z = P.pz = e.z; P.y = P.py = e.y + 1; P.vy = 0; }
function tickDetectors(){
  for (const [i,e] of cartCells){ if (KIND[ids[i]]==='drail'){ const st = states.get(i); const [x,y,z] = unIX(i); if (!st.on) { setBlock(x,y,z,ids[i],{...st, on:true, last:gameTime}); } else st.last = gameTime; activeDetectors.add(i); } }
  for (const i of activeDetectors){ if (KIND[ids[i]]!=='drail'){ activeDetectors.delete(i); continue; } const st = states.get(i); if (st.on && !cartCells.has(i) && gameTime - (st.last||0) >= 20){ const [x,y,z] = unIX(i); setBlock(x,y,z,ids[i],{...st, on:false}); activeDetectors.delete(i); } }
  cartCells.clear();
}
const activeDetectors = new Set();

// ---------- tripwire ----------
function tickTripwire(ents){
  if (!beSets.hook.size) return;
  const occ = new Set();
  for (const e of ents){ const fy = Math.floor(e.y + 0.01); if (e.y - fy > 0.5) continue; for (let x=Math.floor(e.x-e.hw); x<=Math.floor(e.x+e.hw); x++) for (let z=Math.floor(e.z-e.hw); z<=Math.floor(e.z+e.hw); z++) occ.add(IX(x,fy,z)); }
  for (const i of beSets.hook){
    const st = states.get(i); if (!st || ids[i]!==BI.tripwire_hook) continue;
    const [x,y,z] = unIX(i); const d = opp(st.a); let ok = false, on = false; const strings = [];
    for (let k=1;k<=41;k++){ const cx=x+DIRS[d][0]*k, cz=z+DIRS[d][2]*k; const id = getId(cx,y,cz);
      if (id===BI.tripwire){ const ci = IX(cx,y,cz); strings.push(ci); if (occ.has(ci)) on = true; continue; }
      if (id===BI.tripwire_hook && getSt(cx,y,cz).a===d) ok = true; break; }
    if (!ok || !strings.length){ ok = strings.length > 0 && ok; on = false; }
    if (st.pulse > gameTime) on = true;
    if (st.on !== on || st.att !== ok){ setBlock(x,y,z,BI.tripwire_hook,{...st, on, att:ok}); sfx(on ? 'click_on' : 'click_off', x,y,z); if (on) vibrate(x+0.5,y+0.5,z+0.5,10); }
    for (const ci of strings){ const s = states.get(ci); if (s && s.on !== on){ states.set(ci, {...s, on}); const [a,b,c] = unIX(ci); markSecAround(a,b,c); } }
  }
}

// ---------- snowballs + target ----------
function throwSnowball(x,y,z,vx,vy,vz){
  const e = {type:'proj', x, y, z, px:x, py:y, pz:z, vx, vy, vz, hw:0.12, h:0.25, mob:false, age:0, noPlate:true};
  const tex = new THREE.CanvasTexture(SPR.snowball); tex.magFilter = THREE.NearestFilter;
  e.mesh = new THREE.Sprite(new THREE.SpriteMaterial({map:tex})); e.mesh.scale.set(0.3,0.3,0.3); scene.add(e.mesh); entities.push(e); return e;
}
function tickProjectile(e){
  e.age++; if (e.age > 200){ removeEntity(e); return; }
  const ox = e.x, oy = e.y, oz = e.z;
  e.vy -= 12*DT; e.vx *= 0.99; e.vy *= 0.99; e.vz *= 0.99;
  const nx = ox + e.vx*DT, ny = oy + e.vy*DT, nz = oz + e.vz*DT;
  const steps = Math.ceil(Math.hypot(nx-ox, ny-oy, nz-oz) / 0.05);
  for (let s=1; s<=steps; s++){
    const t = s/steps; const px = lerp(ox,nx,t), py = lerp(oy,ny,t), pz = lerp(oz,nz,t);
    const bx_ = Math.floor(px), by = Math.floor(py), bz = Math.floor(pz);
    const bs = inB(bx_,by,bz) ? pickBoxes(bx_,by,bz) : (by < GROUND ? [[0,0,0,1,1,1]] : null);
    if (bs && bs.some(b => px>=bx_+b[0] && px<=bx_+b[3] && py>=by+b[1] && py<=by+b[4] && pz>=bz+b[2] && pz<=bz+b[5])){
      const qx = lerp(ox,nx,(s-1)/steps), qy = lerp(oy,ny,(s-1)/steps), qz = lerp(oz,nz,(s-1)/steps);
      let face = UP; if (Math.floor(qx) < bx_) face = Wd; else if (Math.floor(qx) > bx_) face = E; else if (Math.floor(qz) < bz) face = Nn; else if (Math.floor(qz) > bz) face = S; else if (Math.floor(qy) < by) face = DOWN;
      if (getId(bx_,by,bz)===BI.target) hitTarget(bx_,by,bz,face,[px,py,pz]);
      for (let k=0;k<8;k++) spawnP(qx,qy,qz,(Math.random()-0.5)*2,Math.random()*2,(Math.random()-0.5)*2,[0.95,0.97,1],0.07,0.4,10);
      vibrate(qx,qy,qz,2); removeEntity(e); return;
    }
  }
  e.px = ox; e.py = oy; e.pz = oz; e.x = nx; e.y = ny; e.z = nz;
}
function hitTarget(x,y,z,face,p){
  const lx = p[0]-x, ly = p[1]-y, lz = p[2]-z; let u, v;
  if (face===UP || face===DOWN){ u = lx; v = lz; } else if (face===E || face===Wd){ u = lz; v = ly; } else { u = lx; v = ly; }
  const r = Math.max(Math.abs(u-0.5), Math.abs(v-0.5)) * 2;
  const pw = clamp(Math.ceil(15 * (1 - r) + 0.5), 1, 15);
  const st = getSt(x,y,z); setBlock(x,y,z,BI.target,{...(st||{}), p:pw}); scheduleTick(x,y,z,8); drain(); sfx('target',x,y,z);
  msg('เป้าได้ไฟ ' + pw);
}
