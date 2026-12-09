// ======================================================================
// Physics + Entities (player, primed TNT, falling blocks, dropped items)
// ======================================================================
const DT = 1 / TPS;
const P = {type:'player', x:64.5, y:GROUND, z:52.5, px:64.5, py:GROUND, pz:52.5, vx:0, vy:0, vz:0, hw:0.3, h:1.8, mob:true,
  onGround:false, fly:false, sneak:false, sprint:false, yaw:Math.PI, pitch:-0.25, walkDist:0, stepAcc:0};
const entities = [];         // non-player entities
const keys = new Set();
let input = {fw:0, st:0, jump:false, down:false};

// ---------- collision boxes ----------
function blockBoxes(x,y,z){
  const id = getId(x,y,z); if (id===AIR || id===MOVING) return null;
  const c = B[id].collide; if (c==='none') return null; if (c==='full') return [[0,0,0,1,1,1]];
  const r = c(getSt(x,y,z) || defaultState(id) || {}); return r==='full' ? [[0,0,0,1,1,1]] : r;
}
function boxesIn(x0,y0,z0,x1,y1,z1){
  const out = [];
  for (let x=Math.floor(x0); x<=Math.floor(x1); x++) for (let y=Math.floor(y0)-1; y<=Math.floor(y1); y++) for (let z=Math.floor(z0); z<=Math.floor(z1); z++){
    if (y < 0){ out.push([x,y,z,x+1,y+1,z+1]); continue; }
    if (x<0||z<0||x>=W||z>=W){ out.push([x,y,z,x+1,y+1,z+1]); continue; }
    const bs = blockBoxes(x,y,z); if (!bs) continue;
    for (const b of bs) out.push([x+b[0],y+b[1],z+b[2],x+b[3],y+b[4],z+b[5]]);
  }
  return out;
}
// move entity e along one axis by d, clipping against boxes; returns actual distance
function moveAxis(e, axis, d){
  if (d === 0) return 0;
  const mn = [e.x-e.hw, e.y, e.z-e.hw], mx = [e.x+e.hw, e.y+e.h, e.z+e.hw];
  const lo = mn.slice(), hi = mx.slice(); if (d>0) hi[axis] += d; else lo[axis] += d;
  const bs = boxesIn(lo[0],lo[1],lo[2],hi[0],hi[1],hi[2]);
  const o1 = (axis+1)%3, o2 = (axis+2)%3, eps = 1e-7;
  for (const b of bs){
    if (b[3+o1] <= mn[o1]+eps || b[o1] >= mx[o1]-eps || b[3+o2] <= mn[o2]+eps || b[o2] >= mx[o2]-eps) continue;
    if (d > 0 && b[axis] >= mx[axis]-eps) d = Math.min(d, b[axis] - mx[axis]);
    else if (d < 0 && b[3+axis] <= mn[axis]+eps) d = Math.max(d, b[3+axis] - mn[axis]);
  }
  if (axis===0) e.x += d; else if (axis===1) e.y += d; else e.z += d;
  return d;
}
function entityCollides(e){ const bs = boxesIn(e.x-e.hw, e.y, e.z-e.hw, e.x+e.hw, e.y+e.h, e.z+e.hw);
  return bs.some(b => b[3] > e.x-e.hw+1e-6 && b[0] < e.x+e.hw-1e-6 && b[4] > e.y+1e-6 && b[1] < e.y+e.h-1e-6 && b[5] > e.z-e.hw+1e-6 && b[2] < e.z+e.hw-1e-6); }
function hasSupportBelow(e, x, z){ const bs = boxesIn(x-e.hw, e.y-0.6, z-e.hw, x+e.hw, e.y, z+e.hw); return bs.some(b => b[3] > x-e.hw+1e-6 && b[0] < x+e.hw-1e-6 && b[5] > z-e.hw+1e-6 && b[2] < z+e.hw-1e-6 && b[4] > e.y-0.6 && b[1] < e.y-1e-6); }

