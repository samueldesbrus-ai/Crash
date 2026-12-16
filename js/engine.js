/* NOYAU — moteur : état, projection, chemins, vagues, combat, pouvoirs, draft, héros, ultimes. */
/* ---------- État ---------- */
const state = {
  levelIdx: 0, gold: 0, lives: 0, wave: 0,
  waveActive: false, waveQueue: [], wavesLaunched: 0,
  enemies: [], towers: [], projectiles: [], particles: [], floatingTexts: [], shockwaves: [],
  coins: [], vignette: 0, shakeT: 0, shakeMag: 0, viewMode: null, backdropInfo: null,
  time: 0, realTime: 0, selectedTowerType: null, selectedExisting: null,
  gameOver: false, won: false, speed: 1, paused: false,
  totalKills: 0, totalGold: 0, banner: null,
  paths: [], buildableSet: new Set(), terrain: [], hoverTile: null,
  unlocked: 0, uiDirty: true, stars: Array(15).fill(0), challengeDone: Array(15).fill(false),
  achievements: {}, persist: null, settings: null, endlessRecord: 0, tutorialSeen: false,
  arcs: [], pendingMeteors: [], targetingPower: null,
  powers: { meteor:{readyAt:0}, nova:{readyAt:0}, blessing:{readyAt:0}, hero:{readyAt:0} },
  overchargeUntil: 0, novaFxT: 0, lastChain: null,
  synergy: { brise:0, poisonSpread:0 }, stats: { healed:0, lastHeal:0, shieldAbsorbed:0 },
  draft: { active:false, choices:[], wave:0 }, bonuses: null, activeBonuses: [],
  specialTiles: [], specialTileMap: {}, fireflies: [], leafT: 0,
  hero: null, selectedHero: false, rally: null,
  relic: { choices: [], pending: false, chosen: null }, relicMods: null,
  challenge: null, weather: 'calm', combo: 0, comboTimer: 0, bestCombo: 0,
  leaksThisWave: 0, perfectEligible: true, perfectWaves: 0,
  biomeZones: [], lavaVents: [], gustT: 0, gust: false,
  ultStats: {}, lastPlacement: null, autoWaveAt: 0, gameCounted: false,
  achievementToast: null, tutorialStep: -1,
  buildTile: null, titleOpen: false, slowmoT: 0, slowmoScale: 1,
};
const camera = { zoom: 1, panX: 0, panY: 0, targetZoom: 1, targetPanX: 0, targetPanY: 0, userMoved: false };
const view = { w: 800, h: 500, dpr: 1 };

/* ---------- Persistance ---------- */
const SAVE_KEY = 'noyau-td-save-v2';
function freshPersist() {
  return { games:0, wins:0, kills:0, gold:0, bosses:0, elites:0, perfect:0,
           bestCombo:0, ultTypes:[], endlessRecord:0 };
}
function freshSettings() {
  return { autoWave:false, reduceShake:false, largeText:false, highContrast:false };
}
function loadSave() {
  const blank = { unlocked:0, lastLevel:0, viewMode:null, stars:Array(15).fill(0),
    challengeDone:Array(15).fill(false), achievements:{}, persist:freshPersist(),
    settings:freshSettings(), tutorialSeen:false };
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return blank;
    const sv = JSON.parse(raw);
    const stars = Array.isArray(sv.stars) ? sv.stars.slice(0,15).map(v => Math.min(3, Math.max(0, v|0))) : [];
    while (stars.length < 15) stars.push(0);
    const challengeDone = Array.isArray(sv.challengeDone)
      ? sv.challengeDone.slice(0,15).map(v => !!v) : [];
    while (challengeDone.length < 15) challengeDone.push(false);
    return { unlocked: Math.min(14, Math.max(0, sv.unlocked | 0)),
             lastLevel: Math.min(15, Math.max(0, sv.lastLevel | 0)),
             viewMode: (sv.viewMode === 'top' || sv.viewMode === 'iso') ? sv.viewMode : null,
             stars, challengeDone,
             achievements: (sv.achievements && typeof sv.achievements === 'object') ? sv.achievements : {},
             persist: { ...freshPersist(), ...(sv.persist || {}) },
             settings: { ...freshSettings(), ...(sv.settings || {}) },
             tutorialSeen: !!sv.tutorialSeen };
  } catch (e) { return blank; }
}
function saveProgress() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(
    { unlocked: state.unlocked, lastLevel: state.levelIdx, viewMode: state.viewMode,
      stars: state.stars, challengeDone: state.challengeDone,
      achievements: state.achievements, persist: state.persist,
      settings: state.settings, tutorialSeen: state.tutorialSeen })); } catch (e) {}
}
function applySettings() {
  try {
    if (document.body && document.body.classList) {
      document.body.classList.toggle('large-text', !!(state.settings && state.settings.largeText));
      document.body.classList.toggle('high-contrast', !!(state.settings && state.settings.highContrast));
    }
  } catch (e) {}
}

/* ---------- Projection isométrique ----------
   Les centres de tuiles sont aux coordonnées entières (gx, gy).
   tileToIso donne des pixels "monde" ; la caméra applique zoom + pan. */
/* Base de projection :
   - paysage / desktop : isométrique classique ;
   - portrait téléphone : grille vue du dessus, transposée
     (gx descend l'écran, gy le traverse) : tuiles carrées non
     déformées, entrée en haut, sortie en bas, carte entière
     visible sans zoom. La version précédente pivotait l'iso en
     losange vertical étiré, illisible (retour Samuel 2026-12-16).
   Les sprites restent verticaux dans les deux cas. */
const PORTRAIT_TILE = 52; // px monde par tuile en vue du dessus
let PORTRAIT = false; // true = vue du dessus (grille transposée), false = iso
let BASIS = { ax: TILE_W / 2, ay: TILE_H / 2, bx: -TILE_W / 2, by: TILE_H / 2 };
/* Orientation de la carte : le choix manuel du bouton « Vue » gagne
   toujours. Sans choix manuel, on suit la forme de l'écran. Tourner
   le téléphone ne change donc plus la vue sous les doigts du joueur
   une fois qu'il a choisi (retour Samuel : rotation accidentelle,
   impossible de revenir). */
function effectiveViewMode() {
  if (state.viewMode === 'top' || state.viewMode === 'iso') return state.viewMode;
  return view.h > view.w * 1.12 ? 'top' : 'iso';
}
function setBasisForView() {
  PORTRAIT = effectiveViewMode() === 'top';
  BASIS = PORTRAIT
    ? { ax: 0, ay: PORTRAIT_TILE, bx: PORTRAIT_TILE, by: 0 }
    : { ax: TILE_W / 2, ay: TILE_H / 2, bx: -TILE_W / 2, by: TILE_H / 2 };
}
function setViewMode(mode, manual = true) {
  state.viewMode = manual ? mode : null;
  setBasisForView();
  invalidateBackdrop();
  fitMapToScreen();
  saveProgress();
  state.uiDirty = true;
  updateUI();
}
function toggleViewMode() {
  const next = effectiveViewMode() === 'top' ? 'iso' : 'top';
  setViewMode(next, true);
  tapFeedback(next === 'top' ? 'Vue du dessus' : 'Vue isométrique');
  return next;
}
function tileToIso(gx, gy, gz = 0) {
  return { x: gx * BASIS.ax + gy * BASIS.bx,
           y: gx * BASIS.ay + gy * BASIS.by - gz * TILE_H };
}
function tileToScreen(gx, gy, gz = 0) {
  const iso = tileToIso(gx, gy, gz);
  return { x: iso.x * camera.zoom + view.w / 2 + camera.panX,
           y: iso.y * camera.zoom + view.h / 2 + camera.panY };
}
function screenToTile(px, py) {
  const ix = (px - view.w / 2 - camera.panX) / camera.zoom;
  const iy = (py - view.h / 2 - camera.panY) / camera.zoom;
  const det = BASIS.ax * BASIS.by - BASIS.ay * BASIS.bx;
  return { x: (ix * BASIS.by - iy * BASIS.bx) / det,
           y: (BASIS.ax * iy - BASIS.ay * ix) / det };
}
function applyCamera() {
  const sh = shakeOffset();
  ctx.setTransform(view.dpr * camera.zoom, 0, 0, view.dpr * camera.zoom,
                   view.dpr * (view.w / 2 + camera.panX + sh.x),
                   view.dpr * (view.h / 2 + camera.panY + sh.y));
}

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

function setupCanvas() {
  const stage = document.getElementById('stage');
  const rect = stage.getBoundingClientRect();
  view.w = Math.max(50, rect.width);
  view.h = Math.max(50, rect.height);
  view.dpr = Math.min(3, window.devicePixelRatio || 1);
  canvas.width = Math.round(view.w * view.dpr);
  canvas.height = Math.round(view.h * view.dpr);
  setBasisForView();
  invalidateBackdrop();
}

/* Cadrage : la carte entière tient dans le stage, sans zoom minimum
   arbitraire (un iPhone 390px exige ~0,42 sur le niveau 1). */
function fitMapToScreen() {
  const level = LEVELS[state.levelIdx];
  const corners = [tileToIso(-0.5, -0.5), tileToIso(level.cols - 0.5, -0.5),
                   tileToIso(level.cols - 0.5, level.rows - 0.5), tileToIso(-0.5, level.rows - 0.5)];
  const xs = corners.map(c => c.x), ys = corners.map(c => c.y);
  const mapW = Math.max(...xs) - Math.min(...xs);
  // Iso : coins vides rognés. Portrait : carte exacte, aucun rognage.
  const mapH = Math.max(...ys) - Math.min(...ys) - (PORTRAIT ? 0 : 44);
  const zoom = Math.min((view.w - 36) / mapW, (view.h - 228) / mapH);
  camera.targetZoom = Math.max(0.15, Math.min(1.15, zoom));
  camera.zoom = camera.targetZoom;
  const cx = (Math.max(...xs) + Math.min(...xs)) / 2;
  const cy = (Math.max(...ys) + Math.min(...ys)) / 2 - (PORTRAIT ? 6 : 14);
  camera.targetPanX = -cx * camera.zoom - 16;
  camera.targetPanY = -cy * camera.zoom - 4;
  camera.panX = camera.targetPanX;
  camera.panY = camera.targetPanY;
  camera.userMoved = false;
}

/* ---------- Chemins ---------- */
function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
}
function generatePath(waypoints) {
  const n = waypoints.length;
  const ext = [waypoints[0], ...waypoints, waypoints[n - 1]];
  const samples = [];
  for (let i = 0; i < ext.length - 3; i++) {
    const p0 = ext[i], p1 = ext[i + 1], p2 = ext[i + 2], p3 = ext[i + 3];
    for (let s = 0; s < 24; s++) {
      const t = s / 24;
      samples.push({ x: catmullRom(p0[0], p1[0], p2[0], p3[0], t),
                     y: catmullRom(p0[1], p1[1], p2[1], p3[1], t) });
    }
  }
  samples.push({ x: waypoints[n - 1][0], y: waypoints[n - 1][1] });
  return samples;
}
function computeDistances(samples) {
  const d = [0];
  for (let i = 1; i < samples.length; i++)
    d.push(d[i - 1] + Math.hypot(samples[i].x - samples[i - 1].x, samples[i].y - samples[i - 1].y));
  return d;
}
function sampleAtDistance(path, dist) {
  const samples = path.samples;
  if (dist <= 0) return { x: samples[0].x, y: samples[0].y, angle: 0 };
  if (dist >= path.total) {
    const last = samples[samples.length - 1], prev = samples[samples.length - 2];
    return { x: last.x, y: last.y, angle: Math.atan2(last.y - prev.y, last.x - prev.x) };
  }
  const distances = path.distances;
  let lo = 0, hi = distances.length - 1;
  while (lo < hi - 1) { const mid = (lo + hi) >> 1; if (distances[mid] <= dist) lo = mid; else hi = mid; }
  const segLen = distances[hi] - distances[lo];
  const t = segLen > 0 ? (dist - distances[lo]) / segLen : 0;
  const a = samples[lo], b = samples[hi];
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, angle: Math.atan2(b.y - a.y, b.x - a.x) };
}
function enemyPos(e) { return sampleAtDistance(e.path, e.d); }

/* ---------- Vagues déterministes ----------
   Composition conçue par gabarits, ordre mélangé par un RNG seedé
   (niveau+vague). L'aperçu affiché est exactement la vague lancée.
   Croissance douce : +~12 % de PV par vague, le niveau ajoute
   surtout des PV (hpm), pas un double scaling budget+PV. */
