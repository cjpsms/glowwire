// ======================================================================
// Block definitions + models (models are lists of boxes in pixel units)
// ======================================================================
const _M = () => new THREE.Matrix4();
const MT = (x,y,z) => _M().makeTranslation(x,y,z);
const MRX = a => _M().makeRotationX(a), MRY = a => _M().makeRotationY(a), MRZ = a => _M().makeRotationZ(a);
const mmul = (...ms) => ms.reduce((a,b)=>a.multiply(b), _M());
const about = (R) => mmul(MT(.5,.5,.5), R, MT(-.5,-.5,-.5));
// local model front = north (-z); rotate to horizontal facing f
const YROT = {[Nn]:0, [S]:Math.PI, [E]:-Math.PI/2, [Wd]:Math.PI/2};
const rotH = f => about(MRY(YROT[f] ?? 0));
// local model "front" = up; rotate to any facing f
const UPROT = {[UP]:_M(), [DOWN]:MRX(Math.PI), [S]:MRX(Math.PI/2), [Nn]:MRX(-Math.PI/2), [E]:MRZ(-Math.PI/2), [Wd]:MRZ(Math.PI/2)};
const rotUp = f => about(UPROT[f].clone());
// attachment: model built standing on the floor; a = direction from the part to the block it hangs on
const ATT = {[DOWN]:_M(), [UP]:MRX(Math.PI), [S]:MRX(-Math.PI/2), [Nn]:MRX(Math.PI/2), [E]:MRZ(Math.PI/2), [Wd]:MRZ(-Math.PI/2)};
function bx(x0,y0,z0,x1,y1,z1,t,o){ return Object.assign({a:[x0/16,y0/16,z0/16], b:[x1/16,y1/16,z1/16], t}, o); }
function withM(boxes, M){ for (const b of boxes) b.m = b.m ? M.clone().multiply(b.m) : M; return boxes; }
const cbox = (x0,y0,z0,x1,y1,z1) => [x0/16,y0/16,z0/16,x1/16,y1/16,z1/16];
function rotBoxes(boxes, M){ // rotate collision boxes (multiples of 90 degrees)
  const v = new THREE.Vector3(); return boxes.map(b=>{ const p1 = v.set(b[0],b[1],b[2]).applyMatrix4(M).clone(), p2 = v.set(b[3],b[4],b[5]).applyMatrix4(M).clone();
    return [Math.min(p1.x,p2.x),Math.min(p1.y,p2.y),Math.min(p1.z,p2.z),Math.max(p1.x,p2.x),Math.max(p1.y,p2.y),Math.max(p1.z,p2.z)].map(n=>Math.round(n*1e4)/1e4); }); }

// ---------------- air & internal ----------------
reg('air', {shape:'none', opaque:false, collide:'none', item:false, push:'air'});
reg('moving', {shape:'none', opaque:false, collide:'none', item:false, push:'block'});

// ---------------- building blocks ----------------
const SND = {stone:'stone', wood:'wood', glass:'glass', grass:'grass', sand:'sand', gravel:'gravel', metal:'metal', wool:'wool', slime:'slime'};
function cube(name, th, en, tex, o={}){ return reg(name, Object.assign({th, en, tex, tab:'build'}, o)); }
cube('stone','หิน','Stone','stone');
cube('smooth_stone','หินเรียบ','Smooth Stone',{top:'smooth_stone',bottom:'smooth_stone',side:'smooth_stone_side'});
cube('cobblestone','หินก้อน','Cobblestone','cobblestone');
cube('mossy_cobblestone','หินก้อนมีมอส','Mossy Cobblestone','mossy_cobblestone');
cube('stone_bricks','อิฐหิน','Stone Bricks','stone_bricks');
cube('cracked_stone_bricks','อิฐหินแตก','Cracked Stone Bricks','cracked_stone_bricks');
cube('mossy_stone_bricks','อิฐหินมีมอส','Mossy Stone Bricks','mossy_stone_bricks');
cube('chiseled_stone_bricks','อิฐหินสลัก','Chiseled Stone Bricks','chiseled_stone_bricks');
cube('bricks','อิฐ','Bricks','bricks');
for (const w of WOODS) cube('planks_'+w[0], 'ไม้'+w[1], w[2]+' Planks', 'planks_'+w[0], {snd:'wood'});
for (const w of WOODS) cube('log_'+w[0], 'ท่อนไม้'+w[1], w[2]+' Log', null, {snd:'wood', logOf:w[0],
  cubeTex: st => { const s='log_'+w[0], t='logtop_'+w[0]; const ax = st && st.ax || 1; const r = [s,s,s,s,s,s]; if (ax===1){ r[2]=r[3]=t; } else if (ax===0){ r[0]=r[1]=t; } else { r[4]=r[5]=t; } return r; },
  place: c => ({ax: axisOf(c.face)}) });