// generic move: Y first, then X, then Z (with step-up for walkers)
function moveEntity(e, dx, dy, dz, canStep){
  const wasGround = e.onGround;
  const ay = moveAxis(e, 1, dy);
  e.onGround = dy < 0 && ay > dy + 1e-9;
  if (dy !== ay) e.vy = 0;
  const sx = e.x, sz = e.z, sy = e.y;
  let ax = moveAxis(e, 0, dx), az = moveAxis(e, 2, dz);
  if (canStep && (wasGround || e.onGround) && (Math.abs(ax-dx) > 1e-6 || Math.abs(az-dz) > 1e-6)){
    // try stepping up to 0.6 blocks
    const save = [e.x, e.y, e.z]; e.x = sx; e.y = sy; e.z = sz;
    const up = moveAxis(e, 1, 0.6); const bx = moveAxis(e, 0, dx), bz = moveAxis(e, 2, dz); moveAxis(e, 1, -up - 0.01);
    if (bx*bx + bz*bz > ax*ax + az*az + 1e-6){ ax = bx; az = bz; e.onGround = true; } else { e.x = save[0]; e.y = save[1]; e.z = save[2]; }
  }
  if (Math.abs(ax-dx) > 1e-6) e.vx = 0;
  if (Math.abs(az-dz) > 1e-6) e.vz = 0;
}

// ---------- player tick (20 TPS) ----------
function tickPlayer(){
  P.px = P.x; P.py = P.y; P.pz = P.z;
  if (P.riding){ const c = P.riding; if (c.dead){ P.riding = null; } else { P.sneak = keys.has('ShiftLeft') || keys.has('ShiftRight'); if (P.sneak){ dismount(); return; } P.x = c.x; P.y = c.y + 0.3; P.z = c.z; P.vx = P.vy = P.vz = 0; P.onGround = true; return; } }
  const fw = input.fw, st = input.st;
  const sinY = Math.sin(P.yaw), cosY = Math.cos(P.yaw);
  let mx = -sinY*fw + cosY*st, mz = -cosY*fw - sinY*st; const ml = Math.hypot(mx,mz); if (ml > 0){ mx/=ml; mz/=ml; }
  if (fw <= 0) P.sprint = false;
  P.sneak = keys.has('ShiftLeft') || keys.has('ShiftRight');
  let speed = P.fly ? (P.sprint ? 21 : 11) : P.sneak ? 1.3 : P.sprint ? 5.6 : 4.3;
  const k = P.fly ? 0.45 : P.onGround ? 0.62 : 0.18;
  P.vx += (mx*speed - P.vx) * k; P.vz += (mz*speed - P.vz) * k;
  if (P.fly){
    const v = (input.jump ? 1 : 0) - (P.sneak ? 1 : 0); P.vy += (v*7.5 - P.vy) * 0.5;
  } else {
    if (input.jump && P.onGround){ P.vy = 9; if (P.sprint){ P.vx += mx*1.2; P.vz += mz*1.2; } }
  }
  let dy;
  if (P.fly) dy = P.vy*DT;
  else { dy = (P.vy - 32*DT/2) * DT; P.vy -= 32*DT; if (P.vy < -78) P.vy = -78; }
  let dx = P.vx*DT, dz = P.vz*DT;
  if (P.sneak && P.onGround && !P.fly){ // don't walk off edges while sneaking
    if (!hasSupportBelow(P, P.x+dx, P.z)) { dx = 0; P.vx = 0; }
    if (!hasSupportBelow(P, P.x+dx, P.z+dz)) { dz = 0; P.vz = 0; }
  }
  moveEntity(P, dx, dy, dz, true);
  if (P.fly && P.onGround) P.fly = false;
  P.x = clamp(P.x, 0.3, W-0.3); P.z = clamp(P.z, 0.3, W-0.3); if (P.y > H+30) { P.y = H+30; P.vy = 0; }
  if (P.y < -20){ P.y = GROUND+1; P.vy = 0; }
  // footsteps
  const moved = Math.hypot(P.x-P.px, P.z-P.pz);
  if (P.onGround && moved > 0.01){ P.stepAcc += moved; if (P.stepAcc > 1.7){ P.stepAcc = 0; const id = getId(Math.floor(P.x), Math.floor(P.y-0.2), Math.floor(P.z)); if (id) sfxStep(B[id].snd); if (!P.sneak) vibrate(P.x,P.y,P.z,1); } }
  P.walkDist += moved;
  for (const c of entities){ if (c.type!=='cart' || c.dead) continue; if (Math.abs(c.x-P.x) < c.hw+P.hw && Math.abs(c.z-P.z) < c.hw+P.hw && P.y < c.y+c.h && P.y+P.h > c.y){ c.vx += P.vx*0.15; c.vz += P.vz*0.15; } }
  // sculk-like vibration is not in this phase
}