function getWaveComposition(levelIdx, waveIdx) {
  const level = LEVELS[levelIdx];
  if (levelIdx === ENDLESS_IDX || waveIdx >= 10) {
    // Sans fin : composition procédurale seedée, PV exponentiels.
    const rngE = mulberry32(88000 + waveIdx * 613);
    const hpMultE = 2.05 * Math.pow(1.145, waveIdx) * (1 + waveIdx * 0.02);
    const total = Math.min(58, Math.round(15 + waveIdx * 2.1));
    const bag = [['swarm',26],['fast',18],['armored',13],['flying',12],
                 ['healer',7],['splitter',9],['shielded',9]];
    const compE = [];
    let wsum = bag.reduce((a,b)=>a+b[1],0);
    for (let i=0;i<total;i++) {
      let roll = rngE()*wsum;
      for (const [type,w] of bag) { roll-=w; if (roll<=0) { compE.push(type); break; } }
    }
    const bossesE = waveIdx % 5 === 4 ? 1 + Math.floor(waveIdx/10) : 0;
    for (let i=0;i<bossesE;i++) compE.push('boss');
    const elitesE = compE.map(type => {
      if (type==='boss' || waveIdx<2 || rngE()>0.13) return null;
      const traits = Object.keys(ELITE_TRAITS);
      return traits[Math.floor(rngE()*traits.length)];
    });
    const giantsE = compE.map((type,i)=> type==='boss' && waveIdx%10===9 && i===compE.length-1);
    return { comp: compE, hpMult: hpMultE, elites: elitesE, giants: giantsE };
  }
  // Durcissement évolution majeure : le draft (9 dons), les tuiles
  // spéciales et Tesla/Druide donnent ~+50 % de puissance au joueur ;
  // les PV montent en conséquence, surtout aux niveaux avancés.
  const hpMult = level.hpm * (1 + waveIdx * 0.11) * (1 + levelIdx * 0.03);
  const rng = mulberry32(1000 + levelIdx * 131 + waveIdx * 17);
  const lvlBonus = Math.floor(levelIdx * 0.7); // +0..6 ennemis selon le niveau
  const groups = [];
  const add = (type, count) => { if (count > 0) groups.push({ type, count }); };
  switch (waveIdx) {
    case 0: add('swarm', 8 + lvlBonus); break;
    case 1: add('swarm', 8 + lvlBonus); add('fast', 3); break;
    case 2: add('swarm', 10 + lvlBonus); add('fast', 5); break;
    case 3: add('fast', 7); add('armored', 2 + Math.floor(levelIdx / 3)); add('swarm', 6); break;
    case 4: add('swarm', 8); add('boss', 1); add('fast', 4); break; // vague 5 : boss + escorte
    case 5: add('flying', 6 + Math.floor(levelIdx / 2)); add('swarm', 8 + lvlBonus); add('fast', 4); break;
    case 6: add('armored', 4 + Math.floor(levelIdx / 2)); add('fast', 8); add('flying', 4); break;
    case 7: add('swarm', 14 + lvlBonus); add('flying', 6); add('armored', 3); break;
    case 8: add('fast', 10); add('armored', 5 + Math.floor(levelIdx / 2)); add('flying', 6); break;
    case 9: add('swarm', 10); add('boss', levelIdx >= 5 ? 2 : 1); add('flying', 6); add('armored', 4); break;
  }
  // Nouveaux ennemis à capacités : jamais au niveau 1, proportions
  // croissantes. Ils remplacent une partie de l'essaim (équilibre :
  // la menace monte par les capacités, pas par un mur de PV).
  const trimSwarm = n => { const g = groups.find(g => g.type === 'swarm'); if (g) g.count = Math.max(3, g.count - n); };
  if (levelIdx >= 1 && waveIdx >= 3) { add('healer', 1 + (waveIdx >= 7 ? 1 : 0) + (levelIdx >= 6 && waveIdx >= 8 ? 1 : 0)); trimSwarm(2); }
  if (levelIdx >= 2 && waveIdx >= 2) { add('splitter', 1 + Math.floor(waveIdx / 3) + Math.floor(levelIdx / 4)); trimSwarm(2); }
  if (levelIdx >= 1 && waveIdx >= 5) { add('swarm', levelIdx); add('fast', Math.floor(levelIdx / 2)); }
  if (levelIdx >= 3 && waveIdx >= 4) { add('shielded', 1 + Math.floor((waveIdx - 2) / 3) + Math.floor(levelIdx / 5)); trimSwarm(2); }
  // Ordre d'apparition : groupes entrelacés de façon déterministe,
  // boss toujours en fin de vague (sauf escorte derrière lui en vague 5).
  const comp = [];
  const pool = groups.filter(g => g.type !== 'boss').map(g => ({ ...g }));
  const bosses = groups.filter(g => g.type === 'boss').reduce((s, g) => s + g.count, 0);
  while (pool.some(g => g.count > 0)) {
    const avail = pool.filter(g => g.count > 0);
    const g = avail[Math.floor(rng() * avail.length)];
    const burst = Math.min(g.count, 1 + Math.floor(rng() * 3));
    for (let i = 0; i < burst; i++) comp.push(g.type);
    g.count -= burst;
  }
  for (let i = 0; i < bosses; i++) comp.push('boss');
  // Élites dès le niveau 5 : déterministes, annoncées dans l'aperçu.
  const rngElite = mulberry32(66000 + levelIdx * 337 + waveIdx * 71);
  const traits = Object.keys(ELITE_TRAITS);
  const elites = comp.map(type => {
    if (levelIdx < 4 || waveIdx < 2 || type === 'boss' || type === 'mini') return null;
    const prob = 0.10 + Math.min(0.07, waveIdx * 0.008) + Math.min(0.04, (levelIdx-4) * 0.006);
    return rngElite() < prob ? traits[Math.floor(rngElite() * traits.length)] : null;
  });
  // Final : le dernier boss du niveau 15 est un géant à phases.
  const giants = comp.map((type, i) => levelIdx === 14 && waveIdx === 9 && type === 'boss' && i === comp.length - 1);
  return { comp, hpMult, elites, giants };
}
const SPAWN_GAP = { swarm: 0.36, fast: 0.5, armored: 0.85, flying: 0.55, boss: 2.4, healer: 0.9, splitter: 0.8, mini: 0.3, shielded: 1.0 };

function startWave() {
  if (state.wave >= maxWave() || state.gameOver || state.draft.active) return;
  if (state.relic.pending && state.relicModalShown) {
    tapFeedback('Choisis d\'abord ta relique'); state.uiDirty = true; return;
  }
  if (!state.gameCounted) { state.gameCounted = true; if (state.persist) state.persist.games++; }
  Sound.init(); Sound.wave();
  // Bonus d'appel anticipé : lancer la vague suivante pendant que
  // la précédente court encore rapporte de l'or.
  let earlyBonus = 0;
  if (state.waveActive) {
    earlyBonus = Math.min(40, 2 * (state.waveQueue.length + state.enemies.length));
    if (earlyBonus > 0) {
      state.gold += earlyBonus; state.totalGold += earlyBonus;
      const mid = state.paths[0].samples[Math.floor(state.paths[0].samples.length / 2)];
      spawnFloating(mid.x, mid.y, `+${earlyBonus} appel anticipé`, COL.goldHi, 15);
    }
  }
  const wasActive = state.waveActive;
  const compData = getWaveComposition(state.levelIdx, state.wave);
  let comp = [...compData.comp];
  let elites = [...(compData.elites || comp.map(()=>null))];
  let giants = [...(compData.giants || comp.map(()=>false))];
  const mods = state.relicMods || freshRelicMods();
  if (mods.waveSizeMult > 1) {
    const extra = Math.round(comp.length * (mods.waveSizeMult - 1));
    for (let i=0;i<extra;i++) { comp.splice(Math.max(0,comp.length-1),0, i%3===2?'fast':'swarm');
      elites.splice(Math.max(0,elites.length-1),0,null); giants.splice(Math.max(0,giants.length-1),0,false); }
  }
  const hpMult = compData.hpMult * mods.enemyHpMult;
  state.weather = getWeather(state.levelIdx, state.wave);
  state.leaksThisWave = 0;
  state.perfectEligible = !wasActive;
  let t = state.time + 0.25;
  const pathCount = state.paths.length;
  comp.forEach((type, i) => {
    state.waveQueue.push({ type, pathIdx: i % pathCount, at: t, hpMult,
      elite: elites[i] || null, giant: !!giants[i] });
    t += SPAWN_GAP[type] || 0.55;
  });
  state.waveQueue.sort((a, b) => a.at - b.at);
  state.waveActive = true;
  state.wave++;
  state.wavesLaunched++;
  const eliteCount = elites.filter(Boolean).length;
  const weatherTxt = state.weather !== 'calm' ? ` · ${WEATHERS[state.weather].icon} ${WEATHERS[state.weather].name}` : '';
  state.banner = { text: isEndless() ? `SANS FIN — VAGUE ${state.wave}` : `VAGUE ${state.wave}`,
    sub: `${comp.length} ennemis${eliteCount ? ` · ★ ${eliteCount} élite${eliteCount>1?'s':''}` : ''}${weatherTxt}${earlyBonus ? ` · +${earlyBonus} or` : ''}`,
    start: state.realTime, duration: 1.5 };
  state.autoWaveAt = 0;
  state.uiDirty = true;
}
function spawnEnemy(type, pathIdx, hpMult, opts = {}) {
  const def = ENEMY_TYPES[type];
  const elite = opts.elite || null, giant = !!opts.giant;
  const hpFactor = (elite ? 2.6 : 1) * (giant ? 2.3 : 1);
  const e = { type, def, path: state.paths[pathIdx], pathIdx, hpMult,
    hp: def.hp * hpMult * hpFactor, maxHp: def.hp * hpMult * hpFactor, d: 0,
    slowUntil: 0, slowFactor: 1, frostUntil: 0, frozenUntil: 0, stunUntil: 0, rootUntil: 0,
    poison: [], shield: (def.shield || 0) * hpMult * hpFactor, shieldMax: (def.shield || 0) * hpMult * hpFactor,
    lastDamageAt: -99, healCd: 1.2, phaseDone: false, phaseCount: 0,
    elite, giant, rewardMult: (elite ? 3 : 1) * (giant ? 2.5 : 1),
    armorBonus: elite === 'armor' ? 5 : 0,
    speedMult: (elite === 'speed' ? 1.35 : 1) * (giant ? 0.82 : 1),
    dead: false, hitFlash: 0, age: 0, flying: !!def.flying };
  state.enemies.push(e);
  return e;
}
function isTowerUnlocked(type) {
  const req = TOWERS[type].unlockLevel || 0;
  return state.unlocked >= req || state.levelIdx >= req;
}
function isPowerUnlocked(id) {
  const req = POWERS[id].unlockLevel || 0;
  return state.unlocked >= req || state.levelIdx >= req;
}
function freshBonuses() {
  return { dmgAll:1, towerDmg:{}, rangeAdd:0, cdMult:1, powerCdMult:1, interest:0,
           chainMult:1, poisonMult:1, goldMult:1 };
}
function calcStars(lives, maxLives) {
  const r = maxLives > 0 ? lives / maxLives : 0;
  return r >= 0.8 ? 3 : r >= 0.5 ? 2 : lives > 0 ? 1 : 0;
}