cube('quartz_block','บล็อกควอตซ์','Quartz Block',{top:'quartz',bottom:'quartz',side:'quartz_side'});
cube('sandstone','หินทราย','Sandstone',{top:'sandstone_top',bottom:'sandstone_bottom',side:'sandstone'});
cube('deepslate','หินชั้นลึก','Deepslate','deepslate');
cube('obsidian','ออบซิเดียน','Obsidian','obsidian',{push:'block'});
cube('bedrock','หินฐาน','Bedrock','bedrock',{push:'block'});
cube('dirt','ดิน','Dirt','dirt',{snd:'grass'});
cube('grass_block','หญ้า','Grass Block',{top:'grass_top',bottom:'dirt',side:'grass_side'},{snd:'grass'});
cube('sand','ทราย','Sand','sand',{snd:'sand', gravity:true});
cube('gravel','กรวด','Gravel','gravel',{snd:'gravel', gravity:true});
cube('clay','ดินเหนียว','Clay','clay',{snd:'grass'});
cube('iron_block','บล็อกเหล็ก','Iron Block','iron_block',{snd:'metal'});
cube('gold_block','บล็อกทอง','Gold Block','gold_block',{snd:'metal'});
cube('diamond_block','บล็อกเพชร','Diamond Block','diamond_block',{snd:'metal'});
cube('emerald_block','บล็อกมรกต','Emerald Block','emerald_block',{snd:'metal'});
cube('lapis_block','บล็อกลาพิส','Lapis Block','lapis_block',{snd:'metal'});
cube('glowstone','หินเรืองแสง','Glowstone','glowstone',{light:15, cond:false, snd:'glass', emit:0.9});
cube('sea_lantern','ตะเกียงทะเล','Sea Lantern','sea_lantern',{light:15, cond:false, snd:'glass', emit:0.9});
cube('glass','กระจก','Glass','glass',{opaque:false, cond:false, render:'cutout', snd:'glass', cullSame:true, topSolid:true});

// slabs and stairs (double slab turns into the full block)
const SLABMATS = [['stone','หิน','Stone','stone'],['cobblestone','หินก้อน','Cobblestone','cobblestone'],['stone_bricks','อิฐหิน','Stone Brick','stone_bricks'],
  ['bricks','อิฐ','Brick','bricks'],['planks_oak','ไม้โอ๊ก','Oak','planks_oak'],['sandstone','หินทราย','Sandstone','sandstone'],['quartz_block','ควอตซ์','Quartz','quartz']];
for (const [base, th, en, tex] of SLABMATS){
  const snd = base.startsWith('planks') ? 'wood' : 'stone';
  reg('slab_'+base, {th:'แผ่นครึ่ง'+th, en:en+' Slab', tab:'build', shape:'model', opaque:false, cond:false, snd, slabOf:base, state:()=>({top:false}),
    model: st => [bx(0,st.top?8:0,0,16,st.top?16:8,16,tex,{cull:true})],
    collide: st => [cbox(0,st.top?8:0,0,16,st.top?16:8,16)],
    topSolid: st => !!st.top,
    place: c => ({top: c.face===DOWN || (c.face!==UP && c.hy>0.5)}) });
  reg('stairs_'+base, {th:'บันได'+th, en:en+' Stairs', tab:'build', shape:'model', opaque:false, cond:false, snd, state:()=>({f:Nn, top:false}),
    model: st => { const t = st.top; const bs = [bx(0,t?8:0,0,16,t?16:8,16,tex,{cull:true}), bx(0,t?0:8,0,16,t?8:16,8,tex,{cull:true})]; return withM(bs, rotH(st.f)); },
    collide: st => rotBoxes([cbox(0,st.top?8:0,0,16,st.top?16:8,16), cbox(0,st.top?0:8,0,16,st.top?8:16,8)], rotH(st.f)),
    topSolid: st => !!st.top,
    place: c => ({f:c.hf, top: c.face===DOWN || (c.face!==UP && c.hy>0.5)}) });
}

