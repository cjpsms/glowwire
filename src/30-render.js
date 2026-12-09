// ======================================================================
// Renderer: scene, chunk shader, sky, sun/moon, clouds, bloom, particles
// ======================================================================
const $ = id => document.getElementById(id);
const canvas = $('c');
let renderer;
try { renderer = new THREE.WebGLRenderer({canvas, antialias:false, powerPreference:'high-performance'}); }
catch (e){ const el = $('err'); el.textContent = 'เบราว์เซอร์นี้เปิด WebGL ไม่ได้ เกมต้องใช้การ์ดจอผ่าน WebGL ลองเปิดใน Chrome หรือ Firefox ที่เปิดการเร่งด้วยฮาร์ดแวร์ไว้'; el.classList.remove('hidden'); $('loading').classList.add('hidden'); throw e; }
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
renderer.toneMapping = THREE.NoToneMapping;
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.setClearColor(0x000000, 1);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(70, innerWidth/innerHeight, 0.05, 400);
camera.rotation.order = 'YXZ';

const atlasTex = new THREE.CanvasTexture(atlasCanvas);
atlasTex.magFilter = THREE.NearestFilter; atlasTex.minFilter = THREE.NearestFilter; atlasTex.generateMipmaps = false;

const UNI = {
  map:{value:atlasTex}, uDay:{value:1}, uSkyTint:{value:new THREE.Vector3(1,1,1)}, uBloom:{value:0},
  uFog:{value:new THREE.Color(0.6,0.75,1)}, uFogRange:{value:new THREE.Vector2(90,120)}, uGamma:{value:0.5},
};
const CHUNK_VS = `
attribute vec3 light; attribute float emit; attribute vec3 tint;
varying vec2 vUv; varying vec3 vL; varying float vE; varying vec3 vT; varying float vDist;
void main(){ vUv = uv; vL = light; vE = emit; vT = tint; vec4 mv = modelViewMatrix * vec4(position,1.0); vDist = length(mv.xyz); gl_Position = projectionMatrix * mv; }`;
const CHUNK_FS = `
uniform sampler2D map; uniform float uDay, uBloom, uAlphaTest, uGamma; uniform vec3 uSkyTint, uFog; uniform vec2 uFogRange;
varying vec2 vUv; varying vec3 vL; varying float vE; varying vec3 vT; varying float vDist;
float bright(float l){ float c = l / (4.0 - 3.0*l); return mix(c, l, uGamma); }
void main(){
  vec4 t = texture2D(map, vUv); if (t.a < uAlphaTest) discard;
  vec3 base = t.rgb * vT;
  if (uBloom > 0.5){ gl_FragColor = vec4(base * vE, t.a); return; }
  float sky = bright(vL.x) * uDay; float bl = bright(vL.y);
  vec3 lc = max(uSkyTint * sky, vec3(1.0, 0.82, 0.6) * bl);
  lc = max(lc, vec3(0.045, 0.045, 0.06));
  vec3 col = base * lc * vL.z;
  col = mix(col, base, clamp(vE, 0.0, 1.0));
  float f = smoothstep(uFogRange.x, uFogRange.y, vDist);
  gl_FragColor = vec4(mix(col, uFog, f), t.a);
}`;
function chunkMaterial(alphaTest, transparent){
  return new THREE.ShaderMaterial({ uniforms: Object.assign({}, UNI, {uAlphaTest:{value:alphaTest}}), vertexShader: CHUNK_VS, fragmentShader: CHUNK_FS,
    transparent, depthWrite: !transparent, side: THREE.FrontSide });
}
const matSolid = chunkMaterial(0.5, false);
const matTrans = chunkMaterial(0.02, true);
const matEntity = chunkMaterial(0.5, false);