/* ---------- Tours ---------- */
function canPlace(gx, gy) {
  return state.buildableSet.has(`${gx},${gy}`) && !state.towers.some(t => t.x === gx && t.y === gy);
}
function towerCost(type) {
  const mods = state.relicMods || freshRelicMods();
  return Math.max(5, Math.round(TOWERS[type].cost * mods.towerCostMult));
}
function upgradeCost(t) {
  if (t.pathIdx === null) return null;
  const tier = TOWERS[t.type].paths[t.pathIdx].tiers[t.level - 1];
  if (!tier) return null;
  const mods = state.relicMods || freshRelicMods();
  return Math.max(5, Math.round(tier.cost * mods.towerCostMult * mods.upgradeCostMult));
}
function placeTower(gx, gy) {
  if (!state.selectedTowerType) return false;
  const def = TOWERS[state.selectedTowerType];
  const cost = towerCost(state.selectedTowerType);
  if (!isTowerUnlocked(state.selectedTowerType)) { Sound.error(); return false; }
  if (!canPlace(gx, gy) || state.gold < cost) { Sound.error(); return false; }
  state.gold -= cost;
  const newTower = { x: gx, y: gy, type: state.selectedTowerType, level: 1, pathIdx: null,
    cooldown: 0, ultCd: 3, angle: -Math.PI / 2, kills: 0, age: 0, recoil: 0, targetMode: 'first', invested: cost };
  state.towers.push(newTower);
  state.lastPlacement = { tower: newTower, cost, at: state.realTime };
  if (state.challenge) state.challenge.towersPeak = Math.max(state.challenge.towersPeak, state.towers.length);
  evaluateAchievements();
  spawnParticles(gx, gy, def.color, 14, 3, 0.15, 0.5);
  spawnShockwave(gx, gy, def.color, 1.2, 0.4);
  Sound.place();
  // Pose en série : on garde le type sélectionné tant qu'on peut payer.
  if (state.gold < cost) state.selectedTowerType = null;
  state.uiDirty = true;
  return true;
}
function getTowerStats(t) {
  const base = TOWERS[t.type];
  let dmg = base.damage, cd = base.cooldown, range = base.range, area = base.area || 0;
  let slow = base.slowFactor || 0, slowDur = base.slowDur || 0, multi = 1, pierceArmor = false;
  let chain = base.chain || 0, chainFalloff = base.chainFalloff || 0.72, chainRange = base.chainRange || 2.3;
  let poisonDps = base.poisonDps || 0, poisonDur = base.poisonDur || 0, poisonMax = base.poisonMax || 0;
  let poisonArea = 0, stunDur = 0;
  if (t.pathIdx !== null && t.level > 1) {
    const path = base.paths[t.pathIdx];
    for (let i = 0; i < t.level - 1; i++) {
      const up = path.tiers[i]; if (!up) break;
      if (up.damageMult) dmg *= up.damageMult;
      if (up.cooldownMult) cd *= up.cooldownMult;
      if (up.areaMult) area *= up.areaMult;
      if (up.slowMult) slow *= up.slowMult;
      if (up.slowDurAdd) slowDur += up.slowDurAdd;
      if (up.multiShot) multi = up.multiShot;
      if (up.pierceArmor) pierceArmor = true;
      if (up.chainAdd) chain += up.chainAdd;
      if (up.chainFalloffSet) chainFalloff = up.chainFalloffSet;
      if (up.poisonMult) poisonDps *= up.poisonMult;
      if (up.poisonDurAdd) poisonDur += up.poisonDurAdd;
      if (up.poisonMaxAdd) poisonMax += up.poisonMaxAdd;
      if (up.poisonArea) poisonArea = Math.max(poisonArea, up.poisonArea);
      if (up.stunDur) stunDur = Math.max(stunDur, up.stunDur);
    }
  }
  const B = state.bonuses || freshBonuses();
  dmg *= B.dmgAll * (B.towerDmg[t.type] || 1);
  if (t.type === 'tesla') dmg *= B.chainMult;
  poisonDps *= B.poisonMult * B.dmgAll * (B.towerDmg[t.type] || 1);
  range += B.rangeAdd;
  cd *= B.cdMult;
  const tile = state.specialTileMap[`${t.x},${t.y}`];
  if (tile === 'height') range *= 1.25;
  else if (tile === 'grove') cd *= 0.83;
  else if (tile === 'ruins') { dmg *= 1.25; poisonDps *= 1.25; }
  if (state.time < state.overchargeUntil) { dmg *= 1.5; poisonDps *= 1.5; cd *= 0.65; }
  const biome = levelBiome(state.levelIdx);
  if (biome === 'swamp' && t.type === 'druid') poisonDps *= 1.4;
  if (biome === 'snow' && t.type === 'frost' && slow) slow *= 0.8;
  if (biome === 'volcano' && t.type === 'cannon') dmg *= 1.25;
  if (state.weather === 'rain' && t.type === 'tesla') dmg *= 1.4;
  if (state.weather === 'wind' && (t.type === 'archer' || t.type === 'sniper')) { range += 0.6; dmg *= 1.15; }
  if (state.weather === 'fog') range *= 0.85;
  if (state.rally && state.time < state.rally.until &&
      Math.hypot(t.x - state.rally.x, t.y - state.rally.y) <= 3.2) { dmg *= 1.4; cd *= 0.85; }
  const ult = t.level >= 4 && t.pathIdx !== null ? ULTIMATES[t.type][t.pathIdx] : null;
  return { dmg, cd, range, area, slow, slowDur, multi, pierceArmor,
           chain, chainFalloff, chainRange, poisonDps, poisonDur, poisonMax, poisonArea, stunDur,
           tile: tile || null, ult: ult ? ult.id : null, ultDef: ult };
}
function upgradeTower(t, pathIdx) {
  const base = TOWERS[t.type];
  if (t.pathIdx === null) {
    if (pathIdx !== 0 && pathIdx !== 1) return false;
    t.pathIdx = pathIdx;
  }
  const path = base.paths[t.pathIdx];
  if (t.level >= path.tiers.length + 1) return false;
  const tier = path.tiers[t.level - 1];
  const cost = upgradeCost(t);
  if (state.gold < cost) { Sound.error(); return false; }
  state.gold -= cost; t.invested += cost; t.level++;
  if (t.level >= 4) { t.ultCd = Math.min(t.ultCd ?? 3, 2.5);
    spawnFloating(t.x, t.y, ULTIMATES[t.type][t.pathIdx].name, COL.goldHi, 15);
    spawnShockwave(t.x, t.y, COL.gold, 2.0, 0.6); }
  spawnParticles(t.x, t.y, base.color, 18, 3, 0.15, 0.6);
  spawnShockwave(t.x, t.y, base.color, 1.4, 0.5);
  Sound.upgrade(); state.uiDirty = true;
  return true;
}
function sellValue(t) { return Math.floor(t.invested * 0.6); }
function sellTower(t) {
  if (state.challenge) state.challenge.sold = true;
  if (state.lastPlacement && state.lastPlacement.tower === t) state.lastPlacement = null;
  const refund = sellValue(t);
  state.gold += refund;
  spawnParticles(t.x, t.y, COL.heart, 12, 2, 0.15, 0.5);
  spawnFloating(t.x, t.y, `+${refund}`, COL.gold, 14);
  state.towers = state.towers.filter(x => x !== t);
  if (state.selectedExisting === t) state.selectedExisting = null;
  Sound.sell(); state.uiDirty = true;
}
const TARGET_MODES = [
  { id: 'first', label: 'Premier' },
  { id: 'strong', label: 'Plus fort' },
  { id: 'fast', label: 'Plus rapide' },
];
function towerTargets(t, stats) {
  const inRange = [];
  for (const e of state.enemies) {
    if (e.dead) continue;
    if (e.flying && (t.type === 'cannon' || t.type === 'frost' || t.type === 'druid')) continue;
    const pos = enemyPos(e);
    if (Math.hypot(t.x - pos.x, t.y - pos.y) > stats.range) continue;
    inRange.push({ e, pos, progress: e.d / e.path.total });
  }
  if (t.targetMode === 'strong') inRange.sort((a, b) => b.e.hp - a.e.hp);
  else if (t.targetMode === 'fast') inRange.sort((a, b) => b.e.def.speed - a.e.def.speed || b.progress - a.progress);
  else inRange.sort((a, b) => b.progress - a.progress);
  return inRange;
}

/* ---------- Dégâts centralisés ---------- */
function applyPoison(e, dps, dur, maxStacks, owner) {
  if (e.dead || dps <= 0 || e.elite === 'poisonImmune') return false;
  e.poison = e.poison.filter(p => p.until > state.time);
  if (e.poison.length >= Math.max(1, maxStacks)) {
    // Pile pleine : on rafraîchit la plus ancienne.
    e.poison.sort((a,b)=>a.until-b.until);
    e.poison[0] = { dps, until: state.time + dur, owner };
  } else e.poison.push({ dps, until: state.time + dur, owner });
  return true;
}
function damageEnemy(e, rawDmg, opts = {}) {
  if (e.dead) return 0;
  let dmg = rawDmg;
  // Synergie Brise-glace : canon sur ennemi gelé/figé.
  const frozen = state.time < e.frostUntil || state.time < e.frozenUntil;
  if (opts.type === 'cannon' && frozen && !opts.noSynergy) {
    dmg += rawDmg * 0.6;
    state.synergy.brise++;
    const pp = enemyPos(e);
    spawnParticles(pp.x, pp.y, '#bfeaf2', 10, 3, 0.14, 0.5, 'ice');
    spawnFloating(pp.x, pp.y, 'Brise-glace', '#98e0d8', 12);
  }
  e.lastDamageAt = state.time;
  let dealt = dmg;
  // Bouclier régénérant : absorbe avant l'armure (poison le traverse).
  if (e.shield > 0 && !opts.ignoreShield) {
    const absorbed = Math.min(e.shield, dmg);
    e.shield -= absorbed; dealt = dmg - absorbed;
    state.stats.shieldAbsorbed += absorbed;
    if (e.shield <= 0 && absorbed > 0) {
      const pp = enemyPos(e);
      spawnParticles(pp.x, pp.y, '#9fd8f0', 12, 3, 0.13, 0.5, 'ice');
      spawnFloating(pp.x, pp.y, 'Bouclier brisé !', '#9fd8f0', 13);
      Sound.shieldBreak();
    }
    dmg = dealt;
    if (dmg <= 0) { e.hitFlash = 0.12; return absorbed; }
  }
  const armor = (e.def.armor || 0) + (e.armorBonus || 0);
  if (armor && !opts.pierceArmor) dmg = Math.max(1, dmg - armor);
  e.hp -= dmg;
  e.hitFlash = 0.12;
  if ((dmg >= 26 || e.type === 'boss') && state.time - (e.lastDmgText || -9) > 0.28 && e.hp > 0 && opts.type !== 'poison') {
    e.lastDmgText = state.time;
    const pp = enemyPos(e);
    spawnFloating(pp.x, pp.y, String(Math.round(dmg)), '#fff3d6', e.type === 'boss' ? 14 : 11);
  }
  if (opts.slow && e.elite !== 'frostImmune') { e.slowUntil = state.time + opts.slowDur; e.slowFactor = opts.slow; e.frostUntil = state.time + opts.slowDur; }
  // Phase boss à 50 % : rugissement + invocation d'escorte, une fois.
  if (e.type === 'boss' && !e.phaseDone && e.hp > 0 && e.hp <= e.maxHp * 0.5) {
    e.phaseDone = true;
    const pp = enemyPos(e);
    state.banner = { text: 'LE BOSS RUGIT !', sub: 'Il invoque son escorte', start: state.realTime, duration: 1.6 };
    spawnShockwave(pp.x, pp.y, '#ff8a5c', 2.6, 0.7);
    spawnParticles(pp.x, pp.y, '#ffb347', 24, 4, 0.18, 0.7, 'fire');
    addShake(0.35, 5); Sound.roar();
    for (let i = 0; i < 4; i++) {
      const m = spawnEnemy(i % 2 ? 'fast' : 'swarm', e.pathIdx, e.hpMult);
      m.d = Math.max(0, e.d - 0.7 - i * 0.45); m.age = 0.5;
    }
  }
  // Boss géant : phases à 66 % et 33 % (escorte + accélération).
  if (e.giant && e.hp > 0) {
    const thresholds = [0.66, 0.33];
    while (e.phaseCount < 2 && e.hp <= e.maxHp * thresholds[e.phaseCount]) {
      e.phaseCount++;
      e.speedMult = (e.speedMult || 1) * 1.18;
      const pp = enemyPos(e);
      state.banner = { text: 'LE GÉANT RUGIT !', sub: `Phase ${e.phaseCount + 1} — il accélère et invoque son escorte`,
        start: state.realTime, duration: 1.6 };
      spawnShockwave(pp.x, pp.y, '#ff8a5c', 3.0, 0.7);
      addShake(0.4, 6); Sound.roar();
      for (let i = 0; i < 3; i++) {
        const m = spawnEnemy(i % 2 ? 'fast' : 'armored', e.pathIdx, e.hpMult);
        m.d = Math.max(0, e.d - 0.8 - i * 0.5); m.age = 0.5;
      }
    }
  }
  if (e.hp <= 0) killEnemy(e, opts.owner);
  return dmg;
}
function killEnemy(e, owner) {
  if (e.type === 'boss' || e.giant) dramaticSlowmo(0.4, 0.5);
  if (e.dead) return;
  e.dead = true;
  const pos = enemyPos(e);
  state.combo++; state.comboTimer = 1.5;
  state.bestCombo = Math.max(state.bestCombo, state.combo);
  const comboMult = 1 + Math.min(0.36, Math.floor(state.combo / 5) * 0.06);
  const weatherMult = state.weather === 'fog' ? 1.3 : state.weather === 'moon' ? 1.4 : 1;
  const mods = state.relicMods || freshRelicMods();
  const reward = Math.round(e.def.reward * (e.rewardMult || 1) * comboMult * weatherMult * mods.goldMult *
    ((state.bonuses && state.bonuses.goldMult) || 1));
  state.gold += reward;
  state.totalGold += reward;
  state.totalKills++;
  if (owner) owner.kills++;
  if (state.persist) {
    state.persist.kills++; state.persist.gold += reward;
    state.persist.bestCombo = Math.max(state.persist.bestCombo, state.bestCombo);
    if (e.type === 'boss') state.persist.bosses++;
    if (e.elite) state.persist.elites++;
  }
  if (state.hero && (owner === state.hero ||
      Math.hypot(pos.x - state.hero.x, pos.y - state.hero.y) <= 4.5))
    gainHeroXp(e.type === 'boss' ? 14 : e.elite ? 5 : 1);
  if (state.combo > 0 && state.combo % 10 === 0)
    spawnFloating(pos.x, pos.y, `Combo ×${state.combo}`, COL.goldHi, 14);
  evaluateAchievements();
  const boss = e.type === 'boss';
  spawnParticles(pos.x, pos.y, e.def.color, boss ? 30 : 13, boss ? 4.4 : 3, 0.17, 0.6, 'debris');
  spawnParticles(pos.x, pos.y, '#3a2e22', boss ? 14 : 6, 2.2, 0.2, 0.7, 'smoke');
  spawnParticles(pos.x, pos.y, '#cfe8d8', 1, 0.15, boss ? 0.34 : 0.24, 1.15, 'soul');
  spawnCoins(pos.x, pos.y, boss ? 12 : 3 + Math.min(4, Math.floor(reward / 5)));
  if (boss) { spawnExplosion(pos.x, pos.y, 1.5); addShake(0.35, 5); }
  if (e.type === 'splitter') {
    spawnParticles(pos.x, pos.y, '#c8a8e8', 18, 3.4, 0.16, 0.55, 'spore');
    spawnFloating(pos.x, pos.y, 'Il éclate !', '#c8b0e8', 13);
    for (let i = 0; i < 3; i++) {
      const m = spawnEnemy('mini', e.pathIdx, e.hpMult);
      m.d = Math.max(0, e.d + (i - 1) * 0.22); m.age = 0.4;
    }
  }
  spawnFloating(pos.x, pos.y, '+' + reward, COL.gold, boss ? 21 : 13);
  Sound.kill();
  state.uiDirty = true;
}