// colored blocks
for (const c of COLORS){
  reg('wool_'+c[0], {th:'ขนแกะ'+c[1], en:c[2]+' Wool', tex:'wool_'+c[0], tab:'color', snd:'wool'});
}
for (const c of COLORS) reg('concrete_'+c[0], {th:'คอนกรีต'+c[1], en:c[2]+' Concrete', tex:'concrete_'+c[0], tab:'color'});
for (const c of COLORS) reg('glass_'+c[0], {th:'กระจกสี'+c[1], en:c[2]+' Stained Glass', tex:'glass_'+c[0], tab:'color', opaque:false, cond:false, render:'trans', snd:'glass', cullSame:true, topSolid:true});

// ---------------- signal parts ----------------
const RS = (name, o) => reg(name, Object.assign({tab:'redstone'}, o));
const attachPlace = (allowCeil) => c => {
  if (c.face===DOWN && !allowCeil) return null;
  const a = c.face===UP ? DOWN : c.face===DOWN ? UP : opp(c.face);
  return {a, f: (a===E||a===Wd) ? E : (a===S||a===Nn) ? Nn : c.hf};
};

RS('dust', {th:'ฝุ่นสัญญาณ', en:'Signal Dust', shape:'model', opaque:false, cond:false, collide:'none', push:'destroy', snd:'grass', sprite:'dust',
  needs:'top', model: (st, x,y,z) => dustModel(st,x,y,z), state:()=>({p:0, dot:false})});
RS('sig_block', {th:'บล็อกสัญญาณ', en:'Signal Block', tex:'sig_block', cond:false, snd:'metal', emit:0.18});
RS('torch', {th:'คบสัญญาณ', en:'Signal Torch', shape:'model', opaque:false, cond:false, collide:'none', push:'destroy', sprite:'torch', snd:'wood',
  light: st => st.lit ? 7 : 0, needs:'attach', place: attachPlace(false), state:()=>({lit:true, a:DOWN}),
  model: st => torchModel(st)});
RS('lever', {th:'คันโยก', en:'Lever', shape:'model', opaque:false, cond:false, collide:'none', push:'destroy', sprite:'lever', snd:'wood',
  needs:'attach', place: attachPlace(true), state:()=>({on:false, a:DOWN, f:Nn}),
  model: st => { const bs = [bx(4,0,5,12,3,11,'cobblestone')];
    const pivot = mmul(MT(8/16,1/16,8/16), MRX(st.on ? 0.7 : -0.7), MT(-8/16,-1/16,-8/16));
    bs.push(bx(7,1,7,9,11,9,'stick',{m:pivot}), bx(6.5,9,6.5,9.5,12,9.5, st.on?'torch_head_on':'torch_head_off',{m:pivot, emit:st.on?0.8:0}));
    return withM(bs, about(mmul(ATT[st.a].clone(), MRY(YROT[st.f]||0)))); }});
