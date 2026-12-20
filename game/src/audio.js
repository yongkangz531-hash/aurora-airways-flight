// audio.js — fully synthesized WebAudio: engine growl, wind rush, stall
// horn, objective chimes, touchdown thump, success fanfare. No audio files.

let ctx = null, engineOsc = null, engineGain = null, windGain = null, master = null;

export function initAudio() {
  if (ctx) { if (ctx.state === "suspended") ctx.resume(); return; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
  } catch { return; }
  master = ctx.createGain();
  master.gain.value = 0.5;
  master.connect(ctx.destination);

  // Engine: two detuned saws through a lowpass, pitch follows throttle.
  engineOsc = ctx.createOscillator();
  engineOsc.type = "sawtooth";
  engineOsc.frequency.value = 55;
  const sub = ctx.createOscillator();
  sub.type = "square";
  sub.frequency.value = 28;
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 420;
  engineGain = ctx.createGain();
  engineGain.gain.value = 0;
  engineOsc.connect(filter); sub.connect(filter);
  filter.connect(engineGain); engineGain.connect(master);
  engineOsc.start(); sub.start();
  engineOsc._sub = sub; engineOsc._filter = filter;

  // Wind: filtered noise, gain follows airspeed.
  const len = ctx.sampleRate * 2;
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  const noise = ctx.createBufferSource();
  noise.buffer = buffer; noise.loop = true;
  const band = ctx.createBiquadFilter();
  band.type = "bandpass"; band.frequency.value = 700; band.Q.value = 0.6;
  windGain = ctx.createGain(); windGain.gain.value = 0;
  noise.connect(band); band.connect(windGain); windGain.connect(master);
  noise.start();
}

// Called every frame while flying.
export function updateAudio(throttle, speed, stalled, flying) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const rpm = flying ? 48 + throttle * 95 : 0;
  engineOsc.frequency.setTargetAtTime(Math.max(30, rpm), t, 0.08);
  engineOsc._sub.frequency.setTargetAtTime(Math.max(15, rpm / 2), t, 0.08);
  engineOsc._filter.frequency.setTargetAtTime(300 + throttle * 900, t, 0.1);
  engineGain.gain.setTargetAtTime(flying ? 0.05 + throttle * 0.11 : 0, t, 0.1);
  windGain.gain.setTargetAtTime(flying ? Math.min(0.16, speed / 700) : 0, t, 0.15);
  if (stalled && flying && Math.random() < 0.12) beep(880, 0.09, 0.05, "square");
}

function beep(freq, dur, vol, type = "sine", when = 0) {
  if (!ctx) return;
  const t = ctx.currentTime + when;
  const osc = ctx.createOscillator(), g = ctx.createGain();
  osc.type = type; osc.frequency.value = freq;
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g); g.connect(master);
  osc.start(t); osc.stop(t + dur + 0.02);
}

export function chime() { beep(1318, 0.16, 0.09); beep(1760, 0.22, 0.09, "sine", 0.09); }
export function click() { beep(660, 0.05, 0.05, "triangle"); }
export function shutter() { beep(2200, 0.04, 0.07, "square"); beep(1500, 0.05, 0.06, "square", 0.06); }
export function thump(hard) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator(), g = ctx.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(hard ? 90 : 65, t);
  osc.frequency.exponentialRampToValueAtTime(34, t + 0.22);
  g.gain.setValueAtTime(hard ? 0.34 : 0.2, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.26);
  osc.connect(g); g.connect(master);
  osc.start(t); osc.stop(t + 0.3);
}
export function fanfare(grade) {
  const base = grade === "S" ? [523, 659, 784, 1046, 1318] : [523, 659, 784, 1046];
  base.forEach((f, i) => beep(f, 0.34, 0.09, "triangle", i * 0.13));
}
export function warning() { beep(440, 0.14, 0.07, "square"); beep(440, 0.14, 0.07, "square", 0.2); }
// Gear/flap transit clunk and the rescue winch whir.
export function clunk() { thump(false); beep(180, 0.12, 0.06, "triangle", 0.03); }
export function winch() { for (let i = 0; i < 5; i++) beep(520 + i * 90, 0.1, 0.045, "triangle", i * 0.11); }