/* ---------- Tesla : chaîne d'éclairs + propagation du poison ---------- */
function fireTesla(t, st, primary) {
  const visited = new Set(); const chainList = [];
  let current = primary.e, currentPos = primary.pos;
  for (let i = 0; i < st.chain && current; i++) {
    visited.add(current); chainList.push({ e: current, pos: currentPos });
    let best = null, bestD = st.chainRange;
    for (const e2 of state.enemies) {
      if (e2.dead || visited.has(e2)) continue;
      const p2 = enemyPos(e2);
      const d = Math.hypot(p2.x - currentPos.x, p2.y - currentPos.y);
      if (d <= bestD) { bestD = d; best = { e: e2, pos: p2 }; }
    }
    current = best ? best.e : null; currentPos = best ? best.pos : null;
  }
  const poisonedBefore = chainList.map(c => c.e.poison.some(p => p.until > state.time));
  const damages = [];
  const arcPts = [{ x: t.x, y: t.y, gz: 1.0 }];
  chainList.forEach((c, i) => {
    const dmg = st.dmg * Math.pow(st.chainFalloff, i);
    damages.push(dmg);
    arcPts.push({ x: c.pos.x, y: c.pos.y, gz: c.e.flying ? 0.95 : 0.55 });
    if (st.stunDur) c.e.stunUntil = Math.max(c.e.stunUntil, state.time + st.stunDur);
    damageEnemy(c.e, dmg, { owner: t, type: 'tesla' });
    spawnParticles(c.pos.x, c.pos.y, '#bfeaff', 5, 2.4, 0.1, 0.3, 'spark');
  });
  // Synergie : la foudre propage le poison des ennemis chaînés.
  const srcIdx = poisonedBefore.findIndex(Boolean);
  if (srcIdx >= 0) {
    const src = chainList[srcIdx].e;
    const stack = src.poison.find(p => p.until > state.time);
    if (stack) {
      let spread = 0;
      for (const c of chainList) {
        if (c.e === src || c.e.dead) continue;
        if (applyPoison(c.e, stack.dps, Math.max(1.5, stack.until - state.time), 3, t)) {
          spread++;
          spawnParticles(c.pos.x, c.pos.y, '#a8d84a', 6, 1.8, 0.13, 0.5, 'spore');
        }
      }
      if (spread > 0) {
        state.synergy.poisonSpread += spread;
        spawnFloating(chainList[0].pos.x, chainList[0].pos.y, 'Poison propagé', '#a8d84a', 12);
      }
    }
  }
  if (state.arcs.length >= 40) state.arcs.shift();
  state.arcs.push({ pts: arcPts, life: 0.22, maxLife: 0.22, seed: Math.random() * 100 });
  state.lastChain = { targets: chainList.length, damages, at: state.time };
  Sound.zap();
  return chainList.length;
}

/* ---------- Pouvoirs actifs ---------- */
function powerCooldownLeft(id) { return Math.max(0, state.powers[id].readyAt - state.time); }
function usePower(id, gx, gy) {
  const def = POWERS[id];
  if (!def || state.gameOver || state.draft.active) return false;
  if (!isPowerUnlocked(id)) { tapFeedback(`${def.name} : niveau ${def.unlockLevel + 1}`); Sound.error(); state.uiDirty = true; return false; }
  if (powerCooldownLeft(id) > 0) { Sound.error(); return false; }
  Sound.init();
  const mods = state.relicMods || freshRelicMods();
  const consume = () => { state.powers[id].readyAt = state.time + def.cooldown *
    ((state.bonuses && state.bonuses.powerCdMult) || 1) * mods.powerCdMult *
    (id === 'hero' ? mods.heroCdMult : 1); state.uiDirty = true; };
  if (id !== 'hero' && state.challenge) state.challenge.usedPower = true;
  if (id === 'meteor') {
    if (gx === undefined || gx === null) {
      state.targetingPower = state.targetingPower === 'meteor' ? null : 'meteor';
      if (state.targetingPower) tapFeedback('Météore : touche la cible sur la carte');
      state.uiDirty = true;
      return !!state.targetingPower;
    }
    state.targetingPower = null;
    state.pendingMeteors.push({ x: gx, y: gy, at: state.time + 0.8, total: 0.8 });
    consume();
    return true;
  }
  if (id === 'hero') return useHeroAbility(consume);
  if (id === 'nova') {
    consume();
    state.novaFxT = 0.9;
    for (const e of [...state.enemies]) {
      if (e.dead || e.elite === 'frostImmune') continue;
      e.frozenUntil = state.time + def.duration;
      e.frostUntil = Math.max(e.frostUntil, state.time + def.duration);
      const pp = enemyPos(e);
      spawnParticles(pp.x, pp.y, '#bfeaf2', 4, 1.6, 0.14, 0.6, 'ice');
    }
    const mid = state.paths[0].samples[Math.floor(state.paths[0].samples.length / 2)];
    spawnShockwave(mid.x, mid.y, '#98e0d8', 7, 0.8);
    spawnFloating(mid.x, mid.y, 'NOVA DE GEL !', '#98e0d8', 20);
    Sound.nova();
    return true;
  }
  if (id === 'blessing') {
    consume();
    state.overchargeUntil = state.time + def.duration;
    for (const t of state.towers) spawnParticles(t.x, t.y, '#d8f098', 8, 2, 0.13, 0.7, 'spore');
    const mid = state.paths[0].samples[Math.floor(state.paths[0].samples.length / 2)];
    spawnFloating(mid.x, mid.y, 'SURCHARGE !', '#b8d488', 20);
    Sound.blessing();
    return true;
  }
  return false;
}
function explodeMeteor(m) {
  const def = POWERS.meteor;
  for (const e of [...state.enemies]) {
    if (e.dead) continue;
    const pp = enemyPos(e);
    const d = Math.hypot(pp.x - m.x, pp.y - m.y);
    if (d <= def.area) damageEnemy(e, def.damage * (d <= def.area * 0.5 ? 1 : 0.65),
      { type: 'meteor', pierceArmor: true });
  }
  spawnExplosion(m.x, m.y, def.area);
  spawnParticles(m.x, m.y, '#ffb347', 26, 5, 0.2, 0.6, 'fire');
  spawnShockwave(m.x, m.y, '#ffb347', def.area * 1.25, 0.55);
  addShake(0.4, 6);
  Sound.meteor();
}

