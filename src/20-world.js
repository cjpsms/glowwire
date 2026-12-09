// ======================================================================
// World storage + Lighting (block light and sky light 0-15, flood fill)
// ======================================================================
const NCELL = W*W*H;
const ids = new Uint16Array(NCELL), skyL = new Uint8Array(NCELL), blkL = new Uint8Array(NCELL);
const states = new Map();
const IX = (x,y,z) => (y*W + z)*W + x;
const inB = (x,y,z) => x>=0 && x<W && z>=0 && z<W && y>=0 && y<H;
const unIX = i => { const x = i % W, z = Math.floor(i / W) % W, y = Math.floor(i / (W*W)); return [x,y,z]; };
function getId(x,y,z){ if (y<0) return BI.bedrock; return inB(x,y,z) ? ids[IX(x,y,z)] : AIR; }
function getSt(x,y,z){ return inB(x,y,z) ? (states.get(IX(x,y,z)) || null) : null; }
function opaqueAt(x,y,z){ if (y<0) return true; return inB(x,y,z) && isOpaque[ids[IX(x,y,z)]]===1; }

// ---------- dirty sections ----------
const secDirty = new Set();
const secIndex = (sx,sy,sz) => sx + sz*NSX + sy*NSX*NSX;
function markSecAround(x,y,z){
  const x0=Math.max(0,(x-1)>>4), x1=Math.min(NSX-1,(x+1)>>4), y0=Math.max(0,(y-1)>>4), y1=Math.min(NSY-1,(y+1)>>4), z0=Math.max(0,(z-1)>>4), z1=Math.min(NSX-1,(z+1)>>4);
  for (let sy=y0;sy<=y1;sy++) for (let sz=z0;sz<=z1;sz++) for (let sx=x0;sx<=x1;sx++) secDirty.add(secIndex(sx,sy,sz));
}
function markSecBox(x0,y0,z0,x1,y1,z1){
  for (let sy=Math.max(0,(y0-1)>>4); sy<=Math.min(NSY-1,(y1+1)>>4); sy++) for (let sz=Math.max(0,(z0-1)>>4); sz<=Math.min(NSX-1,(z1+1)>>4); sz++) for (let sx=Math.max(0,(x0-1)>>4); sx<=Math.min(NSX-1,(x1+1)>>4); sx++) secDirty.add(secIndex(sx,sy,sz));
}

// ---------- raw set (no redstone updates) ----------
let worldDirty = false;
function setRaw(x,y,z,id,st){
  if (!inB(x,y,z)) return;
  const i = IX(x,y,z); const oid = ids[i], ost = states.get(i);
  ids[i] = id; if (st) states.set(i, st); else states.delete(i);
  markSecAround(x,y,z); worldDirty = true;
  onRawSet(i, id);
  const ol = blockLight(oid, ost), nl = blockLight(id, st);
  if (isOpaque[oid] !== isOpaque[id]) queueLight(x,y,z,true);
  else if (ol !== nl) queueLight(x,y,z,false);
}