// ---------- section meshes ----------
const secMeshes = new Map(); // si -> {s, t}
const secGroup = new THREE.Group(); scene.add(secGroup);
function applySection(si, outs){
  let m = secMeshes.get(si);
  if (!m){ m = {s:new THREE.Mesh(new THREE.BufferGeometry(), matSolid), t:new THREE.Mesh(new THREE.BufferGeometry(), matTrans)}; m.t.renderOrder = 2; secGroup.add(m.s, m.t); secMeshes.set(si, m); }
  m.s.geometry.dispose(); m.t.geometry.dispose();
  m.s.geometry = toGeometry(outs[0]); m.t.geometry = toGeometry(outs[1]);
  m.s.visible = outs[0].i.length > 0; m.t.visible = outs[1].i.length > 0;
}
function rebuildSections(budgetMs){
  if (!secDirty.size) return 0;
  const t0 = performance.now(); const cx = camera.position.x, cz = camera.position.z, cy = camera.position.y;
  const list = [...secDirty].map(si => { const sx = si % NSX, sz = Math.floor(si/NSX)%NSX, sy = Math.floor(si/(NSX*NSX)); return [si, (sx*16+8-cx)**2 + (sz*16+8-cz)**2 + (sy*16+8-cy)**2]; }).sort((a,b)=>a[1]-b[1]);
  let n = 0;
  for (const [si] of list){
    secDirty.delete(si); applySection(si, buildSection(si)); n++;
    if (performance.now() - t0 > budgetMs) break;
  }
  return n;
}