/* ---------- Draft entre les vagues ---------- */
const DRAFT_POOL = [
  { id:'dmg_all', icon:'⚔', name:'+12 % dégâts (toutes)', desc:'Toutes tes tours frappent plus fort, jusqu\'à la fin du niveau.', rarity:'commun',
    apply:B=>{B.dmgAll*=1.12;} },
  { id:'gold', icon:'●', name:'+70 or', desc:'Or immédiat pour construire ou améliorer.', rarity:'commun',
    apply:(B)=>{state.gold+=70; state.totalGold+=70;} },
  { id:'life', icon:'♥', name:'+1 vie', desc:'Le cœur de la forêt bat plus fort.', rarity:'commun',
    apply:()=>{state.lives+=1;} },
  { id:'range', icon:'◎', name:'+0,35 portée', desc:'Toutes les tours voient plus loin.', rarity:'commun',
    apply:B=>{B.rangeAdd+=0.35;} },
  { id:'cadence', icon:'»', name:'Cadence +12 %', desc:'Recharge des tours ×0,89.', rarity:'commun',
    apply:B=>{B.cdMult*=0.89;} },
  { id:'power_cd', icon:'☄', name:'Pouvoirs −20 % recharge', desc:'Météore, Nova et Bénédiction reviennent plus vite.', rarity:'commun',
    apply:B=>{B.powerCdMult*=0.8;} },
  { id:'interest', icon:'%', name:'Intérêt 8 %', desc:'À chaque fin de vague, +8 % de ton or gardé (max 35).', rarity:'commun',
    apply:B=>{B.interest+=0.08;} },
  { id:'chain', icon:'⚡', name:'Chaîne +30 %', desc:'Les éclairs Tesla font +30 % de dégâts.', rarity:'commun',
    apply:B=>{B.chainMult*=1.3;} },
  { id:'poison', icon:'☣', name:'Poison +35 %', desc:'Les spores du Druide rongent plus fort.', rarity:'commun',
    apply:B=>{B.poisonMult*=1.35;} },
  { id:'archer_dmg', icon:'➶', name:'Archers +30 %', desc:'Dégâts des Archers +30 %.', rarity:'commun',
    apply:B=>{B.towerDmg.archer=(B.towerDmg.archer||1)*1.3;} },
  { id:'cannon_dmg', icon:'✸', name:'Canons +30 %', desc:'Dégâts des Canons +30 % (Brise-glace aussi).', rarity:'commun',
    apply:B=>{B.towerDmg.cannon=(B.towerDmg.cannon||1)*1.3;} },
  { id:'gold_mult', icon:'◆', name:'Butin +20 %', desc:'Les ennemis rapportent +20 % d\'or.', rarity:'rare',
    apply:B=>{B.goldMult*=1.2;} },
  { id:'dmg_rare', icon:'★', name:'+25 % dégâts (toutes)', desc:'Don rare : toutes les tours, gros coup de fouet.', rarity:'rare',
    apply:B=>{B.dmgAll*=1.25;} },
  { id:'life2', icon:'♥♥', name:'+2 vies', desc:'Don rare : le cœur se régénère.', rarity:'rare',
    apply:()=>{state.lives+=2;} },
  { id:'cadence_rare', icon:'»»', name:'Cadence +25 %', desc:'Don rare : recharge des tours ×0,8.', rarity:'rare',
    apply:B=>{B.cdMult*=0.8;} },
  { id:'hero_dmg', icon:'♞', name:'Gardien +30 % dégâts', desc:'La lance du Gardien frappe plus fort.', rarity:'commun',
    apply:()=>{ if (state.hero) state.hero.dmg *= 1.3; } },
  { id:'hero_hp', icon:'♟', name:'Gardien +60 PV', desc:'PV max du Gardien +60 et soin complet.', rarity:'commun',
    apply:()=>{ if (state.hero) { state.hero.maxHp += 60; state.hero.hp = state.hero.maxHp; } } },
  { id:'hero_cd', icon:'♜', name:'Onde du Gardien −30 %', desc:'La capacité du Gardien revient plus vite, il court plus vite.', rarity:'rare',
    apply:()=>{ if (state.hero) { state.hero.cdMult *= 0.7; state.hero.speed *= 1.18; } } },
];
function getDraftChoices(levelIdx, wave, count) {
  const n = count || ((state.relicMods && state.relicMods.draftCards) || 3);
  const rng = mulberry32(7000 + levelIdx * 911 + wave * 137);
  const pool = [...DRAFT_POOL];
  const choices = [];
  while (choices.length < n && pool.length) {
    // Les rares sont moins probables : on tire avec poids.
    let total = 0;
    for (const c of pool) total += c.rarity === 'rare' ? 0.35 : 1;
    let roll = rng() * total, idx = 0;
    for (let i = 0; i < pool.length; i++) { roll -= pool[i].rarity === 'rare' ? 0.35 : 1; if (roll <= 0) { idx = i; break; } }
    choices.push(pool.splice(idx, 1)[0]);
  }
  return choices;
}
function openDraft() {
  state.draft = { active: true, choices: getDraftChoices(state.levelIdx, state.wave), wave: state.wave };
  Sound.draft();
  showDraftModal();
  state.uiDirty = true;
}
function applyDraft(choice) {
  if (!state.draft.active) return false;
  const c = typeof choice === 'number' ? state.draft.choices[choice] : choice;
  if (!c) return false;
  if (!state.bonuses) state.bonuses = freshBonuses();
  c.apply(state.bonuses);
  state.activeBonuses.push({ id: c.id, icon: c.icon, name: c.name, rarity: c.rarity });
  state.draft.active = false; state.draft.choices = [];
  if (state.settings && state.settings.autoWave && !state.gameOver)
    state.autoWaveAt = state.time + 2.5;
  const modal = document.getElementById('draft-modal');
  if (modal && modal.classList) modal.classList.remove('show');
  tapFeedback(`Don reçu : ${c.name}`);
  state.uiDirty = true;
  updateUI();
  return true;
}
function showDraftModal() {
  const modal = $('draft-modal'), cards = $('draft-cards');
  if (!modal || !cards) return;
  setText('draft-title', `Vague ${state.wave} repoussée — choisis un don`);
  cards.innerHTML = '';
  state.draft.choices.forEach((c, i) => {
    const b = document.createElement('button');
    b.className = 'draft-card-btn' + (c.rarity === 'rare' ? ' rare' : '');
    b.innerHTML = `<span class="dicon">${c.icon}</span><span><span class="drarity">${c.rarity}</span><br>` +
      `<span class="dname">${c.name}</span><br><span class="ddesc">${c.desc}</span></span>`;
    b.addEventListener('click', () => { Sound.init(); applyDraft(i); });
    cards.appendChild(b);
  });
  modal.classList.add('show');
}


/* ---------- Reliques ---------- */
function freshRelicMods() {
  return { towerCostMult:1, upgradeCostMult:1, enemySpeedMult:1, enemyHpMult:1,
           draftCards:3, powerCdMult:1, waveSizeMult:1, goldMult:1,
           heroDmgMult:1, heroCdMult:1, ultCdMult:1 };
}
function applyRelic(choice) {
  const c = typeof choice === 'number' ? state.relic.choices[choice] : choice;
  if (!c || state.relic.chosen) return false;
  const mods = freshRelicMods();
  switch (c.id) {
    case 'purse': state.gold += 180; state.totalGold += 180; state.lives = Math.max(1, state.lives - 3); break;
    case 'stoneheart': state.lives += 6; state.gold = Math.max(60, state.gold - 80); break;
    case 'merchant': mods.towerCostMult = 0.8; mods.enemySpeedMult = 1.12; break;
    case 'library': mods.draftCards = 4; mods.powerCdMult = 1.3; break;
    case 'hourglass': mods.powerCdMult = 0.65; mods.waveSizeMult = 1.2; break;
    case 'magnet': mods.goldMult = 1.35; mods.towerCostMult = 1.1; break;
    case 'guardian': mods.heroDmgMult = 1.6; mods.heroCdMult = 0.6; state.lives = Math.max(1, state.lives - 2); break;
    case 'forge': mods.ultCdMult = 0.65; mods.upgradeCostMult = 0.85; mods.enemyHpMult = 1.08; break;
    case 'mist': mods.enemySpeedMult = 0.9; mods.goldMult = 0.85; break;
    case 'pact': if (!state.bonuses) state.bonuses = freshBonuses();
      state.bonuses.dmgAll *= 1.25; mods.enemyHpMult = 1.15;
      state.lives = Math.max(1, state.lives - 2); break;
  }
  state.relicMods = mods;
  state.relic.chosen = c; state.relic.pending = false; state.relicModalShown = false;
  const modal = document.getElementById('relic-modal');
  if (modal && modal.classList) modal.classList.remove('show');
  tapFeedback(`Relique : ${c.name}`);
  Sound.draft();
  state.uiDirty = true; updateUI();
  return true;
}
function showRelicModal() {
  const modal = $('relic-modal'), cards = $('relic-cards');
  if (!modal || !cards || !state.relic.pending) return;
  const lvl = LEVELS[state.levelIdx];
  const ch = getChallenge(state.levelIdx);
  setText('relic-title', `Niveau ${state.levelIdx + 1} — ${lvl.name} : choisis une relique`);
  const sub = document.getElementById('relic-subtitle');
  if (sub) sub.textContent = `${BIOMES[levelBiome(state.levelIdx)].icon} ${BIOMES[levelBiome(state.levelIdx)].desc}` +
    (ch ? ` Défi optionnel ${ch.icon} ${ch.name} : ${ch.desc} Récompense : étoile bonus.` : '');
  cards.innerHTML = '';
  state.relic.choices.forEach((c, i) => {
    const b = document.createElement('button');
    b.className = 'draft-card-btn relic-card-btn';
    b.innerHTML = `<span class="dicon">${c.icon}</span><span><span class="drarity">relique</span><br>` +
      `<span class="dname">${c.name}</span><br><span class="ddesc">${c.desc}</span></span>`;
    b.addEventListener('click', () => { Sound.init(); applyRelic(i); });
    cards.appendChild(b);
  });
  state.relicModalShown = true;
  modal.classList.add('show');
}

/* ---------- Héros : le Gardien du Noyau ---------- */
function freshHero() {
  const end = state.paths.length ? state.paths[0].samples[state.paths[0].samples.length - 1] : { x: 7, y: 5 };
  const lvl = LEVELS[state.levelIdx];
  const x = Math.max(0.4, Math.min(lvl.cols - 0.6, end.x - 1.1));
  const y = Math.max(0.4, Math.min(lvl.rows - 0.6, end.y));
  return { x, y, tx: x, ty: y, homeX: x, homeY: y, hp: 150, maxHp: 150,
    level: 1, xp: 0, xpNext: 20, dmg: 11, range: 2.25, cd: 0.72, attackCd: 0,
    speed: 2.7, cdMult: 1, kills: 0, dead: false, respawnAt: 0,
    angle: Math.PI, walkPhase: 0, moving: false, attackAnim: 0, hitFlash: 0 };
}
function moveHero(gx, gy) {
  const h = state.hero; if (!h || h.dead) return false;
  const lvl = LEVELS[state.levelIdx];
  h.tx = Math.max(0.3, Math.min(lvl.cols - 0.7, gx));
  h.ty = Math.max(0.3, Math.min(lvl.rows - 0.7, gy));
  state.uiDirty = true;
  return true;
}
function gainHeroXp(amount) {
  const h = state.hero; if (!h || h.dead) return;
  h.xp += amount;
  while (h.xp >= h.xpNext) {
    h.xp -= h.xpNext; h.level++;
    h.xpNext = 20 + h.level * 14;
    h.dmg *= 1.22; h.maxHp += 26; h.hp = Math.min(h.maxHp, h.hp + h.maxHp * 0.45);
    h.range += 0.08;
    spawnFloating(h.x, h.y, `GARDIEN NIVEAU ${h.level} !`, COL.goldHi, 16);
    spawnShockwave(h.x, h.y, COL.gold, 1.8, 0.55);
    spawnParticles(h.x, h.y, COL.goldHi, 18, 2.6, 0.14, 0.7, 'spark');
    Sound.upgrade();
  }
  evaluateAchievements();
}
function useHeroAbility(consume) {
  const h = state.hero;
  if (!h || h.dead) { tapFeedback('Le Gardien est tombé… il revient bientôt'); Sound.error(); return false; }
  if (consume) consume();
  const def = POWERS.hero;
  const mods = state.relicMods || freshRelicMods();
  let hit = 0;
  for (const e of [...state.enemies]) {
    if (e.dead) continue;
    const pos = enemyPos(e);
    if (Math.hypot(pos.x - h.x, pos.y - h.y) <= def.area) {
      damageEnemy(e, def.damage * (1 + (h.level - 1) * 0.18) * mods.heroDmgMult,
        { owner: h, type: 'hero', pierceArmor: true });
      e.d = Math.max(0, e.d - (e.type === 'boss' ? 0.25 : 0.9));
      hit++;
    }
  }
  state.rally = { x: h.x, y: h.y, until: state.time + 6 };
  spawnShockwave(h.x, h.y, COL.goldHi, def.area, 0.6);
  spawnParticles(h.x, h.y, COL.goldHi, 26, 4, 0.16, 0.6, 'spark');
  spawnFloating(h.x, h.y, 'ONDE DU GARDIEN !', COL.goldHi, 17);
  addShake(0.25, 4); Sound.roar();
  state.lastHeroAbility = { at: state.time, hit };
  state.uiDirty = true;
  return true;
}
function updateHero(scaled) {
  const h = state.hero; if (!h) return;
  if (h.hitFlash > 0) h.hitFlash -= scaled;
  if (h.attackAnim > 0) h.attackAnim -= scaled * 3.2;
  if (h.dead) {
    if (state.time >= h.respawnAt) {
      h.dead = false; h.hp = h.maxHp; h.x = h.homeX; h.y = h.homeY; h.tx = h.x; h.ty = h.y;
      spawnFloating(h.x, h.y, 'LE GARDIEN REVIENT !', COL.goldHi, 15);
      spawnShockwave(h.x, h.y, COL.gold, 1.8, 0.55);
      Sound.blessing(); state.uiDirty = true;
    }
    return;
  }
  const dx = h.tx - h.x, dy = h.ty - h.y, dist = Math.hypot(dx, dy);
  h.moving = dist > 0.08;
  if (h.moving) {
    const step = Math.min(dist, h.speed * scaled);
    h.x += dx / dist * step; h.y += dy / dist * step;
    h.angle = Math.atan2(dy, dx);
    h.walkPhase += scaled * 9;
  }
  h.attackCd -= scaled;
  if (h.attackCd <= 0) {
    let best = null, bestScore = -1;
    for (const e of state.enemies) {
      if (e.dead) continue;
      const pos = enemyPos(e);
      const d = Math.hypot(pos.x - h.x, pos.y - h.y);
      if (d > h.range) continue;
      const score = e.d / e.path.total;
      if (score > bestScore) { bestScore = score; best = { e, pos }; }
    }
    if (best) {
      const mods = state.relicMods || freshRelicMods();
      h.angle = Math.atan2(best.pos.y - h.y, best.pos.x - h.x);
      h.attackAnim = 1; h.attackCd = h.cd;
      const dealt = damageEnemy(best.e, h.dmg * mods.heroDmgMult,
        { owner: h, type: 'hero', pierceArmor: h.level >= 3 });
      spawnParticles(best.pos.x, best.pos.y, '#ffd98a', 5, 2.2, 0.11, 0.3, 'spark');
      if (h.level >= 3) for (const e2 of [...state.enemies]) {
        if (e2 === best.e || e2.dead) continue;
        const p2 = enemyPos(e2);
        if (Math.hypot(p2.x - best.pos.x, p2.y - best.pos.y) <= 0.75)
          damageEnemy(e2, h.dmg * 0.45 * mods.heroDmgMult, { owner: h, type: 'hero' });
      }
      void dealt;
    } else h.attackCd = 0.08;
  }
}
function damageHero(amount) {
  const h = state.hero; if (!h || h.dead) return;
  h.hp -= amount; h.hitFlash = 0.15;
  if (h.hp <= 0) {
    h.hp = 0; h.dead = true; h.respawnAt = state.time + 12;
    spawnFloating(h.x, h.y, 'LE GARDIEN EST TOMBÉ ! Retour dans 12 s', COL.heartHi, 15);
    spawnParticles(h.x, h.y, COL.goldHi, 24, 3.4, 0.16, 0.8, 'soul');
    addShake(0.3, 5); Sound.defeat(); state.uiDirty = true;
  }
}

