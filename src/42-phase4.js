// ======================================================================
// Redstone Engine, phase 4: double chests, crafter + recipes, lightning rod + thunder,
// TNT / hopper minecarts, item frame reading
// ======================================================================
// ---------- container access (double chests, crafter rules) ----------
function chestPartner(x,y,z){ const st = getSt(x,y,z); if (!st || !(st.pair >= 0)) return null; const d = DIRS[st.pair]; const px_ = x+d[0], pz = z+d[2];
  const ps = getSt(px_,y,pz); return (getId(px_,y,pz)===BI.chest && ps && ps.pair===opp(st.pair)) ? [px_,y,pz] : null; }
function contInvs(x,y,z){
  const st = getSt(x,y,z); if (!st || !st.inv) return [];
  if (ids[IX(x,y,z)]===BI.chest){ const p = chestPartner(x,y,z); if (p){ const ps = getSt(...p); return (p[0] < x || p[2] < z) ? [ps.inv, st.inv] : [st.inv, ps.inv]; } }
  return [st.inv];
}
function insertInto(x,y,z,k,n){
  const id = getId(x,y,z);
  if (id===BI.crafter){ // crafter: one item into the open slot holding the fewest
    const inv = getSt(x,y,z).inv; let best = -1;
    for (let i=0;i<9;i++){ const s = inv[i]; if (s==='X') continue; if (s && (s.k!==k || s.n>=MAXSTACK(k))) continue; const c = s ? s.n : 0; if (best<0 || c < (inv[best] ? inv[best].n : 0)) best = i; }
    if (best < 0) return 0; if (inv[best]) inv[best].n++; else inv[best] = {k, n:1}; return 1;
  }
  let left = n; for (const inv of contInvs(x,y,z)){ left -= invInsert(inv, k, left); if (!left) break; } return n - left;
}
function contSignal(x,y,z){
  const id = getId(x,y,z);
  if (id===BI.crafter) return getSt(x,y,z).inv.filter(Boolean).length;
  const all = [].concat(...contInvs(x,y,z)); return invSignal(all);
}
function chestNeighbor(x,y,z,st){
  if (!(st.pair >= 0)) return;
  if (!chestPartner(x,y,z)) setBlock(x,y,z,BI.chest,{...st, pair:-1});
}
function tryPairChest(x,y,z){
  const st = getSt(x,y,z); if (!st || st.pair >= 0) return; st.pair = -1;
  for (const d of [RIGHT_OF[st.f], opp(RIGHT_OF[st.f])]){
    const nx = x+DIRS[d][0], nz = z+DIRS[d][2]; const ns = getSt(nx,y,nz);
    if (getId(nx,y,nz)===BI.chest && ns.f===st.f && ns.pair < 0){ setBlock(x,y,z,BI.chest,{...st, pair:d}); setBlock(nx,y,nz,BI.chest,{...ns, pair:opp(d)}); return; }
  }
}

// ---------- crafter ----------
const RECIPES = [
  {p:['DDD','DDD','DDD'], key:{D:'dust'}, out:['sig_block',1]},
  {p:['S'], key:{S:'sig_block'}, out:['dust',9]},
  {p:['SS','SS'], key:{S:'stone'}, out:['stone_bricks',4]},
  {p:['SS','SS'], key:{S:'sand'}, out:['sandstone',1]},
  {p:[' D ','DGD',' D '], key:{D:'dust',G:'glowstone'}, out:['lamp',1]},
  {p:['PPP'], key:{P:'planks_oak'}, out:['slab_planks_oak',6]},
  {p:['SSS'], key:{S:'stone'}, out:['slab_stone',6]},
  {p:['P  ','PP ','PPP'], key:{P:'planks_oak'}, out:['stairs_planks_oak',4]},
  {p:['CC','CC'], key:{C:'cobblestone'}, out:['stone',4]},
  {p:['I I','III'], key:{I:'iron_block'}, out:['minecart_item',9]},
  ...WOODS.map(w => ({p:['L'], key:{L:'log_'+w[0]}, out:['planks_'+w[0],4]})),
];
function gridKeys(inv){ return inv.map(s => (s && s !== 'X') ? s.k : null); }
function normGrid(g){ // g: 9 keys -> trimmed rows of strings with key list
  let r0=3,r1=-1,c0=3,c1=-1; for (let i=0;i<9;i++) if (g[i]){ const r=Math.floor(i/3), c=i%3; r0=Math.min(r0,r); r1=Math.max(r1,r); c0=Math.min(c0,c); c1=Math.max(c1,c); }
  if (r1 < 0) return null; const rows = []; for (let r=r0;r<=r1;r++){ const row = []; for (let c=c0;c<=c1;c++) row.push(g[r*3+c]); rows.push(row); } return rows;
}
function matchRecipe(inv){
  const g = normGrid(gridKeys(inv)); if (!g) return null;
  for (const rc of RECIPES){ if (rc.p.length !== g.length || rc.p[0].length !== g[0].length) continue;
    let ok = true; for (let r=0;r<g.length && ok;r++) for (let c=0;c<g[0].length;c++){ const ch = rc.p[r][c]; const want = ch===' ' ? null : rc.key[ch]; if (want !== g[r][c]){ ok = false; break; } }
    if (ok) return rc; }
  return null;
}
function craftNow(x,y,z,st){
  const rc = matchRecipe(st.inv);
  if (!rc){ sfx('click_off',x,y,z); return; }
  for (let i=0;i<9;i++){ const s = st.inv[i]; if (s && s!=='X'){ s.n--; if (s.n<=0) st.inv[i] = null; } }
  const f = DIRS[st.f]; const fx=x+f[0], fy=y+f[1], fz=z+f[2]; let [k,n] = rc.out;
  if (isContainer(getId(fx,fy,fz))) n -= insertInto(fx,fy,fz,k,n), invChanged(fx,fy,fz);
  if (n > 0) dropItem(k, x+0.5+f[0]*0.7, y+0.5+f[1]*0.7-0.125, z+0.5+f[2]*0.7, f[0]*3, f[1]*3+1, f[2]*3, n);
  setBlock(x,y,z,BI.crafter,{...st, lit:true}); scheduleTick(x,y,z,6); invChanged(x,y,z); sfx('craft',x,y,z); vibrate(x+0.5,y+0.5,z+0.5,10);
}

