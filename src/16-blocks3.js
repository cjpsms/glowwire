// ======================================================================
// Phase 3 blocks: containers, rails, tripwire, sculk sensor, target, items
// ======================================================================
// ---- tiles ----
tile('machine_side', p=>p.fill((x,y)=>{ if (edge(x,y)) return [86,86,86]; return p.jit((x+y)%5===0?[112,112,112]:[132,132,132],0.12); }));
tile('machine_top', p=>p.fill((x,y)=>{ if (edge(x,y)) return [86,86,86]; if (x>=3&&x<=12&&y>=3&&y<=12) return p.jit([150,150,150],0.06); return p.jit([126,126,126],0.1); }));
tile('dispenser_front', p=>p.fill((x,y)=>{ if (edge(x,y)) return [86,86,86]; const d=Math.hypot(x-7.5,y-7.5); if (d<2.6) return [24,24,24]; if (d<3.6) return [70,70,70]; if (y===12&&x>3&&x<12) return [60,60,60]; return p.jit([132,132,132],0.1); }));
tile('dropper_front', p=>p.fill((x,y)=>{ if (edge(x,y)) return [86,86,86]; if (x>=5&&x<=10&&y>=5&&y<=9) return (x===5||y===5)?[60,60,60]:[24,24,24]; return p.jit([132,132,132],0.1); }));
tile('chest_side', p=>p.fill((x,y)=>{ if (edge(x,y)) return [92,62,30]; if (y===6||y===7) return [76,50,24]; return p.jit([170,118,58],0.1); }));
tile('chest_front', p=>p.fill((x,y)=>{ if (x>=7&&x<=8&&y>=5&&y<=9) return [200,200,200]; if (edge(x,y)) return [92,62,30]; if (y===6||y===7) return [76,50,24]; return p.jit([170,118,58],0.1); }));
tile('chest_top', p=>p.fill((x,y)=>{ if (edge(x,y)) return [92,62,30]; return p.jit([176,124,62],0.1); }));
tile('hopper_out', p=>p.fill((x,y)=>{ if (edge(x,y)) return [44,44,48]; return p.jit((y%4===0)?[66,66,70]:[78,78,82],0.08); }));
tile('hopper_in', p=>p.fill((x,y)=>{ if (x<2||y<2||x>13||y>13) return p.jit([78,78,82],0.06); return p.jit([34,34,38],0.1); }));
function railTile(name, rail, extra){ return tile(name, p=>p.fill((x,y)=>{
  if ((x===2||x===3||x===12||x===13)) return x===2||x===12 ? [rail[0]*1.2,rail[1]*1.2,rail[2]*1.2] : rail;
  if (extra){ const e = extra(x,y); if (e) return e; }
  if (y%4===1||y%4===2){ if (x>=1&&x<=14) return p.jit([120,86,52],0.1); }
  return [0,0,0,0]; })); }
railTile('rail', [150,150,154]);
railTile('prail_off', [200,160,40], (x,y)=> (x===7||x===8) ? [90,20,16] : null);
railTile('prail_on', [236,196,60], (x,y)=> (x===7||x===8) ? [255,70,40] : null);
railTile('drail_off', [150,150,154], (x,y)=> (x>=6&&x<=9&&y>=5&&y<=10) ? [92,30,24] : null);
railTile('drail_on', [150,150,154], (x,y)=> (x>=6&&x<=9&&y>=5&&y<=10) ? [255,70,40] : null);
railTile('arail_off', [150,150,154], (x,y)=> (x===7||x===8) ? [80,30,26] : null);
railTile('arail_on', [150,150,154], (x,y)=> (x===7||x===8) ? [255,90,50] : null);
tile('rail_curve', p=>p.fill((x,y)=>{ const d = Math.hypot(x+0.5-16, y+0.5-16);
  if (Math.abs(d-13)<1.1 || Math.abs(d-3.6)<1.1) return Math.abs(d-13)<0.55||Math.abs(d-3.6)<0.55 ? [180,180,184] : [150,150,154];
  const a = Math.atan2(16-(y+0.5), 16-(x+0.5)); if (d>2&&d<14.5 && (Math.abs(a-0.35)<0.08 || Math.abs(a-0.8)<0.08 || Math.abs(a-1.25)<0.08)) return p.jit([120,86,52],0.1);
  return [0,0,0,0]; }));