// ---------- light ----------
const lightQ = [];   // {x0..,sky}
function queueLight(x,y,z,sky){ lightQ.push({x0:x-15,y0:y-15,z0:z-15,x1:x+15,y1:y+15,z1:z+15,sky}); }
const LQ = new Int32Array(1 << 21);
function relightBlock(x0,y0,z0,x1,y1,z1){
  x0=Math.max(0,x0); y0=Math.max(0,y0); z0=Math.max(0,z0); x1=Math.min(W-1,x1); y1=Math.min(H-1,y1); z1=Math.min(W-1,z1);
  let qh = 0, qt = 0;
  for (let y=y0;y<=y1;y++) for (let z=z0;z<=z1;z++){ let i = IX(x0,y,z); for (let x=x0;x<=x1;x++,i++){
    const id = ids[i]; let e = 0; const l = B[id].light; if (l) e = typeof l==='function' ? (states.has(i) ? l(states.get(i)) : 0) : l;
    blkL[i] = e; if (e > 1) LQ[qt++] = i; } }
  const seedOut = (x,y,z) => { if (inB(x,y,z)){ const i = IX(x,y,z); if (blkL[i] > 1) LQ[qt++] = i; } };
  for (let y=y0;y<=y1;y++) for (let z=z0;z<=z1;z++){ seedOut(x0-1,y,z); seedOut(x1+1,y,z); }
  for (let y=y0;y<=y1;y++) for (let x=x0;x<=x1;x++){ seedOut(x,y,z0-1); seedOut(x,y,z1+1); }
  for (let z=z0;z<=z1;z++) for (let x=x0;x<=x1;x++){ seedOut(x,y0-1,z); seedOut(x,y1+1,z); }
  while (qh < qt){
    const i = LQ[qh++]; const v = blkL[i] - 1; if (v <= 0) continue;
    const x = i % W, z = Math.floor(i / W) % W, y = Math.floor(i / (W*W));
    for (let d=0; d<6; d++){
      const nx=x+DIRS[d][0], ny=y+DIRS[d][1], nz=z+DIRS[d][2];
      if (nx<x0||nx>x1||ny<y0||ny>y1||nz<z0||nz>z1) continue;
      const n = IX(nx,ny,nz); if (isOpaque[ids[n]] || blkL[n] >= v) continue;
      blkL[n] = v; LQ[qt++] = n;
    }
  }
  markSecBox(x0,y0,z0,x1,y1,z1);
}
function relightSky(x0,z0,x1,z1){
  x0=Math.max(0,x0); z0=Math.max(0,z0); x1=Math.min(W-1,x1); z1=Math.min(W-1,z1);
  let qh=0, qt=0;
  for (let z=z0;z<=z1;z++) for (let x=x0;x<=x1;x++){ let s = 15; for (let y=H-1;y>=0;y--){ const i = IX(x,y,z); if (isOpaque[ids[i]]) s = 0; skyL[i] = s; } }
  for (let z=z0;z<=z1;z++) for (let x=x0;x<=x1;x++) for (let y=H-1;y>=0;y--){
    const i = IX(x,y,z); if (skyL[i] !== 15) continue;
    let need = false;
    for (const d of [0,1,3,4,5]){ const nx=x+DIRS[d][0], ny=y+DIRS[d][1], nz=z+DIRS[d][2]; if (!inB(nx,ny,nz)) continue; const n = IX(nx,ny,nz); if (!isOpaque[ids[n]] && skyL[n] < 14){ need = true; break; } }
    if (need) LQ[qt++] = i;
  }
  const seedOut = (x,y,z) => { if (inB(x,y,z)){ const i = IX(x,y,z); if (skyL[i] > 1) LQ[qt++] = i; } };
  for (let y=0;y<H;y++){ for (let z=z0;z<=z1;z++){ seedOut(x0-1,y,z); seedOut(x1+1,y,z); } for (let x=x0;x<=x1;x++){ seedOut(x,y,z0-1); seedOut(x,y,z1+1); } }
  while (qh < qt){
    const i = LQ[qh++]; const v = skyL[i] - 1; if (v <= 0) continue;
    const x = i % W, z = Math.floor(i / W) % W, y = Math.floor(i / (W*W));
    for (let d=0; d<6; d++){
      const nx=x+DIRS[d][0], ny=y+DIRS[d][1], nz=z+DIRS[d][2];
      if (nx<x0||nx>x1||nz<z0||nz>z1||ny<0||ny>=H) continue;
      const n = IX(nx,ny,nz); if (isOpaque[ids[n]] || skyL[n] >= v) continue;
      skyL[n] = v; LQ[qt++] = n;
    }
  }
  markSecBox(x0,0,z0,x1,H-1,z1);
}
function processLight(){
  if (!lightQ.length) return;
  let list = lightQ.splice(0);
  if (list.length > 10){ // merge into one box
    const u = {x0:1e9,y0:1e9,z0:1e9,x1:-1e9,y1:-1e9,z1:-1e9,sky:false};
    for (const b of list){ u.x0=Math.min(u.x0,b.x0); u.y0=Math.min(u.y0,b.y0); u.z0=Math.min(u.z0,b.z0); u.x1=Math.max(u.x1,b.x1); u.y1=Math.max(u.y1,b.y1); u.z1=Math.max(u.z1,b.z1); u.sky = u.sky || b.sky; }
    list = [u];
  }
  for (const b of list){ if (b.sky) relightSky(b.x0,b.z0,b.x1,b.z1); relightBlock(b.x0,b.y0,b.z0,b.x1,b.y1,b.z1); }
}
function relightAll(){ lightQ.length = 0; relightSky(0,0,W-1,W-1); relightBlock(0,0,0,W-1,H-1,W-1); }

