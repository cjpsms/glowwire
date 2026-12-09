// ======================================================================
// Phase 4 blocks: double chest, item frame contents, calibrated sculk sensor, crafter,
// lightning rod, TNT minecart, hopper minecart
// ======================================================================
tile('amethyst', p=>p.fill((x,y)=>p.jit((x+y)%4===0?[190,140,240]:[150,100,210],0.12)));
tile('crafter_top', p=>p.fill((x,y)=>{ if (edge(x,y)) return [80,80,84]; if (x%5===0||y%5===0) return [100,70,44]; return p.jit([150,112,70],0.1); }));
tile('crafter_side', p=>p.fill((x,y)=>{ if (edge(x,y)) return [80,80,84]; if (y>=5&&y<=8&&x>=3&&x<=12) return (x===7||x===8) ? [60,60,64] : [120,120,126]; return p.jit([112,112,116],0.1); }));
tile('crafter_front', p=>p.fill((x,y)=>{ if (edge(x,y)) return [80,80,84]; if (y>=5&&y<=8&&(x>=3&&x<=6||x>=9&&x<=12)) return [30,30,34]; if (y===11&&x>4&&x<11) return [70,70,74]; return p.jit([112,112,116],0.1); }));
tile('crafter_front_on', p=>p.fill((x,y)=>{ if (edge(x,y)) return [80,80,84]; if (y>=5&&y<=8&&(x>=3&&x<=6||x>=9&&x<=12)) return [255,150,60]; if (y===11&&x>4&&x<11) return [70,70,74]; return p.jit([112,112,116],0.1); }));
tile('copper', p=>p.fill((x,y)=>p.jit((x+y)%5===0?[226,140,96]:[196,110,72],0.1)));
tile('copper_on', p=>p.fill(()=>p.jit([255,220,170],0.06)));
SPR.tnt_cart = sprite(g=>{ g.drawImage(SPR.minecart,0,0); px(g,4,3,8,5,'#cc3828'); px(g,4,5,8,1,'#ece8e0'); });
SPR.hopper_cart = sprite(g=>{ g.drawImage(SPR.minecart,0,0); px(g,3,3,10,3,'#4e4e54'); px(g,5,4,6,1,'#222226'); });
SPR.rod = sprite(g=>{ px(g,7,4,2,11,'#c46e48'); px(g,6,1,4,4,'#e28c60'); });

// double chests: model joins toward the partner
const RIGHT_OF = {[Nn]:E, [E]:S, [S]:Wd, [Wd]:Nn};
B[BI.chest].state = () => ({f:Nn, inv:Array(27).fill(null), pair:-1});
B[BI.chest].model = st => { let x0 = 1, x1 = 15; if (st.pair >= 0){ if (st.pair === RIGHT_OF[st.f]) x1 = 16; else x0 = 0; }
  return withM([bx(x0,0,1,x1,14,15,{n:'chest_front', up:'chest_top', down:'chest_top', side:'chest_side'})], rotH(st.f)); };
// item frames hold an item and a rotation
B[BI.item_frame].state = () => ({a:Nn, item:null, rot:0});

reg('calibrated_sculk', {th:'เซ็นเซอร์สั่นสะเทือนปรับคลื่น', en:'Calibrated Sculk Sensor', tab:'redstone', shape:'model', opaque:false, cond:false, snd:'wool', push:'block',
  state:()=>({f:Nn, on:false, cool:false, p:0, freq:0}), light: st => st.on ? 1 : 0, place: c => ({f:opp(c.hf)}),
  collide: ()=>[cbox(0,0,0,16,8,16)],
  model: st => { const t = st.on ? 'sculk_tendril_on' : 'sculk_tendril'; const o = {emit: st.on ? 0.8 : 0};
    return withM([bx(0,0,0,16,8,16,{up:'sculk_top', side:'sculk_side', down:'sculk_side', s:'amethyst'},{cull:true}), bx(2,8,2,4,14,4,t,o), bx(12,8,2,14,14,4,t,o),
      bx(5,8,5,11,12,11,'amethyst',{emit: st.on ? 0.5 : 0.15}), bx(6,12,6,10,15,10,'amethyst',{emit: st.on ? 0.5 : 0.15})], rotH(st.f)); }});
reg('crafter', {th:'เครื่องคราฟต์', en:'Crafter', tab:'redstone', snd:'stone', push:'block', container:9, cond:true,
  state:()=>({f:Nn, inv:Array(9).fill(null), trig:false, lit:false}), place: c => ({f:opp(c.look6)}),
  cubeTex: st => { const f = st ? st.f : Nn; const r = Array(6).fill('crafter_side'); r[2] = r[3] = 'crafter_top'; r[f] = st && st.lit ? 'crafter_front_on' : 'crafter_front'; if (f===UP||f===DOWN) { r[0]=r[1]=r[4]=r[5]='crafter_side'; } return r; },
  emitFace: st => st && st.lit ? 0.3 : 0});
reg('lightning_rod', {th:'สายล่อฟ้า', en:'Lightning Rod', tab:'redstone', shape:'model', opaque:false, cond:false, collide:'none', snd:'metal', sprite:'rod',
  state:()=>({a:DOWN, on:false}), place: c => ({a: c.face===UP ? DOWN : c.face===DOWN ? UP : opp(c.face)}), needs:'attach',
  model: st => withM([bx(7,0,7,9,12,9, st.on?'copper_on':'copper',{emit: st.on?0.9:0}), bx(6,12,6,10,16,10, st.on?'copper_on':'copper',{emit: st.on?0.9:0})], about(ATT[st.a].clone()))});
reg('tnt_minecart_item', {th:'รถรางบรรทุก TNT', en:'Minecart with TNT', tab:'transport', shape:'none', opaque:false, collide:'none', isItem:true, sprite:'tnt_cart'});
reg('hopper_minecart_item', {th:'รถรางฮอปเปอร์', en:'Minecart with Hopper', tab:'transport', shape:'none', opaque:false, collide:'none', isItem:true, sprite:'hopper_cart'});
const CART_BOXES = () => [bx(1,1,2,15,2,14,'cart'), bx(1,2,2,15,9,3,'cart'), bx(1,2,13,15,9,14,'cart'), bx(1,2,3,2,9,13,'cart'), bx(14,2,3,15,9,13,'cart'), bx(3,0,3,5,2,5,'hopper_out'), bx(11,0,3,13,2,5,'hopper_out'), bx(3,0,11,5,2,13,'hopper_out'), bx(11,0,11,13,2,13,'hopper_out')];
reg('cart_tnt_model', {item:false, shape:'model', opaque:false, cond:false, collide:'none', model: () => [...CART_BOXES(), bx(2.5,2,3.5,13.5,13,12.5,{up:'tnt_top', down:'tnt_bottom', side:'tnt_side'})]});
reg('cart_hopper_model', {item:false, shape:'model', opaque:false, cond:false, collide:'none', model: () => [...CART_BOXES(), bx(2,7,3,14,8,13,'hopper_in'), bx(2,8,3,14,12,4,'hopper_out'), bx(2,8,12,14,12,13,'hopper_out'), bx(2,8,4,3,12,12,'hopper_out'), bx(13,8,4,14,12,12,'hopper_out')]});
const MAXSTACK2 = MAXSTACK;

finalizeRegistry();
const AIR = BI.air, MOVING = BI.moving;
