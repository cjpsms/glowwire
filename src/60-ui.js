// ======================================================================
// UI: settings, hotbar, creative inventory, menu, debug screen, commands
// ======================================================================
const SETTINGS_KEY = 'glowwire.settings.v2';
const settings = Object.assign({fov:70, sens:100, gui:3, rd:8, vol:70, gam:50, cycle:true, tntBreak:true, bloom:true, nums:false},
  (()=>{ try { return JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}'); } catch(e){ return {}; } })());
let timeOfDay = 1000, dayCycle = settings.cycle;
function saveSettings(){ try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch(e){} }
document.documentElement.style.setProperty("--stone", `linear-gradient(rgba(28,26,23,.5),rgba(28,26,23,.5)), url(${TILES.stone.c.toDataURL()})`);
function applySettings(){
  camera.fov = settings.fov; camera.updateProjectionMatrix();
  document.documentElement.style.setProperty('--u', settings.gui + 'px');
  const far = settings.rd * 16; UNI.uFogRange.value.set(far*0.72, far); camera.far = far + 260; camera.updateProjectionMatrix();
  if (master) master.gain.value = settings.vol/100;
  UNI.uGamma.value = 0.25 + settings.gam/100*0.6;
  dayCycle = settings.cycle;
  $('v-fov').textContent = settings.fov; $('v-sens').textContent = settings.sens + '%'; $('v-gui').textContent = settings.gui; $('v-rd').textContent = settings.rd;
  $('v-vol').textContent = settings.vol + '%'; $('v-gam').textContent = settings.gam + '%';
  $('t-cycle').textContent = 'กลางวัน-กลางคืน: ' + (settings.cycle ? 'หมุน' : 'หยุด');
  $('t-tnt').textContent = 'TNT ทำลายบล็อก: ' + (settings.tntBreak ? 'เปิด' : 'ปิด');
  $('t-bloom').textContent = 'แสงฟุ้ง: ' + (settings.bloom ? 'เปิด' : 'ปิด');
  $('t-nums').textContent = 'ตัวเลขระดับไฟ: ' + (settings.nums ? 'เปิด' : 'ปิด');
  saveSettings();
}
for (const [k,id] of [['fov','s-fov'],['sens','s-sens'],['gui','s-gui'],['rd','s-rd'],['vol','s-vol'],['gam','s-gam']]){
  const el = $(id); el.value = settings[k]; el.addEventListener('input', ()=>{ settings[k] = +el.value; applySettings(); });
}
$('t-cycle').onclick = ()=>{ settings.cycle = !settings.cycle; applySettings(); };
$('t-tnt').onclick = ()=>{ settings.tntBreak = !settings.tntBreak; applySettings(); };
$('t-bloom').onclick = ()=>{ settings.bloom = !settings.bloom; applySettings(); };
$('t-nums').onclick = ()=>{ settings.nums = !settings.nums; applySettings(); };

// ---------- messages ----------
function msg(text){ const d = document.createElement('div'); d.textContent = text; $('msgs').appendChild(d); setTimeout(()=>{ d.style.opacity = 0; setTimeout(()=>d.remove(), 700); }, 7000); while ($('msgs').children.length > 8) $('msgs').firstChild.remove(); }

// ---------- inventory data ----------
const ITEM_BY = {}; for (const it of ITEMS) ITEM_BY[it.key] = it;
const hotbar = ['dust','torch','repeater','comparator','lever','lamp','sticky_piston','observer','stone'];
const storage = Array(27).fill(null);
let sel = 0, cursor = null;
function itemName(k){ const it = ITEM_BY[k]; return it ? it.th : k; }

// ---------- hotbar ----------
const hotbarEl = $('hotbar');
function drawHotbar(){
  hotbarEl.innerHTML = hotbar.map((k,i)=>`<div class="hs${i===sel?' sel':''}">${k ? `<img src="${ICONS[k]}" alt="${itemName(k)}">` : ''}</div>`).join('');
}
let nameTimer = 0;
function selectSlot(i, show=true){
  sel = (i+9)%9; drawHotbar();
  const k = hotbar[sel]; const el = $('itemname');
  if (show && k){ el.textContent = itemName(k); el.style.transition = 'none'; el.style.opacity = 1; clearTimeout(nameTimer); nameTimer = setTimeout(()=>{ el.style.transition = 'opacity .5s'; el.style.opacity = 0; }, 2000); }
}

// ---------- creative inventory ----------
const TABS = [
  {id:'redstone', th:'วงจรสัญญาณ', icon:'dust'},
  {id:'build', th:'บล็อกก่อสร้าง', icon:'bricks'},
  {id:'color', th:'สีและของตกแต่ง', icon:'wool_red'},
  {id:'transport', th:'การขนส่ง', icon:'slime'},
  {id:'search', th:'ค้นหา', icon:'glass'},
  {id:'inventory', th:'ช่องเก็บของผู้เล่น', icon:'planks_oak'},
];
let tab = 'redstone', scrollRow = 0, searchText = '';
const tabsEl = $('tabs'), tabBody = $('tabbody'), tooltip = $('tooltip'), cursorEl = $('cursor');
function tabItems(){
  if (tab==='search'){ const q = searchText.trim().toLowerCase(); return ITEMS.filter(it => !q || it.th.toLowerCase().includes(q) || it.en.toLowerCase().includes(q) || it.key.includes(q)).map(i=>i.key); }
  if (tab==='transport') return [...ITEMS.filter(it => it.tab==='transport').map(i=>i.key), 'slime','honey','piston','sticky_piston','observer'];
  return ITEMS.filter(it => it.tab === tab).map(i=>i.key);
}
function slotHTML(k, attrs){ return `<div class="slot" ${attrs} tabindex="-1">${k ? `<img src="${ICONS[k]}" alt="">` : ''}</div>`; }
function drawTabs(){
  tabsEl.innerHTML = TABS.map(t=>`<button class="tab${t.id===tab?' on':''}" role="tab" aria-selected="${t.id===tab}" data-tab="${t.id}" title="${t.th}"><img src="${ICONS[t.icon]}" alt="${t.th}"></button>`).join('');
}
function drawInv(){
  drawTabs();
  const T = TABS.find(t=>t.id===tab); $('tabname').textContent = T.th;
  $('search').classList.toggle('hidden', tab!=='search');
  let html = '';
  if (tab==='inventory'){
    html += `<div id="pinvtop"><div><p class="lbl">ช่องเก็บของ</p><div class="grid9">${storage.map((k,i)=>slotHTML(k,`data-s="${i}" data-k="${k||''}"`)).join('')}</div></div></div>`;
    html += `<div id="invbottom"><div><p class="lbl">แถบของ</p><div class="grid9">${hotbar.map((k,i)=>slotHTML(k,`data-h="${i}" data-k="${k||''}"`)).join('')}</div></div>${trashHTML()}</div>`;
  } else {
    const items = tabItems(); const rows = Math.max(5, Math.ceil(items.length/9)); const maxScroll = rows - 5; scrollRow = clamp(scrollRow, 0, maxScroll);
    const vis = []; for (let i=0;i<45;i++){ const k = items[scrollRow*9 + i]; vis.push(slotHTML(k || null, k ? `data-c="${k}" data-k="${k}"` : '')); }
    const thumbTop = maxScroll > 0 ? scrollRow / maxScroll : 0;
    html += `<div id="gridrow"><div id="cgrid" class="grid9">${vis.join('')}</div><div id="scroll" aria-label="เลื่อนรายการ"><div id="thumb" class="${maxScroll>0?'':'off'}" style="top:calc(${thumbTop} * (${18*5}*var(--u) - 15*var(--u)))"></div></div></div>`;
    if (!items.length) html += `<p id="emptynote">ไม่พบไอเทม</p>`;
    html += `<div id="invbottom"><div class="grid9">${hotbar.map((k,i)=>slotHTML(k,`data-h="${i}" data-k="${k||''}"`)).join('')}</div>${trashHTML()}</div>`;
    tabBody.dataset.max = maxScroll;
  }
  tabBody.innerHTML = html;
}
function trashHTML(){ return `<div><p class="lbl">ทิ้ง</p><div class="slot" data-trash="1" data-tip="ทิ้งไอเทม|Shift+คลิก = ล้างทุกช่อง" title="ทิ้ง"><svg width="70%" height="70%" viewBox="0 0 16 16" style="image-rendering:pixelated" aria-hidden="true"><path fill="#3b3732" d="M3 4h10v1H3zM6 2h4v2H6zM4 5h8v9H4z"/><path fill="#8c877d" d="M6 7h1v5H6zM9 7h1v5H9z"/></svg></div></div>`; }
let cursorN = 0;
function setCursor(k, n){ cursor = k; cursorN = k ? (n ?? MAXSTACK(k)) : 0; const cc = $('cursorcnt'); if (k){ cursorEl.src = ICONS[k]; cursorEl.classList.remove('hidden'); cc.textContent = cursorN > 1 && contOpen ? cursorN : ''; cc.classList.toggle('hidden', !(cursorN > 1 && contOpen)); } else { cursorEl.classList.add('hidden'); cc.classList.add('hidden'); } }
function firstEmptyHotbar(){ const i = hotbar.indexOf(null); return i >= 0 ? i : sel; }
tabsEl.addEventListener('click', e=>{ const b = e.target.closest('.tab'); if (!b) return; tab = b.dataset.tab; scrollRow = 0; drawInv(); if (tab==='search') setTimeout(()=>$('search').focus(), 0); sfx('click_on'); });
$('search').addEventListener('input', e=>{ searchText = e.target.value; scrollRow = 0; drawInv(); $('search').focus(); });
tabBody.addEventListener('mousedown', e=>{
  const s = e.target.closest('.slot'); if (!s) { const sc = e.target.closest('#scroll'); if (sc){ const r = sc.getBoundingClientRect(); const max = +tabBody.dataset.max || 0; scrollRow = Math.round((e.clientY - r.top) / r.height * max); drawInv(); dragScroll = true; } return; }
  e.preventDefault(); const shift = e.shiftKey;
  if (s.dataset.trash){ if (shift){ hotbar.fill(null); storage.fill(null); } setCursor(null); drawInv(); drawHotbar(); return; }
  if (s.dataset.c){ const k = s.dataset.c;
    if (shift){ hotbar[firstEmptyHotbar()] = k; drawHotbar(); drawInv(); return; }
    if (cursor) setCursor(null); else setCursor(k);
    return; }
  const arr = s.dataset.h !== undefined ? hotbar : storage; const idx = +(s.dataset.h ?? s.dataset.s);
  if (shift && arr[idx]){ const other = arr===hotbar ? storage : hotbar; const j = other.indexOf(null); if (j>=0){ other[j] = arr[idx]; arr[idx] = null; } drawInv(); drawHotbar(); return; }
  const prev = arr[idx]; arr[idx] = cursor; setCursor(prev); drawInv(); drawHotbar();
});
let dragScroll = false;
addEventListener('mouseup', ()=>{ dragScroll = false; });
tabBody.addEventListener('wheel', e=>{ e.preventDefault(); scrollRow += e.deltaY > 0 ? 1 : -1; drawInv(); }, {passive:false});
addEventListener('mousemove', e=>{
  if (!cursorEl.classList.contains('hidden')){ cursorEl.style.left = e.clientX + 'px'; cursorEl.style.top = e.clientY + 'px'; const cc = $('cursorcnt'); cc.style.left = (e.clientX + 2) + 'px'; cc.style.top = (e.clientY) + 'px'; }
  if (dragScroll){ const sc = $('scroll'); if (sc){ const r = sc.getBoundingClientRect(); const max = +tabBody.dataset.max || 0; const nr = clamp(Math.round((e.clientY - r.top) / r.height * max), 0, max); if (nr !== scrollRow){ scrollRow = nr; drawInv(); } } }
  const s = !locked && e.target.closest && e.target.closest('.slot');
  if (s && (s.dataset.k || s.dataset.tip)){
    const it = ITEM_BY[s.dataset.k]; const [a, b] = it ? [it.th, it.en] : s.dataset.tip.split('|');
    tooltip.innerHTML = `${a}<small>${b}</small>`; tooltip.classList.remove('hidden');
    const w = tooltip.offsetWidth; tooltip.style.left = Math.min(e.clientX + 14, innerWidth - w - 4) + 'px'; tooltip.style.top = (e.clientY - 26) + 'px';
  } else tooltip.classList.add('hidden');
});
function openInv(){ invOpen = true; drawInv(); $('inv').classList.remove('hidden'); document.exitPointerLock(); }
function closeInv(relock){
  invOpen = false; $('inv').classList.add('hidden'); tooltip.classList.add('hidden');
  if (cursor){ const i = hotbar.indexOf(null); if (i>=0) hotbar[i] = cursor; else { const j = storage.indexOf(null); if (j>=0) storage[j] = cursor; } setCursor(null); }
  drawHotbar(); if (relock) lock(); else showMenu('m-main');
}

// ---------- menu ----------
let locked = false, invOpen = false, chatOpen = false, signOpen = false, hudHidden = false, showF3 = false, camMode = 0;
function lock(){ try { const r = canvas.requestPointerLock(); if (r && r.catch) r.catch(()=>{}); } catch(e){} }
function showMenu(page){ $('menu').classList.remove('hidden'); for (const el of $('menu').querySelectorAll(':scope > .col')) el.classList.toggle('hidden', el.id !== page); }
$('menu').addEventListener('click', e=>{
  const b = e.target.closest('button'); if (!b) return; audio(); sfx('click_on');
  if (b.dataset.page) showMenu(b.dataset.page);
  const a = b.dataset.act;
  if (a==='resume') lock();
  if (a==='save'){ saveWorld(true); }
  if (a==='load'){ if (loadWorld()) { msg('โหลดโลกที่บันทึกไว้แล้ว'); lock(); } else msg('ยังไม่มีโลกที่บันทึกไว้'); }
  if (a==='wipe'){ if (confirm('ล้างโลกให้เหลือแต่พื้น? ของที่สร้างไว้จะหายหมด')){ newWorld(); saveWorld(); lock(); } }
  if (a==='export') exportWorld();
  if (a==='import') $('importfile').click();
});
$('importfile').addEventListener('change', async e=>{ const f = e.target.files[0]; if (!f) return; try { const j = JSON.parse(await f.text()); applySave(j); msg('นำเข้าโลกแล้ว'); } catch(err){ msg('ไฟล์นี้ไม่ใช่โลกของ Glowwire'); } e.target.value = ''; });
document.addEventListener('pointerlockchange', ()=>{
  locked = document.pointerLockElement === canvas;
  if (locked){ $('menu').classList.add('hidden'); $('inv').classList.add('hidden'); invOpen = false; $('btn-resume').textContent = 'กลับเข้าเกม'; }
  else { keys.clear(); input = {fw:0, st:0, jump:false}; mouseL = mouseR = false; if (!invOpen && !chatOpen && !signOpen && !contOpen) showMenu('m-main'); }
  updateHudVis();
});
function updateHudVis(){ const on = !hudHidden; $('hud').style.display = on ? '' : 'none'; $('cross').style.display = locked && on && camMode===0 ? '' : 'none'; $('f3l').classList.toggle('hidden', !showF3); $('f3r').classList.toggle('hidden', !showF3); }

// ---------- debug screen ----------
let fps = 0, tps = 0;
const FACING_NAME = {[Nn]:'north (-Z)', [S]:'south (+Z)', [E]:'east (+X)', [Wd]:'west (-X)'};
function stateText(id, st){
  if (!st) return '';
  const out = []; const k = KIND[id];
  if (k==='dust') out.push(`power=${st.p}`, `shape=${st.dot?'dot':'auto'}`);
  for (const [key,val] of Object.entries(st)){
    if (['p','dot','text','busy','last','blk','inv','cd','pulse'].includes(key)) continue;
    if (key==='f' || key==='a' || key==='wall') { if (val>=0) out.push(`${key==='f'?'facing':key==='a'?'attached':'wall'}=${DNAME[val]}`); continue; }
    out.push(`${key==='d'?'delay':key}=${val}`);
  }
  if (k==='plate' || k==='daylight') out.push(`power=${st.p}`);
  if (st.blk) out.push(`moving=${B[st.blk.id].name}`);
  return out.join('\n');
}
function drawF3(hit){
  const f = ((P.yaw % (Math.PI*2)) + Math.PI*2) % (Math.PI*2); const hd = horizFacing();
  const L = lightAt(Math.floor(P.x), Math.floor(P.y), Math.floor(P.z));
  const day = Math.floor(timeOfDay);
  $('f3l').innerHTML = [`Glowwire (ชุดทดลอง)`, `${fps} fps · ${tps} tps${tickFrozen?' (หยุด)':''} · ความเร็ว ${tickRate}x`, `XYZ: ${P.x.toFixed(3)} / ${P.y.toFixed(3)} / ${P.z.toFixed(3)}`,
    `Block: ${Math.floor(P.x)} ${Math.floor(P.y)} ${Math.floor(P.z)}`, `Facing: ${FACING_NAME[hd]} (${(f*180/Math.PI).toFixed(1)}°)`,
    `Light: sky ${L[0]}, block ${L[1]}`, `Game time: ${gameTime} · Day time: ${day}`, `Entities: ${entities.length+1} · Sections dirty: ${secDirty.size}`, `Scheduled ticks: ${heap.length}`]
    .map(s=>`<span>${s}</span>`).join('\n');
  if (hit){ const st = getSt(hit.x,hit.y,hit.z); const id = getId(hit.x,hit.y,hit.z);
    const extra = isCond[id] ? `\nconducts, holds power=${blockPower(hit.x,hit.y,hit.z,false)}` : '';
    $('f3r').innerHTML = [`Targeted Block: ${hit.x}, ${hit.y}, ${hit.z}`, `glowwire:${B[id].name}`, ...(stateText(id, st)+extra).split('\n').filter(Boolean), `received=${received(hit.x,hit.y,hit.z)}`].map(s=>`<span>${s}</span>`).join('\n'); }
  else $('f3r').innerHTML = '';
}

// ---------- commands ----------
let tickFrozen = false, tickRate = 1, stepQueue = 0;
function parseCoord(s, base){ if (s===undefined) return NaN; if (s.startsWith('~')) return base + (s.length>1 ? +s.slice(1) : 0); return +s; }
function runCommand(line){
  const a = line.trim().replace(/^\//,'').split(/\s+/); const c = a[0];
  try {
    if (c==='time'){
      if (a[1]==='set'){ const m = {day:1000, noon:6000, sunset:12000, night:13000, midnight:18000, sunrise:23000}; const v = m[a[2]] ?? +a[2]; if (isNaN(v)) throw 'เวลาไม่ถูกต้อง'; timeOfDay = ((v%24000)+24000)%24000; msg('ตั้งเวลาเป็น ' + timeOfDay); }
      else msg('เวลาในเกมตอนนี้ ' + Math.floor(timeOfDay));
    } else if (c==='tick'){
      if (a[1]==='freeze'){ tickFrozen = true; msg('หยุดเวลาวงจรแล้ว (P หรือ /tick unfreeze)'); }
      else if (a[1]==='unfreeze'){ tickFrozen = false; msg('เวลาวงจรเดินต่อ'); }
      else if (a[1]==='step'){ const n = +(a[2]||1); stepQueue += n; msg(`เดินหน้า ${n} tick`); }
      else if (a[1]==='rate'){ const r = clamp(+a[2], 0.25, 4); if (isNaN(r)) throw 'ใส่ตัวเลข 0.25 ถึง 4'; tickRate = r; msg(`ความเร็ว ${r}x (${r*20} tps)`); }
      else msg(`tick: ${tickFrozen?'หยุด':'เดิน'} · ${tickRate}x · game time ${gameTime}`);
    } else if (c==='tp'){
      const x = parseCoord(a[1],P.x), y = parseCoord(a[2],P.y), z = parseCoord(a[3],P.z); if ([x,y,z].some(isNaN)) throw 'ใช้ /tp x y z';
      P.x = P.px = clamp(x,0.3,W-0.3); P.y = P.py = y; P.z = P.pz = clamp(z,0.3,W-0.3); P.vx = P.vy = P.vz = 0; msg(`ย้ายไป ${x.toFixed(1)} ${y.toFixed(1)} ${z.toFixed(1)}`);
    } else if (c==='fill'){
      const v = a.slice(1,7).map((s,i)=>Math.floor(parseCoord(s, [P.x,P.y,P.z][i%3]))); const name = a[7]; const id = BI[name];
      if (v.some(isNaN) || id===undefined) throw 'ใช้ /fill x1 y1 z1 x2 y2 z2 ชื่อบล็อก (เช่น stone, air, wool_red)';
      const [x0,x1] = [Math.min(v[0],v[3]), Math.max(v[0],v[3])], [y0,y1] = [Math.min(v[1],v[4]), Math.max(v[1],v[4])], [z0,z1] = [Math.min(v[2],v[5]), Math.max(v[2],v[5])];
      const n = (x1-x0+1)*(y1-y0+1)*(z1-z0+1); if (n > 32768) throw `ช่วงใหญ่เกิน (${n} บล็อก สูงสุด 32768)`;
      const rec = [];
      for (let y=y0;y<=y1;y++) for (let z=z0;z<=z1;z++) for (let x=x0;x<=x1;x++){ if (!inB(x,y,z)) continue; rec.push([IX(x,y,z), ids[IX(x,y,z)], getSt(x,y,z)]); setBlock(x,y,z,id,defaultState(id)); }
      drain(); pushUndo(rec); msg(`เติม ${rec.length} บล็อก`);
    } else if (c==='clear'){ hotbar.fill(null); storage.fill(null); drawHotbar(); msg('ล้างของในกระเป๋าแล้ว'); }
    else if (c==='give'){ const k = a[1]; if (!ITEM_BY[k]) throw 'ไม่รู้จักไอเทม ' + k; hotbar[firstEmptyHotbar()] = k; drawHotbar(); msg('ได้รับ ' + itemName(k)); }
    else if (c==='weather'){ const w = a[1]; if (!['clear','thunder'].includes(w)) throw 'ใช้ /weather clear หรือ /weather thunder'; setWeather(w); msg(w==='thunder' ? 'พายุฟ้าคะนองเริ่มแล้ว (สายล่อฟ้าจะโดนฟ้าผ่า)' : 'ฟ้าเปิดแล้ว'); }
    else if (c==='help' || c==='') msg('/time set day|night|เลข · /tick freeze|unfreeze|step n|rate x · /fill x y z x y z บล็อก · /tp x y z · /give ไอเทม · /clear · /weather clear|thunder');
    else throw 'ไม่รู้จักคำสั่ง /' + c;
  } catch (err){ msg(String(err)); }
}
const chatbar = $('chatbar');
function openChat(prefix){ chatOpen = true; chatbar.value = prefix; chatbar.classList.remove('hidden'); document.exitPointerLock(); setTimeout(()=>{ chatbar.focus(); chatbar.setSelectionRange(prefix.length, prefix.length); }, 0); }
chatbar.addEventListener('keydown', e=>{
  e.stopPropagation();
  if (e.key==='Enter'){ const v = chatbar.value; chatOpen = false; chatbar.classList.add('hidden'); if (v.trim()) { if (v.trim().startsWith('/')) runCommand(v); else msg('<คุณ> ' + v); } lock(); }
  if (e.key==='Escape'){ chatOpen = false; chatbar.classList.add('hidden'); showMenu('m-main'); }
});

// ---------- signs ----------
const signMeshes = new Map();
let signEditIdx = -1;
function openSign(i){ signOpen = true; signEditIdx = i; const st = states.get(i); const inp = $('signdlg').querySelectorAll('input'); inp.forEach((el,k)=>el.value = st.text[k] || ''); $('signdlg').classList.remove('hidden'); document.exitPointerLock(); setTimeout(()=>inp[0].focus(), 0); }
function closeSign(){ const st = states.get(signEditIdx); if (st){ st.text = [...$('signdlg').querySelectorAll('input')].map(el=>el.value); updateSignMesh(signEditIdx); worldDirty = true; } signOpen = false; $('signdlg').classList.add('hidden'); lock(); }
$('signok').onclick = closeSign;
$('signdlg').addEventListener('keydown', e=>{ e.stopPropagation(); if (e.key==='Enter') closeSign(); });
function removeSignMesh(i){ const m = signMeshes.get(i); if (m){ scene.remove(m); m.material.map.dispose(); signMeshes.delete(i); } }
function updateSignMesh(i){
  removeSignMesh(i); if (!B[ids[i]] || !B[ids[i]].sign) return; const st = states.get(i); if (!st || !st.text.some(t=>t)) return;
  const c = document.createElement('canvas'); c.width = 256; c.height = 128; const g = c.getContext('2d');
  g.fillStyle = '#1d140b'; g.font = '600 26px Sarabun, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  st.text.forEach((t,k)=>g.fillText(t, 128, 18 + k*31));
  const tex = new THREE.CanvasTexture(c); tex.anisotropy = 4;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(0.98, 0.49), new THREE.MeshBasicMaterial({map:tex, transparent:true}));
  const [x,y,z] = unIX(i);
  if (st.wall >= 0){ const d = DIRS[st.wall]; m.position.set(x+0.5 - d[0]*0.36, y+0.5, z+0.5 - d[2]*0.36); m.rotation.y = YROT[opp(st.wall)] + Math.PI; }
  else { m.rotation.y = -st.r*Math.PI/8 + Math.PI; m.position.set(x+0.5, y+13/16, z+0.5); const off = new THREE.Vector3(0,0,-1.01/16).applyAxisAngle(new THREE.Vector3(0,1,0), m.rotation.y); m.position.add(off); }
  scene.add(m); signMeshes.set(i, m);
}

// ---------- power number overlay ----------
const _pv = new THREE.Vector3();
function drawPowerNumbers(){
  ov.clearRect(0,0,ovCanvas.width,ovCanvas.height);
  if (!settings.nums || hudHidden) return;
  const cx = Math.floor(P.x), cy = Math.floor(P.y), cz = Math.floor(P.z); const R = 12;
  ov.font = `bold ${Math.max(11, settings.gui*5)}px "Pixelify Sans", sans-serif`; ov.textAlign = 'center'; ov.textBaseline = 'middle';
  for (let y=Math.max(0,cy-6); y<=Math.min(H-1,cy+8); y++) for (let z=Math.max(0,cz-R); z<=Math.min(W-1,cz+R); z++) for (let x=Math.max(0,cx-R); x<=Math.min(W-1,cx+R); x++){
    const i = IX(x,y,z); const id = ids[i]; if (id===AIR) continue; const k = KIND[id]; let v = -1, yo = 0.2;
    if (k==='dust') v = states.get(i).p; else if (k==='comparator') v = states.get(i).out; else if (k==='repeater') v = states.get(i).on ? 15 : 0;
    else if (k==='plate' || k==='daylight') v = states.get(i).p;
    else if (isCond[id] && y >= GROUND){ v = blockPower(x,y,z,false); yo = 1.15; if (v===0) continue; }
    if (v < 0) continue;
    _pv.set(x+0.5, y+yo, z+0.5).project(camera); if (_pv.z > 1 || _pv.z < -1) continue;
    const sx = (_pv.x*0.5+0.5)*ovCanvas.width, sy = (-_pv.y*0.5+0.5)*ovCanvas.height;
    ov.fillStyle = '#000'; ov.fillText(v, sx+2, sy+2); ov.fillStyle = v>0 ? '#ffd36a' : '#9a9a9a'; ov.fillText(v, sx, sy);
  }
}
