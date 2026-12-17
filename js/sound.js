// Ambiance sonore (décision 11) : sons de la nature, pas de musique.
// Tout est synthétisé en WebAudio (aucun échantillon externe) : vent filtré,
// bruissement de feuilles, chants d'oiseaux, ronronnement (23), crépitement
// du feu quand on est près (27), coup de machette (21).
// Démarrage au premier geste de l'utilisateur (règle navigateur), volume doux.
export function creerAmbiance() {
  let ctx = null, master = null, muet = false, feuGain = null, demarre = false;

  function bruitBuffer() {
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let dernier = 0;
    for (let i = 0; i < len; i++) { // bruit rose approximé
      const blanc = Math.random() * 2 - 1;
      dernier = dernier * 0.94 + blanc * 0.06;
      d[i] = dernier * 3.2;
    }
    return buf;
  }
  function sourceBruit() {
    const s = ctx.createBufferSource();
    s.buffer = bruitBuffer(); s.loop = true; return s;
  }

  function demarrer() {
    if (demarre) { ctx?.resume(); return; }
    demarre = true;
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain(); master.gain.value = muet ? 0 : 0.55;
    master.connect(ctx.destination);

    // Vent : bruit filtré passe-bas, souffle lent
    const vent = sourceBruit();
    const ventFiltre = ctx.createBiquadFilter(); ventFiltre.type = 'lowpass'; ventFiltre.frequency.value = 420;
    const ventGain = ctx.createGain(); ventGain.gain.value = 0.10;
    vent.connect(ventFiltre).connect(ventGain).connect(master); vent.start();
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.07;
    const lfoGain = ctx.createGain(); lfoGain.gain.value = 0.045;
    lfo.connect(lfoGain).connect(ventGain.gain); lfo.start();

    // Feuilles : bruit aigu très doux, rafales aléatoires
    const feuilles = sourceBruit();
    const fFiltre = ctx.createBiquadFilter(); fFiltre.type = 'bandpass'; fFiltre.frequency.value = 5200; fFiltre.Q.value = 0.6;
    const fGain = ctx.createGain(); fGain.gain.value = 0.012;
    feuilles.connect(fFiltre).connect(fGain).connect(master); feuilles.start();
    (function rafale() {
      if (!ctx) return;
      const t = ctx.currentTime;
      fGain.gain.cancelScheduledValues(t);
      fGain.gain.setValueAtTime(fGain.gain.value, t);
      fGain.gain.linearRampToValueAtTime(0.008 + Math.random() * 0.03, t + 1.6);
      fGain.gain.linearRampToValueAtTime(0.008, t + 3.4);
      setTimeout(rafale, 2600 + Math.random() * 5200);
    })();

    // Feu de camp : crépitement, gain piloté par la distance (majFeu)
    const feu = sourceBruit();
    const feuFiltre = ctx.createBiquadFilter(); feuFiltre.type = 'lowpass'; feuFiltre.frequency.value = 900;
    feuGain = ctx.createGain(); feuGain.gain.value = 0;
    feu.connect(feuFiltre).connect(feuGain).connect(master); feu.start();
    (function crepite() {
      if (!ctx) return;
      if (feuGain.gain.value > 0.004 && Math.random() < 0.75) {
        const t = ctx.currentTime;
        const pop = ctx.createBufferSource(); pop.buffer = bruitBuffer();
        const pf = ctx.createBiquadFilter(); pf.type = 'bandpass';
        pf.frequency.value = 1400 + Math.random() * 2200; pf.Q.value = 6;
        const pg = ctx.createGain();
        pg.gain.setValueAtTime(0.16 * Math.random(), t);
        pg.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
        pop.connect(pf).connect(pg).connect(master); pop.start(t); pop.stop(t + 0.08);
      }
      setTimeout(crepite, 90 + Math.random() * 420);
    })();

    // Oiseaux : petites phrases sifflées, espacées
    (function oiseau() {
      if (!ctx) return;
      const t0 = ctx.currentTime + 0.05;
      const base = 2400 + Math.random() * 1800;
      const notes = 2 + Math.floor(Math.random() * 4);
      const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      const g = ctx.createGain(); g.gain.value = 0.045;
      if (pan) { pan.pan.value = Math.random() * 1.6 - 0.8; g.connect(pan).connect(master); }
      else g.connect(master);
      let t = t0;
      for (let i = 0; i < notes; i++) {
        const osc = ctx.createOscillator(); osc.type = 'sine';
        const f = base * (0.9 + Math.random() * 0.35);
        osc.frequency.setValueAtTime(f, t);
        osc.frequency.exponentialRampToValueAtTime(f * (1.12 + Math.random() * 0.25), t + 0.07);
        osc.frequency.exponentialRampToValueAtTime(f * 0.94, t + 0.14);
        const ng = ctx.createGain();
        ng.gain.setValueAtTime(0, t);
        ng.gain.linearRampToValueAtTime(1, t + 0.02);
        ng.gain.linearRampToValueAtTime(0, t + 0.15);
        osc.connect(ng).connect(g); osc.start(t); osc.stop(t + 0.17);
        t += 0.17 + Math.random() * 0.12;
      }
      setTimeout(oiseau, 1800 + Math.random() * 6500);
    })();
  }

  return {
    demarrer,
    get demarre() { return demarre; },
    setMuet(v) { muet = v; if (master) master.gain.value = v ? 0 : 0.55; },
    majFeu(distance) { // 0..1 selon proximité du feu le plus proche
      if (feuGain) feuGain.gain.setTargetAtTime(Math.max(0, 0.13 * (1 - distance / 9)), ctx.currentTime, 0.4);
    },
    ronronner(duree = 3.2) {
      if (!ctx) return;
      const t = ctx.currentTime;
      const osc = ctx.createOscillator(); osc.type = 'sawtooth'; osc.frequency.value = 52;
      const filtre = ctx.createBiquadFilter(); filtre.type = 'lowpass'; filtre.frequency.value = 220;
      const g = ctx.createGain(); g.gain.value = 0;
      const tremolo = ctx.createOscillator(); tremolo.frequency.value = 23;
      const tg = ctx.createGain(); tg.gain.value = 0.035;
      tremolo.connect(tg).connect(g.gain);
      g.gain.linearRampToValueAtTime(0.07, t + 0.4);
      g.gain.setValueAtTime(0.07, t + duree - 0.6);
      g.gain.linearRampToValueAtTime(0, t + duree);
      osc.connect(filtre).connect(g).connect(master);
      osc.start(t); tremolo.start(t); osc.stop(t + duree); tremolo.stop(t + duree);
    },
    coupMachette() {
      if (!ctx) return;
      const t = ctx.currentTime;
      const s = sourceBruit();
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.1;
      f.frequency.setValueAtTime(3200, t);
      f.frequency.exponentialRampToValueAtTime(700, t + 0.16);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.22, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
      s.connect(f).connect(g).connect(master); s.start(t); s.stop(t + 0.25);
    },
    pas(course) {
      if (!ctx || Math.random() < 0.4) return;
      const t = ctx.currentTime;
      const s = sourceBruit();
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 500;
      const g = ctx.createGain();
      g.gain.setValueAtTime(course ? 0.05 : 0.03, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
      s.connect(f).connect(g).connect(master); s.start(t); s.stop(t + 0.1);
    },
  };
}
