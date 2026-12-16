/* NOYAU — audio procédural : effets et musique adaptative (WebAudio). */
/* ---------- Sons ---------- */
const Sound = {
  ctx: null, enabled: true, master: null,
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      this.ctx = new AC(); this.master = this.ctx.createGain(); this.master.gain.value = 0.35;
      this.master.connect(this.ctx.destination); this.startMusic();
    } catch (e) {}
  },
  tone(freq, dur, type = 'sine', vol = 0.1, delay = 0, freqEnd = null) {
    if (!this.enabled || !this.ctx) return;
    try {
      const t0 = this.ctx.currentTime + delay;
      const o = this.ctx.createOscillator(), g = this.ctx.createGain();
      o.type = type; o.frequency.setValueAtTime(freq, t0);
      if (freqEnd !== null) o.frequency.exponentialRampToValueAtTime(freqEnd, t0 + dur);
      g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(vol, t0 + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); g.connect(this.master); o.start(t0); o.stop(t0 + dur + 0.02);
    } catch (e) {}
  },
  place() { this.tone(380, 0.12, 'triangle', 0.1); this.tone(520, 0.15, 'triangle', 0.09, 0.05); },
  kill() { this.tone(760, 0.06, 'triangle', 0.05); },
  leak() { this.tone(200, 0.25, 'sawtooth', 0.13, 0, 90); },
  wave() { this.tone(440, 0.1, 'triangle', 0.1); this.tone(660, 0.12, 'triangle', 0.09, 0.08); this.tone(880, 0.16, 'triangle', 0.1, 0.16); },
  upgrade() { [520, 660, 880].forEach((f, i) => this.tone(f, 0.09, 'triangle', 0.1, i * 0.06)); },
  sell() { this.tone(400, 0.09, 'triangle', 0.1); this.tone(280, 0.14, 'triangle', 0.09, 0.06); },
  victory() { [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.3, 'triangle', 0.12, i * 0.13)); },
  defeat() { [392, 294, 220, 165].forEach((f, i) => this.tone(f, 0.35, 'triangle', 0.12, i * 0.17)); },
  error() { this.tone(130, 0.12, 'square', 0.09, 0, 90); },
  zap() { this.tone(1400, 0.12, 'sawtooth', 0.045, 0, 300); this.tone(2100, 0.07, 'square', 0.025, 0.02, 700); },
  spore() { this.tone(520, 0.18, 'sine', 0.05, 0, 880); },
  meteor() { this.tone(90, 0.6, 'sawtooth', 0.16, 0, 38); this.tone(220, 0.35, 'triangle', 0.1, 0.02, 60); },
  nova() { [880, 1174, 1568].forEach((f,i)=>this.tone(f,0.35,'sine',0.07,i*0.07)); },
  blessing() { [523,659,784,1046].forEach((f,i)=>this.tone(f,0.4,'triangle',0.08,i*0.09)); },
  roar() { this.tone(110, 0.7, 'sawtooth', 0.16, 0, 65); this.tone(165, 0.6, 'square', 0.08, 0.05, 82); },
  draft() { [659,880,1174].forEach((f,i)=>this.tone(f,0.25,'triangle',0.09,i*0.08)); },
  shieldBreak() { this.tone(1800, 0.18, 'triangle', 0.08, 0, 500); },
  musicGain: null, musicTimer: null, musicStep: 0, intensity: 0,
  setIntensity(v) { this.intensity = Math.max(0, Math.min(1, v)); },
  startMusic() {
    if (!this.ctx || this.musicTimer) return;
    try {
      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = this.enabled ? 0.16 : 0;
      this.musicGain.connect(this.master);
      const chords = [[220,261.6,329.6],[174.6,220,261.6],[196,246.9,293.7],[164.8,196,246.9]];
      const penta = [440,523.25,587.33,659.25,783.99,880];
      const tick = () => {
        if (!this.ctx) return;
        const step = this.musicStep++;
        if (step % 4 === 0) {
          const chord = chords[(step/4|0) % chords.length];
          for (const f of chord) {
            const o=this.ctx.createOscillator(), g=this.ctx.createGain();
            o.type='sine'; o.frequency.value=f;
            const t0=this.ctx.currentTime;
            g.gain.setValueAtTime(0,t0); g.gain.linearRampToValueAtTime(0.035,t0+1.2);
            g.gain.linearRampToValueAtTime(0,t0+7.6);
            o.connect(g); g.connect(this.musicGain); o.start(t0); o.stop(t0+7.8);
          }
        }
        // Intensité adaptative : arpèges et pouls grave quand la vague presse.
        if (this.intensity > 0.45 && Math.random() < this.intensity) {
          const o=this.ctx.createOscillator(), g=this.ctx.createGain();
          o.type='sine'; o.frequency.value=73.4;
          const t0=this.ctx.currentTime;
          g.gain.setValueAtTime(0,t0); g.gain.linearRampToValueAtTime(0.05*this.intensity,t0+0.02);
          g.gain.exponentialRampToValueAtTime(0.0001,t0+0.5);
          o.connect(g); g.connect(this.musicGain); o.start(t0); o.stop(t0+0.55);
        }
        if (Math.random() < 0.4 + this.intensity * 0.45) {
          const f = penta[Math.floor(Math.random()*penta.length)];
          const o=this.ctx.createOscillator(), g=this.ctx.createGain();
          o.type='triangle'; o.frequency.value=f;
          const t0=this.ctx.currentTime;
          g.gain.setValueAtTime(0,t0); g.gain.linearRampToValueAtTime(0.028,t0+0.03);
          g.gain.exponentialRampToValueAtTime(0.0001,t0+1.6);
          o.connect(g); g.connect(this.musicGain); o.start(t0); o.stop(t0+1.7);
        }
      };
      tick();
      this.musicTimer = setInterval(tick, 1900);
    } catch(e) {}
  },
  setMusicEnabled(on) { if (this.musicGain) try { this.musicGain.gain.value = on ? 0.16 : 0; } catch(e){} },
};