// ---------- other entities ----------
function primeTNT(x,y,z,fuse){
  const e = {type:'tnt', x:x+0.5, y, z:z+0.5, px:x+0.5, py:y, pz:z+0.5, vx:(Math.random()-0.5)*0.04*TPS, vy:0.2*TPS, vz:(Math.random()-0.5)*0.04*TPS, hw:0.49, h:0.98, fuse, mob:false, all:true};
  e.mesh = new THREE.Mesh(singleBlockGeometry(BI.tnt, null, [1,0]), matEntity); e.mesh.geometry.translate(-0.5,0,-0.5);
  e.flash = new THREE.Mesh(new THREE.BoxGeometry(1.02,1.02,1.02), new THREE.MeshBasicMaterial({color:0xffffff, transparent:true, opacity:0.55, depthWrite:false})); e.flash.position.y = 0.5; e.mesh.add(e.flash);
  scene.add(e.mesh); entities.push(e); sfx('fuse', x,y,z); vibrate(x+0.5,y+0.5,z+0.5,10);
}
function startFalling(x,y,z,id){
  setBlock(x,y,z,AIR,null);
  const e = {type:'fall', id, x:x+0.5, y, z:z+0.5, px:x+0.5, py:y, pz:z+0.5, vx:0, vy:0, vz:0, hw:0.49, h:0.98, mob:false};
  e.mesh = new THREE.Mesh(singleBlockGeometry(id, null, [1,0]), matEntity); e.mesh.geometry.translate(-0.5,0,-0.5); scene.add(e.mesh); entities.push(e);
}
function dropItem(key, x,y,z, vx,vy,vz, n=1){
  const e = {type:'item', key, n, x, y, z, px:x, py:y, pz:z, vx, vy, vz, hw:0.125, h:0.25, mob:false, age:0};
  const tex = new THREE.TextureLoader().load(ICONS[key]); tex.magFilter = THREE.NearestFilter;
  e.mesh = new THREE.Sprite(new THREE.SpriteMaterial({map:tex})); e.mesh.scale.set(0.35,0.35,0.35); scene.add(e.mesh); entities.push(e);
}
function removeEntity(e){ scene.remove(e.mesh); e.dead = true; }
function explode(cx,cy,cz,power){
  sfx('boom', cx,cy,cz); vibrate(cx,cy,cz,15);
  for (let i=0;i<40;i++) spawnP(cx+(Math.random()-0.5)*3, cy+(Math.random()-0.2)*2.5, cz+(Math.random()-0.5)*3, (Math.random()-0.5)*4, Math.random()*3, (Math.random()-0.5)*4, [0.85,0.85,0.85].map(v=>v*(0.7+Math.random()*0.3)), 0.4+Math.random()*0.4, 0.9+Math.random()*0.6, -0.5);
  for (let i=0;i<10;i++) spawnP(cx, cy+0.5, cz, (Math.random()-0.5)*8, Math.random()*6, (Math.random()-0.5)*8, [1,0.75,0.3], 0.3, 0.3, 0, 1.2);
  const r = power*0.85;
  if (settings.tntBreak){
    for (let x=Math.floor(cx-r-1); x<=cx+r+1; x++) for (let y=Math.floor(cy-r-1); y<=cy+r+1; y++) for (let z=Math.floor(cz-r-1); z<=cz+r+1; z++){
      if (!inB(x,y,z)) continue; const id = getId(x,y,z); if (id===AIR || id===MOVING) continue;
      const d = Math.hypot(x+0.5-cx, y+0.5-cy, z+0.5-cz); if (d > r*(0.7+Math.random()*0.45)) continue;
      if (B[id].push==='block' || id===BI.obsidian || id===BI.bedrock) continue;
      if (B[id].tnt){ setBlock(x,y,z,AIR,null); primeTNT(x,y,z, 10 + Math.floor(Math.random()*20)); continue; }
      if (B[id].name==='item_frame') removeFrameMesh(IX(x,y,z));
      breakBlock(x,y,z,false);
    }
  }
  for (const e of entities) if (e.type==='cart' && e.kind==='tnt' && !e.fuse && !e.dead && Math.hypot(e.x-cx,e.y-cy,e.z-cz) < r*2) e.fuse = 10 + Math.floor(Math.random()*20);
  for (const e of [P, ...entities]){ const dx = e.x-cx, dy = e.y+e.h/2-cy, dz = e.z-cz; const d = Math.hypot(dx,dy,dz); if (d < r*2 && d > 0.01){ const f = (1 - d/(r*2)) * 22; e.vx += dx/d*f; e.vy += dy/d*f*0.8 + 3; e.vz += dz/d*f; if (e===P) P.onGround = false; } }
}
function tickEntities(){
  for (const e of entities){
    if (e.dead) continue; e.px = e.x; e.py = e.y; e.pz = e.z;
    if (e.type==='tnt'){
      e.vy -= 0.04*TPS*TPS*DT; moveEntity(e, e.vx*DT, e.vy*DT, e.vz*DT, false); e.vx *= 0.98; e.vy *= 0.98; e.vz *= 0.98; if (e.onGround){ e.vx *= 0.7; e.vz *= 0.7; }
      e.fuse--; if (e.fuse % 3 === 0) spawnP(e.x, e.y+1.05, e.z, 0, 0.6, 0, [0.4,0.4,0.4], 0.12, 0.8, -0.2);
      if (e.fuse <= 0){ removeEntity(e); explode(e.x, e.y+0.49, e.z, 4); }
    } else if (e.type==='fall'){
      e.vy -= 0.04*TPS*TPS*DT; moveEntity(e, 0, e.vy*DT, 0, false); e.vy *= 0.98;
      if (e.onGround){ removeEntity(e); const x = Math.floor(e.x), y = Math.round(e.y), z = Math.floor(e.z); const cur = getId(x,y,z); if (cur===AIR || B[cur].push==='destroy'){ if (cur!==AIR) breakBlock(x,y,z,false); setBlock(x,y,z,e.id,null); sfxPlace(e.id); } }
    } else if (e.type==='cart'){ tickCart(e); tickCartExtra(e);
    } else if (e.type==='proj'){ tickProjectile(e);
    } else if (e.type==='item'){
      e.age++; e.vy -= 0.04*TPS*TPS*DT; moveEntity(e, e.vx*DT, e.vy*DT, e.vz*DT, false); e.vx *= 0.9; e.vz *= 0.9; e.vy *= 0.98;
      if (e.onGround){ e.vx *= 0.6; e.vz *= 0.6; }
      if (e.age > 6000) removeEntity(e);
    }
  }
  for (let i=entities.length-1;i>=0;i--) if (entities[i].dead) entities.splice(i,1);
  tickPlates([P, ...entities.filter(e=>!e.noPlate && !e.dead)]);
  tickDetectors(); tickTripwire([P, ...entities.filter(e=>!e.noPlate && !e.dead)]);
}
function pushEntitiesOut(x,y,z,id){
  const bs = blockBoxes(x,y,z); if (!bs) return;
  for (const e of [P, ...entities]){
    for (const b of bs){ if (e.x+e.hw > x+b[0] && e.x-e.hw < x+b[3] && e.y+e.h > y+b[1] && e.y < y+b[4] && e.z+e.hw > z+b[2] && e.z-e.hw < z+b[5]){ e.y = y+b[4]; e.py = e.y; e.vy = Math.max(e.vy, 0); } }
  }
}