// ======================================================================
// Mesher: sections of 16x16x16, face culling, smooth light + AO
// ======================================================================
const FACE = [
  {n:[1,0,0],  c:[[1,0,1],[1,0,0],[1,1,0],[1,1,1]]},
  {n:[-1,0,0], c:[[0,0,0],[0,0,1],[0,1,1],[0,1,0]]},
  {n:[0,1,0],  c:[[0,1,1],[1,1,1],[1,1,0],[0,1,0]]},
  {n:[0,-1,0], c:[[0,0,0],[1,0,0],[1,0,1],[0,0,1]]},
  {n:[0,0,1],  c:[[0,0,1],[1,0,1],[1,1,1],[0,1,1]]},
  {n:[0,0,-1], c:[[1,0,0],[0,0,0],[0,1,0],[1,1,0]]},
];
const FACE_SHADE = [0.6, 0.6, 1.0, 0.5, 0.8, 0.8];
const AO_CURVE = [0.5, 0.68, 0.84, 1.0];
const FKEY = ['e','w','up','down','s','n'];
function faceUV(d, lx, ly, lz){
  switch (d){ case 0: return [1-lz, ly]; case 1: return [lz, ly]; case 2: return [lx, 1-lz]; case 3: return [lx, lz]; case 4: return [lx, ly]; default: return [1-lx, ly]; }
}
function atlasUV(name, u, v){
  const t = TILES[name] || TILES.white; const i = t.i, col = i % ATLAS_N, row = Math.floor(i / ATLAS_N);
  u = clamp(u, 0.002, 0.998); v = clamp(v, 0.002, 0.998);
  return [(col*16 + u*16)/ATLAS_PX, 1 - (row*16 + (1-v)*16)/ATLAS_PX];
}
function boxTex(t, d){
  if (typeof t === 'string') return t;
  return t[FKEY[d]] ?? ((d===2||d===3) ? (t.side ?? t.all) : (t.side ?? t.all)) ?? 'white';
}
class MeshOut { constructor(){ this.p=[]; this.u=[]; this.l=[]; this.e=[]; this.t=[]; this.i=[]; } }
const lightAt = (x,y,z) => inB(x,y,z) ? [skyL[IX(x,y,z)], blkL[IX(x,y,z)]] : [y>=H ? 15 : 0, 0];