/* ---------- Ultimes ---------- */
function recordUlt(id, damage) {
  const rec = state.ultStats[id] || (state.ultStats[id] = { count: 0, damage: 0 });
  rec.count++; rec.damage += damage || 0;
  if (state.persist && !state.persist.ultTypes.includes(id)) state.persist.ultTypes.push(id);
  evaluateAchievements();
}
function enemiesInRangeOf(t, range, groundOnly) {
  const out = [];
  for (const e of state.enemies) {
    if (e.dead || (groundOnly && e.flying)) continue;
    const pos = enemyPos(e);
    if (Math.hypot(pos.x - t.x, pos.y - t.y) <= range) out.push({ e, pos });
  }
  return out;
}
function triggerUltimate(t, st) {
  const ult = st.ultDef; if (!ult) return false;
  const inRange = enemiesInRangeOf(t, st.range + 0.6, false);
  const ground = inRange.filter(c => !c.e.flying);
  let damage = 0, fired = true;
  const hit = (e, dmg, opts = {}) => { damage += damageEnemy(e, dmg, { owner: t, type: t.type, ...opts }) || 0; };
  switch (ult.id) {
    case 'archer_execute': {
      if (!inRange.length) return false;
      const target = [...inRange].sort((a,b)=>(a.e.hp/a.e.maxHp)-(b.e.hp/b.e.maxHp))[0];
      const mult = target.e.hp <= target.e.maxHp * 0.35 ? 2 : 1;
      hit(target.e, st.dmg * 7 * mult, { pierceArmor: true });
      spawnParticles(target.pos.x, target.pos.y, COL.goldHi, 16, 3, 0.14, 0.5, 'spark');
      spawnFloating(target.pos.x, target.pos.y, 'FLÈCHE DU DESTIN', COL.goldHi, 13);
      break; }
    case 'archer_rain': {
      if (!ground.length) return false;
      const center = ground[Math.floor(ground.length/2)].pos;
      for (const c of enemiesInRangeOf({x:center.x,y:center.y}, 1.7, true))
        hit(c.e, st.dmg * 3.2, {});
      for (let i=0;i<14;i++) spawnParticles(center.x+(Math.random()-0.5)*2.6, center.y+(Math.random()-0.5)*2.6,
        COL.oliveHi, 1, 0.4, 0.12, 0.5, 'debris');
      spawnShockwave(center.x, center.y, COL.oliveHi, 1.7, 0.45);
      break; }
    case 'cannon_seismic': {
      if (!ground.length) return false;
      const center = [...ground].sort((a,b)=>b.e.hp-a.e.hp)[0].pos;
      for (const c of enemiesInRangeOf({x:center.x,y:center.y}, 2.0, true)) {
        hit(c.e, st.dmg * 2.6, {}); if (!c.e.dead) c.e.stunUntil = Math.max(c.e.stunUntil, state.time + 1.2);
      }
      spawnExplosion(center.x, center.y, 2.0); addShake(0.35, 5); Sound.meteor();
      break; }
    case 'cannon_barrage': {
      if (!ground.length) return false;
      for (const c of ground.slice(0,5)) { hit(c.e, st.dmg * 1.5, {}); spawnExplosion(c.pos.x, c.pos.y, 0.9); }
      break; }
    case 'frost_blizzard': fired = false; break; // passif, voir update
    case 'frost_shatter': {
      if (!ground.length) return false;
      for (const c of ground) { hit(c.e, st.dmg * 4, {});
        if (!c.e.dead && c.e.elite !== 'frostImmune') {
          c.e.frozenUntil = Math.max(c.e.frozenUntil, state.time + 1.4);
          c.e.frostUntil = Math.max(c.e.frostUntil, state.time + 1.4); } }
      spawnShockwave(t.x, t.y, '#98e0d8', st.range, 0.6); Sound.nova();
      break; }
    case 'sniper_line': {
      if (!inRange.length) return false;
      const primary = [...inRange].sort((a,b)=>b.e.d-a.e.d)[0];
      const dx = primary.pos.x - t.x, dy = primary.pos.y - t.y;
      const len = Math.hypot(dx,dy) || 1, ux = dx/len, uy = dy/len;
      for (const e of [...state.enemies]) {
        if (e.dead) continue;
        const pos = enemyPos(e);
        const proj = (pos.x-t.x)*ux + (pos.y-t.y)*uy;
        const perp = Math.abs((pos.x-t.x)*(-uy) + (pos.y-t.y)*ux);
        if (proj > 0 && proj <= st.range + 2.5 && perp <= 0.55)
          hit(e, st.dmg * 2.2, { pierceArmor: true });
      }
      state.arcs.push({ pts:[{x:t.x,y:t.y,gz:1.1},{x:t.x+ux*(st.range+2.5),y:t.y+uy*(st.range+2.5),gz:0.7}],
        life:0.25, maxLife:0.25, seed:Math.random()*100 });
      break; }
    case 'sniper_volley': {
      if (!inRange.length) return false;
      for (const c of [...inRange].sort((a,b)=>b.e.hp-a.e.hp).slice(0,5))
        hit(c.e, st.dmg * 1.6, { pierceArmor: true });
      break; }
    case 'tesla_storm': {
      const all = state.enemies.filter(e=>!e.dead);
      if (!all.length) return false;
      const targets = [...all].sort((a,b)=>b.hp-a.hp).slice(0,6);
      const pts = [{ x:t.x, y:t.y, gz:1.2 }];
      for (const e of targets) { const pos = enemyPos(e); pts.push({x:pos.x,y:pos.y,gz:0.7});
        hit(e, st.dmg * 3.4, {}); spawnParticles(pos.x,pos.y,'#bfeaff',7,2.6,0.12,0.4,'spark'); }
      if (state.arcs.length >= FX_CAPS.arcs) state.arcs.shift();
      state.arcs.push({ pts, life:0.3, maxLife:0.3, seed:Math.random()*100 });
      Sound.zap();
      break; }
    case 'tesla_emp': {
      if (!inRange.length) return false;
      for (const c of inRange) { hit(c.e, st.dmg * 1.8, {});
        if (!c.e.dead) c.e.stunUntil = Math.max(c.e.stunUntil, state.time + 1.1); }
      spawnShockwave(t.x, t.y, '#6ac8f0', st.range, 0.55); Sound.zap();
      break; }
    case 'druid_roots': {
      if (!ground.length) return false;
      for (const c of ground) { hit(c.e, st.dmg * 2, {});
        if (!c.e.dead) { c.e.rootUntil = Math.max(c.e.rootUntil, state.time + 2);
          applyPoison(c.e, st.poisonDps, st.poisonDur, st.poisonMax, t); } }
      spawnShockwave(t.x, t.y, '#a8d84a', st.range, 0.6);
      break; }
    case 'druid_storm': {
      if (!ground.length) return false;
      for (const c of ground) { hit(c.e, st.dmg * 1.5, {});
        if (!c.e.dead) applyPoison(c.e, st.poisonDps * 1.4, st.poisonDur + 1, st.poisonMax, t); }
      spawnParticles(t.x, t.y, '#a8d84a', 22, 3, 0.14, 0.7, 'spore');
      spawnShockwave(t.x, t.y, '#a8d84a', st.range, 0.6);
      break; }
    default: return false;
  }
  if (fired) recordUlt(ult.id, damage);
  return fired;
}

/* ---------- Succès ---------- */
function unlockAchievement(id) {
  if (!state.achievements) state.achievements = {};
  if (state.achievements[id]) return false;
  state.achievements[id] = true;
  const def = ACHIEVEMENTS.find(a => a.id === id);
  if (def) {
    state.achievementToast = { text: `Succès : ${def.icon} ${def.name}`, until: state.realTime + 3.2 };
    Sound.draft();
  }
  saveProgress();
  return true;
}
function evaluateAchievements() {
  if (!state.persist || !state.achievements) return;
  const P = state.persist;
  if (P.wins >= 1) unlockAchievement('first_win');
  if (state.stars && state.stars.some(v => v >= 3)) unlockAchievement('flawless');
  if (P.perfect >= 1) unlockAchievement('perfect_wave');
  if (P.bosses >= 1) unlockAchievement('boss_slayer');
  if (P.elites >= 25) unlockAchievement('elite_hunter');
  if (P.kills >= 1000) unlockAchievement('kills_1000');
  if (P.bestCombo >= 20 || state.bestCombo >= 20) unlockAchievement('combo_20');
  if (state.hero && state.hero.level >= 5) unlockAchievement('hero_5');
  if (P.ultTypes && P.ultTypes.length >= 12) unlockAchievement('all_ultimates');
  if (new Set(state.towers.map(t=>t.type)).size >= 6) unlockAchievement('six_towers');
  if (state.challengeDone && state.challengeDone.some(Boolean)) unlockAchievement('challenge_done');
  if (P.endlessRecord >= 20) unlockAchievement('endless_20');
  if (P.gold >= 10000) unlockAchievement('rich');
}

/* ---------- Annuler la dernière pose ---------- */
function undoPlacement() {
  const lp = state.lastPlacement;
  if (!lp || state.realTime - lp.at > 6) return false;
  if (!state.towers.includes(lp.tower)) { state.lastPlacement = null; return false; }
  state.towers = state.towers.filter(t => t !== lp.tower);
  state.gold += lp.cost;
  if (state.selectedExisting === lp.tower) state.selectedExisting = null;
  spawnFloating(lp.tower.x, lp.tower.y, `Pose annulée +${lp.cost}`, COL.goldHi, 13);
  state.lastPlacement = null;
  Sound.sell(); state.uiDirty = true; updateUI();
  return true;
}

/* ---------- Effets (juice de combat) ----------
   Particules typées et plafonnées : jamais d'explosion combinatoire
   pendant une grosse vague, FPS mobile préservé. */