// ---------- sky ----------
const skyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false,
  uniforms: {top:{value:new THREE.Color()}, hor:{value:new THREE.Color()}, glow:{value:new THREE.Color()}, sunDir:{value:new THREE.Vector3()}},
  vertexShader: `varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: `uniform vec3 top, hor, glow, sunDir; varying vec3 vD;
    void main(){ float h = vD.y; vec3 c = mix(hor, top, smoothstep(-0.02, 0.45, h));
      float s = max(dot(normalize(vec3(vD.x,0.,vD.z)), normalize(vec3(sunDir.x,0.,sunDir.z))), 0.);
      c += glow * pow(s, 6.0) * smoothstep(0.5, 0.0, abs(h-0.05));
      if (h < -0.05) c = mix(c, hor*0.55, smoothstep(-0.05, -0.4, h));
      gl_FragColor = vec4(c,1.); }`
});
const skyMesh = new THREE.Mesh(new THREE.SphereGeometry(380, 24, 12), skyMat); skyMesh.renderOrder = -10; scene.add(skyMesh);
function pixelSprite(size, fn){ const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d'); fn(g, size); const t = new THREE.CanvasTexture(c); t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; return t; }
const sunTex = pixelSprite(16, (g)=>{ g.fillStyle='#fff6c8'; g.fillRect(0,0,16,16); g.fillStyle='#ffe680'; g.fillRect(0,0,16,2); g.fillRect(0,14,16,2); g.fillRect(0,0,2,16); g.fillRect(14,0,2,16); g.fillStyle='#ffffff'; g.fillRect(4,4,8,8); });
const moonTex = pixelSprite(16, (g)=>{ g.fillStyle='#d9dde8'; g.fillRect(0,0,16,16); g.fillStyle='#aeb4c4'; for (const [x,y,w] of [[3,3,3],[9,6,4],[5,10,2],[11,12,2]]) g.fillRect(x,y,w,w); });
const sunMesh = new THREE.Mesh(new THREE.PlaneGeometry(46,46), new THREE.MeshBasicMaterial({map:sunTex, fog:false, depthWrite:false, transparent:true, blending:THREE.AdditiveBlending}));
const moonMesh = new THREE.Mesh(new THREE.PlaneGeometry(34,34), new THREE.MeshBasicMaterial({map:moonTex, fog:false, depthWrite:false, transparent:true}));
sunMesh.renderOrder = moonMesh.renderOrder = -9;
const celestial = new THREE.Group(); celestial.add(sunMesh, moonMesh); scene.add(celestial);
sunMesh.position.set(0, 0, -300); moonMesh.position.set(0, 0, 300); moonMesh.rotation.y = Math.PI;
const starGeo = new THREE.BufferGeometry(); { const R = rng(5); const a = []; for (let i=0;i<900;i++){ const u = R()*2-1, t = R()*Math.PI*2, s = Math.sqrt(1-u*u); a.push(s*Math.cos(t)*330, Math.abs(u)*330, s*Math.sin(t)*330); } starGeo.setAttribute('position', new THREE.Float32BufferAttribute(a,3)); }
const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({color:0xffffff, size:1.6, sizeAttenuation:false, transparent:true, opacity:0, depthWrite:false, fog:false}));
stars.renderOrder = -9; celestial.add(stars);

// flat clouds
const cloudMat = new THREE.MeshBasicMaterial({color:0xffffff, transparent:true, opacity:0.82, depthWrite:false, fog:false});
const clouds = (() => {
  const R = rng(77); const N = 40, CELL = 12, grid = [];
  const vn = (()=>{ const g=[]; for (let i=0;i<11*11;i++) g.push(R()); return (x,y)=>{ const fx=x/N*10, fy=y/N*10, ix=Math.floor(fx), iy=Math.floor(fy), tx=fx-ix, ty=fy-iy; const v=(a,b)=>g[(b%11)*11+(a%11)]; return (v(ix,iy)*(1-tx)+v(ix+1,iy)*tx)*(1-ty)+(v(ix,iy+1)*(1-tx)+v(ix+1,iy+1)*tx)*ty; }; })();
  for (let z=0;z<N;z++) for (let x=0;x<N;x++) grid[z*N+x] = vn(x,z) + R()*0.18 > 0.62;
  const p = [], idx = []; const T = 4;
  const quad = (a,b,c,d) => { const o = p.length/3; p.push(...a,...b,...c,...d); idx.push(o,o+1,o+2,o,o+2,o+3); };
  for (let z=0;z<N;z++) for (let x=0;x<N;x++){ if (!grid[z*N+x]) continue; const x0=x*CELL, x1=x0+CELL, z0=z*CELL, z1=z0+CELL;
    quad([x0,T,z1],[x1,T,z1],[x1,T,z0],[x0,T,z0]); quad([x0,0,z0],[x1,0,z0],[x1,0,z1],[x0,0,z1]);
    if (!grid[z*N+((x+1)%N)]) quad([x1,0,z1],[x1,0,z0],[x1,T,z0],[x1,T,z1]);
    if (!grid[z*N+((x+N-1)%N)]) quad([x0,0,z0],[x0,0,z1],[x0,T,z1],[x0,T,z0]);
    if (!grid[((z+1)%N)*N+x]) quad([x0,0,z1],[x1,0,z1],[x1,T,z1],[x0,T,z1]);
    if (!grid[((z+N-1)%N)*N+x]) quad([x1,0,z0],[x0,0,z0],[x0,T,z0],[x1,T,z0]); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p,3)); g.setIndex(idx);
  const grp = new THREE.Group(); for (let i=-1;i<=1;i++) for (let j=-1;j<=1;j++){ const m = new THREE.Mesh(g, cloudMat); m.position.set(i*N*CELL, 0, j*N*CELL); grp.add(m); }
  grp.position.y = H + 44; grp.userData.span = N*CELL; scene.add(grp); return grp;
})();

// ground beyond the build area
const outerGround = (() => {
  const t = new THREE.CanvasTexture(TILES.grass_top.c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestMipmapLinearFilter;
  const mat = new THREE.ShaderMaterial({ uniforms: Object.assign({}, UNI, {gmap:{value:t}}),
    vertexShader: `varying vec2 vW; varying float vDist; void main(){ vec4 w = modelMatrix*vec4(position,1.); vW = w.xz; vec4 mv = viewMatrix*w; vDist = length(mv.xyz); gl_Position = projectionMatrix*mv; }`,
    fragmentShader: `uniform sampler2D gmap; uniform float uDay, uGamma; uniform vec3 uSkyTint, uFog; uniform vec2 uFogRange; varying vec2 vW; varying float vDist;
      void main(){ vec3 b = texture2D(gmap, fract(vW)).rgb; vec3 col = b * max(uSkyTint*uDay, vec3(0.045)); float f = smoothstep(uFogRange.x, uFogRange.y, vDist); gl_FragColor = vec4(mix(col, uFog, f), 1.); }` });
  const g = new THREE.Group(); const S = 900;
  for (const [x,z,w,d] of [[-S,-S,2*S+W,S],[-S,W,2*S+W,S],[-S,0,S,W],[W,0,S,W]]){
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w,d), mat); m.rotation.x = -Math.PI/2; m.position.set(x+w/2, GROUND, z+d/2); g.add(m); }
  scene.add(g); return g;
})();

// selection outline
const outline = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1,1,1)), new THREE.LineBasicMaterial({color:0x000000, transparent:true, opacity:0.75}));
outline.visible = false; scene.add(outline);

// ---------- particles ----------
const PMAX = 4000;
const pGeo = new THREE.BufferGeometry();
const pPos = new Float32Array(PMAX*3), pCol = new Float32Array(PMAX*3), pSize = new Float32Array(PMAX), pShape = new Float32Array(PMAX), pGlow = new Float32Array(PMAX);
const pVel = new Float32Array(PMAX*3), pLife = new Float32Array(PMAX), pGrav = new Float32Array(PMAX), pMax = new Float32Array(PMAX);
pGeo.setAttribute('position', new THREE.BufferAttribute(pPos,3)); pGeo.setAttribute('pcol', new THREE.BufferAttribute(pCol,3));
pGeo.setAttribute('psize', new THREE.BufferAttribute(pSize,1)); pGeo.setAttribute('pshape', new THREE.BufferAttribute(pShape,1)); pGeo.setAttribute('pglow', new THREE.BufferAttribute(pGlow,1));
const pMat = new THREE.ShaderMaterial({ transparent:true, depthWrite:false, uniforms:{uBloom:UNI.uBloom, uScale:{value:600}, uDay:UNI.uDay},
  vertexShader: `attribute vec3 pcol; attribute float psize, pshape, pglow; varying vec3 vC; varying float vS, vG;
    void main(){ vC = pcol; vS = pshape; vG = pglow; vec4 mv = modelViewMatrix*vec4(position,1.); gl_PointSize = psize * 600.0 / -mv.z; gl_Position = projectionMatrix*mv; }`,
  fragmentShader: `uniform float uBloom, uDay; varying vec3 vC; varying float vS, vG;
    void main(){ vec2 q = gl_PointCoord; if (vS > 0.5){ vec2 h = q - vec2(0.36,0.72); bool head = dot(h*vec2(1.0,1.4),h*vec2(1.0,1.4)) < 0.05; bool stem = q.x > 0.5 && q.x < 0.62 && q.y < 0.72 && q.y > 0.1; bool flag = q.y < 0.24 && q.x > 0.5 && q.x < 0.85; if (!(head||stem||flag)) discard; }
      if (uBloom > 0.5){ gl_FragColor = vec4(vC*vG, 1.); return; }
      vec3 c = vG > 0.0 ? vC : vC * max(uDay, 0.25); gl_FragColor = vec4(c, 1.); }` });
const particles = new THREE.Points(pGeo, pMat); particles.frustumCulled = false; scene.add(particles);
let pNext = 0;
for (let i=0;i<PMAX;i++) pPos[i*3+1] = -999;
function spawnP(x,y,z, vx,vy,vz, col, size, life, grav=0, glow=0, shape=0){
  const i = pNext; pNext = (pNext+1) % PMAX;
  pPos[i*3]=x; pPos[i*3+1]=y; pPos[i*3+2]=z; pVel[i*3]=vx; pVel[i*3+1]=vy; pVel[i*3+2]=vz;
  pCol[i*3]=col[0]; pCol[i*3+1]=col[1]; pCol[i*3+2]=col[2]; pSize[i]=size; pLife[i]=life; pMax[i]=life; pGrav[i]=grav; pGlow[i]=glow; pShape[i]=shape;
}
function updateParticles(dt){
  for (let i=0;i<PMAX;i++){
    if (pLife[i] <= 0) continue;
    pLife[i] -= dt; if (pLife[i] <= 0){ pPos[i*3+1] = -999; continue; }
    pVel[i*3+1] -= pGrav[i]*dt;
    let nx = pPos[i*3]+pVel[i*3]*dt, ny = pPos[i*3+1]+pVel[i*3+1]*dt, nz = pPos[i*3+2]+pVel[i*3+2]*dt;
    if (pGrav[i] > 0 && opaqueAt(Math.floor(nx), Math.floor(ny), Math.floor(nz))){ pVel[i*3]*=0.5; pVel[i*3+2]*=0.5; pVel[i*3+1]=0; ny = pPos[i*3+1]; }
    pPos[i*3]=nx; pPos[i*3+1]=ny; pPos[i*3+2]=nz;
  }
  pGeo.attributes.position.needsUpdate = true; pGeo.attributes.pcol.needsUpdate = true; pGeo.attributes.psize.needsUpdate = true; pGeo.attributes.pshape.needsUpdate = true; pGeo.attributes.pglow.needsUpdate = true;
}
function breakParticles(x,y,z,id){
  const t = B[id]; const tn = t.shape==='cube' ? cubeTexFor(id, getSt(x,y,z) || defaultState(id))[2] : (typeof t.tex === 'string' ? t.tex : 'stone');
  const avg = (TILES[tn] || TILES.stone).avg;
  for (let i=0;i<22;i++){ const f = 0.75 + Math.random()*0.4; spawnP(x+0.2+Math.random()*0.6, y+0.2+Math.random()*0.6, z+0.2+Math.random()*0.6, (Math.random()-0.5)*3, Math.random()*3+1, (Math.random()-0.5)*3, [avg[0]*f, avg[1]*f, avg[2]*f], 0.09, 0.5+Math.random()*0.5, 14); }
}

// ---------- bloom (only emissive things) ----------
const rtOpts = {type: THREE.HalfFloatType, samples: 4};
const bloomComposer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(innerWidth, innerHeight, rtOpts));
bloomComposer.renderToScreen = false;
bloomComposer.addPass(new RenderPass(scene, camera));
const bloomPass = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.5, 0.38, 0.0);
bloomComposer.addPass(bloomPass);
const mixPass = new ShaderPass(new THREE.ShaderMaterial({
  uniforms: {baseTexture:{value:null}, bloomTexture:{value:bloomComposer.renderTarget2.texture}, uStr:{value:1}},
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: `uniform sampler2D baseTexture, bloomTexture; uniform float uStr; varying vec2 vUv; void main(){ gl_FragColor = vec4(texture2D(baseTexture,vUv).rgb + texture2D(bloomTexture,vUv).rgb*uStr, 1.); }`,
}), 'baseTexture');
mixPass.needsSwap = true;
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(innerWidth, innerHeight, rtOpts));
composer.addPass(new RenderPass(scene, camera));
composer.addPass(mixPass);
const BLACK = new THREE.MeshBasicMaterial({color:0x000000, fog:false});
const hideInBloom = [skyMesh, celestial, clouds, outerGround, outline];
function renderFrame(bloomOn){
  if (bloomOn){
    const vis = hideInBloom.map(o=>o.visible); hideInBloom.forEach(o=>o.visible=false);
    const bg = playerModel.visible; playerModel.visible = false;
    UNI.uBloom.value = 1; bloomComposer.render(); UNI.uBloom.value = 0;
    hideInBloom.forEach((o,i)=>o.visible=vis[i]); playerModel.visible = bg;
    mixPass.uniforms.uStr.value = 1;
  } else mixPass.uniforms.uStr.value = 0;
  composer.render();
}
function onResize(){ camera.aspect = innerWidth/innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight); bloomComposer.setSize(innerWidth, innerHeight); ovCanvas.width = innerWidth; ovCanvas.height = innerHeight; }
addEventListener('resize', ()=>onResize());

// ---------- player model (third person) ----------
const playerModel = (() => {
  const g = new THREE.Group(); const mk = (w,h,d,col,x,y,z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w,h,d), new THREE.MeshBasicMaterial({color:col})); m.position.set(x,y,z); g.add(m); return m; };
  const parts = {
    head: mk(0.5,0.5,0.5,0xe0b48a,0,1.55,0), hair: mk(0.52,0.16,0.52,0x2b2018,0,1.78,0),
    body: mk(0.5,0.7,0.26,0xd4782c,0,0.95,0),
    armL: mk(0.22,0.7,0.24,0xd4782c,-0.36,0.95,0), armR: mk(0.22,0.7,0.24,0xd4782c,0.36,0.95,0),
    legL: mk(0.24,0.65,0.25,0x3b4560,-0.13,0.32,0), legR: mk(0.24,0.65,0.25,0x3b4560,0.13,0.32,0),
  };
  for (const k of ['armL','armR','legL','legR']){ const m = parts[k]; m.geometry.translate(0,-0.3,0); m.position.y += 0.3; }
  g.userData.parts = parts; g.visible = false; scene.add(g); return g;
})();

// ---------- icons (3D cubes rendered into images) ----------
const ICONS = {};
function renderIcons(){
  const size = 64; const rt = new THREE.WebGLRenderTarget(size, size); const buf = new Uint8Array(size*size*4);
  const iscene = new THREE.Scene(); const cam = new THREE.OrthographicCamera(-0.92,0.92,0.92,-0.92,0.1,10);
  cam.position.set(2.2, 1.8, 2.2); cam.lookAt(0,0,0);
  const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d'); const img = g.createImageData(size,size);
  const prevClear = renderer.getClearAlpha(); renderer.setClearColor(0x000000, 0);
  const uDay = UNI.uDay.value, fog = UNI.uFogRange.value.clone(); UNI.uDay.value = 1; UNI.uFogRange.value.set(1e5, 2e5);
  for (const it of ITEMS){
    if (it.sprite){ const s = document.createElement('canvas'); s.width = s.height = 16; s.getContext('2d').drawImage(SPR[it.sprite],0,0); ICONS[it.key] = s.toDataURL(); continue; }
    let st = defaultState(it.block); const d = B[it.block];
    if (st && 'f' in st && d.shape==='model') st.f = d.piston ? UP : S;
    if (d.name==='observer') st.f = S;
    const geo = singleBlockGeometry(it.block, st, [1,0]); geo.translate(-0.5,-0.5,-0.5);
    const mesh = new THREE.Mesh(geo, matEntity); iscene.add(mesh);
    renderer.setRenderTarget(rt); renderer.clear(); renderer.render(iscene, cam); renderer.readRenderTargetPixels(rt,0,0,size,size,buf);
    for (let y=0;y<size;y++) for (let x=0;x<size*4;x++) img.data[(size-1-y)*size*4 + x] = buf[y*size*4 + x];
    g.putImageData(img,0,0); ICONS[it.key] = c.toDataURL();
    iscene.remove(mesh); geo.dispose();
  }
  renderer.setRenderTarget(null); renderer.setClearColor(0x000000, prevClear); UNI.uDay.value = uDay; UNI.uFogRange.value.copy(fog);
}

// overlay canvas (power numbers, sign text is in 3D)
const ovCanvas = $('ov'); ovCanvas.width = innerWidth; ovCanvas.height = innerHeight; const ov = ovCanvas.getContext('2d');