// ---------- lightning rod + thunder ----------
let weather = 'clear', nextStrike = 0, flashT = 0;
function setWeather(w){ weather = w; nextStrike = gameTime + 60; }
function strike(){
  let best = null;
  for (const [i,st] of states){ if (ids[i]!==BI.lightning_rod) continue; const [x,y,z] = unIX(i); if (!best || y > best[1]) best = [x,y,z]; }
  let tx, ty, tz;
  if (best){ [tx,ty,tz] = best; const st = getSt(tx,ty,tz); setBlock(tx,ty,tz,BI.lightning_rod,{...st, on:true}); scheduleTick(tx,ty,tz,8); drain(); }
  else { tx = clamp(Math.floor(P.x + (Math.random()-0.5)*80), 0, W-1); tz = clamp(Math.floor(P.z + (Math.random()-0.5)*80), 0, W-1); ty = H-1; while (ty > 0 && getId(tx,ty,tz)===AIR) ty--; }
  showBolt(tx+0.5, ty+1, tz+0.5); flashT = 0.35; sfx('thunder', tx,ty,tz); vibrate(tx+0.5,ty+1,tz+0.5,14);
}
function tickWeather(){ if (weather !== 'thunder') return; if (gameTime >= nextStrike){ strike(); nextStrike = gameTime + 160 + Math.floor(Math.random()*400); } }

// ---------- special minecarts ----------
function cartKindModel(kind){ return kind==='tnt' ? BI.cart_tnt_model : kind==='hopper' ? BI.cart_hopper_model : BI.cart_model; }
function tickCartExtra(e){
  if (e.dead) return;
  const cx = Math.floor(e.x), cy = Math.floor(e.y + 0.05), cz = Math.floor(e.z);
  let rc = isRail(getId(cx,cy,cz)) ? [cx,cy,cz] : isRail(getId(cx,cy-1,cz)) ? [cx,cy-1,cz] : null;
  const onAct = rc && KIND[getId(...rc)]==='arail' && getSt(...rc).on;
  if (e.kind==='tnt'){
    if (onAct && !e.fuse) e.fuse = 80;
    if (e.fuse){ e.fuse--; if (e.flash) e.flash.visible = Math.floor(e.fuse/4)%2===0; if (e.fuse % 3 === 0) spawnP(e.x, e.y+0.9, e.z, 0, 0.6, 0, [0.4,0.4,0.4], 0.12, 0.8, -0.2);
      if (e.fuse <= 0){ removeEntity(e); explode(e.x, e.y+0.4, e.z, 4 + Math.min(1.5, Math.hypot(e.vx,e.vz)/6)); } }
  }
  if (e.kind==='hopper'){
    e.locked = !!onAct; if (e.locked) return;
    if (e.cd > 0){ e.cd--; return; }
    let did = false; const ay = rc ? rc[1] + 1 : cy + 1;
    if (isContainer(getId(cx,ay,cz)) && getId(cx,ay,cz)!==BI.crafter){
      outer: for (const ain of contInvs(cx,ay,cz)) for (let s=0;s<ain.length;s++){ const it = ain[s]; if (!it || it==='X') continue; if (invInsert(e.inv, it.k, 1)){ takeOne(ain, s); did = true; invChanged(cx,ay,cz); break outer; } }
    }
    for (const it of entities){ if (it.type!=='item' || it.dead || Math.abs(it.x-e.x) > 0.75 || Math.abs(it.z-e.z) > 0.75 || it.y < e.y-0.2 || it.y > e.y+1.5) continue;
      const n = invInsert(e.inv, it.key, it.n||1); if (n){ it.n = (it.n||1) - n; if (it.n <= 0) removeEntity(it); did = true; } }
    if (did){ e.cd = 4; worldDirty = true; if (contOpen && contOpen.e===e) drawCont(); }
  }
}
function hopperPullFromCart(x,y,z,inv){ // a hopper block pulls from a hopper minecart in the cell above
  for (const e of entities){ if (e.type!=='cart' || e.kind!=='hopper' || e.dead) continue;
    if (Math.floor(e.x)!==x || Math.floor(e.z)!==z || Math.abs(e.y - (y+1)) > 0.3) continue;
    for (let s=0;s<e.inv.length;s++){ const it = e.inv[s]; if (!it) continue; if (invInsert(inv, it.k, 1)){ takeOne(e.inv, s); if (contOpen && contOpen.e===e) drawCont(); return true; } }
  }
  return false;
}
function cartInRail(x,y,z){ for (const e of entities){ if (e.type==='cart' && !e.dead && Math.floor(e.x)===x && Math.floor(e.z)===z && Math.abs(Math.floor(e.y+0.05)-y) <= 0) return e; } return null; }