const FX_CAPS = { particles: 260, shockwaves: 16, floating: 18, coins: 48, arcs: 28, fireflies: 30 };
const REDUCED_MOTION = (() => {
  try { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); }
  catch (e) { return false; }
})();
function spawnParticles(gx, gy, color, count, speed, size, life, kind = 'spark') {
  const room = FX_CAPS.particles - state.particles.length;
  const n = Math.max(0, Math.min(count, room));
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, sp = speed * (0.3 + Math.random() * 0.8);
    state.particles.push({ gx, gy, gz: 0.3, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
      vz: kind === 'smoke' ? 0.7 + Math.random() : 1 + Math.random() * 2,
      life: life * (0.6 + Math.random() * 0.6), maxLife: life * 1.2,
      color, size: size * (0.5 + Math.random() * 0.8), kind,
      rot: Math.random() * Math.PI * 2, vr: (Math.random() - 0.5) * 9 });
  }
}
function spawnShockwave(gx, gy, color, maxR, life, kind = 'ring') {
  if (state.shockwaves.length >= FX_CAPS.shockwaves) state.shockwaves.shift();
  state.shockwaves.push({ gx, gy, color, radius: 0, maxR, life, maxLife: life, kind });
}
function spawnFloating(gx, gy, text, color, size = 14) {
  if (state.floatingTexts.length >= FX_CAPS.floating) state.floatingTexts.shift();
  const jitter = ((state.floatingTexts.length % 5) - 2) * 0.16;
  state.floatingTexts.push({ gx: gx + jitter, gy, gz: 0.6 + (state.floatingTexts.length % 3) * 0.14,
    text, color, size, life: 1.1, maxLife: 1.1 });
}
/* Explosion du canon : boule de feu, fumée, débris, onde de choc. */
function spawnExplosion(gx, gy, area) {
  const big = area > 1.25;
  spawnParticles(gx, gy, '#ffb347', big ? 10 : 7, 3.2, 0.20, 0.38, 'fire');
  spawnParticles(gx, gy, '#e05a28', big ? 6 : 4, 2.2, 0.24, 0.5, 'fire');
  spawnParticles(gx, gy, 'rgba(70,64,58,0.8)', big ? 6 : 4, 1.0, 0.30, 0.95, 'smoke');
  spawnParticles(gx, gy, '#6b4a2c', big ? 6 : 4, 3.8, 0.13, 0.65, 'debris');
  spawnShockwave(gx, gy, '#ffb347', area, 0.38, 'ring');
  spawnShockwave(gx, gy, 'rgba(255,220,160,0.9)', area * 0.55, 0.22, 'flash');
  if (big) addShake(0.16, 3.2);
}
function addShake(dur, mag) {
  if (REDUCED_MOTION || (state.settings && state.settings.reduceShake)) return;
  state.shakeT = Math.max(state.shakeT, dur);
  state.shakeMag = Math.max(state.shakeMag, mag);
}
function shakeOffset() {
  if (state.shakeT <= 0 || REDUCED_MOTION) return { x: 0, y: 0 };
  const m = state.shakeMag * Math.min(1, state.shakeT * 5);
  return { x: (Math.random() - 0.5) * 2 * m, y: (Math.random() - 0.5) * 2 * m };
}
/* Pièces d'or : jaillissent du cadavre et volent vers le compteur HUD. */
function goldCounterPos() {
  try {
    const el = document.getElementById('gold-stat');
    const stage = document.getElementById('stage');
    if (el && stage && el.getBoundingClientRect && stage.getBoundingClientRect) {
      const r = el.getBoundingClientRect(), sr = stage.getBoundingClientRect();
      if (r.width > 0 && r.width < view.w) return { x: r.left - sr.left + r.width / 2, y: r.top - sr.top + r.height / 2 };
    }
  } catch (e) {}
  return { x: 52, y: -26 };
}
function spawnCoins(gx, gy, count) {
  const from = tileToScreen(gx, gy, 0.5);
  const to = goldCounterPos();
  for (let i = 0; i < count; i++) {
    if (state.coins.length >= FX_CAPS.coins) break;
    state.coins.push({ x0: from.x + (Math.random() - 0.5) * 18, y0: from.y + (Math.random() - 0.5) * 10,
      x1: to.x, y1: to.y, t: -i * 0.055, dur: 0.62 + Math.random() * 0.18,
      arc: 34 + Math.random() * 30, spin: Math.random() * Math.PI * 2 });
  }
}
function pulseStat(id, cls) {
  try {
    const el = document.getElementById(id);
    if (!el || !el.classList) return;
    el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls);
  } catch (e) {}
}
function updateFx(dt) {
  // Pièces, vignette et tremblement vivent en temps réel (même en pause).
  for (const c of state.coins) {
    c.t += dt / c.dur;
    if (c.t >= 1 && !c.arrived) { c.arrived = true; pulseStat('gold-stat', 'pulse'); }
  }
  state.coins = state.coins.filter(c => c.t < 1.05);
  if (state.vignette > 0) state.vignette = Math.max(0, state.vignette - dt * 1.5);
  if (state.shakeT > 0) { state.shakeT -= dt; if (state.shakeT <= 0) state.shakeMag = 0; }
  for (const a of state.arcs) a.life -= dt;
  state.arcs = state.arcs.filter(a => a.life > 0);
  if (state.novaFxT > 0) state.novaFxT -= dt;
}

