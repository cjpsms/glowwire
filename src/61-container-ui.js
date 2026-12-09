// ======================================================================
// UI: container windows (chest / double chest, hopper, dispenser, dropper, crafter, hopper minecart)
//     + item frame display + held item in hand
// ======================================================================
let contOpen = null;   // {p:[x,y,z]} or {e:entity}
const CONT_COLS = {chest:9, hopper:5, dispenser:3, dropper:3, crafter:3};
function openContainer(x,y,z){ contOpen = {p:[x,y,z]}; drawCont(); $('cont').classList.remove('hidden'); document.exitPointerLock(); sfx('door',x,y,z,true); }
function openCartContainer(e){ contOpen = {e}; drawCont(); $('cont').classList.remove('hidden'); document.exitPointerLock(); sfx('door'); }
function contInfo(){
  if (!contOpen) return null;
  if (contOpen.e){ const e = contOpen.e; if (e.dead) return null; return {invs:[e.inv], cols:5, title:'รถรางฮอปเปอร์' + (e.locked ? ' (ถูกล็อก)' : ''), changed(){ worldDirty = true; }}; }
  const [x,y,z] = contOpen.p; const id = getId(x,y,z); const st = getSt(x,y,z); if (!st || !st.inv) return null;
  const invs = contInvs(x,y,z);
  return {invs, cols: CONT_COLS[B[id].name] || 9, crafter: id===BI.crafter, st,
    title: (invs.length > 1 ? 'หีบใหญ่' : B[id].th) + (KIND[id]==='hopper' && st.lock ? ' (ถูกล็อกด้วยไฟ)' : ''), changed(){ invChanged(x,y,z); }};
}
function closeCont(relock){
  const at = contOpen; contOpen = null; $('cont').classList.add('hidden'); tooltip.classList.add('hidden');
  if (cursor){ const i = hotbar.indexOf(null); if (i>=0) hotbar[i] = cursor; setCursor(null); }
  drawHotbar(); if (at && at.p) sfx('door',at.p[0],at.p[1],at.p[2],false);
  if (relock) lock(); else showMenu('m-main');
}
function cslot(it, attrs){
  if (it === 'X') return `<div class="slot" ${attrs} data-tip="ช่องปิด|คลิกเพื่อเปิดช่อง" style="background:#5a5650"><svg width="60%" height="60%" viewBox="0 0 8 8" aria-hidden="true"><path d="M1 1l6 6M7 1L1 7" stroke="#2a2723" stroke-width="1.4"/></svg></div>`;
  return `<div class="slot" ${attrs}>${it ? `<img src="${ICONS[it.k]}" alt=""><span class="cnt">${it.n>1?it.n:''}</span>` : ''}</div>`;
}
function drawCont(){
  const info = contInfo(); if (!info){ if (contOpen) closeCont(false); return; }
  $('conttitle').textContent = info.title;
  const g = $('contgrid'); g.style.display = 'grid'; g.style.gridTemplateColumns = `repeat(${info.cols}, calc(18*var(--u)))`; g.style.justifyContent = 'center';
  const flat = [].concat(...info.invs);
  let html = flat.map((it,i)=>cslot(it, `data-ci="${i}" data-k="${it && it!=='X' ? it.k : ''}"`)).join('');
  g.innerHTML = html;
  let extra = '';
  if (info.crafter){ const rc = matchRecipe(info.st.inv); extra = rc ? `ผลลัพธ์เมื่อได้ไฟ: ${itemName(rc.out[0])} x${rc.out[1]}` : 'ยังไม่ตรงสูตร · คลิกช่องว่างเพื่อปิดช่อง'; }
  $('conttitle').textContent = info.title + (extra ? ' · ' + extra : '');
  $('contstore').innerHTML = storage.map((k,i)=>slotHTML(k, `data-s="${i}" data-k="${k||''}"`)).join('');
  $('conthot').innerHTML = hotbar.map((k,i)=>slotHTML(k, `data-h="${i}" data-k="${k||''}"`)).join('');
}
$('cont').addEventListener('mousedown', e=>{
  const s = e.target.closest('.slot'); const info = contInfo(); if (!s || !info) return; e.preventDefault();
  const shift = e.shiftKey, right = e.button===2;
  if (s.dataset.ci !== undefined){
    let ci = +s.dataset.ci; let part = 0; while (ci >= info.invs[part].length){ ci -= info.invs[part].length; part++; }
    const inv = info.invs[part]; const it = inv[ci];
    if (it === 'X'){ inv[ci] = null; }
    else if (info.crafter && !it && !cursor){ inv[ci] = 'X'; }
    else if (shift){ if (it){ hotbar[firstEmptyHotbar()] = it.k; inv[ci] = null; } }
    else if (right){
      if (cursor){ const max = MAXSTACK(cursor); if (!it){ inv[ci] = {k:cursor, n:1}; cursorN--; } else if (it.k===cursor && it.n < max){ it.n++; cursorN--; } if (cursorN <= 0) setCursor(null); else setCursor(cursor, cursorN); }
      else if (it){ const h = Math.ceil(it.n/2); setCursor(it.k, h); it.n -= h; if (!it.n) inv[ci] = null; }
    } else {
      if (cursor){ const max = MAXSTACK(cursor);
        if (!it){ inv[ci] = {k:cursor, n:Math.min(cursorN, max)}; setCursor(null); }
        else if (it.k===cursor){ const a = Math.min(max - it.n, cursorN); it.n += a; const left = cursorN - a; if (left > 0) setCursor(cursor, left); else setCursor(null); }
        else { const old = {...it}; inv[ci] = {k:cursor, n:Math.min(cursorN, max)}; setCursor(old.k, old.n); }
      } else if (it){ setCursor(it.k, it.n); inv[ci] = null; }
    }
    info.changed(); drawCont(); drawHotbar(); return;
  }
  const arr = s.dataset.h !== undefined ? hotbar : storage; const idx = +(s.dataset.h ?? s.dataset.s);
  if (shift){ if (arr[idx]){ let left = MAXSTACK(arr[idx]); for (const inv of info.invs){ if (info.crafter) break; left -= invInsert(inv, arr[idx], left); if (!left) break; } if (info.crafter){ const inv = info.invs[0]; const j = inv.indexOf(null); if (j>=0) inv[j] = {k:arr[idx], n:MAXSTACK(arr[idx])}; } info.changed(); } drawCont(); return; }
  const prev = arr[idx]; arr[idx] = cursor; setCursor(prev); drawCont(); drawHotbar();
});
$('cont').addEventListener('contextmenu', e=>e.preventDefault());