function buttonDef(name, th, en, tex, len, snd){
  RS(name, {th, en, shape:'model', opaque:false, cond:false, collide:'none', push:'destroy', snd, pressLen:len,
    needs:'attach', place: attachPlace(true), state:()=>({on:false, a:DOWN, f:Nn}),
    model: st => withM([bx(5,0,6,11,st.on?1:2,10,tex)], about(mmul(ATT[st.a].clone(), MRY(YROT[st.f]||0))))});
}
buttonDef('stone_button','ปุ่มหิน','Stone Button','stone',20,'stone');
buttonDef('oak_button','ปุ่มไม้','Oak Button','planks_oak',30,'wood');
function plateDef(name, th, en, tex, kind, snd){
  RS(name, {th, en, shape:'model', opaque:false, cond:false, collide:'none', push:'destroy', snd, plate:kind, needs:'top', state:()=>({p:0}),
    model: st => [bx(1,0,1,15,st.p>0?0.5:1,15,tex)]});
}
plateDef('stone_plate','แผ่นเหยียบหิน','Stone Pressure Plate','stone','mob','stone');
plateDef('oak_plate','แผ่นเหยียบไม้','Oak Pressure Plate','planks_oak','all','wood');
plateDef('light_plate','แผ่นเหยียบเบา (ทอง)','Light Weighted Plate','gold_block','light','metal');
plateDef('heavy_plate','แผ่นเหยียบหนัก (เหล็ก)','Heavy Weighted Plate','iron_block','heavy','metal');
const SLABTEX = {up:'repeater_top', down:'smooth_stone', side:'smooth_stone_side'};
function miniTorch(x,z,lit,h=5){ return [bx(x,2,z,x+2,2+h,z+2,'stick'), bx(x,2+h,z,x+2,4+h,z+2, lit?'torch_head_on':'torch_head_off', {emit: lit?0.85:0})]; }
RS('repeater', {th:'ตัวทวนสัญญาณ', en:'Repeater', shape:'model', opaque:false, cond:false, collide: ()=>[cbox(0,0,0,16,2,16)], sprite:'repeater', snd:'stone',
  needs:'top', state:()=>({f:Nn, d:1, on:false, lock:false}), place: c => ({f:c.hf}),
  model: st => { const bs = [bx(0,0,0,16,2,16,SLABTEX)];
    bs.push(...miniTorch(7,2,st.on));
    const rz = 4 + st.d*2;
    if (st.lock) bs.push(bx(2,2,rz,14,4,rz+2,'bedrock')); else bs.push(...miniTorch(7,rz,st.on));
    return withM(bs, rotH(st.f)); }});
RS('comparator', {th:'ตัวเปรียบเทียบ', en:'Comparator', shape:'model', opaque:false, cond:false, collide: ()=>[cbox(0,0,0,16,2,16)], sprite:'comparator', snd:'stone',
  needs:'top', state:()=>({f:Nn, sub:false, out:0}), place: c => ({f:c.hf}),
  model: st => { const bs = [bx(0,0,0,16,2,16,{up:'comparator_top',down:'smooth_stone',side:'smooth_stone_side'})];
    bs.push(...miniTorch(3,11,st.out>0), ...miniTorch(11,11,st.out>0), ...miniTorch(7,2,st.sub,3));
    return withM(bs, rotH(st.f)); }});
RS('observer', {th:'ตัวสังเกต', en:'Observer', shape:'model', opaque:true, cond:false, snd:'stone', state:()=>({f:Nn, on:false}),
  place: c => ({f:c.look6}),
  model: st => withM([bx(0,0,0,16,16,16,{up:'observer_front', down: st.on?'observer_back_on':'observer_back', side:'observer_side'},{cull:true, emit:0})], rotUp(st.f)),
  emitFace: st => st.on});
function pistonDef(name, th, en, sticky){
  RS(name, {th, en, shape:'model', opaque:false, cond:false, snd:'stone', sticky, piston:true, state:()=>({f:UP, ext:false}),
    place: c => ({f:opp(c.look6)}),
    model: st => withM(st.ext ? [bx(0,0,0,16,12,16,{up:'piston_inner',down:'piston_bottom',side:'piston_side'},{cull:true})]
                              : [bx(0,0,0,16,16,16,{up:sticky?'piston_face_sticky':'piston_face',down:'piston_bottom',side:'piston_side'},{cull:true})], rotUp(st.f)),
    collide: st => st.ext ? rotBoxes([cbox(0,0,0,16,12,16)], rotUp(st.f)) : 'full'});
}
pistonDef('piston','ลูกสูบ','Piston',false);
pistonDef('sticky_piston','ลูกสูบเหนียว','Sticky Piston',true);
reg('piston_head', {th:'หัวลูกสูบ', en:'Piston Head', shape:'model', opaque:false, cond:false, item:false, push:'block', snd:'stone', state:()=>({f:UP, sticky:false}),
  model: st => withM(headBoxes(st.sticky), rotUp(st.f)),
  collide: st => rotBoxes([cbox(0,12,0,16,16,16), cbox(6,-4,6,10,12,10)], rotUp(st.f))});