// ---------- piston move visuals ----------
const movingVisuals = new Set();
function addMoveVisual(id, st, x,y,z, md){
  const L = lightAt(x,y,z);
  const mesh = new THREE.Mesh(singleBlockGeometry(id, st, [Math.max(L[0],4)/15, L[1]/15]), id===HEAD ? matSolid : (B[id].render==='trans' ? matTrans : matSolid));
  scene.add(mesh);
  const v = {mesh, x,y,z, md, t0: gameTime, until: gameTime + 3}; movingVisuals.add(v); return v;
}
function removeMoveVisual(v){ scene.remove(v.mesh); v.mesh.geometry.dispose(); movingVisuals.delete(v); }

// ---------- breaking ----------
function breakBlock(x,y,z, fx){
  const id = getId(x,y,z); if (id===AIR) return;
  const st = getSt(x,y,z); const d = B[id];
  if (fx){ breakParticles(x,y,z,id); sfxBreak(id); }
  setBlock(x,y,z,AIR,null);
  if (d.door){ const oy = st.top ? y-1 : y+1; if (getId(x,oy,z)===id) setBlock(x,oy,z,AIR,null); }
  if (d.piston && st.ext){ const f = DIRS[st.f]; if (getId(x+f[0],y+f[1],z+f[2])===HEAD) setBlock(x+f[0],y+f[1],z+f[2],AIR,null); }
  if (id===HEAD){ const f = DIRS[opp(st.f)]; const bid = getId(x+f[0],y+f[1],z+f[2]); if (B[bid].piston) setBlock(x+f[0],y+f[1],z+f[2],AIR,null); }
  if (d.sign) removeSignMesh(IX(x,y,z));
  if (id===BI.item_frame){ removeFrameMesh(IX(x,y,z)); if (st && st.item) dropItem(st.item, x+0.5, y+0.5, z+0.5, 0, 1, 0); }
  if (id===BI.tripwire) for (const hi of beSets.hook){ const [hx,hy,hz] = unIX(hi); if (hy===y && (hx===x || hz===z) && Math.abs(hx-x)+Math.abs(hz-z) <= 41){ const hs = states.get(hi); if (hs) hs.pulse = gameTime + 10; } }
  if (id===BI.chest){ const pr = st && st.pair >= 0 && DIRS[st.pair] ? [x+DIRS[st.pair][0], y, z+DIRS[st.pair][2]] : null; if (pr && getId(...pr)===BI.chest) setBlock(pr[0],pr[1],pr[2],BI.chest,{...getSt(...pr), pair:-1}); }
  if (st && st.inv) for (const it of st.inv) if (it) dropItem(it.k, x+0.5, y+0.5, z+0.5, (Math.random()-0.5)*2, 2, (Math.random()-0.5)*2, it.n);
  if (fx) vibrate(x+0.5,y+0.5,z+0.5,12);
}