// ---------- item frames: the held item shows as a picture ----------
const frameMeshes = new Map();
function removeFrameMesh(i){ const m = frameMeshes.get(i); if (m){ scene.remove(m); m.material.map && m.material.map.dispose(); frameMeshes.delete(i); } }
function updateFrameMesh(i){
  removeFrameMesh(i); if (ids[i]!==BI.item_frame) return; const st = states.get(i); if (!st || !st.item || !ICONS[st.item]) return;
  const tex = new THREE.TextureLoader().load(ICONS[st.item]); tex.magFilter = THREE.NearestFilter;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(0.5,0.5), new THREE.MeshBasicMaterial({map:tex, transparent:true, alphaTest:0.3}));
  const [x,y,z] = unIX(i); const a = DIRS[st.a];
  m.position.set(x+0.5 + a[0]*(0.5-1.6/16), y+0.5, z+0.5 + a[2]*(0.5-1.6/16));
  m.rotation.order = 'YXZ'; m.rotation.y = Math.atan2(-a[0], -a[2]); m.rotation.z = -st.rot*Math.PI/4;
  scene.add(m); frameMeshes.set(i, m);
}

// ---------- held item ----------
const handScene = new THREE.Scene();
const handCam = new THREE.PerspectiveCamera(70, innerWidth/innerHeight, 0.01, 10);
const handGroup = new THREE.Group(); handScene.add(handGroup);
const armMat = new THREE.MeshBasicMaterial({color:0xe0b48a});
const arm = new THREE.Mesh(new THREE.BoxGeometry(0.16,0.62,0.16), armMat); arm.position.set(0.5,-0.55,-0.55); arm.rotation.set(-1.0,0.15,0.25); handGroup.add(arm);
let handItem = null, handKey = undefined, handSwing = 0;
const spriteMat = new THREE.MeshBasicMaterial({transparent:true, alphaTest:0.5, side:THREE.DoubleSide});
function setHandItem(key){
  if (key === handKey) return; handKey = key;
  if (handItem){ handGroup.remove(handItem); if (handItem.geometry) handItem.geometry.dispose(); handItem = null; }
  if (!key) { arm.visible = true; return; }
  const it = ITEM_BY[key];
  if (it.sprite){
    const tex = new THREE.CanvasTexture(SPR[it.sprite]); tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.NearestFilter;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.3,0.3), spriteMat.clone()); m.material.map = tex;
    m.position.set(0.48,-0.36,-0.8); m.rotation.set(0.05,-0.45,0.1); handItem = m;
  } else {
    let st = defaultState(it.block); if (st && 'f' in st && B[it.block].piston) st.f = UP;
    const g = singleBlockGeometry(it.block, st, [1,0]); g.translate(-0.5,-0.5,-0.5);
    const m = new THREE.Mesh(g, matEntity); m.scale.setScalar(0.26); m.position.set(0.48,-0.4,-0.78); m.rotation.set(0.15,0.75,0); handItem = m;
  }
  handGroup.add(handItem); arm.visible = !it.sprite;
}
function renderHand(dt, moving){
  setHandItem(hotbar[sel] || null);
  handSwing = Math.max(0, handSwing - dt*5);
  const sw = Math.sin(handSwing*Math.PI);
  const bob = moving ? Math.sin(P.walkDist*6)*0.02 : 0;
  handGroup.position.set(-sw*0.15, bob - sw*0.12, -sw*0.1); handGroup.rotation.set(-sw*0.6, sw*0.3, 0);
  const L = lightAt(Math.floor(P.x), Math.floor(P.y+1.2), Math.floor(P.z));
  const b = Math.max(L[0]/15*UNI.uDay.value, L[1]/15, 0.08);
  armMat.color.setRGB(0.88*b, 0.70*b, 0.54*b); if (handItem && handItem.material !== matEntity) handItem.material.color.setRGB(b,b,b);
  renderer.autoClear = false; renderer.clearDepth(); renderer.render(handScene, handCam); renderer.autoClear = true;
}
addEventListener('resize', ()=>{ handCam.aspect = innerWidth/innerHeight; handCam.updateProjectionMatrix(); });