function headBoxes(sticky){ return [bx(0,12,0,16,16,16,{up:sticky?'piston_face_sticky':'piston_face', down:'piston_face', side:'piston_side'}), bx(6,-4,6,10,12,10,'stick')]; }
RS('slime', {th:'บล็อกเมือก', en:'Slime Block', tex:'slime', opaque:false, cond:true, render:'trans', snd:'slime', stickyBlock:'slime', cullSame:true});
RS('honey', {th:'บล็อกน้ำผึ้ง', en:'Honey Block', tex:{top:'honey_top',bottom:'honey_top',side:'honey'}, opaque:false, cond:false, render:'trans', snd:'slime', stickyBlock:'honey', cullSame:true});
RS('lamp', {th:'โคมไฟสัญญาณ', en:'Signal Lamp', snd:'glass', state:()=>({on:false}), light: st => st.on ? 15 : 0,
  cubeTex: st => Array(6).fill(st && st.on ? 'lamp_on' : 'lamp_off'), emitFace: st => st && st.on ? 0.55 : 0});
RS('copper_bulb', {th:'หลอดทองแดง', en:'Copper Bulb', snd:'metal', state:()=>({lit:false, pw:false}), light: st => st.lit ? 15 : 0,
  cubeTex: st => Array(6).fill(`bulb_${st&&st.lit?1:0}${st&&st.pw?1:0}`), emitFace: st => st && st.lit ? 0.55 : 0});
RS('note_block', {th:'กล่องดนตรี', en:'Note Block', tex:'note_block', snd:'wood', state:()=>({n:0, pw:false})});
RS('tnt', {th:'ทีเอ็นที', en:'TNT', tex:{top:'tnt_top',bottom:'tnt_bottom',side:'tnt_side'}, snd:'grass', tnt:true});
reg('igniter_item', {th:'เหล็กจุดไฟ', en:'Igniter', tab:'redstone', shape:'none', sprite:'igniter', isItem:true, opaque:false, collide:'none'});
RS('daylight', {th:'ตัวจับแสงแดด', en:'Daylight Sensor', shape:'model', opaque:false, cond:false, snd:'wood', state:()=>({inv:false, p:0}),
  collide: ()=>[cbox(0,0,0,16,6,16)],
  model: st => [bx(0,0,0,16,6,16,{up: st.inv?'daylight_inv':'daylight_top', down:'planks_oak', side:'daylight_side'}, {cull:true})]});
RS('target', {th:'เป้า', en:'Target', tex:{top:'target_top',bottom:'target_top',side:'target_side'}, snd:'grass'});
function doorDef(name, th, en, iron){
  RS(name, {th, en, shape:'model', opaque:false, cond:false, render:'cutout', push:'destroy', snd: iron?'metal':'wood', sprite: iron?'door_iron':'door_oak', door:true, iron,
    needs:'below', state:()=>({f:Nn, open:false, top:false, hinge:0, pw:false}),
    model: st => withM(doorBoxes(st, iron), rotH(st.f)),
    collide: st => rotBoxes([doorCol(st)], rotH(st.f))});
}
function doorCol(st){ if (!st.open) return cbox(0,0,13,16,16,16); return st.hinge ? cbox(13,0,0,16,16,16) : cbox(0,0,0,3,16,16); }
function doorBoxes(st, iron){ const t = iron ? (st.top?'door_iron_top':'door_iron_bottom') : (st.top?'door_oak_top':'door_oak_bottom'); const c = doorCol(st).map(v=>v*16); return [bx(c[0],c[1],c[2],c[3],c[4],c[5],t)]; }
doorDef('oak_door','ประตูไม้','Oak Door',false);
doorDef('iron_door','ประตูเหล็ก','Iron Door',true);
function trapDef(name, th, en, iron){
  RS(name, {th, en, shape:'model', opaque:false, cond:false, render:'cutout', snd: iron?'metal':'wood', trap:true, iron,
    state:()=>({f:Nn, open:false, top:false, pw:false}),
    place: c => ({f:opp(c.hf), top: c.face===DOWN || (c.face!==UP && c.hy>0.5)}),
    model: st => { const c = trapCol(st).map(v=>v*16); return withM([bx(c[0],c[1],c[2],c[3],c[4],c[5], iron?'trap_iron':'trap_oak')], rotH(st.f)); },
    collide: st => rotBoxes([trapCol(st)], rotH(st.f))});
}
function trapCol(st){ if (st.open) return cbox(0,0,13,16,16,16); return st.top ? cbox(0,13,0,16,16,16) : cbox(0,0,0,16,3,16); }
trapDef('oak_trapdoor','ประตูกลไม้','Oak Trapdoor',false);
trapDef('iron_trapdoor','ประตูกลเหล็ก','Iron Trapdoor',true);
RS('fence_gate', {th:'ประตูรั้ว', en:'Oak Fence Gate', shape:'model', opaque:false, cond:false, snd:'wood', gate:true, state:()=>({f:Nn, open:false, pw:false}),
  place: c => ({f:c.hf}),
  model: st => { const t='planks_oak'; const bs = [bx(0,5,7,2,16,9,t), bx(14,5,7,16,16,9,t)];
    if (!st.open) bs.push(bx(2,6,7,14,9,9,t), bx(2,12,7,14,15,9,t), bx(6,9,7,10,12,9,t));
    else bs.push(bx(0,6,9,2,9,15,t), bx(0,12,9,2,15,15,t), bx(14,6,9,16,9,15,t), bx(14,12,9,16,15,15,t));
    return withM(bs, rotH(st.f)); },
  collide: st => st.open ? [] : rotBoxes([cbox(0,0,6,16,24,10)], rotH(st.f))});