tile('hook', p=>p.fill((x,y)=>p.jit((x+y)%3===0?[140,104,62]:[170,128,78],0.08)));
tile('hook_metal', p=>p.fill(()=>p.jit([180,180,186],0.06)));
tile('string', p=>p.fill(()=>[236,236,236]));
tile('sculk_top', p=>p.fill((x,y)=>{ const v = (x*7+y*13)%11; if (v===0||v===5) return [40,200,200]; return p.jit([16,42,52],0.25); }));
tile('sculk_side', p=>p.fill((x,y)=>{ if (y<3) return p.jit([22,58,70],0.2); return p.jit([18,34,40],0.25); }));
tile('sculk_tendril', p=>p.fill(()=>p.jit([40,96,110],0.15)));
tile('sculk_tendril_on', p=>p.fill(()=>p.jit([80,240,240],0.08)));
tile('cart', p=>p.fill((x,y)=>{ if (edge(x,y)) return [70,70,76]; return p.jit((x%5===0)?[108,108,116]:[128,128,136],0.06); }));
SPR.minecart = sprite(g=>{ px(g,1,6,14,7,'#7c7c86'); px(g,2,7,12,4,'#4a4a52'); px(g,1,6,14,1,'#a0a0aa'); px(g,3,13,3,2,'#2c2c30'); px(g,10,13,3,2,'#2c2c30'); });
SPR.snowball = sprite(g=>{ px(g,5,5,6,6,'#f2f6fa'); px(g,4,6,8,4,'#f2f6fa'); px(g,6,4,4,8,'#f2f6fa'); px(g,9,9,2,2,'#c8d2dc'); });
SPR.rail = TILES.rail.c; SPR.prail = TILES.prail_on.c; SPR.drail = TILES.drail_off.c; SPR.arail = TILES.arail_off.c; SPR.string = sprite(g=>{ for (let i=0;i<10;i++) px(g,3+i,10-Math.round(Math.sin(i)*2),1,1,'#e8e8e8'); });
SPR.hook = sprite(g=>{ px(g,6,2,4,12,'#a77a48'); px(g,7,6,6,2,'#c0c0c8'); px(g,11,6,2,5,'#c0c0c8'); });

// ---- containers ----
const MAXSTACK = k => k==='minecart_item' ? 1 : (k==='snowball_item' || k==='sign') ? 16 : 64;
reg('chest', {th:'หีบ', en:'Chest', tab:'redstone', shape:'model', opaque:false, cond:false, push:'block', snd:'wood', container:27,
  state:()=>({f:Nn, inv:Array(27).fill(null)}), place: c => ({f:opp(c.hf)}),
  model: st => withM([bx(1,0,1,15,14,15,{n:'chest_front', up:'chest_top', down:'chest_top', side:'chest_side'})], rotH(st.f)),
  collide: ()=>[cbox(1,0,1,15,14,15)]});
reg('hopper', {th:'ฮอปเปอร์', en:'Hopper', tab:'redstone', shape:'model', opaque:false, cond:false, push:'block', snd:'metal', container:5,
  state:()=>({f:DOWN, inv:Array(5).fill(null), cd:0, lock:false}),
  place: c => ({f: c.face===UP ? DOWN : opp(c.face)}),
  model: st => { const t = 'hopper_out'; const bs = [bx(0,10,0,16,11,16,'hopper_out'), bx(0,11,0,2,16,16,t), bx(14,11,0,16,16,16,t), bx(2,11,0,14,16,2,t), bx(2,11,14,14,16,16,t), bx(2,10.9,2,14,11.1,14,'hopper_in'), bx(4,4,4,12,10,12,t)];
    if (st.f===DOWN) bs.push(bx(6,0,6,10,4,10,t)); else { const s = [bx(6,4,0,10,8,4,t)]; bs.push(...withM(s, rotH(st.f))); }
    return bs; },
  collide: ()=>[cbox(0,10,0,16,16,16), cbox(4,4,4,12,10,12)]});
function dispDef(name, th, en, front){
  reg(name, {th, en, tab:'redstone', snd:'stone', push:'block', container:9, cond:true,
    state:()=>({f:Nn, inv:Array(9).fill(null), trig:false}), place: c => ({f:opp(c.look6)}),
    cubeTex: st => { const f = st ? st.f : Nn; const vert = f===UP || f===DOWN; const r = Array(6).fill('machine_side'); if (!vert){ r[2] = r[3] = 'machine_top'; } r[f] = front; return r; }});
}
dispDef('dispenser','ดิสเพนเซอร์','Dispenser','dispenser_front');
dispDef('dropper','ดรอปเปอร์','Dropper','dropper_front');

