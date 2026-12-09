// ======================================================================
// Audio: everything synthesized with Web Audio
// ======================================================================
let actx = null, master = null, noiseBuf = null;
function audio(){
  if (!actx){ try { actx = new AudioContext(); master = actx.createGain(); master.gain.value = settings.vol/100; master.connect(actx.destination);
    noiseBuf = actx.createBuffer(1, actx.sampleRate, actx.sampleRate); const d = noiseBuf.getChannelData(0); for (let i=0;i<d.length;i++) d[i] = Math.random()*2-1; } catch(e){ return null; } }
  if (actx.state === 'suspended') actx.resume();
  return actx;
}
function distGain(x,y,z){ if (x===undefined) return 1; const d = Math.hypot(x+0.5-P.x, y+0.5-(P.y+1.6), z+0.5-P.z); return Math.max(0, 1 - d/32); }
function osc(type, f0, f1, dur, vol, delay=0, dest){
  const a = audio(); if (!a || vol<=0) return; const t = a.currentTime + delay;
  const o = a.createOscillator(), g = a.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); if (f1 && f1!==f0) o.frequency.exponentialRampToValueAtTime(f1, t+dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t+0.005); g.gain.exponentialRampToValueAtTime(0.0001, t+dur);
  o.connect(g).connect(dest || master); o.start(t); o.stop(t+dur+0.05);
}
function noise(dur, vol, type='bandpass', f=1200, q=1, delay=0, fEnd){
  const a = audio(); if (!a || vol<=0) return; const t = a.currentTime + delay;
  const s = a.createBufferSource(); s.buffer = noiseBuf; const fl = a.createBiquadFilter(); fl.type = type; fl.frequency.setValueAtTime(f, t); if (fEnd) fl.frequency.exponentialRampToValueAtTime(fEnd, t+dur); fl.Q.value = q;
  const g = a.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t+dur);
  s.connect(fl).connect(g).connect(master); s.start(t, Math.random()*0.5); s.stop(t+dur+0.05);
}
const MAT_SND = {
  stone: (v,p)=>{ noise(0.12, 0.35*v, 'bandpass', 900*p, 0.8); osc('triangle', 160*p, 90*p, 0.08, 0.12*v); },
  wood:  (v,p)=>{ noise(0.1, 0.3*v, 'bandpass', 500*p, 1.5); osc('sine', 220*p, 140*p, 0.1, 0.18*v); },
  glass: (v,p)=>{ noise(0.08, 0.25*v, 'highpass', 3000*p, 0.7); osc('sine', 1800*p, 1700*p, 0.25, 0.06*v); osc('sine', 2600*p, 2500*p, 0.18, 0.04*v); },
  grass: (v,p)=>{ noise(0.14, 0.3*v, 'lowpass', 1400*p, 0.6); },
  sand:  (v,p)=>{ noise(0.16, 0.3*v, 'bandpass', 2400*p, 0.5); },
  gravel:(v,p)=>{ for (let i=0;i<3;i++) noise(0.05, 0.25*v, 'bandpass', (900+Math.random()*900)*p, 1, i*0.025); },
  metal: (v,p)=>{ noise(0.08, 0.25*v, 'bandpass', 2000*p, 2); osc('square', 640*p, 600*p, 0.18, 0.04*v); osc('sine', 1280*p, 1250*p, 0.3, 0.05*v); },
  wool:  (v,p)=>{ noise(0.12, 0.25*v, 'lowpass', 600*p, 0.4); },
  slime: (v,p)=>{ osc('sine', 300*p, 120*p, 0.15, 0.2*v); noise(0.08, 0.15*v, 'lowpass', 700*p); },
};
function sfxMat(mat, v, p){ (MAT_SND[mat] || MAT_SND.stone)(v, p); }
function sfxPlace(id){ sfxMat(B[id].snd, 0.9, 1.0); }
function sfxBreak(id){ sfxMat(B[id].snd, 1.0, 0.8); }
function sfxStep(mat){ sfxMat(mat, 0.35, 1.1 + Math.random()*0.1); }
function sfx(name, x,y,z, extra){
  const v = distGain(x,y,z); if (v<=0) return;
  switch (name){
    case 'click_on': osc('square', 820, 760, 0.05, 0.12*v); noise(0.03, 0.15*v, 'highpass', 3000); break;
    case 'click_off': osc('square', 640, 600, 0.05, 0.1*v); noise(0.03, 0.12*v, 'highpass', 2500); break;
    case 'lever': osc('square', extra ? 900 : 700, extra ? 850 : 650, 0.04, 0.12*v); noise(0.04, 0.2*v, 'bandpass', 2500, 2); break;
    case 'piston_out': noise(0.22, 0.35*v, 'lowpass', 1800, 0.7, 0, 400); osc('sawtooth', 120, 70, 0.18, 0.08*v); break;
    case 'piston_in': noise(0.2, 0.3*v, 'lowpass', 900, 0.7, 0, 2000); osc('sawtooth', 90, 130, 0.16, 0.07*v); break;
    case 'fizz': noise(0.4, 0.25*v, 'highpass', 4000, 0.5); break;
    case 'fuse': noise(1.2, 0.18*v, 'highpass', 5000, 0.5, 0, 2000); break;
    case 'boom': noise(1.6, 0.9*v, 'lowpass', 1400, 0.5, 0, 60); osc('sine', 70, 30, 1.0, 0.6*v); break;
    case 'door': sfxMat('wood', v, extra ? 1.0 : 0.85); osc('triangle', extra ? 300 : 260, extra ? 360 : 200, 0.25, 0.06*v); break;
    case 'iron_door': sfxMat('metal', v, extra ? 0.7 : 0.6); break;
    case 'bulb': osc('sine', 1200, 1500, 0.08, 0.08*v); break;
    case 'craft': noise(0.1, 0.25*v, 'bandpass', 1400, 1.5); osc('square', 300, 200, 0.08, 0.05*v); break;
    case 'thunder': noise(2.8, 0.9*v + 0.25, 'lowpass', 900, 0.4, 0, 50); osc('sine', 55, 30, 2.0, 0.5); noise(0.25, 0.7, 'highpass', 2500, 0.5); break;
    case 'sculk': osc('sine', 300, 900, 0.25, 0.08*v); osc('triangle', 1400, 700, 0.2, 0.04*v); break;
    case 'throw': noise(0.12, 0.2*v, 'bandpass', 1800, 1, 0, 900); break;
    case 'target': osc('triangle', 520, 380, 0.12, 0.15*v); noise(0.05, 0.2*v, 'lowpass', 900); break;
    case 'rail': noise(0.06, 0.12*v, 'bandpass', 2600, 4); osc('square', 1200, 1150, 0.03, 0.02*v); break;
  }
}
// instruments by block below (own synth recipes)
function instrumentFor(id){
  const d = B[id]; const n = d.name;
  if (d.snd==='wood' || n.startsWith('log') || n.startsWith('planks')) return 'bass';
  if (n==='sand' || n==='gravel') return 'snare';
  if (n==='glass' || n.startsWith('glass_') || n==='sea_lantern') return 'hat';
  if (n==='stone' || n.includes('cobble') || n.includes('brick') || n==='obsidian' || n==='deepslate' || n==='bedrock' || n==='quartz_block' || n==='sandstone' || n==='smooth_stone') return 'kick';
  if (n==='clay') return 'flute';
  if (n==='gold_block') return 'bell';
  if (n.startsWith('wool_')) return 'guitar';
  if (n==='iron_block') return 'xylo';
  if (n==='emerald_block') return 'didgeridoo';
  if (n==='glowstone') return 'banjo';
  if (n==='diamond_block' || n==='lapis_block' || n==='copper_bulb') return 'pling';
  return 'harp';
}
const INSTR_TH = {harp:'พิณ', bass:'เบส', snare:'กลองสแนร์', hat:'ไฮแฮท', kick:'กลองเบส', flute:'ขลุ่ย', bell:'ระฆังแก้ว', guitar:'กีตาร์', xylo:'ระนาด', didgeridoo:'ดิดเจอริดู', banjo:'แบนโจ', pling:'เปียโนไฟฟ้า'};
function noteFreq(n){ return 370 * Math.pow(2, (n-12)/12); }  // n=12 is F#4
function playInstrument(inst, n, v){
  const f = noteFreq(n);
  switch (inst){
    case 'harp': osc('triangle', f, f, 0.9, 0.22*v); osc('sine', f*2, f*2, 0.4, 0.06*v); break;
    case 'bass': osc('triangle', f/4, f/4, 0.6, 0.35*v); osc('sine', f/2, f/2, 0.3, 0.1*v); break;
    case 'snare': noise(0.18, 0.4*v, 'bandpass', 1800 + n*60, 0.7); osc('triangle', 200, 160, 0.08, 0.1*v); break;
    case 'hat': noise(0.06, 0.35*v, 'highpass', 6000 + n*80, 0.7); break;
    case 'kick': osc('sine', 160 + n*6, 45, 0.25, 0.5*v); break;
    case 'flute': osc('sine', f*2, f*2, 0.7, 0.2*v); osc('sine', f*4, f*4, 0.3, 0.03*v); break;
    case 'bell': osc('sine', f*2, f*2, 1.6, 0.18*v); osc('sine', f*2*2.76, f*2*2.76, 0.8, 0.06*v); break;
    case 'guitar': osc('sawtooth', f/2, f/2, 0.6, 0.1*v); osc('triangle', f, f, 0.4, 0.08*v); break;
    case 'xylo': osc('sine', f*2, f*2, 0.35, 0.3*v); osc('sine', f*8, f*8, 0.08, 0.06*v); break;
    case 'didgeridoo': osc('sawtooth', f/4, f/4, 0.9, 0.12*v); break;
    case 'banjo': osc('square', f, f, 0.35, 0.08*v); osc('triangle', f*2, f*2, 0.25, 0.1*v); break;
    case 'pling': osc('sine', f, f, 0.9, 0.22*v); osc('square', f*2, f*2, 0.12, 0.04*v); break;
  }
}
const NOTE_NAMES = ['F#','G','G#','A','A#','B','C','C#','D','D#','E','F'];
function noteColor(n){ const h = n/24; const c = new THREE.Color().setHSL((0.33 - h*0.9 + 1) % 1, 0.9, 0.55); return [c.r, c.g, c.b]; }
function playNoteBlock(x,y,z,n){
  if (getId(x,y+1,z) !== AIR) return;       // needs air above
  const v = distGain(x,y,z); playInstrument(instrumentFor(getId(x,y-1,z)), n, v);
  spawnP(x+0.5, y+1.2, z+0.5, 0, 1.1, 0, noteColor(n), 0.35, 0.8, 0, 0.6, 1);
}
function ringBell(x,y,z){ const v = distGain(x,y,z); osc('sine', 880, 880, 2.2, 0.25*v); osc('sine', 880*2.4, 880*2.4, 1.2, 0.08*v); osc('sine', 880*0.5, 880*0.5, 1.6, 0.08*v); }