RS('bell', {th:'ระฆัง', en:'Bell', shape:'model', opaque:false, cond:false, snd:'metal', needs:'below', state:()=>({f:Nn, pw:false}),
  place: c => ({f:c.hf}),
  model: st => withM([bx(0,0,6,2,15,10,'stone'), bx(14,0,6,16,15,10,'stone'), bx(2,13,7,14,15,9,'stick'),
    bx(4,4,4,12,11,12,'bell'), bx(5,11,5,11,13,11,'bell')], rotH(st.f)),
  collide: ()=>[cbox(4,4,4,12,13,12)]});

// ---------------- decoration ----------------
reg('sign', {th:'ป้าย', en:'Sign', tab:'color', shape:'model', opaque:false, cond:false, collide:'none', push:'destroy', snd:'wood', sprite:'sign', sign:true,
  needs:'signsup', state:()=>({r:0, wall:-1, text:['','','','']}),
  place: c => c.face===DOWN ? null : c.face===UP ? {r: Math.round(((c.yaw % (Math.PI*2)) + Math.PI*2) / (Math.PI/8)) % 16, wall:-1, text:['','','','']} : {wall: c.face, r:0, text:['','','','']},
  model: st => st.wall >= 0 ? withM([bx(0,4,14,16,12,16,'planks_oak')], rotH(opp(st.wall)))
                            : withM([bx(7.25,0,7.25,8.75,9,8.75,'stick'), bx(0,9,7,16,17,9,'planks_oak')], about(MRY(-st.r*Math.PI/8)))});
reg('item_frame', {th:'กรอบรูป', en:'Item Frame', tab:'color', shape:'model', opaque:false, cond:false, collide:'none', push:'destroy', snd:'wood', sprite:'frame',
  needs:'attach', place: c => (c.face===UP||c.face===DOWN) ? null : {a:opp(c.face)}, state:()=>({a:Nn}),
  model: st => withM([bx(2,2,15,14,14,16,{s:'frame', n:'frame', side:'planks_oak'})], rotH(opp(st.a)))});

finalizeRegistry();
const AIR = BI.air, MOVING = BI.moving;

// ---------------- helpers about blocks ----------------
function defaultState(id){ const d = B[id]; return d.state ? d.state() : null; }
function blockLight(id, st){ const l = B[id].light; return typeof l === 'function' ? (st ? l(st) : 0) : l; }
function cubeTexFor(id, st){
  const d = B[id];
  if (d.cubeTex) return d.cubeTex(st);
  const t = d.tex; if (typeof t === 'string') return [t,t,t,t,t,t];
  return [t.side,t.side,t.top,t.bottom,t.side,t.side];
}
function torchModel(st){
  const bs = [bx(7,0,7,9,9,9,'stick'), bx(6.5,8,6.5,9.5,11,9.5, st.lit?'torch_head_on':'torch_head_off', {emit: st.lit?0.95:0})];
  if (st.a===DOWN) return bs;
  const d = DIRS[st.a];
  return withM(bs, mmul(MT(.5+d[0]*0.36, 0.2, .5+d[2]*0.36), MRY(YROT[opp(st.a)]||0), MRX(-0.42), MT(-.5,0,-.5)));
}
