'use strict';
// Allt ljud syntetiseras med Web Audio. Musiken är en egen mörk synthslinga.

const Snd = (() => {
  let ac = null, master, sfx, mus, noiseBuf;
  let musicOn = true, musicTimer = null, nextNote = 0, step = 0, musicLevel = 0;

  function init() {
    if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    ac = new AC();
    master = ac.createGain(); master.gain.value = 0.8; master.connect(ac.destination);
    sfx = ac.createGain(); sfx.gain.value = 0.9; sfx.connect(master);
    mus = ac.createGain(); mus.gain.value = 0.2; mus.connect(master);
    noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  function out(vol, pan, dest) {
    const g = ac.createGain(); g.gain.value = vol;
    if (pan && ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); g.connect(p); p.connect(dest || sfx); }
    else g.connect(dest || sfx);
    return g;
  }
  function noise(t, dur, type, f0, f1, q, vol, pan, dest) {
    const s = ac.createBufferSource(); s.buffer = noiseBuf; s.playbackRate.value = 0.8 + Math.random() * 0.4;
    const f = ac.createBiquadFilter(); f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = ac.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f); f.connect(g); g.connect(out(1, pan, dest));
    s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.02);
  }
  function tone(t, type, f0, f1, dur, vol, pan, dest, attack) {
    const o = ac.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = ac.createGain();
    if (attack) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + attack); }
    else g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(out(1, pan, dest));
    o.start(t); o.stop(t + dur + 0.02);
  }

  function play(name, vol = 1, pan = 0) {
    if (!ac) return; const t = ac.currentTime + 0.005; const v = vol;
    switch (name) {
      case 'pistol': noise(t, 0.2, 'bandpass', 2000, 500, 0.8, 1.0 * v, pan); tone(t, 'sine', 140, 45, 0.14, 0.7 * v, pan); break;
      case 'rifle': noise(t, 0.13, 'bandpass', 2600, 700, 0.7, 0.9 * v, pan); tone(t, 'sine', 160, 50, 0.1, 0.6 * v, pan); break;
      case 'lmg': noise(t, 0.09, 'bandpass', 2300, 800, 0.7, 0.8 * v, pan); tone(t, 'sine', 110, 40, 0.08, 0.6 * v, pan); break;
      case 'eshot': noise(t, 0.18, 'lowpass', 1800, 300, 0.5, 0.7 * v, pan); tone(t, 'sine', 120, 40, 0.1, 0.4 * v, pan); break;
      case 'knife': noise(t, 0.14, 'highpass', 2500, 6000, 0.6, 0.35 * v, pan); break;
      case 'door': noise(t, 0.75, 'lowpass', 500, 180, 1, 0.5 * v, pan); tone(t, 'square', 72, 60, 0.6, 0.05 * v, pan); break;
      case 'pushwall': noise(t, 1.8, 'lowpass', 300, 90, 1, 0.7 * v, pan); tone(t, 'sawtooth', 48, 40, 1.6, 0.06 * v, pan); break;
      case 'pickup': tone(t, 'sine', 880, 1320, 0.09, 0.3 * v); break;
      case 'ammo': tone(t, 'square', 600, 600, 0.04, 0.12 * v); tone(t + 0.05, 'square', 900, 900, 0.05, 0.12 * v); break;
      case 'health': tone(t, 'sine', 520, 780, 0.16, 0.3 * v); tone(t + 0.08, 'sine', 780, 1040, 0.16, 0.2 * v); break;
      case 'treasure': [660, 880, 1100, 1320].forEach((f, i) => tone(t + i * 0.06, 'triangle', f, f, 0.12, 0.25 * v)); break;
      case 'stairs': for (let i = 0; i < 4; i++) { noise(t + i * 0.09, 0.07, 'lowpass', 320, 120, 1, 0.35 * v, pan); tone(t + i * 0.09, 'sine', 90, 60, 0.07, 0.12 * v, pan); } break;
      case 'key': tone(t, 'triangle', 1200, 1200, 0.15, 0.3 * v); tone(t + 0.1, 'triangle', 1600, 1600, 0.25, 0.3 * v); break;
      case 'weapon': [220, 330, 440].forEach(f => tone(t, 'sawtooth', f, f, 0.35, 0.08 * v)); tone(t + 0.15, 'square', 880, 880, 0.2, 0.08 * v); break;
      case 'life': [523, 659, 784, 1046, 1318].forEach((f, i) => tone(t + i * 0.07, 'triangle', f, f, 0.2, 0.25 * v)); break;
      case 'alert': tone(t, 'square', 520, 380, 0.12, 0.12 * v, pan); tone(t + 0.13, 'square', 470, 300, 0.16, 0.12 * v, pan); noise(t, 0.25, 'bandpass', 1200, 800, 2, 0.15 * v, pan); break;
      case 'dog': tone(t, 'square', 340, 200, 0.08, 0.15 * v, pan); tone(t + 0.12, 'square', 320, 190, 0.08, 0.15 * v, pan); break;
      case 'edie': noise(t, 0.5, 'lowpass', 1000, 150, 1, 0.5 * v, pan); tone(t, 'sawtooth', 220, 60, 0.55, 0.1 * v, pan); break;
      case 'dogdie': tone(t, 'square', 600, 140, 0.35, 0.14 * v, pan); break;
      case 'zgroan': { const p = 0.8 + Math.random() * 0.4; tone(t, 'sawtooth', 105 * p, 78 * p, 1.0, 0.09 * v, pan, null, 0.18); tone(t, 'sine', 210 * p, 150 * p, 0.9, 0.05 * v, pan, null, 0.2); noise(t, 0.9, 'lowpass', 520, 180, 2, 0.12 * v, pan); break; }
      case 'zdog': { const p = 0.85 + Math.random() * 0.3; tone(t, 'sawtooth', 150 * p, 95 * p, 0.35, 0.1 * v, pan, null, 0.04); noise(t, 0.4, 'bandpass', 700 * p, 300, 3, 0.25 * v, pan); tone(t + 0.3, 'square', 260 * p, 170 * p, 0.12, 0.08 * v, pan); break; }
      case 'headshot': noise(t, 0.12, 'bandpass', 1400, 400, 1.2, 0.6 * v, pan); tone(t, 'square', 90, 45, 0.1, 0.18 * v, pan); noise(t + 0.05, 0.25, 'lowpass', 600, 120, 1, 0.3 * v, pan); break;
      case 'spit': { const p = 0.9 + Math.random() * 0.2; tone(t, 'sawtooth', 160 * p, 70 * p, 0.3, 0.08 * v, pan, null, 0.03); noise(t + 0.05, 0.28, 'bandpass', 1300 * p, 500, 2, 0.45 * v, pan); break; }
      case 'splat': noise(t, 0.22, 'lowpass', 900, 200, 1.2, 0.4 * v, pan); tone(t, 'sine', 140, 60, 0.18, 0.08 * v, pan); break;
      case 'zbite': noise(t, 0.16, 'bandpass', 900, 300, 1.5, 0.45 * v, pan); tone(t, 'square', 180, 90, 0.12, 0.1 * v, pan); break;
      case 'zdie': noise(t, 0.8, 'lowpass', 700, 90, 1, 0.5 * v, pan); tone(t, 'sawtooth', 120, 38, 0.9, 0.12 * v, pan, null, 0.05); break;
      case 'bossdie': noise(t, 1.5, 'lowpass', 800, 60, 1, 0.8 * v, pan); tone(t, 'sawtooth', 160, 30, 1.6, 0.18 * v, pan); break;
      case 'hurt': tone(t, 'sine', 180, 55, 0.2, 0.6 * v); noise(t, 0.12, 'lowpass', 700, 200, 1, 0.3 * v); break;
      case 'pdie': tone(t, 'sawtooth', 320, 35, 1.3, 0.2 * v); noise(t, 1.0, 'lowpass', 600, 80, 1, 0.4 * v); break;
      case 'locked': tone(t, 'square', 220, 220, 0.09, 0.12 * v); tone(t + 0.11, 'square', 160, 160, 0.14, 0.12 * v); break;
      case 'click': tone(t, 'square', 1400, 1400, 0.02, 0.1 * v); break;
      case 'menu': tone(t, 'triangle', 700, 700, 0.04, 0.15 * v); break;
      case 'exit': [392, 523, 659, 784, 659, 784, 1046].forEach((f, i) => tone(t + i * 0.11, 'triangle', f, f, 0.2, 0.22 * v)); break;
      // tåget: skarvar (två boggier), bromsar, dörrar och signalen före ett utrop
      case 'rail': for (const k of [0, 0.11]) { noise(t + k, 0.09, 'lowpass', 420, 120, 1.2, 0.32 * v); tone(t + k, 'sine', 70, 45, 0.08, 0.16 * v); } break;
      case 'brake': noise(t, 3.2, 'bandpass', 3400, 2600, 9, 0.12 * v); tone(t, 'sine', 2900, 2500, 3.0, 0.02 * v, 0, null, 0.6); break;
      case 'tdoor': noise(t, 0.9, 'highpass', 900, 2400, 0.7, 0.3 * v, pan); tone(t + 0.6, 'square', 160, 120, 0.2, 0.06 * v, pan); break;
      case 'chime': tone(t, 'sine', 784, 784, 0.5, 0.18 * v, 0, null, 0.01); tone(t + 0.35, 'sine', 622, 622, 0.7, 0.18 * v, 0, null, 0.01); break;
      case 'tally': tone(t, 'square', 1000, 1000, 0.02, 0.06 * v); break;
    }
  }

  // dovt mullrande från rälsen medan tåget rullar; level 0 tystar det
  let humSrc = null, humGain = null, humF = null, humL = 0, humTun = false;
  function hum(level, tunnel) {
    if (!ac) return;
    tunnel = !!tunnel; if (Math.abs(level - humL) < 0.02 && tunnel === humTun) return;
    humL = level; humTun = tunnel;
    if (!humSrc) {
      if (level <= 0) return;
      humSrc = ac.createBufferSource(); humSrc.buffer = noiseBuf; humSrc.loop = true;
      humF = ac.createBiquadFilter(); humF.type = 'lowpass'; humF.frequency.value = 160; humF.Q.value = 0.7;
      humGain = ac.createGain(); humGain.gain.value = 0;
      humSrc.connect(humF); humF.connect(humGain); humGain.connect(sfx); humSrc.start();
    }
    const t = ac.currentTime;
    humGain.gain.setTargetAtTime(Math.max(0, level) * (tunnel ? 0.75 : 0.4), t, 0.25);
    humF.frequency.setTargetAtTime(tunnel ? 260 : 90 + 110 * Math.min(1, level), t, 0.3);
  }

  // ---------- Musik ----------
  const NOTE = n => 440 * Math.pow(2, (n - 69) / 12);
  // D-moll: Dm – Bb – Gm – A
  const BASS = [38, 38, 50, 38, 41, 38, 48, 38, 34, 34, 46, 34, 36, 36, 48, 33, 31, 31, 43, 31, 34, 31, 43, 31, 33, 33, 45, 33, 37, 33, 45, 40];
  const CHORDS = [[62, 65, 69], [58, 62, 65], [55, 58, 62], [57, 61, 64]];
  const LEAD = [74, -1, 72, 74, 77, -1, 76, 74, 72, -1, 70, -1, 69, -1, -1, -1, 70, -1, 69, 70, 74, -1, 72, 70, 69, -1, 73, -1, 74, -1, -1, -1];
  function scheduleStep(t) {
    const tr = [0, -2, 3][musicLevel % 3];
    const sixteenth = 60 / 104 / 4;
    const bar = Math.floor(step / 16) % 4;
    if (step % 2 === 0) {
      const n = BASS[(step / 2) % 32] + tr;
      const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = NOTE(n);
      const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 6;
      f.frequency.setValueAtTime(900, t); f.frequency.exponentialRampToValueAtTime(180, t + sixteenth * 1.8);
      const g = ac.createGain(); g.gain.setValueAtTime(0.35, t); g.gain.exponentialRampToValueAtTime(0.001, t + sixteenth * 1.9);
      o.connect(f); f.connect(g); g.connect(mus); o.start(t); o.stop(t + sixteenth * 2);
    }
    if (step % 16 === 0) {
      for (const n of CHORDS[bar]) {
        for (const det of [-6, 6]) {
          const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = NOTE(n + tr - 12); o.detune.value = det;
          const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 700;
          const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.035, t + 0.6); g.gain.exponentialRampToValueAtTime(0.001, t + sixteenth * 16);
          o.connect(f); f.connect(g); g.connect(mus); o.start(t); o.stop(t + sixteenth * 16 + 0.05);
        }
      }
    }
    if (step % 8 === 0) tone(t, 'sine', 120, 42, 0.22, 0.5, 0, mus);
    if (step % 8 === 4) noise(t, 0.14, 'bandpass', 1800, 1200, 0.8, 0.25, 0, mus);
    if (step % 2 === 1) noise(t, 0.03, 'highpass', 8000, 9000, 0.5, 0.06, 0, mus);
    if (Math.floor(step / 64) % 2 === 1) {
      const n = LEAD[step % 32 === 0 ? 0 : (step >> 1) % 32];
      if (step % 2 === 0 && n > 0) tone(t, 'square', NOTE(n + tr), NOTE(n + tr), sixteenth * 1.8, 0.05, 0, mus, 0.01);
    }
    step++;
  }
  function tick() {
    if (!ac || !musicOn) return;
    const sixteenth = 60 / 104 / 4;
    while (nextNote < ac.currentTime + 0.15) { scheduleStep(nextNote); nextNote += sixteenth; }
  }
  function startMusic(level) {
    if (!ac) return; musicLevel = level || 0; step = 0; nextNote = ac.currentTime + 0.1;
    if (!musicTimer) musicTimer = setInterval(tick, 30);
  }
  function stopMusic() { if (musicTimer) { clearInterval(musicTimer); musicTimer = null; } }
  function toggleMusic() { musicOn = !musicOn; if (musicOn) { nextNote = ac ? ac.currentTime + 0.1 : 0; if (!musicTimer) musicTimer = setInterval(tick, 30); } else stopMusic(); return musicOn; }

  return { init, play, hum, startMusic, stopMusic, toggleMusic, get musicOn() { return musicOn; } };
})();