// ---------- lightning bolt + rain ----------
const bolts = [];
function showBolt(x,y,z){
  const pts = []; let cx = x, cz = z; for (let yy = H+40; yy > y; yy -= 4){ pts.push(cx, yy, cz); cx += (Math.random()-0.5)*2.2; cz += (Math.random()-0.5)*2.2; } pts.push(x, y, z);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts,3));
  const m = new THREE.Line(g, new THREE.LineBasicMaterial({color:0xeef4ff})); m.userData.t = 0.35; scene.add(m); bolts.push(m);
  for (let k=0;k<20;k++) spawnP(x, y+0.2, z, (Math.random()-0.5)*5, Math.random()*5, (Math.random()-0.5)*5, [0.8,0.9,1], 0.12, 0.5, 8, 1.2);
}
function updateWeatherFx(dt){
  for (let k=bolts.length-1;k>=0;k--){ const b = bolts[k]; b.userData.t -= dt; b.visible = Math.random() > 0.25; if (b.userData.t <= 0){ scene.remove(b); b.geometry.dispose(); bolts.splice(k,1); } }
  if (weather === 'thunder'){ const n = Math.floor(dt*900); for (let k=0;k<n;k++){ const rx = P.x + (Math.random()-0.5)*40, rz = P.z + (Math.random()-0.5)*40; spawnP(rx, P.y + 14 + Math.random()*6, rz, 0, -22, 0, [0.55,0.62,0.78], 0.05, 0.9, 0); } }
  flashT = Math.max(0, flashT - dt);
}