/* ---------- Boucle de jeu ---------- */
function dramaticSlowmo(dur = 0.55, scale = 0.35) {
  if (REDUCED_MOTION) return;
  state.slowmoT = Math.max(state.slowmoT, dur);
  state.slowmoScale = scale;
}
function update(dt) {
  state.realTime += dt;
  updateFx(dt);
  if (state.slowmoT > 0) { state.slowmoT -= dt; dt *= state.slowmoScale; }
  const k = 1 - Math.pow(0.001, dt * 8);
  camera.zoom += (camera.targetZoom - camera.zoom) * k;
  camera.panX += (camera.targetPanX - camera.panX) * k;
  camera.panY += (camera.targetPanY - camera.panY) * k;

  if (state.banner && state.realTime - state.banner.start > state.banner.duration) state.banner = null;
  if (state.gameOver || state.paused || state.draft.active) return;
  const scaled = dt * state.speed;
  state.time += scaled;

  while (state.waveQueue.length && state.waveQueue[0].at <= state.time) {
    const q = state.waveQueue.shift();
    spawnEnemy(q.type, q.pathIdx, q.hpMult, { elite: q.elite, giant: q.giant });
  }
  for (const m of state.pendingMeteors) if (state.time >= m.at && !m.done) { m.done = true; explodeMeteor(m); }
  state.pendingMeteors = state.pendingMeteors.filter(m => !m.done);
  // Feuilles / oiseaux occasionnels (plafonnés par les particules).
  state.leafT -= scaled;
  if (state.leafT <= 0) {
    state.leafT = 2.5 + Math.random() * 3;
    const lv = LEVELS[state.levelIdx];
    spawnParticles(Math.random() * lv.cols, Math.random() * lv.rows,
      Math.random() < 0.3 ? '#2e3a34' : '#7a9a4c', 2, 0.7, 0.1, 2.2, 'leaf');
  }

  if (state.comboTimer > 0) { state.comboTimer -= scaled; if (state.comboTimer <= 0) state.combo = 0; }
  if (state.settings && state.settings.autoWave && !state.waveActive && !state.gameOver &&
      state.wave < maxWave() && state.autoWaveAt && state.time >= state.autoWaveAt) startWave();
  Sound.setIntensity(state.waveActive
    ? Math.min(1, 0.3 + state.enemies.length / 22 + (state.enemies.some(e=>e.type==='boss') ? 0.35 : 0))
    : 0.12);
  updateHero(scaled);
  // Rafales des cimes enneigées.
  if (levelBiome(state.levelIdx) === 'snow') {
    state.gustT -= scaled;
    if (state.gustT <= 0) { state.gust = !state.gust; state.gustT = state.gust ? 4 : 9;
      if (state.gust) { const mid = state.paths[0].samples[Math.floor(state.paths[0].samples.length/2)];
        spawnFloating(mid.x, mid.y, 'Rafale de vent !', '#d8ecf4', 13); } }
  } else state.gust = false;
  // Éruptions volcaniques sur le chemin (télégraphiées par l'anneau qui pulse).
  for (const vent of state.lavaVents) {
    vent.cd -= scaled;
    if (vent.cd <= 0) {
      vent.cd = 6.5;
      for (const e of [...state.enemies]) {
        if (e.dead || e.flying) continue;
        const pp = enemyPos(e);
        if (Math.hypot(pp.x - vent.x, pp.y - vent.y) <= 1.45)
          damageEnemy(e, 52 * LEVELS[state.levelIdx].hpm, { type:'lava', pierceArmor:true });
      }
      spawnExplosion(vent.x, vent.y, 1.45);
      spawnParticles(vent.x, vent.y, '#ff7a30', 16, 3.4, 0.18, 0.6, 'fire');
      Sound.meteor();
    }
  }
  // Blizzard éternel : aura passive des Gel ultimes voie 0.
  const blizzards = state.towers.filter(t => t.type==='frost' && t.level>=4 && t.pathIdx===0)
    .map(t => ({ t, st: getTowerStats(t) }));

  for (const e of [...state.enemies]) {
    if (e.dead) continue;
    e.age += scaled;
    if (e.elite === 'regen' && e.hp < e.maxHp)
      e.hp = Math.min(e.maxHp, e.hp + e.maxHp * 0.012 * scaled);
    // Poison empilé (traverse armure et bouclier).
    if (e.poison.length) {
      e.poison = e.poison.filter(pp => pp.until > state.time);
      const dps = e.poison.reduce((sum, pp) => sum + pp.dps, 0);
      if (dps > 0) {
        const owner = e.poison[0].owner;
        damageEnemy(e, dps * scaled, { pierceArmor: true, ignoreShield: true, type: 'poison', owner });
        if (e.dead) continue;
        if (Math.random() < scaled * 2.2) { const pp = enemyPos(e); spawnParticles(pp.x, pp.y, '#a8d84a', 1, 0.5, 0.1, 0.5, 'spore'); }
      }
    }
    // Bouclier : régénération après 4 s sans dégât.
    if (e.shieldMax > 0 && e.shield < e.shieldMax && state.time - e.lastDamageAt > 4)
      e.shield = Math.min(e.shieldMax, e.shield + e.shieldMax * 0.22 * scaled);
    // Soigneur : pulsation de soin aux alliés proches, pas lui-même.
    if (e.type === 'healer') {
      e.healCd -= scaled;
      if (e.healCd <= 0) {
        e.healCd = 2.2;
        const pos = enemyPos(e);
        let healedAny = 0;
        for (const a of state.enemies) {
          if (a === e || a.dead || a.hp >= a.maxHp) continue;
          const ap = enemyPos(a);
          if (Math.hypot(ap.x - pos.x, ap.y - pos.y) > 2.2) continue;
          const amount = Math.min(a.maxHp - a.hp, 14 * e.hpMult);
          a.hp += amount; healedAny += amount;
          spawnParticles(ap.x, ap.y, '#8fe8a8', 3, 0.8, 0.11, 0.6, 'spore');
          spawnFloating(ap.x, ap.y, '+' + Math.round(amount), '#8fe8a8', 11);
        }
        if (healedAny > 0) {
          state.stats.healed += healedAny; state.stats.lastHeal = healedAny;
          spawnShockwave(pos.x, pos.y, '#5fae7a', 2.2, 0.55);
        }
      }
    }
    let sp = e.def.speed * (e.speedMult || 1);
    const modsE = state.relicMods || freshRelicMods();
    sp *= modsE.enemySpeedMult;
    if (state.weather === 'moon') sp *= 1.15;
    if (state.weather === 'wind' && e.flying) sp *= 1.10;
    if (state.gust && e.flying) sp *= 0.82;
    if (!e.flying) for (const zone of state.biomeZones) {
      const pp0 = enemyPos(e);
      if (Math.hypot(pp0.x - zone.x, pp0.y - zone.y) <= zone.r) { sp *= zone.slow; break; }
    }
    for (const bz of blizzards) {
      const pp1 = enemyPos(e);
      if (!e.flying && Math.hypot(pp1.x - bz.t.x, pp1.y - bz.t.y) <= bz.st.range) {
        if (e.elite !== 'frostImmune') sp *= 0.72;
        damageEnemy(e, bz.st.dmg * 0.55 * scaled, { owner: bz.t, type:'frost' });
        if (e.dead) break;
        if (!bz.t._blizzardCounted) { bz.t._blizzardCounted = true; recordUlt('frost_blizzard', 0); }
      }
    }
    if (e.dead) continue;
    // Le Gardien bloque le passage : les ennemis au sol le combattent.
    if (state.hero && !state.hero.dead && !e.flying) {
      const pp2 = enemyPos(e);
      if (Math.hypot(pp2.x - state.hero.x, pp2.y - state.hero.y) <= 0.85) {
        sp *= 0.32;
        const dps = e.type==='boss' ? 26 : e.type==='armored' ? 11 : e.type==='shielded' ? 10 :
          e.type==='splitter' ? 8 : e.type==='healer' ? 4 : 5;
        damageHero(dps * (e.elite ? 1.6 : 1) * scaled);
      }
    }
    if (state.time < e.rootUntil) sp = 0;
    else if (state.time < e.frozenUntil && e.elite !== 'frostImmune') sp *= 0.12;
    else if (state.time < e.stunUntil) sp = 0;
    else if (state.time < e.slowUntil && e.elite !== 'frostImmune') sp *= e.slowFactor;
    if (e.poison.length) sp *= 0.88;
    e.d += sp * scaled;
    if (e.hitFlash > 0) e.hitFlash -= scaled;
    if (e.d >= e.path.total) {
      e.dead = true;
      state.leaksThisWave++;
      if (state.challenge) state.challenge.leaked = true;
      state.combo = 0; state.comboTimer = 0;
      state.lives -= e.def.leak;
      const end = e.path.samples[e.path.samples.length - 1];
      spawnParticles(end.x, end.y, COL.heart, e.def.leak >= 5 ? 30 : 16, 3.4, 0.2, 0.7, 'heart');
      spawnParticles(end.x, end.y, '#7a1f1f', 8, 2, 0.22, 0.8, 'smoke');
      spawnShockwave(end.x, end.y, COL.heart, e.def.leak >= 5 ? 2.1 : 1.5, 0.5);
      spawnFloating(end.x, end.y, '-' + e.def.leak + ' ♥', COL.heartHi, e.def.leak >= 5 ? 24 : 18);
      state.vignette = Math.min(1, state.vignette + (e.def.leak >= 5 ? 0.95 : 0.55));
      addShake(e.def.leak >= 5 ? 0.4 : 0.2, e.def.leak >= 5 ? 5.5 : 3);
      pulseStat('lives-stat', 'shake');
      Sound.leak();
      state.uiDirty = true;
    }
  }
  state.enemies = state.enemies.filter(e => !e.dead);

  for (const t of state.towers) {
    t.age += scaled;
    if (t.recoil > 0) t.recoil -= scaled * 4;
    if (t.flash > 0) t.flash -= scaled;
    if (t.level >= 4 && t.pathIdx !== null) {
      const ultDef = ULTIMATES[t.type][t.pathIdx];
      if (ultDef.cooldown > 0) {
        t.ultCd = (t.ultCd ?? 3) - scaled;
        if (t.ultCd <= 0) {
          const stU = getTowerStats(t);
          if (triggerUltimate(t, stU)) {
            const modsU = state.relicMods || freshRelicMods();
            t.ultCd = ultDef.cooldown * modsU.ultCdMult;
            t.flash = 0.14;
          } else t.ultCd = 0.4;
        }
      }
    }
    t.cooldown -= scaled;
    if (t.cooldown > 0) continue;
    const st = getTowerStats(t);
    const targets = towerTargets(t, st);
    if (!targets.length) { t.cooldown = 0.05; continue; }
    const primary = targets[0];
    t.angle = Math.atan2(primary.pos.y - t.y, primary.pos.x - t.x);
    t.recoil = 1;
    t.flash = 0.09;
    if (t.type === 'tesla') { fireTesla(t, st, primary); t.cooldown = st.cd; continue; }
    // Multi-tir : cibles distinctes (repli sur la première si pas assez d'ennemis).
    for (let m = 0; m < st.multi; m++) {
      const tgt = targets[Math.min(m, targets.length - 1)];
      state.projectiles.push({ gx: t.x, gy: t.y, gz: 0.7, target: tgt.e,
        lastX: tgt.pos.x, lastY: tgt.pos.y, sx: t.x, sy: t.y,
        totalDist: Math.max(0.6, Math.hypot(tgt.pos.x - t.x, tgt.pos.y - t.y)),
        dirX: Math.cos(t.angle), dirY: Math.sin(t.angle), age: 0,
        speed: t.type === 'sniper' ? 15 : t.type === 'cannon' ? 6.2 : t.type === 'druid' ? 7.5 : 8.5,
        damage: st.dmg, color: TOWERS[t.type].color,
        area: st.area, slow: st.slow, slowDur: st.slowDur, pierceArmor: st.pierceArmor,
        poisonDps: st.poisonDps, poisonDur: st.poisonDur, poisonMax: st.poisonMax, poisonArea: st.poisonArea,
        owner: t, type: t.type, trail: [] });
    }
    t.cooldown = st.cd;
  }

  for (const p of state.projectiles) {
    let tx, ty;
    if (p.target && !p.target.dead) {
      const pos = enemyPos(p.target);
      tx = pos.x; ty = pos.y; p.lastX = tx; p.lastY = ty;
    } else if (p.area) { tx = p.lastX; ty = p.lastY; } // l'obus explose quand même
    else { p.done = true; continue; }
    const dx = tx - p.gx, dy = ty - p.gy;
    const d = Math.hypot(dx, dy), step = p.speed * scaled;
    if (d <= step + 0.12) {
      if (p.area) {
        for (const e2 of [...state.enemies]) {
          if (e2.dead || e2.flying) continue;
          const pos2 = enemyPos(e2);
          const dist = Math.hypot(pos2.x - tx, pos2.y - ty);
          if (dist <= p.area) {
            const falloff = e2 === p.target ? 1 : 0.65;
            damageEnemy(e2, p.damage * falloff, { pierceArmor: p.pierceArmor, owner: p.owner, type: p.type });
          }
        }
        spawnExplosion(tx, ty, p.area);
      } else if (p.target && !p.target.dead) {
        damageEnemy(p.target, p.damage, { pierceArmor: p.pierceArmor, slow: p.slow, slowDur: p.slowDur, owner: p.owner, type: p.type });
        if (p.type === 'druid' && p.poisonDps > 0) {
          applyPoison(p.target, p.poisonDps, p.poisonDur, p.poisonMax, p.owner);
          spawnParticles(tx, ty, '#a8d84a', 8, 1.6, 0.14, 0.6, 'spore');
          if (p.poisonArea > 0) for (const e2 of [...state.enemies]) {
            if (e2 === p.target || e2.dead || e2.flying) continue;
            const p2 = enemyPos(e2);
            if (Math.hypot(p2.x - tx, p2.y - ty) <= p.poisonArea) {
              applyPoison(e2, p.poisonDps * 0.7, p.poisonDur, p.poisonMax, p.owner);
              spawnParticles(p2.x, p2.y, '#a8d84a', 3, 1.2, 0.12, 0.5, 'spore');
            }
          }
          Sound.spore();
        }
      }
      if (!p.area) {
        spawnParticles(tx, ty, p.color, p.type === 'frost' ? 9 : 6, 2.2, 0.11, 0.32,
          p.type === 'frost' ? 'ice' : 'spark');
        spawnShockwave(tx, ty, p.color, 0.32, 0.18, 'flash');
      }
      p.done = true;
    } else {
      p.age += scaled;
      p.dirX = dx / d; p.dirY = dy / d;
      p.trail.push({ gx: p.gx, gy: p.gy, gz: p.gz, life: p.type === 'sniper' ? 0.16 : 0.26 });
      const maxTrail = p.type === 'sniper' ? 9 : 7;
      if (p.trail.length > maxTrail) p.trail.shift();
      if (p.type === 'cannon' && Math.random() < 0.55)
        spawnParticles(p.gx, p.gy, 'rgba(90,82,74,0.8)', 1, 0.25, 0.16, 0.55, 'smoke');
      if (p.type === 'frost' && Math.random() < 0.5)
        spawnParticles(p.gx, p.gy, '#bfeaf2', 1, 0.4, 0.09, 0.4, 'ice');
      if (p.type === 'druid' && Math.random() < 0.6)
        spawnParticles(p.gx, p.gy, '#a8d84a', 1, 0.35, 0.1, 0.55, 'spore');
      p.gx += (dx / d) * step;
      p.gy += (dy / d) * step;
      // Obus en cloche : hauteur selon l'avancement du vol.
      if (p.type === 'cannon') {
        const prog = Math.min(1, Math.hypot(p.gx - p.sx, p.gy - p.sy) / p.totalDist);
        p.gz = 0.7 + Math.sin(prog * Math.PI) * 1.05;
      } else if (p.target && p.target.flying) p.gz = 0.95;
    }
  }
  state.projectiles = state.projectiles.filter(p => !p.done);
  for (const p of state.projectiles) {
    for (const tr of p.trail) tr.life -= scaled;
    p.trail = p.trail.filter(tr => tr.life > 0);
  }
  state.enemies = state.enemies.filter(e => !e.dead);

  for (const pa of state.particles) {
    pa.gx += pa.vx * scaled; pa.gy += pa.vy * scaled; pa.gz += pa.vz * scaled;
    pa.rot = (pa.rot || 0) + (pa.vr || 0) * scaled;
    if (pa.kind === 'smoke' || pa.kind === 'soul') { pa.vz = Math.min(1.6, pa.vz + 1.4 * scaled); }
    else { pa.vz -= 6 * scaled; if (pa.gz < 0) { pa.gz = 0; pa.vz = 0; } }
    const damp = Math.pow(0.9, scaled * 60);
    pa.vx *= damp; pa.vy *= damp;
    pa.life -= scaled;
  }
  state.particles = state.particles.filter(pa => pa.life > 0);

  for (const sw of state.shockwaves) {
    sw.life -= scaled;
    const progress = 1 - sw.life / sw.maxLife;
    sw.radius = sw.maxR * (1 - Math.pow(1 - progress, 2));
  }
  state.shockwaves = state.shockwaves.filter(sw => sw.life > 0);

  for (const ft of state.floatingTexts) { ft.gz += 0.8 * scaled; ft.life -= scaled; }
  state.floatingTexts = state.floatingTexts.filter(ft => ft.life > 0);

  // Fin de vague : bonus quand tout est repoussé et qu'aucune vague
  // suivante n'a été lancée par anticipation entre-temps.
  if (state.waveActive && state.waveQueue.length === 0 && state.enemies.length === 0) {
    state.waveActive = false;
    if (state.lives > 0 && (isEndless() || state.wave < 10)) {
      let bonus = 25 + state.wave * 4;
      const interest = state.bonuses ? Math.min(35, Math.floor(state.gold * state.bonuses.interest)) : 0;
      bonus += interest;
      let perfectBonus = 0;
      if (state.perfectEligible && state.leaksThisWave === 0 && state.wave > 0) {
        perfectBonus = 10 + state.wave;
        bonus += perfectBonus;
        state.perfectWaves++;
        if (state.persist) state.persist.perfect++;
        const midP = state.paths[0].samples[Math.floor(state.paths[0].samples.length / 2)];
        spawnFloating(midP.x, midP.y - 1, `Vague parfaite +${perfectBonus} or`, COL.goldHi, 17);
        dramaticSlowmo(0.3, 0.6);
        spawnParticles(midP.x, midP.y, COL.goldHi, 18, 3.4, 0.15, 0.8, 'spark');
        spawnShockwave(midP.x, midP.y, COL.gold, 2.4, 0.6);
        Sound.victory();
        evaluateAchievements();
      }
      state.gold += bonus; state.totalGold += bonus;
      if (state.persist) state.persist.gold += bonus;
      const mid = state.paths[0].samples[Math.floor(state.paths[0].samples.length / 2)];
      spawnFloating(mid.x, mid.y, '+' + bonus + ' or' + (interest ? ' (intérêt)' : ''), COL.gold, 19);
      state.uiDirty = true;
      saveProgress();
      openDraft();
    }
    state.uiDirty = true;
  }

  if (state.lives <= 0 && !state.gameOver) {
    state.lives = Math.max(0, state.lives);
    state.gameOver = true; state.won = false; Sound.defeat();
    if (isEndless() && state.persist) {
      state.persist.endlessRecord = Math.max(state.persist.endlessRecord, state.wave);
      state.endlessRecord = state.persist.endlessRecord;
      evaluateAchievements();
    }
    saveProgress();
    showOverlay(false);
  } else if (!isEndless() && state.wave >= 10 && !state.waveActive && state.waveQueue.length === 0 &&
             state.enemies.length === 0 && !state.gameOver) {
    state.gameOver = true; state.won = true; Sound.victory();
    state.lastStars = calcStars(state.lives, LEVELS[state.levelIdx].lives);
    if (state.lastStars > (state.stars[state.levelIdx] || 0)) state.stars[state.levelIdx] = state.lastStars;
    if (state.levelIdx >= state.unlocked && state.levelIdx < 14) state.unlocked = state.levelIdx + 1;
    if (state.persist) state.persist.wins++;
    // Défi optionnel : étoile bonus si les conditions ont tenu.
    state.challengeWon = false;
    const chDef = getChallenge(state.levelIdx), ch = state.challenge;
    if (chDef && ch) {
      const ok = chDef.id === 'no_power' ? !ch.usedPower
        : chDef.id === 'no_sell' ? !ch.sold
        : chDef.id === 'max6' ? ch.towersPeak <= 6
        : chDef.id === 'no_leak' ? !ch.leaked : false;
      if (ok) { state.challengeWon = true; state.challengeDone[state.levelIdx] = true; }
    }
    if (state.relic.chosen) unlockAchievement('relic_win');
    if (state.levelIdx === 14) unlockAchievement('campaign');
    evaluateAchievements();
    saveProgress();
    showOverlay(true);
  }
  if (isEndless() && state.persist && state.wave > state.persist.endlessRecord) {
    state.persist.endlessRecord = state.wave;
    state.endlessRecord = state.wave;
    evaluateAchievements();
  }
}

