// ======================================================================
// Core: constants, textures, block registry
// ======================================================================
import * as THREE from 'three';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {ShaderPass} from 'three/addons/postprocessing/ShaderPass.js';
THREE.ColorManagement.enabled = false; // all colors and textures are used as plain display values

const W = 128, H = 64, SEC = 16, NSX = W / SEC, NSY = H / SEC;
const GROUND = 4;                 // y 0 bedrock, 1-2 dirt, 3 grass; building starts at y = 4
const DIRS = [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
const DNAME = ['east','west','up','down','south','north'];
const E=0, Wd=1, UP=2, DOWN=3, S=4, Nn=5;
const HORIZ = [0,1,4,5];
const opp = d => d ^ 1;
const axisOf = d => d >> 1;
const TPS = 20, TICK = 1000 / TPS;

// ---------- small helpers ----------
function rng(seed){ let a = seed|0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function hstr(s){ let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; }
const hex = h => [(h>>16)&255, (h>>8)&255, h&255];
const clamp = (v,a,b) => v < a ? a : v > b ? b : v;
const lerp = (a,b,t) => a + (b-a)*t;

// ======================================================================
// Textures: every tile is 16x16 pixel art painted here
// ======================================================================
const ATLAS_PX = 512, ATLAS_N = ATLAS_PX / 16;
const atlasCanvas = document.createElement('canvas'); atlasCanvas.width = atlasCanvas.height = ATLAS_PX;
const atlasCtx = atlasCanvas.getContext('2d');
const TILES = {};      // name -> {i, c, avg}
let tileCount = 0;

function makePainter(name){
  const c = document.createElement('canvas'); c.width = c.height = 16;
  const g = c.getContext('2d'); const img = g.createImageData(16,16);
  const R = rng(hstr(name));
  const p = {
    R, img, c, g,
    set(x,y,col,a=255){ if (x<0||y<0||x>15||y>15) return; const i=(y*16+x)*4; img.data[i]=clamp(col[0]|0,0,255); img.data[i+1]=clamp(col[1]|0,0,255); img.data[i+2]=clamp(col[2]|0,0,255); img.data[i+3]=a; },
    get(x,y){ const i=(y*16+x)*4; return [img.data[i],img.data[i+1],img.data[i+2],img.data[i+3]]; },
    fill(fn){ for (let y=0;y<16;y++) for (let x=0;x<16;x++){ const r = fn(x,y); if (r) p.set(x,y,r,r[3]===undefined?255:r[3]); } },
    jit(col, amt){ const f = 1 + (R()-0.5)*amt; return [col[0]*f, col[1]*f, col[2]*f]; },
    vn(scale, seedOff=0){ const RR = rng(hstr(name)+seedOff); const n = scale+1; const gr=[]; for (let i=0;i<n*n;i++) gr.push(RR());
      return (x,y)=>{ const fx=x/16*scale, fy=y/16*scale, ix=Math.floor(fx), iy=Math.floor(fy), tx=fx-ix, ty=fy-iy;
        const a=gr[iy*n+ix], b=gr[iy*n+((ix+1)%n)], cc=gr[((iy+1)%n)*n+ix], d=gr[((iy+1)%n)*n+((ix+1)%n)];
        const sx=tx*tx*(3-2*tx), sy=ty*ty*(3-2*ty); return (a*(1-sx)+b*sx)*(1-sy)+(cc*(1-sx)+d*sx)*sy; }; },
  };
  return p;
}
function tile(name, paint){
  if (TILES[name]) return name;
  const p = makePainter(name); paint(p); p.g.putImageData(p.img,0,0);
  const i = tileCount++; atlasCtx.drawImage(p.c, (i%ATLAS_N)*16, Math.floor(i/ATLAS_N)*16);
  let r=0,g=0,b=0,n=0; for (let k=0;k<1024;k+=4){ if (p.img.data[k+3]>40){ r+=p.img.data[k]; g+=p.img.data[k+1]; b+=p.img.data[k+2]; n++; } }
  TILES[name] = {i, c:p.c, avg: n ? [r/n/255, g/n/255, b/n/255] : [1,1,1]};
  return name;
}
const edge = (x,y) => x===0||y===0||x===15||y===15;

// ---- generic painters ----
function tNoise(name, base, amt=0.18, extra){ return tile(name, p => p.fill((x,y)=>{ let c = p.jit(base, amt); if (extra) c = extra(x,y,c,p) || c; return c; })); }
function tStone(name, base, blot=0.25){ return tile(name, p => { const v = p.vn(4), v2 = p.vn(8, 3);
  p.fill((x,y)=>{ let f = 0.86 + v(x,y)*0.22 + (p.R()-0.5)*0.1; if (v2(x,y) > 0.7) f -= blot*0.5; return [base[0]*f, base[1]*f, base[2]*f]; }); }); }
function tCobble(name, base, mossCol){ return tile(name, p => {
  const pts = []; for (let i=0;i<11;i++) pts.push([p.R()*16, p.R()*16, 0.75+p.R()*0.4, p.R()]);
  p.fill((x,y)=>{ let best=1e9, second=1e9, bi=0;
    for (let i=0;i<pts.length;i++) for (const ox of [-16,0,16]) for (const oy of [-16,0,16]){ const d = (x+0.5-pts[i][0]-ox)**2+(y+0.5-pts[i][1]-oy)**2; if (d<best){ second=best; best=d; bi=i; } else if (d<second) second=d; }
    const border = Math.sqrt(second)-Math.sqrt(best) < 1.1;
    let c = border ? [base[0]*0.55, base[1]*0.55, base[2]*0.58] : p.jit([base[0]*pts[bi][2], base[1]*pts[bi][2], base[2]*pts[bi][2]], 0.12);
    if (mossCol && !border && (pts[bi][3] > 0.55 || p.R() < 0.12)) c = p.jit(mossCol, 0.25);
    return c; }); }); }
function tBricks(name, brick, mortar, bw=8, bh=4){ return tile(name, p => p.fill((x,y)=>{ const r = Math.floor(y/bh); if (y%bh===bh-1 || (x+(r%2)*(bw/2))%bw===bw-1) return p.jit(mortar,0.08); return p.jit(brick, 0.16); })); }
function tStoneBricks(name, base, mode){ return tile(name, p => { const mossV = p.vn(4, 9);
  p.fill((x,y)=>{
    const r = Math.floor(y/8), off = r%2 ? 4 : 0, xx = (x+off)%16;
    let c;
    if (mode==='chisel'){
      const ring = Math.max(Math.abs(x-7.5), Math.abs(y-7.5));
      c = (ring>6.5||ring>3&&ring<4.2) ? [base[0]*0.62,base[1]*0.62,base[2]*0.62] : (ring<4.2 && ring>2.6) ? [base[0]*1.12,base[1]*1.12,base[2]*1.12] : p.jit(base,0.1);
    } else {
      const mort = y%8===7 || xx===15 || (y%8===0 ? false : false);
      c = mort ? [base[0]*0.6, base[1]*0.6, base[2]*0.62] : p.jit(base, 0.12);
      if (!mort && (y%8===0 || xx===0)) c = [c[0]*1.1, c[1]*1.1, c[2]*1.1];
    }
    if (mode==='crack' && ((x===4+Math.floor(y/3) && y<11) || (y===10 && x>7 && x<14) || (x===12 && y>10))) c = [base[0]*0.35,base[1]*0.35,base[2]*0.35];
    if (mode==='moss' && mossV(x,y) > 0.58 && p.R() < 0.85) c = p.jit([84,118,56],0.25);
    return c; }); }); }
function tPlanks(name, col){ return tile(name, p => p.fill((x,y)=>{ const b = Math.floor(y/4); if (y%4===3) return [col[0]*0.62, col[1]*0.62, col[2]*0.62];
  const sh = [1,0.94,1.04,0.97][b]; const g = Math.sin(x*0.9 + b*2.3 + Math.sin(y*1.7)*0.6)*0.05; let c = [col[0]*(sh+g), col[1]*(sh+g), col[2]*(sh+g)];
  if (y%4===1 && x===((b*5+2)%16)) c = [col[0]*0.66,col[1]*0.66,col[2]*0.66]; return p.jit(c,0.05); })); }
function tLogSide(name, bark){ return tile(name, p => { const v = p.vn(2, 4); p.fill((x,y)=>{ const s = 0.84 + 0.2*Math.sin(x*1.9 + v(x,y)*3) + (p.R()-0.5)*0.1; return [bark[0]*s, bark[1]*s, bark[2]*s]; }); }); }
function tLogTop(name, bark, inner){ return tile(name, p => p.fill((x,y)=>{ const d = Math.max(Math.abs(x-7.5), Math.abs(y-7.5)); if (d>6.5) return p.jit(bark,0.12); const ring = Math.floor(d)%2; return p.jit(ring ? inner : [inner[0]*0.86, inner[1]*0.86, inner[2]*0.86], 0.06); })); }
function tMetal(name, col, gem){ return tile(name, p => p.fill((x,y)=>{ let f = 1;
  if (x===0||y===0) f = 1.25; else if (x===15||y===15) f = 0.62; else if (x===1||y===1) f = 1.1; else if (x===14||y===14) f = 0.78;
  if (gem){ if ((x+y)%7===0 && x>2&&x<13&&y>2&&y<13) f *= 1.18; if ((x-y+16)%9===0 && x>2&&x<13) f *= 0.86; }
  else if (x>2&&x<13&&y>2&&y<13 && (x+y===12 || x+y===13)) f *= 1.15;
  const c = [col[0]*f, col[1]*f, col[2]*f]; return p.jit(c, 0.04); })); }
function tWool(name, col){ return tile(name, p => p.fill((x,y)=>{ const k = ((x + (y%2)) % 2) ? 0.94 : 1.04; const w = ((x+y)%4===0) ? 0.95 : 1; return p.jit([col[0]*k*w, col[1]*k*w, col[2]*k*w], 0.06); })); }
function tConcrete(name, col){ return tile(name, p => p.fill(()=>p.jit(col, 0.05))); }
function tGlass(name, col){ return tile(name, p => p.fill((x,y)=>{
  const c = col || [216,236,242];
  if (edge(x,y)) return [c[0]*0.86, c[1]*0.86, c[2]*0.86, col ? 235 : 250];
  if ((x-y===4||x-y===5) && x>4 && x<14) return [255,255,255, col ? 170 : 200];
  if ((x-y===-7) && x>1 && x<5) return [255,255,255, col ? 150 : 180];
  return col ? [c[0],c[1],c[2],140] : [0,0,0,0]; })); }

// ---- 16 colors (own values) ----
const COLORS = [
  ['white','ขาว','White',0xeeeeea], ['light_gray','เทาอ่อน','Light Gray',0x9d9d97], ['gray','เทา','Gray',0x4c5054], ['black','ดำ','Black',0x1c1c21],
  ['brown','น้ำตาล','Brown',0x7a4f2c], ['red','แดง','Red',0xb3312b], ['orange','ส้ม','Orange',0xf07a14], ['yellow','เหลือง','Yellow',0xf8c628],
  ['lime','เขียวอ่อน','Lime',0x74c21c], ['green','เขียว','Green',0x52702a], ['cyan','เขียวน้ำทะเล','Cyan',0x16888f], ['light_blue','ฟ้า','Light Blue',0x3cb2dc],
  ['blue','น้ำเงิน','Blue',0x353ba0], ['purple','ม่วง','Purple',0x7a2aa8], ['magenta','บานเย็น','Magenta',0xbe47b5], ['pink','ชมพู','Pink',0xee8dac],
];
const WOODS = [
  ['oak','โอ๊ก','Oak',0xb08a52,0x6f5534,0xb59660], ['spruce','สน','Spruce',0x7a5a35,0x3b2a1a,0x7c5c38], ['birch','เบิร์ช','Birch',0xd6c486,0xdcdcd2,0xcdb97f],
  ['jungle','ป่าดิบ','Jungle',0xb07a52,0x5a4a1c,0xa8764f], ['acacia','อะเคเชีย','Acacia',0xb85d33,0x6b6560,0xb1623a], ['dark_oak','โอ๊กเข้ม','Dark Oak',0x4b311b,0x3b2a18,0x50351e],
  ['cherry','เชอร์รี่','Cherry',0xe2b2a8,0x3f2230,0xd9a49b],
];

// ======================================================================
// Block registry
// ======================================================================
const B = [];          // id -> def
const BI = {};         // name -> id
const ITEMS = [];      // inventory entries
function reg(name, def){
  const d = Object.assign({
    name, shape:'cube', opaque:true, cond:undefined, render:'solid', collide:'full', light:0, push:'normal',
    snd:'stone', th:name, en:name, tab:null, item:true,
  }, def);
  if (d.cond === undefined) d.cond = d.opaque && d.shape==='cube';
  d.id = B.length; B.push(d); BI[name] = d.id;
  if (d.tab && d.item) ITEMS.push({key:name, block:d.id, th:d.th, en:d.en, tab:d.tab, sprite:d.sprite, icon3d:!d.sprite});
  return d.id;
}
const isOpaque = new Uint8Array(1024), isCond = new Uint8Array(1024);
function finalizeRegistry(){ for (const d of B){ isOpaque[d.id] = d.opaque ? 1 : 0; isCond[d.id] = d.cond ? 1 : 0; } }

// ---- tiles used by many blocks ----
tile('white', p=>p.fill(()=>[255,255,255]));
tStone('stone', [125,125,127]);
tile('smooth_stone', p=>p.fill((x,y)=> (y===0||y===15) ? [128,128,128] : (x===0||x===15) ? [150,150,150] : p.jit([166,166,166],0.05)));
tile('smooth_stone_side', p=>p.fill((x,y)=> (y===0||y===15||y===7) ? [128,128,128] : p.jit([166,166,166],0.05)));
tCobble('cobblestone', [128,128,128]);
tCobble('mossy_cobblestone', [124,124,124], [82,116,58]);
tStoneBricks('stone_bricks', [122,122,124]);
tStoneBricks('cracked_stone_bricks', [120,120,122], 'crack');
tStoneBricks('mossy_stone_bricks', [118,120,118], 'moss');
tStoneBricks('chiseled_stone_bricks', [124,124,126], 'chisel');
tBricks('bricks', [150,76,58], [190,182,166]);
tile('quartz', p=>p.fill((x,y)=>{ let c = p.jit([236,230,220],0.03); if (edge(x,y)) c=[214,207,196]; return c; }));
tile('quartz_side', p=>p.fill((x,y)=>{ let c = p.jit([236,230,220],0.03); if (x===0||x===15) c=[214,207,196]; return c; }));
tile('sandstone_top', p=>p.fill(()=>p.jit([222,208,160],0.06)));
tile('sandstone', p=>p.fill((x,y)=>{ if (y<3) return p.jit([228,214,166],0.05); if (y===3||y===12) return [192,176,128]; return p.jit([216,201,152],0.08); }));
tile('sandstone_bottom', p=>p.fill((x,y)=>p.jit(y%5===4?[200,186,138]:[214,200,150],0.07)));
tile('deepslate', p=>{ const v=p.vn(4,2); p.fill((x,y)=>{ const f = 0.85+0.25*v(x,y)+((y%4===0)?-0.1:0); return p.jit([78*f,78*f,84*f],0.1); }); });
tile('obsidian', p=>{ const v=p.vn(4,5); p.fill((x,y)=>{ const n=v(x,y); if (p.R()<0.06||n>0.78) return p.jit([70,44,104],0.2); return p.jit([22,16,32],0.3); }); });
tile('bedrock', p=>{ const v=p.vn(5,7); p.fill((x,y)=>{ const n=v(x,y)+(p.R()-0.5)*0.3; const g = n>0.55 ? 118 : n>0.35 ? 76 : 40; return [g,g,g+2]; }); });
tile('dirt', p=>p.fill(()=>{ const r=p.R(); if (r<0.07) return [100,70,48]; if (r<0.12) return [160,122,88]; return p.jit([134,96,67],0.14); }));
const GRASS = [96,166,58];
tile('grass_top', p=>{ const v=p.vn(4,11); p.fill((x,y)=>{ const r=p.R(); let f = 0.88+0.2*v(x,y); if (r<0.08) f*=1.16; if (r>0.94) f*=0.84; return [GRASS[0]*f, GRASS[1]*f, GRASS[2]*f]; }); });
tile('grass_side', p=>p.fill((x,y)=>{ const e = 2 + ((x*7+3)%5===0?2:(x%3===0?1:0)); if (y<e) return p.jit(GRASS,0.14); if (y===e) return p.jit([GRASS[0]*0.8,GRASS[1]*0.8,GRASS[2]*0.8],0.1); const r=p.R(); if (r<0.07) return [100,70,48]; return p.jit([134,96,67],0.14); }));
tile('sand', p=>p.fill(()=>p.jit([222,210,164],0.08)));
tile('gravel', p=>{ const pts=[]; for (let i=0;i<14;i++) pts.push([p.R()*16,p.R()*16,[[132,126,124],[104,100,98],[160,154,150],[90,86,84]][Math.floor(p.R()*4)]]);
  p.fill((x,y)=>{ let b=1e9,s=1e9,c=null; for (const q of pts) for (const ox of [-16,0,16]) for (const oy of [-16,0,16]){ const d=(x+.5-q[0]-ox)**2+(y+.5-q[1]-oy)**2; if (d<b){ s=b; b=d; c=q[2]; } else if (d<s) s=d; }
    return Math.sqrt(s)-Math.sqrt(b)<0.9 ? [70,66,64] : p.jit(c,0.08); }); });
tile('clay', p=>p.fill(()=>p.jit([160,166,180],0.05)));
tMetal('iron_block', [222,222,222]); tMetal('gold_block', [248,210,60]);
tMetal('diamond_block', [100,222,214], true); tMetal('emerald_block', [44,200,92], true); tMetal('lapis_block', [36,72,150], true);
tile('glowstone', p=>{ const v=p.vn(5,3); p.fill((x,y)=>{ const n=v(x,y); if (n<0.3) return p.jit([146,104,52],0.15); return p.jit(n>0.65?[255,236,170]:[250,196,104],0.08); }); });
tile('sea_lantern', p=>p.fill((x,y)=>{ if (edge(x,y)) return [150,180,172]; if (x===7||x===8||y===7||y===8) return [236,252,248]; const q = ((x<8)^(y<8)) ? 1 : 0.92; return p.jit([186*q,222*q,212*q],0.05); }));
tGlass('glass', null);
tile('slime', p=>p.fill((x,y)=>{ if (edge(x,y)) return [102,176,76,215]; if (x>3&&x<12&&y>3&&y<12) return (x===4||y===4||x===11||y===11) ? [96,170,72,230] : [130,206,100,215]; return [140,218,110,170]; }));
tile('honey', p=>p.fill((x,y)=>{ if (edge(x,y)) return [214,140,24,230]; const hx = (x + (Math.floor(y/3)%2)*2) % 4; if (hx===0 || y%3===0) return [236,168,48,215]; return [250,190,70,185]; }));
tile('honey_top', p=>p.fill((x,y)=>{ if (edge(x,y)) return [214,140,24,230]; return [250,190,70,190]; }));

// ---- signal parts textures (own designs) ----
tile('sig_block', p=>p.fill((x,y)=>{ if (edge(x,y)) return [92,10,8]; if ((x%5===2&&y%5===2)) return [255,110,80]; const v=(x+y)%6===0; return p.jit(v?[200,30,20]:[160,18,14],0.18); }));
tile('dust', p=>p.fill(()=>{ const v = 200 + p.R()*55; return [v,v,v]; }));
tile('lamp_off', p=>p.fill((x,y)=>{ if (x<2||y<2||x>13||y>13) return p.jit([118,86,56],0.15); if (x%4===1||y%4===1) return [84,62,42]; return p.jit([150,112,70],0.14); }));
tile('lamp_on', p=>p.fill((x,y)=>{ if (x<2||y<2||x>13||y>13) return p.jit([140,100,62],0.12); if (x%4===1||y%4===1) return [255,170,80]; return p.jit([255,232,160],0.06); }));
for (const lit of [0,1]) for (const pw of [0,1]) tile(`bulb_${lit}${pw}`, p=>p.fill((x,y)=>{
  if (edge(x,y)) return p.jit([150,82,52],0.1); const d=Math.hypot(x-7.5,y-7.5);
  if (pw && x>=12 && y<=3 && x<=13 && y>=2) return [255,60,40];
  if (d<4.5) return lit ? p.jit([255,236,170],0.05) : p.jit([86,64,50],0.1);
  if (d<5.5) return [120,66,40]; return p.jit([196,112,72],0.12); }));
tile('note_block', p=>p.fill((x,y)=>{ if (edge(x,y)) return [74,48,30]; const d=Math.hypot(x-7.5,y-7.5); if (d<3.2) return [36,24,16]; if (d<4.4) return [158,116,72]; if (d<5) return [74,48,30]; return p.jit([112,74,46],0.16); }));
tile('tnt_side', p=>{ const font = {T:['111','010','010','010','010'], N:['101','111','111','101','101']};
  p.fill((x,y)=>{ if (y>=5 && y<=10){ const word='TNT'; const lx = x-2, ch = Math.floor(lx/4), cx = lx%4; if (lx>=0 && ch<3 && cx<3 && y>=6 && y<=10 && font[word[ch]][y-6][cx]==='1') return [40,36,34]; return p.jit([236,232,224],0.04); }
    return p.jit((x%4===0)?[170,40,30]:[204,56,40],0.1); }); });
tile('tnt_top', p=>p.fill((x,y)=>{ if (x>=6&&x<=9&&y>=6&&y<=9) return x===7&&y===7?[80,80,80]:[150,150,150]; return p.jit((x+y)%5===0?[176,40,30]:[204,56,40],0.08); }));
tile('tnt_bottom', p=>p.fill(()=>p.jit([190,50,36],0.1)));
tile('observer_front', p=>p.fill((x,y)=>{ if (edge(x,y)) return [70,70,72]; if (y>=5&&y<=8&&((x>=3&&x<=6)||(x>=9&&x<=12))) return y===5||x===3||x===9 ? [30,30,32] : [12,12,14]; if (y===12&&x>3&&x<12) return [60,60,62]; return p.jit([104,104,108],0.1); }));
tile('observer_side', p=>p.fill((x,y)=>{ if (edge(x,y)) return [70,70,72]; const ax = Math.abs(x-7.5); if (y>=3&&y<=12&&ax<1.5) return [140,140,144]; if (y>=3&&y<=6&&ax<4.6-(y-3)) return [140,140,144]; return p.jit([96,96,100],0.1); }));
tile('observer_back', p=>p.fill((x,y)=>{ if (edge(x,y)) return [70,70,72]; if (x>=6&&x<=9&&y>=6&&y<=9) return [60,20,18]; return p.jit([96,96,100],0.1); }));
tile('observer_back_on', p=>p.fill((x,y)=>{ if (edge(x,y)) return [70,70,72]; if (x>=6&&x<=9&&y>=6&&y<=9) return [255,70,40]; return p.jit([96,96,100],0.1); }));
tile('piston_side', p=>p.fill((x,y)=>{ if (y<4) return p.jit(y===3?[120,90,56]:[176,140,90],0.08); if (edge(x,y)) return [80,80,80]; return p.jit([124,124,124],0.14); }));
tile('piston_face', p=>p.fill((x,y)=>{ if (edge(x,y)) return [120,90,56]; if (x>=5&&x<=10&&y>=5&&y<=10) return p.jit([150,150,154],0.06); return p.jit([176,140,90],0.08); }));
tile('piston_face_sticky', p=>p.fill((x,y)=>{ if (edge(x,y)) return [120,90,56]; if (x>=2&&x<=13&&y>=2&&y<=13) return p.jit([120,196,92],0.1); return p.jit([176,140,90],0.08); }));
tile('piston_bottom', p=>p.fill((x,y)=>{ if (edge(x,y)) return [80,80,80]; if (x>=6&&x<=9&&y>=6&&y<=9) return [60,60,60]; return p.jit([118,118,118],0.14); }));
tile('piston_inner', p=>p.fill((x,y)=>{ if (edge(x,y)) return [80,80,80]; if (x>=6&&x<=9&&y>=6&&y<=9) return [176,140,90]; return p.jit([92,92,92],0.12); }));
tile('stick', p=>p.fill((x,y)=>p.jit((x+y)%4===0?[110,80,46]:[138,102,60],0.08)));
tile('torch_head_off', p=>p.fill((x,y)=>p.jit([90,24,18],0.15)));
tile('torch_head_on', p=>p.fill((x,y)=>p.jit((x+y)%3===0?[255,190,150]:[255,70,40],0.08)));
tile('repeater_top', p=>p.fill((x,y)=>{ if (x>=7&&x<=8&&y>=2&&y<=13) return [150,40,34]; if (edge(x,y)) return [128,128,128]; return p.jit([166,166,166],0.05); }));
tile('comparator_top', p=>p.fill((x,y)=>{ if ((y>=3&&y<=12)&&(Math.abs(x-7.5)<(y-2)*0.42)) return [150,40,34]; if (edge(x,y)) return [128,128,128]; return p.jit([166,166,166],0.05); }));
tile('daylight_top', p=>p.fill((x,y)=>{ if (edge(x,y)) return [120,92,60]; if (x%5===0||y%5===0) return [96,72,48]; return p.jit([200,220,226],0.06); }));
tile('daylight_inv', p=>p.fill((x,y)=>{ if (edge(x,y)) return [120,92,60]; if (x%5===0||y%5===0) return [96,72,48]; return p.jit([70,96,150],0.08); }));
tile('daylight_side', p=>p.fill((x,y)=>p.jit(y<3?[120,92,60]:[150,116,76],0.08)));
tile('target_side', p=>p.fill((x,y)=>{ const d=Math.max(Math.abs(x-7.5),Math.abs(y-7.5)); const r = Math.floor(d/1.9)%2; return p.jit(r?[232,222,210]:[200,44,40],0.05); }));
tile('target_top', p=>p.fill((x,y)=>p.jit((x+y)%3===0?[150,170,80]:[180,200,110],0.1)));
tile('door_oak_top', p=>p.fill((x,y)=>{ if (edge(x,y)||x===8) return [104,78,46]; if (y>=3&&y<=9&&(x>=2&&x<=6||x>=10&&x<=13)) return [70,52,30,0]; return p.jit([176,138,86],0.08); }));
tile('door_oak_bottom', p=>p.fill((x,y)=>{ if (edge(x,y)||y===7) return [104,78,46]; if (x===12&&y===2) return [60,60,60]; return p.jit([176,138,86],0.08); }));
tile('door_iron_top', p=>p.fill((x,y)=>{ if (edge(x,y)) return [150,150,150]; if (y>=3&&y<=8&&x>=3&&x<=12) return (x===3||y===3)?[120,120,120]:[0,0,0,0]; return p.jit([206,206,206],0.05); }));
tile('door_iron_bottom', p=>p.fill((x,y)=>{ if (edge(x,y)) return [150,150,150]; if (y%4===0) return [176,176,176]; return p.jit([206,206,206],0.05); }));
tile('trap_oak', p=>p.fill((x,y)=>{ if (edge(x,y)) return [104,78,46]; if ((x===5||x===10)&&y>2&&y<13) return [70,52,30,0]; return p.jit([176,138,86],0.08); }));
tile('trap_iron', p=>p.fill((x,y)=>{ if (edge(x,y)) return [150,150,150]; if (x%5===2&&y%5===2) return [0,0,0,0]; return p.jit([206,206,206],0.05); }));
tile('frame', p=>p.fill((x,y)=>{ if (x<2||y<2||x>13||y>13) return p.jit([140,104,62],0.1); return p.jit([150,96,58],0.12); }));
tile('bell', p=>p.fill((x,y)=>p.jit(y%5===0?[214,170,40]:[246,206,70],0.06)));
tile('hay_dark', p=>p.fill(()=>p.jit([60,48,40],0.1)));
for (const c of COLORS){ const col = hex(c[3]); tWool('wool_'+c[0], col); tConcrete('concrete_'+c[0], col); tGlass('glass_'+c[0], col); }
for (const w of WOODS){ tPlanks('planks_'+w[0], hex(w[3])); tLogSide('log_'+w[0], hex(w[4])); tLogTop('logtop_'+w[0], hex(w[4]), hex(w[5])); }

// ---- 2D item sprites for flat items (drawn, not in the atlas) ----
function sprite(fn){ const c = document.createElement('canvas'); c.width = c.height = 16; const g = c.getContext('2d'); fn(g); return c; }
const px = (g,x,y,w,h,col) => { g.fillStyle = col; g.fillRect(x,y,w,h); };
const SPR = {
  dust: sprite(g=>{ for (const [x,y] of [[4,9],[5,8],[6,9],[7,10],[8,9],[9,8],[10,9],[6,7],[8,7],[7,6],[11,10],[5,10],[9,10],[7,8]]) px(g,x,y,1,1,'#ff3b2a'); px(g,6,8,3,2,'#c01e14'); px(g,7,7,1,1,'#ff8a70'); }),
  torch: sprite(g=>{ px(g,7,6,2,9,'#8a6238'); px(g,7,6,1,9,'#a77a48'); px(g,6,3,4,4,'#ff4a2a'); px(g,7,4,2,2,'#ffb08a'); }),
  torch_off: sprite(g=>{ px(g,7,6,2,9,'#8a6238'); px(g,6,3,4,4,'#5a1a12'); }),
  lever: sprite(g=>{ px(g,4,11,8,4,'#7a7a7a'); px(g,4,11,8,1,'#a0a0a0'); for (let i=0;i<7;i++) px(g,7+Math.floor(i/2),10-i,2,1,'#8a6238'); }),
  repeater: sprite(g=>{ px(g,1,9,14,5,'#a6a6a6'); px(g,1,9,14,1,'#cfcfcf'); px(g,4,4,2,6,'#8a6238'); px(g,4,3,2,2,'#ff3b2a'); px(g,10,4,2,6,'#8a6238'); px(g,10,3,2,2,'#ff3b2a'); px(g,6,11,4,1,'#b02a20'); }),
  comparator: sprite(g=>{ px(g,1,9,14,5,'#a6a6a6'); px(g,1,9,14,1,'#cfcfcf'); px(g,3,5,2,5,'#8a6238'); px(g,3,4,2,2,'#ff3b2a'); px(g,11,5,2,5,'#8a6238'); px(g,11,4,2,2,'#ff3b2a'); px(g,7,7,2,3,'#8a6238'); px(g,7,6,2,1,'#5a1a12'); }),
  door_oak: sprite(g=>{ px(g,4,1,8,14,'#b08a56'); px(g,4,1,8,1,'#6a4e2e'); px(g,4,8,8,1,'#6a4e2e'); px(g,5,3,2,3,'#4a3420'); px(g,9,3,2,3,'#4a3420'); px(g,10,10,1,1,'#333'); }),
  door_iron: sprite(g=>{ px(g,4,1,8,14,'#d0d0d0'); px(g,4,1,8,1,'#909090'); px(g,5,3,6,4,'#606060'); px(g,10,10,1,1,'#555'); }),
  sign: sprite(g=>{ px(g,2,3,12,7,'#b58a52'); px(g,2,3,12,1,'#d3a86c'); px(g,7,10,2,5,'#6a4e2e'); for (let i=0;i<3;i++) px(g,4,5+i*2,8,1,'#5a4026'); }),
  igniter: sprite(g=>{ px(g,3,8,6,5,'#7a7a7a'); px(g,3,8,6,1,'#b0b0b0'); px(g,9,4,4,3,'#3c3c3c'); px(g,10,2,2,2,'#ffb030'); }),
  frame: sprite(g=>{ px(g,2,2,12,12,'#8a6238'); px(g,4,4,8,8,'#a0643c'); }),
};

const DUST_COL = [];
for (let i=0;i<16;i++){ const t = i/15; DUST_COL.push([0.32 + 0.68*t, 0.02 + 0.13*t*t, 0.015 + 0.06*t*t]); }