function emitCube(out, x,y,z, id, st, fixedLight){
  const tex = cubeTexFor(id, st); const d0 = B[id];
  const emit = d0.emitFace ? (+d0.emitFace(st) || 0) : (d0.emit || 0);
  const glass = !d0.opaque;
  for (let d=0; d<6; d++){
    const f = FACE[d]; const nx=x+f.n[0], ny=y+f.n[1], nz=z+f.n[2];
    if (!fixedLight){
      if (ny < 0) continue;
      if (inB(nx,ny,nz)){ const nid = ids[IX(nx,ny,nz)]; if (isOpaque[nid]) continue; if (d0.cullSame && nid===id) continue; }
      else if (ny < GROUND) continue;
    }
    const base = out.p.length/3; const ax = d>>1, t1 = (ax+1)%3, t2 = (ax+2)%3; const aos = [];
    for (let k=0;k<4;k++){
      const c = f.c[k];
      out.p.push(x+c[0], y+c[1], z+c[2]);
      const uv = atlasUV(tex[d], ...faceUV(d, c[0], c[1], c[2])); out.u.push(uv[0], uv[1]);
      let sky, bl, ao = 3;
      if (fixedLight){ sky = fixedLight[0]; bl = fixedLight[1]; }
      else {
        const o = [nx,ny,nz]; const s1=[0,0,0], s2=[0,0,0]; s1[t1] = c[t1] ? 1 : -1; s2[t2] = c[t2] ? 1 : -1;
        const pB=[o[0]+s1[0],o[1]+s1[1],o[2]+s1[2]], pC=[o[0]+s2[0],o[1]+s2[1],o[2]+s2[2]], pD=[o[0]+s1[0]+s2[0],o[1]+s1[1]+s2[1],o[2]+s1[2]+s2[2]];
        const oB = opaqueAt(...pB), oC = opaqueAt(...pC), oD = opaqueAt(...pD);
        if (!glass) ao = (oB && oC) ? 0 : 3 - (oB + oC + oD);
        const LA = lightAt(...o); let ss = LA[0], bb = LA[1], n = 1;
        if (!oB){ const L = lightAt(...pB); ss+=L[0]; bb+=L[1]; n++; }
        if (!oC){ const L = lightAt(...pC); ss+=L[0]; bb+=L[1]; n++; }
        if (!oD && !(oB && oC)){ const L = lightAt(...pD); ss+=L[0]; bb+=L[1]; n++; }
        sky = ss/n/15; bl = bb/n/15;
      }
      aos.push(ao);
      out.l.push(sky, bl, FACE_SHADE[d]*AO_CURVE[ao]); out.e.push(emit); out.t.push(1,1,1);
    }
    if (aos[0]+aos[2] < aos[1]+aos[3]) out.i.push(base,base+1,base+3, base+1,base+2,base+3);
    else out.i.push(base,base+1,base+2, base,base+2,base+3);
  }
}
const _v3 = new THREE.Vector3(), _n3 = new THREE.Vector3(), _nm3 = new THREE.Matrix3();
function emitModel(out, x,y,z, id, st, fixedLight){
  const def = B[id]; const boxes = def.model(st, x,y,z); if (!boxes) return;
  const own = fixedLight ? null : lightAt(x,y,z);
  for (const b of boxes){
    const M = b.m; if (M) _nm3.getNormalMatrix(M);
    const tint = b.tint || [1,1,1], emit = b.emit || 0;
    for (let d=0; d<6; d++){
      if (b.faces==='updown' && d!==2 && d!==3) continue;
      const f = FACE[d];
      const vs = []; const uvs = [];
      for (const c of f.c){
        const lx = c[0]?b.b[0]:b.a[0], ly = c[1]?b.b[1]:b.a[1], lz = c[2]?b.b[2]:b.a[2];
        _v3.set(lx,ly,lz); if (M) _v3.applyMatrix4(M); vs.push([_v3.x,_v3.y,_v3.z]);
        uvs.push(atlasUV(boxTex(b.t, d), ...faceUV(d, lx, ly, lz)));
      }
      _n3.set(f.n[0],f.n[1],f.n[2]); if (M) _n3.applyMatrix3(_nm3).normalize();
      // boundary face against an opaque neighbor: skip; else pick light sample
      let L = own;
      const an = Math.abs(_n3.x) > 0.99 ? 0 : Math.abs(_n3.y) > 0.99 ? 1 : Math.abs(_n3.z) > 0.99 ? 2 : -1;
      if (an >= 0 && !fixedLight){
        const sgn = (an===0?_n3.x:an===1?_n3.y:_n3.z) > 0 ? 1 : 0;
        if (vs.every(v => Math.abs(v[an]-sgn) < 1e-4)){
          const dd = an*2 + (sgn ? 0 : 1); const nx=x+DIRS[dd][0], ny=y+DIRS[dd][1], nz=z+DIRS[dd][2];
          if (opaqueAt(nx,ny,nz)) continue;
          L = lightAt(nx,ny,nz);
        }
      }
      const shade = _n3.x*_n3.x*0.6 + _n3.z*_n3.z*0.8 + (_n3.y>0 ? _n3.y*_n3.y : _n3.y*_n3.y*0.5);
      const sky = fixedLight ? fixedLight[0] : L[0]/15, bl = fixedLight ? fixedLight[1] : L[1]/15;
      const base = out.p.length/3;
      for (let k=0;k<4;k++){ out.p.push(x+vs[k][0], y+vs[k][1], z+vs[k][2]); out.u.push(uvs[k][0], uvs[k][1]); out.l.push(sky, bl, shade); out.e.push(emit); out.t.push(tint[0],tint[1],tint[2]); }
      out.i.push(base,base+1,base+2, base,base+2,base+3);
    }
  }
}
function emitBlock(outS, outT, x,y,z, id, st, fixedLight){
  const def = B[id]; if (def.shape === 'none') return;
  const out = def.render === 'trans' ? outT : outS;
  if (def.shape === 'cube') emitCube(out, x,y,z, id, st, fixedLight); else emitModel(out, x,y,z, id, st, fixedLight);
}
function toGeometry(o, geo){
  const g = geo || new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(o.p,3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(o.u,2));
  g.setAttribute('light', new THREE.Float32BufferAttribute(o.l,3));
  g.setAttribute('emit', new THREE.Float32BufferAttribute(o.e,1));
  g.setAttribute('tint', new THREE.Float32BufferAttribute(o.t,3));
  g.setIndex(o.i); g.computeBoundingSphere();
  return g;
}
function buildSection(si){
  const sx = si % NSX, sz = Math.floor(si / NSX) % NSX, sy = Math.floor(si / (NSX*NSX));
  const S0 = new MeshOut(), T0 = new MeshOut();
  for (let y=sy*16; y<sy*16+16; y++) for (let z=sz*16; z<sz*16+16; z++){ let i = IX(sx*16,y,z); for (let x=sx*16; x<sx*16+16; x++, i++){
    const id = ids[i]; if (id === AIR) continue;
    emitBlock(S0, T0, x,y,z, id, states.get(i));
  } }
  return [S0, T0];
}
function singleBlockGeometry(id, st, light=[1,0]){ const S0 = new MeshOut(), T0 = new MeshOut(); emitBlock(S0, T0, 0,0,0, id, st, light);
  // merge both into one for previews
  const off = S0.p.length/3; for (const k of ['p','u','l','e','t']) S0[k].push(...T0[k]); S0.i.push(...T0.i.map(v=>v+off)); return toGeometry(S0); }