// ---- rails ----
const RAIL_STRAIGHT = ['ns','ew','asc_n','asc_s','asc_e','asc_w'];
function railMatrix(shape){
  const sh = (a,b,c,d) => { const m = new THREE.Matrix4(); m.set(1,0,0,0, a,1,b,d, 0,0,1,0, 0,0,0,1); return m; };
  switch (shape){
    case 'ns': return null; case 'ew': return rotH(E);
    case 'asc_n': return sh(0,-1,0,1); case 'asc_s': return sh(0,1,0,0);
    case 'asc_e': return mmul(sh(1,0,0,0), rotH(E)); case 'asc_w': return mmul(sh(-1,0,0,1), rotH(E));
    case 'se': return null; case 'sw': return rotH(E); case 'nw': return rotH(S); case 'ne': return rotH(Wd);
  }
  return null;
}
function railDef(name, th, en, offTex, onTex, sprite, kind){
  reg(name, {th, en, tab:'transport', shape:'model', opaque:false, cond:false, collide:'none', render:'cutout', snd:'metal', needs:'top', sprite, rail:kind,
    state:()=>({shape:'ns', on:false}),
    model: st => { const curve = st.shape.length===2 && st.shape!=='ns' && st.shape!=='ew';
      const t = curve ? 'rail_curve' : (st.on && onTex ? onTex : offTex);
      const M = railMatrix(st.shape); const b = [bx(0,0,0,16,1,16, {up:t, down:t, side:'white'}, {emit: st.on && onTex ? 0.22 : 0, faces:'updown'})]; return M ? withM(b, M) : b; }});
}
railDef('rail','ราง','Rail','rail',null,'rail','rail');
railDef('powered_rail','รางเร่ง','Powered Rail','prail_off','prail_on','prail','powered');
railDef('detector_rail','รางตรวจจับ','Detector Rail','drail_off','drail_on','drail','detector');
railDef('activator_rail','รางสั่งงาน','Activator Rail','arail_off','arail_on','arail','activator');
reg('minecart_item', {th:'รถราง', en:'Minecart', tab:'transport', shape:'none', opaque:false, collide:'none', isItem:true, sprite:'minecart'});
reg('cart_model', {item:false, shape:'model', opaque:false, cond:false, collide:'none',
  model: () => [bx(1,1,2,15,2,14,'cart'), bx(1,2,2,15,9,3,'cart'), bx(1,2,13,15,9,14,'cart'), bx(1,2,3,2,9,13,'cart'), bx(14,2,3,15,9,13,'cart'), bx(3,0,3,5,2,5,'hopper_out'), bx(11,0,3,13,2,5,'hopper_out'), bx(3,0,11,5,2,13,'hopper_out'), bx(11,0,11,13,2,13,'hopper_out')]});

// ---- tripwire ----
reg('tripwire_hook', {th:'ตะขอสายสะดุด', en:'Tripwire Hook', tab:'redstone', shape:'model', opaque:false, cond:false, collide:'none', push:'destroy', snd:'wood', sprite:'hook',
  needs:'attach', state:()=>({a:S, on:false, att:false}),
  place: c => (c.face===UP||c.face===DOWN) ? null : {a:opp(c.face)},
  model: st => withM([bx(6,1,14,10,15,16,'hook'), bx(7,st.on?7:9,6,9,st.on?9:11,14,'hook_metal'), bx(7,st.on?5:7,4,9,st.on?11:13,6,'hook_metal')], rotH(opp(st.a)))});
reg('tripwire', {th:'เส้นด้ายสายสะดุด', en:'String', tab:'redstone', shape:'model', opaque:false, cond:false, collide:'none', push:'destroy', snd:'wool', sprite:'string', render:'cutout',
  state:()=>({on:false}),
  model: (st,x,y,z) => { const ax = x===undefined ? 0 : tripAxis(x,y,z); const h = st.on ? 0.5 : 1.5;
    return ax===0 ? [bx(0,h,7.6,16,h+0.4,8.4,'string')] : [bx(7.6,h,0,8.4,h+0.4,16,'string')]; }});
function tripAxis(x,y,z){ const k = id => id===BI.tripwire || id===BI.tripwire_hook; if (k(getId(x+1,y,z)) || k(getId(x-1,y,z))) return 0; return 2; }

// ---- sculk sensor + target ----
reg('sculk_sensor', {th:'เซ็นเซอร์สั่นสะเทือน', en:'Sculk Sensor', tab:'redstone', shape:'model', opaque:false, cond:false, snd:'wool', push:'block',
  state:()=>({on:false, cool:false, p:0, freq:0}), light: st => st.on ? 1 : 0,
  collide: ()=>[cbox(0,0,0,16,8,16)],
  model: st => { const t = st.on ? 'sculk_tendril_on' : 'sculk_tendril'; const o = {emit: st.on ? 0.8 : 0};
    return [bx(0,0,0,16,8,16,{up:'sculk_top', side:'sculk_side', down:'sculk_side'},{cull:true}), bx(2,8,2,4,15,4,t,o), bx(12,8,2,14,15,4,t,o), bx(2,8,12,4,15,14,t,o), bx(12,8,12,14,15,14,t,o)]; }});
B[BI.target].state = ()=>({p:0});
reg('snowball_item', {th:'ก้อนหิมะ (ปาใส่เป้า)', en:'Snowball', tab:'redstone', shape:'none', opaque:false, collide:'none', isItem:true, sprite:'snowball'});
B[BI.daylight].push = 'block';

finalizeRegistry();
const AIR = BI.air, MOVING = BI.moving;
