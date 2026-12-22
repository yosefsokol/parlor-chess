/* Small synthesized sound effects (Web Audio), so no audio files are needed. */
'use strict';
(function () {
  let ctx = null;
  let muted = false;
  function ac() {
    if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  function tone(freq, dur, type = 'sine', gain = 0.08, when = 0) {
    if (muted) return;
    try {
      const a = ac();
      const o = a.createOscillator(), g = a.createGain();
      o.type = type; o.frequency.value = freq;
      g.gain.setValueAtTime(gain, a.currentTime + when);
      g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + when + dur);
      o.connect(g); g.connect(a.destination);
      o.start(a.currentTime + when); o.stop(a.currentTime + when + dur + 0.02);
    } catch (e) { /* audio unavailable */ }
  }
  // A short filtered burst of noise: reads as wood on wood.
  function knock(gain = 0.22, freq = 900, dur = 0.06, when = 0) {
    if (muted) return;
    try {
      const a = ac();
      const n = Math.floor(a.sampleRate * dur);
      const buf = a.createBuffer(1, n, a.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3);
      const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
      s.buffer = buf; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 1.4;
      g.gain.value = gain;
      s.connect(f); f.connect(g); g.connect(a.destination);
      s.start(a.currentTime + when);
    } catch (e) { /* audio unavailable */ }
  }
  const SFX = {
    setMuted(m) { muted = m; },
    isMuted() { return muted; },
    move() { knock(0.26, 700); tone(180, 0.06, 'sine', 0.05); },
    capture() { knock(0.32, 1100, 0.07); knock(0.2, 600, 0.06, 0.035); },
    castle() { knock(0.24, 700); knock(0.22, 760, 0.06, 0.11); },
    check() { knock(0.24, 800); tone(880, 0.09, 'triangle', 0.05, 0.02); tone(660, 0.14, 'triangle', 0.045, 0.1); },
    promote() { knock(0.24, 700); [660, 880, 1100].forEach((f, i) => tone(f, 0.1, 'triangle', 0.045, 0.04 + i * 0.07)); },
    illegal() { tone(150, 0.12, 'sawtooth', 0.03); },
    win() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.28, 'triangle', 0.07, i * 0.15)); },
    lose() { [392, 330, 262].forEach((f, i) => tone(f, 0.26, 'triangle', 0.06, i * 0.17)); },
    draw() { tone(523, 0.25, 'triangle', 0.06); tone(523, 0.3, 'triangle', 0.05, 0.22); },
    click() { tone(700, 0.03, 'triangle', 0.03); },
    message() { tone(620, 0.05, 'sine', 0.035); tone(880, 0.07, 'sine', 0.03, 0.05); },
  };
  window.SFX = SFX;
})();
