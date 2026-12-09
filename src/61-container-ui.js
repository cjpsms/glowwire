// ======================================================================
// UI: container windows (chest, hopper, dispenser, dropper) + held item in hand
// ======================================================================
let contOpen = null;
const CONT_COLS = {chest:9, hopper:5, dispenser:3, dropper:3};
function openContainer(x,y,z){ contOpen = [x,y,z]; drawCont(); $('cont').classList.remove('hidden'); document.exitPointerLock(); sfx('door',x,y,z,true); }
function closeCont(relock){
  const at = contOpen; contOpen = null; $('cont').classList.add('hidden'); tooltip.classList.add('hidden');
  if (cursor){ const i = hotbar.indexOf(null); if (i>=0) hotbar[i] = cursor; setCursor(null); }
  drawHotbar(); if (at) sfx('door',at[0],at[1],at[2],false);
  if (relock) lock(); else showMenu('m-main');
}
function cslot(it, attrs){ return `<div class="slot" ${attrs}>${it ? `<img src="${ICONS[it.k]}" alt=""><span class="cnt">${it.n>1?it.n:''}</span>` : ''}</div>`; }
function drawCont(){
  if (!contOpen) return; const [x,y,z] = contOpen; const id = getId(x,y,z); const st = getSt(x,y,z);
  if (!st || !st.inv){ closeCont(false); return; }
  const cols = CONT_COLS[B[id].name] || 9;
  $('conttitle').textContent = B[id].th + (KIND[id]==='hopper' && st.lock ? ' (ถูกล็อกด้วยไฟ)' : '');
  const g = $('contgrid'); g.style.display = 'grid'; g.style.gridTemplateColumns = `repeat(${cols}, calc(18*var(--u)))`; g.style.justifyContent = 'center';
  g.innerHTML = st.inv.map((it,i)=>cslot(it, `data-ci="${i}" data-k="${it?it.k:''}"`)).join('');
  $('contstore').innerHTML = storage.map((k,i)=>slotHTML(k, `data-s="${i}" data-k="${k||''}"`)).join('');
  $('conthot').innerHTML = hotbar.map((k,i)=>slotHTML(k, `data-h="${i}" data-k="${k||''}"`)).join('');
}
$('cont').addEventListener('mousedown', e=>{
  const s = e.target.closest('.slot'); if (!s || !contOpen) return; e.preventDefault();
  const [x,y,z] = contOpen; const st = getSt(x,y,z); if (!st || !st.inv) return; const inv = st.inv;
  const shift = e.shiftKey, right = e.button===2;
  if (s.dataset.ci !== undefined){
    const i = +s.dataset.ci; const it = inv[i];
    if (shift){ if (it){ hotbar[firstEmptyHotbar()] = it.k; inv[i] = null; } }
    else if (right){
      if (cursor){ const max = MAXSTACK(cursor); if (!it){ inv[i] = {k:cursor, n:1}; cursorN--; } else if (it.k===cursor && it.n < max){ it.n++; cursorN--; } if (cursorN <= 0) setCursor(null); else setCursor(cursor, cursorN); }
      else if (it){ const h = Math.ceil(it.n/2); setCursor(it.k, h); it.n -= h; if (!it.n) inv[i] = null; }
    } else {
      if (cursor){ const max = MAXSTACK(cursor);
        if (!it){ inv[i] = {k:cursor, n:Math.min(cursorN, max)}; setCursor(null); }
        else if (it.k===cursor){ const a = Math.min(max - it.n, cursorN); it.n += a; const left = cursorN - a; if (left > 0) setCursor(cursor, left); else setCursor(null); }
        else { const old = {...it}; inv[i] = {k:cursor, n:Math.min(cursorN, max)}; setCursor(old.k, old.n); }
      } else if (it){ setCursor(it.k, it.n); inv[i] = null; }
    }
    invChanged(x,y,z); drawCont(); drawHotbar(); return;
  }
  const arr = s.dataset.h !== undefined ? hotbar : storage; const idx = +(s.dataset.h ?? s.dataset.s);
  if (shift){ if (arr[idx]){ invInsert(inv, arr[idx], MAXSTACK(arr[idx])); invChanged(x,y,z); } drawCont(); return; }
  const prev = arr[idx]; arr[idx] = cursor; setCursor(prev); drawCont(); drawHotbar();
});
$('cont').addEventListener('contextmenu', e=>e.preventDefault());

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