// ---------- dust model (needs world neighbours) ----------
function dustModel(st, x, y, z){
  const c = (x===undefined) ? [0,0,0,0,0,0] : dustConn(x,y,z);
  const tint = DUST_COL[st.p||0], emit = st.p > 0 ? 0.3 + 0.7*st.p/15 : 0; const o = {tint, emit}; const h = 0.25;
  const n = HORIZ.filter(d=>c[d]>0);
  let arms;
  if (n.length===0) arms = st.dot ? [] : HORIZ; else if (n.length===1) arms = [n[0], opp(n[0])]; else arms = n;
  const straight = arms.length===2 && axisOf(arms[0])===axisOf(arms[1]);
  const bs = [];
  if (straight){ if (axisOf(arms[0])===0) bs.push(bx(0,0,5,16,h,11,'dust',o)); else bs.push(bx(5,0,0,11,h,16,'dust',o)); }
  else {
    bs.push(bx(5,0,5,11,h,11,'dust',o));
    for (const d of arms){ if (d===E) bs.push(bx(11,0,6,16,h,10,'dust',o)); if (d===Wd) bs.push(bx(0,0,6,5,h,10,'dust',o)); if (d===S) bs.push(bx(6,0,11,10,h,16,'dust',o)); if (d===Nn) bs.push(bx(6,0,0,10,h,5,'dust',o)); }
  }
  for (const d of HORIZ){ if (c[d]!==2) continue;
    if (d===E) bs.push(bx(15.7,0,6,15.95,16.2,10,'dust',o)); if (d===Wd) bs.push(bx(0.05,0,6,0.3,16.2,10,'dust',o));
    if (d===S) bs.push(bx(6,0,15.7,10,16.2,15.95,'dust',o)); if (d===Nn) bs.push(bx(6,0,0.05,10,16.2,0.3,'dust',o)); }
  return bs;
}
