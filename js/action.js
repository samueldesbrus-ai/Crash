/* NOYAU — ACTION DIRECTE : le Gardien incarné.
   Boucle : construire (calme) → assaut (joystick, combo, dash,
   onde, ultime) → don → construire… Les ennemis ne suivent plus un
   chemin : steering libre vers le Gardien ou le Noyau, attaques
   télégraphiées, boss en duel à patterns.
   Sprites : chargeur + repli vectoriel (voir SPRITES plus bas). */
'use strict';

/* ============================================================
   Sprites individuels + repli vectoriel
   Les assets validés arrivent par js/assets-data.js (modules
   base64 générés depuis assets/, voir assets/manifest.json) :
   window.NOYAU_ASSETS = { sprites: { nom: {src, w, h, anchor} } }
   Si un sprite manque ou n'est pas chargé, le dessin vectoriel
   d'origine prend le relais — jamais d'écran cassé.
   ============================================================ */
const SPRITES = { defs: {}, images: {}, ready: {} };
function loadSpriteAssets() {
  try {
    const data = (typeof window !== 'undefined' && window.NOYAU_ASSETS) || null;
    if (!data || !data.sprites) return 0;
    let n = 0;
    for (const [name, def] of Object.entries(data.sprites)) {
      SPRITES.defs[name] = def;
      if (typeof Image === 'undefined') continue;
      const img = new Image();
      img._spriteName = name;
      img.onload = () => { SPRITES.ready[name] = true; };
      img.onerror = () => { SPRITES.ready[name] = false; };
      img.src = def.src;
      SPRITES.images[name] = img;
      n++;
    }
    return n;
  } catch (e) { return 0; }
}
function spriteReady(name) { return !!(SPRITES.ready[name] && SPRITES.images[name]); }
/* Dessine un sprite ancré au sol (anchor = [ax, ay] normalisés,
   défaut centre-bas). Retourne false si absent → repli vectoriel. */
function drawSprite(name, x, y, w, h, flip) {
  if (!spriteReady(name)) return false;
  const def = SPRITES.defs[name] || {};
  const anchor = Array.isArray(def.anchor) ? def.anchor
    : [def.anchor && def.anchor.x !== undefined ? def.anchor.x : 0.5,
       def.anchor && def.anchor.y !== undefined ? def.anchor.y : 0.97];
  ctx.save();
  ctx.translate(x, y);
  if (flip) ctx.scale(-1, 1);
  ctx.drawImage(SPRITES.images[name], -w * anchor[0], -h * anchor[1], w, h);
  ctx.restore();
  return true;
}
function spriteForEnemy(e) {
  const names = [`enemy-${e.type}-attack`, `enemy-${e.type}-walk`, `enemy-${e.type}`];
  if (e.windup) return names[0];
  return names[1];
}
function spriteForHero(h) {
  if (h.dead) return 'hero-dead';
  if (h.dashT > 0) return 'hero-dash';
  if (state.lastHeroAbility && state.time - state.lastHeroAbility.at < 0.45) return 'hero-onde';
  if (h.hitFlash > 0.08) return 'hero-hurt';
  if (h.attackAnim > 0.25) return `hero-combo-${(h.comboStep % 3) + 1}`;
  if (h.moving) return Math.sin(h.walkPhase) > 0 ? 'hero-run' : 'hero-run2';
  return 'hero-idle';
}
function spriteForTower(t) {
  if (t.level >= 4) return `tower-${t.type}-ultime`;
  if (t.level >= 2) return `tower-${t.type}`; // pas d'asset spécialisation : base + étoiles moteur
  return `tower-${t.type}`;
}

/* ============================================================
   Arène : portes, Noyau, décor étendu, cases constructibles
   ============================================================ */
function arenaLevel() { return LEVELS[state.levelIdx]; }
function setupArena(idx) {
  const lv = LEVELS[idx];
  state.phase = 'build';
  state.buildMode = false;
  state.core = { x: lv.core.x, y: lv.core.y, r: 1.05, hitFlash: 0 };
  state.telegraphs = [];
  state.enemyProjectiles = [];
  state.spawnCounter = 0;
  state.joy = { active: false, id: null, ox: 0, oy: 0, dx: 0, dy: 0, mag: 0 };
  state.heroMove = { x: 0, y: 0, mag: 0 };
  state.keys = {};
  state.manualZoom = 1;
  // Portes : départs des anciens chemins (projetés sur le bord) +
  // points cardinaux selon le niveau (2 portes au niveau 1, jusqu'à 4).
  const gates = [];
  const addGate = (x, y) => {
    // Projeter sur le bord le plus proche : les portes sont sur les murs de l'arène.
    const dl = x, dr = lv.cols - 1 - x, dt = y, db = lv.rows - 1 - y;
    const m = Math.min(dl, dr, dt, db);
    if (m === dl) x = 0; else if (m === dr) x = lv.cols - 1;
    else if (m === dt) y = 0; else y = lv.rows - 1;
    x = Math.max(0, Math.min(lv.cols - 1, Math.round(x)));
    y = Math.max(0, Math.min(lv.rows - 1, Math.round(y)));
    if (!gates.some(g => Math.hypot(g.x - x, g.y - y) < 4)) gates.push({ x, y });
  };
  for (const p of state.paths) addGate(p.samples[0].x, p.samples[0].y);
  const want = Math.min(4, 2 + Math.floor(idx / 4));
  const cardinals = [
    { x: lv.cols - 1, y: lv.core.y }, { x: lv.core.x, y: 0 },
    { x: lv.core.x, y: lv.rows - 1 }, { x: 0, y: lv.core.y },
  ];
  for (const c of cardinals) { if (gates.length >= want) break; addGate(c.x, c.y); }
  state.gates = gates;
  // Décor étendu dans l'anneau extérieur (seedé, hors portes/Noyau).
  const rng = mulberry32(91000 + idx * 613);
  state.arenaDecor = [];
  const biome = levelBiome(idx);
  for (let x = 0; x < lv.cols; x++) for (let y = 0; y < lv.rows; y++) {
    const outer = x < 4 || y < 4 || x >= lv.cols - 4 || y >= lv.rows - 4;
    if (!outer) continue;
    if (gates.some(g => Math.hypot(g.x - x, g.y - y) < 2.2)) continue;
    // Jamais sur l'axe porte→Noyau : pas de mur invisible sur la route d'attaque.
    let onAxis = false;
    for (const g of gates) {
      const vx = state.core.x - g.x, vy = state.core.y - g.y;
      const t = Math.max(0, Math.min(1, ((x - g.x) * vx + (y - g.y) * vy) / (vx * vx + vy * vy || 1)));
      if (Math.hypot(x - (g.x + vx * t), y - (g.y + vy * t)) < 1.35) { onAxis = true; break; }
    }
    if (onAxis) continue;
    if (rng() > 0.11) continue;
    const roll = rng();
    let type = roll < 0.55 ? 'tree' : roll < 0.72 ? 'rock' : roll < 0.86 ? 'bush' : 'pine';
    if (biome === 'snow' && type === 'tree') type = 'pine';
    if (biome === 'volcano' && roll > 0.9) type = 'lava';
    if (biome === 'swamp' && roll > 0.88) type = 'pool';
    if (biome === 'core' && roll > 0.9) type = 'crystal';
    if (biome === 'ruins' && roll > 0.9) type = 'pillar';
    state.arenaDecor.push({ type, x: x + (rng() - 0.5) * 0.5, y: y + (rng() - 0.5) * 0.5, decor: true });
  }
  // Cases constructibles : partout sauf décor, Noyau (rayon 1,6),
  // portes (rayon 1,4) et bordure immédiate des portes.
  state.buildableSet = new Set();
  const decorSet = new Set([...(lv.decor || []), ...state.arenaDecor]
    .map(d => `${Math.round(d.x)},${Math.round(d.y)}`));
  for (let x = 0; x < lv.cols; x++) for (let y = 0; y < lv.rows; y++) {
    if (decorSet.has(`${x},${y}`)) continue;
    if (Math.hypot(x - state.core.x, y - state.core.y) < 1.7) continue;
    if (gates.some(g => Math.hypot(g.x - x, g.y - y) < 1.5)) continue;
    state.buildableSet.add(`${x},${y}`);
  }
  // Tuiles spéciales : près du Noyau et des axes portes→Noyau.
  {
    const rngS = mulberry32(31000 + idx * 733);
    const cand = [...state.buildableSet].map(k => {
      const [x, y] = k.split(',').map(Number);
      const dCore = Math.hypot(x - state.core.x, y - state.core.y);
      let score = Math.max(0, 9 - dCore) * 2 + rngS() * 6;
      for (const g of gates) {
        // distance au segment porte→Noyau
        const vx = state.core.x - g.x, vy = state.core.y - g.y;
        const t = Math.max(0, Math.min(1, ((x - g.x) * vx + (y - g.y) * vy) / (vx * vx + vy * vy || 1)));
        const d = Math.hypot(x - (g.x + vx * t), y - (g.y + vy * t));
        score += Math.max(0, 3.2 - d) * 2.4;
      }
      return { x, y, score };
    }).filter(c => { const d = Math.hypot(c.x - state.core.x, c.y - state.core.y); return d >= 2.2 && d <= 7.5; })
      .sort((a, b) => b.score - a.score);
    const tileCount = biome === 'ruins' ? 7 : 4;
    const types = ['height', 'grove', 'ruins', 'height', 'grove', 'ruins', 'height'];
    state.specialTiles = []; state.specialTileMap = {};
    for (let i = 0; i < tileCount && cand.length; i++) {
      const chosen = cand.find(c => state.specialTiles.every(t => Math.hypot(t.x - c.x, t.y - c.y) >= 3));
      if (!chosen) break;
      const tile = { x: chosen.x, y: chosen.y, type: types[i] };
      state.specialTiles.push(tile);
      state.specialTileMap[`${tile.x},${tile.y}`] = tile.type;
      cand.splice(cand.indexOf(chosen), 1);
    }
  }
  // Zones de biome repositionnées dans l'arène.
  if (biome === 'swamp') {
    state.biomeZones = gates.slice(0, 3).map((g, i) => ({
      x: g.x + (state.core.x - g.x) * (0.35 + i * 0.15),
      y: g.y + (state.core.y - g.y) * (0.35 + i * 0.15), r: 1.7, slow: 0.75 }));
  }
  if (biome === 'volcano') {
    state.lavaVents = gates.slice(0, 3).map((g, i) => ({
      x: g.x + (state.core.x - g.x) * (0.4 + i * 0.16),
      y: g.y + (state.core.y - g.y) * (0.4 + i * 0.16), cd: 3.5 + i * 1.3 }));
  }
  // Lucioles sur toute l'arène.
  {
    const rngF = mulberry32(9900 + idx * 57);
    state.fireflies = [];
    for (let i = 0; i < FX_CAPS.fireflies; i++)
      state.fireflies.push({ x: rngF() * lv.cols, y: rngF() * lv.rows,
        phase: rngF() * Math.PI * 2, speed: 0.4 + rngF() * 0.7 });
  }
}
function allDecor() {
  return [...(arenaLevel().decor || []), ...(state.arenaDecor || [])];
}
function isObstacle(x, y, r) {
  for (const d of allDecor()) {
    if (d.type === 'bush' || d.type === 'pool' || d.type === 'lava') continue;
    if (Math.hypot(d.x - x, d.y - y) < r + 0.42) return d;
  }
  return null;
}
function clampArena(o, margin) {
  const lv = arenaLevel();
  o.x = Math.max(margin, Math.min(lv.cols - 1 - margin, o.x));
  o.y = Math.max(margin, Math.min(lv.rows - 1 - margin, o.y));
}

/* ============================================================
   Caméra suiveuse
   ============================================================ */
function actionZoom() {
  const portrait = view.h > view.w;
  let z;
  if (effectiveViewMode() === 'iso') z = portrait ? 0.78 : 0.92;
  else z = portrait ? 1.02 : 1.08; // tuile ~53-56 px écran : lisible, action proche
  if (state.phase === 'build') z *= portrait ? 0.74 : 0.82; // recul pour construire
  return z * (state.manualZoom || 1);
}
/* Bornes caméra : le rectangle visible ne sort pas de l'arène
   augmentée d'une marge décorative (lisière de forêt/brume du
   backdrop). Le clamp se fait dans l'espace projeté (pixels monde),
   donc il vaut pour la vue Dessus comme pour l'Iso (losange : les
   coins hors losange sont remplis par le backdrop), en portrait
   comme en paysage, et à tout zoom pincement. Si le zoom dézoomé
   (construction + pincement mini) rend l'écran plus grand que
   l'arène+marge sur un axe, on centre l'arène sur cet axe et la
   forêt de bord remplit le reste — jamais de fond uni. */
const CAMERA_MARGIN_TILES = 2;
function arenaCameraBounds() {
  const lv = arenaLevel(), m = CAMERA_MARGIN_TILES;
  const corners = [tileToIso(-0.5 - m, -0.5 - m),
                   tileToIso(lv.cols - 0.5 + m, -0.5 - m),
                   tileToIso(lv.cols - 0.5 + m, lv.rows - 0.5 + m),
                   tileToIso(-0.5 - m, lv.rows - 0.5 + m)];
  const xs = corners.map(c => c.x), ys = corners.map(c => c.y);
  return { minX: Math.min(...xs), maxX: Math.max(...xs),
           minY: Math.min(...ys), maxY: Math.max(...ys) };
}
function clampCameraPan(panX, panY, zoom) {
  if (!zoom || !isFinite(zoom) || !isFinite(panX) || !isFinite(panY))
    return { panX, panY };
  const b = arenaCameraBounds();
  const hw = view.w / (2 * zoom), hh = view.h / (2 * zoom);
  // Centre visible en pixels monde : écran = iso*zoom + view/2 + pan.
  let cx = -panX / zoom, cy = -panY / zoom;
  cx = (b.maxX - b.minX <= hw * 2) ? (b.minX + b.maxX) / 2
       : Math.max(b.minX + hw, Math.min(b.maxX - hw, cx));
  cy = (b.maxY - b.minY <= hh * 2) ? (b.minY + b.maxY) / 2
       : Math.max(b.minY + hh, Math.min(b.maxY - hh, cy));
  return { panX: -cx * zoom, panY: -cy * zoom };
}
function cameraTargetFor(x, y) {
  const iso = tileToIso(x, y);
  const z = actionZoom();
  const pan = clampCameraPan(-iso.x * z,
    -iso.y * z + (state.phase === 'assault' ? 26 : 0), z);
  return { zoom: z, panX: pan.panX, panY: pan.panY };
}
function snapCameraToHero() {
  if (!state.hero) return;
  const t = cameraTargetFor(state.hero.x, state.hero.y);
  camera.zoom = camera.targetZoom = t.zoom;
  camera.panX = camera.targetPanX = t.panX;
  camera.panY = camera.targetPanY = t.panY;
  camera.userMoved = false;
}
function updateCamera(dt) {
  if (!state.hero) return;
  // Légère anticipation dans la direction du déplacement.
  const h = state.hero;
  const lead = 0.55;
  const tx = h.x + (h.vx || 0) * lead * 0.28;
  const ty = h.y + (h.vy || 0) * lead * 0.28;
  const t = cameraTargetFor(tx, ty);
  camera.targetZoom = t.zoom; camera.targetPanX = t.panX; camera.targetPanY = t.panY;
  const k = 1 - Math.pow(0.0015, dt * 3.2); // lerp doux, sans retard mou
  camera.zoom += (camera.targetZoom - camera.zoom) * k;
  camera.panX += (camera.targetPanX - camera.panX) * k;
  camera.panY += (camera.targetPanY - camera.panY) * k;
  // Clamp aussi la position courante (pas seulement la cible) : pendant
  // une transition de zoom/phase, le rectangle visible ne dépasse
  // jamais l'arène+marge, et l'arrêt au bord reste doux (la cible
  // clampée est fixe sur l'axe borné, le lerp y converge).
  const pan = clampCameraPan(camera.panX, camera.panY, camera.zoom);
  camera.panX = pan.panX; camera.panY = pan.panY;
}

/* ============================================================
   Gardien : déplacement, combo, dash, onde, ultime
   ============================================================ */
function setHeroMove(x, y) {
  const m = Math.hypot(x, y);
  if (m > 1) { x /= m; y /= m; }
  state.heroMove = { x, y, mag: Math.min(1, m) };
}
function screenVecToWorld(dx, dy) {
  // Convertit un vecteur écran (joystick) en vecteur monde selon la base.
  const det = BASIS.ax * BASIS.by - BASIS.ay * BASIS.bx;
  if (!det) return { x: dx, y: dy };
  return { x: (dx * BASIS.by - dy * BASIS.bx) / det * 52,
           y: (BASIS.ax * dy - BASIS.ay * dx) / det * 52 };
}
function heroAimAssist() {
  const h = state.hero;
  let best = null, bestScore = -1;
  for (const e of state.enemies) {
    if (e.dead) continue;
    const d = Math.hypot(e.x - h.x, e.y - h.y);
    if (d > 2.3) continue;
    const ang = Math.atan2(e.y - h.y, e.x - h.x);
    let diff = Math.abs(((ang - h.angle + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
    if (diff > 1.25 && d > 0.9) continue;
    const score = (2.3 - d) + (1.25 - diff) * 0.6 + (e.type === 'boss' ? 0.5 : 0);
    if (score > bestScore) { bestScore = score; best = e; }
  }
  return best;
}
function heroAttack() {
  const h = state.hero;
  if (!h || h.dead || state.gameOver || state.draft.active) return false;
  if (h.attackCd > 0) { h.attackQueued = true; return false; }
  const target = heroAimAssist();
  if (target) h.angle = Math.atan2(target.y - h.y, target.x - h.x);
  const step = h.comboStep % 3;
  const mods = state.relicMods || freshRelicMods();
  const range = step === 2 ? 1.85 : 1.6;
  const arc = step === 2 ? 2.6 : 1.95; // radians, total
  const dmgBase = h.dmg * mods.heroDmgMult * (step === 2 ? 1.65 : step === 1 ? 1.12 : 1);
  let hits = 0;
  for (const e of [...state.enemies]) {
    if (e.dead) continue;
    const d = Math.hypot(e.x - h.x, e.y - h.y);
    if (d > range + (e.def.r || 0.4)) continue;
    const ang = Math.atan2(e.y - h.y, e.x - h.x);
    const diff = Math.abs(((ang - h.angle + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
    if (diff > arc / 2 && d > 0.75) continue;
    const dealt = damageEnemy(e, dmgBase, { owner: h, type: 'hero', pierceArmor: h.level >= 3 });
    hits++;
    // Recul : le 3e temps projette.
    const kb = (step === 2 ? 0.85 : 0.28) * (e.type === 'boss' ? 0.12 : e.type === 'armored' || e.type === 'shielded' ? 0.4 : 1);
    if (!e.dead && !e.flying) { e.x += Math.cos(ang) * kb; e.y += Math.sin(ang) * kb; clampArena(e, 0.3); }
    if (h.fireLance && !e.dead) { e.burnUntil = state.time + 2.2; e.burnDps = h.dmg * 0.55; }
    spawnParticles(e.x, e.y, h.fireLance ? '#ffb347' : '#ffd98a', 5, 2.4, 0.11, 0.3, h.fireLance ? 'fire' : 'spark');
    void dealt;
  }
  h.comboStep = step + 1;
  h.comboWindowUntil = state.time + 0.85;
  h.attackCd = h.cd;
  h.attackAnim = 1;
  h.lastAttack = { step, hits, at: state.time, range, arc };
  // Petit pas en avant : le combo avance, sensation d'action.
  h.x += Math.cos(h.angle) * 0.14; h.y += Math.sin(h.angle) * 0.14;
  clampArena(h, 0.35);
  if (hits > 0) {
    h.ultCharge = Math.min(100, h.ultCharge + hits * 1.6 * (h.ultRate || 1));
    Sound.kill();
  }
  state.uiDirty = true;
  return true;
}
function heroDash() {
  const h = state.hero;
  if (!h || h.dead || state.gameOver) return false;
  if (h.dashCharges <= 0) { Sound.error(); return false; }
  const mv = state.heroMove;
  let dx, dy;
  if (mv && mv.mag > 0.15) { dx = mv.x / (mv.mag || 1); dy = mv.y / (mv.mag || 1); }
  else { dx = Math.cos(h.angle); dy = Math.sin(h.angle); }
  h.dashCharges--;
  h.dashT = 0.22;
  h.nearMissDone = false;
  h.dashDirX = dx; h.dashDirY = dy;
  h.angle = Math.atan2(dy, dx);
  h.iframeUntil = state.time + 0.34;
  h.lastDashAt = state.time;
  spawnParticles(h.x, h.y, COL.goldHi, 10, 2.2, 0.13, 0.4, 'spark');
  Sound.zap();
  state.uiDirty = true;
  return true;
}
function heroUlt() {
  const h = state.hero;
  if (!h || h.dead || h.ultCharge < 100 || state.gameOver) return false;
  h.ultCharge = 0;
  const R = 4.2;
  let hits = 0;
  for (const e of [...state.enemies]) {
    if (e.dead) continue;
    const d = Math.hypot(e.x - h.x, e.y - h.y);
    if (d > R) continue;
    damageEnemy(e, 270 * (1 + (h.level - 1) * 0.16), { owner: h, type: 'hero', pierceArmor: true });
    if (!e.dead) {
      e.stunUntil = Math.max(e.stunUntil, state.time + 1.5);
      const ang = Math.atan2(e.y - h.y, e.x - h.x);
      if (!e.flying && e.type !== 'boss') { e.x += Math.cos(ang) * 1.1; e.y += Math.sin(ang) * 1.1; clampArena(e, 0.3); }
    }
    hits++;
  }
  h.hp = Math.min(h.maxHp, h.hp + h.maxHp * 0.3);
  h.iframeUntil = Math.max(h.iframeUntil, state.time + 0.6);
  spawnShockwave(h.x, h.y, COL.goldHi, R, 0.75);
  spawnParticles(h.x, h.y, COL.goldHi, 36, 5, 0.18, 0.8, 'spark');
  spawnFloating(h.x, h.y, 'JUGEMENT DU NOYAU !', COL.goldHi, 19);
  addShake(0.4, 6); dramaticSlowmo(0.35, 0.45); Sound.roar();
  h.lastUlt = { at: state.time, hits };
  state.uiDirty = true;
  return true;
}
function updateHeroAction(scaled) {
  const h = state.hero; if (!h) return;
  if (h.hitFlash > 0) h.hitFlash -= scaled;
  if (h.attackAnim > 0) h.attackAnim -= scaled * 3.4;
  if (h.dead) {
    h.vx = 0; h.vy = 0; h.moving = false;
    if (state.time >= h.respawnAt) {
      h.dead = false; h.hp = h.maxHp;
      h.x = state.core.x; h.y = state.core.y + 1.7; h.tx = h.x; h.ty = h.y;
      h.iframeUntil = state.time + 1.2;
      spawnFloating(h.x, h.y, 'LE GARDIEN REVIENT !', COL.goldHi, 15);
      spawnShockwave(h.x, h.y, COL.gold, 1.8, 0.55);
      Sound.blessing(); state.uiDirty = true;
    }
    return;
  }
  // Régénération hors combat : l'action pardonne, sans potion.
  if (state.time - (h.lastHurtAt || -99) > 5 && h.hp < h.maxHp)
    h.hp = Math.min(h.maxHp, h.hp + h.maxHp * 0.02 * scaled);
  // Recharges
  h.attackCd -= scaled;
  if (h.comboStep > 0 && state.time > h.comboWindowUntil) h.comboStep = 0;
  if (h.dashCharges < h.dashMax) {
    h.dashRecharge -= scaled;
    if (h.dashRecharge <= 0) { h.dashCharges++; h.dashRecharge = h.dashCd; }
  }
  if (h.attackQueued && h.attackCd <= 0) { h.attackQueued = false; heroAttack(); }
  if (state.settings && state.settings.autoAttack && h.attackCd <= 0 && heroAimAssist()) heroAttack();
  // Aura de gel (don)
  if (h.frostAura) {
    for (const e of state.enemies) {
      if (e.dead || e.flying || e.elite === 'frostImmune') continue;
      if (Math.hypot(e.x - h.x, e.y - h.y) <= 2.1) {
        e.slowUntil = Math.max(e.slowUntil, state.time + 0.25);
        e.slowFactor = Math.min(e.slowFactor || 1, 0.62);
        e.frostUntil = Math.max(e.frostUntil, state.time + 0.25);
      }
    }
  }
  // Déplacement : dash > joystick/clavier > destination (compat bot/tap)
  let vx = 0, vy = 0;
  if (h.dashT > 0) {
    h.dashT -= scaled;
    vx = h.dashDirX * 11.5; vy = h.dashDirY * 11.5;
    spawnParticles(h.x, h.y, (currentCosmetic().trail || 'rgba(246,220,154,0.8)'), 2, 0.4, 0.16, 0.35, 'soul');
    checkNearMiss(scaled);
  } else {
    const mv = state.heroMove || { x: 0, y: 0, mag: 0 };
    if (mv.mag > 0.08) {
      const sp = h.speed * Math.min(1, mv.mag);
      vx = mv.x / (mv.mag || 1) * sp * Math.min(1, mv.mag) / Math.min(1, mv.mag) * Math.min(1, mv.mag);
      vx = mv.x * h.speed; vy = mv.y * h.speed;
      // mv.x/y déjà normalisés par magnitude (setHeroMove) : vitesse proportionnelle
      h.angle = Math.atan2(mv.y, mv.x);
      h.tx = h.x; h.ty = h.y;
    } else if (h.autoTarget) {
      const dx = h.tx - h.x, dy = h.ty - h.y, d = Math.hypot(dx, dy);
      if (d > 0.12) { vx = dx / d * h.speed; vy = dy / d * h.speed; h.angle = Math.atan2(dy, dx); }
      else h.autoTarget = false;
    }
  }
  h.vx = vx; h.vy = vy;
  h.moving = Math.hypot(vx, vy) > 0.25;
  if (h.moving) {
    let nx = h.x + vx * scaled, ny = h.y + vy * scaled;
    // Collision décor + Noyau : glissement par axe puis tangentiel
    // (sinon le Gardien reste collé au Noyau en ligne droite).
    const free = (x, y) => !isObstacle(x, y, 0.34) &&
      Math.hypot(x - state.core.x, y - state.core.y) > 1.15;
    if (free(nx, ny)) { h.x = nx; h.y = ny; }
    else if (free(nx, h.y)) h.x = nx;
    else if (free(h.x, ny)) h.y = ny;
    else {
      const sp2 = Math.hypot(vx, vy) || 1;
      const tx = -vy / sp2, ty = vx / sp2;
      const side = (h.x - state.core.x) * tx + (h.y - state.core.y) * ty >= 0 ? 1 : -1;
      const sx = h.x + tx * side * sp2 * scaled, sy = h.y + ty * side * sp2 * scaled;
      if (free(sx, sy)) { h.x = sx; h.y = sy; }
    }
    clampArena(h, 0.35);
    h.walkPhase += scaled * (h.dashT > 0 ? 16 : 10.5);
  }
}
function damageHeroAction(amount, fromX, fromY) {
  const h = state.hero;
  if (!h || h.dead) return 0;
  if (state.time < h.iframeUntil) return 0; // dash = esquive réelle
  h.hp -= amount;
  h.hitFlash = 0.18;
  h.lastHurtAt = state.time;
  state.vignette = Math.min(1, state.vignette + 0.4);
  if (fromX !== undefined) {
    const ang = Math.atan2(h.y - fromY, h.x - fromX);
    h.x += Math.cos(ang) * 0.22; h.y += Math.sin(ang) * 0.22;
    clampArena(h, 0.35);
  }
  spawnParticles(h.x, h.y, COL.heart, 6, 2.2, 0.12, 0.4, 'heart');
  if (h.hp <= 0) {
    h.hp = 0; h.dead = true; h.respawnAt = state.time + 7;
    const penalty = Math.min(30, state.gold);
    state.gold -= penalty;
    h.ultCharge = Math.floor(h.ultCharge / 2);
    state.combo = 0; state.comboTimer = 0;
    spawnFloating(h.x, h.y, `LE GARDIEN EST TOMBÉ ! Retour 7 s${penalty ? ` · −${penalty} or` : ''}`, COL.heartHi, 15);
    spawnParticles(h.x, h.y, COL.goldHi, 24, 3.4, 0.16, 0.8, 'soul');
    addShake(0.35, 6); Sound.defeat(); state.uiDirty = true;
  }
  return amount;
}
function damageCore(amount, fromX, fromY) {
  if (state.gameOver) return;
  state.lives -= amount;
  state.core.hitFlash = 0.25;
  state.leaksThisWave += amount;
  if (state.challenge) state.challenge.leaked = true;
  state.combo = 0; state.comboTimer = 0;
  spawnParticles(state.core.x, state.core.y, COL.heart, amount >= 3 ? 26 : 14, 3.4, 0.2, 0.7, 'heart');
  spawnShockwave(state.core.x, state.core.y, COL.heart, 1.7, 0.5);
  spawnFloating(state.core.x, state.core.y, `-${amount} ♥ NOYAU`, COL.heartHi, amount >= 3 ? 22 : 17);
  state.vignette = Math.min(1, state.vignette + 0.55);
  addShake(0.28, 4.5);
  pulseStat('lives-stat', 'shake');
  Sound.leak();
  state.uiDirty = true;
  void fromX; void fromY;
}

/* ============================================================
   IA ennemie : rôles, steering, attaques télégraphiées, boss
   ============================================================ */
const ENEMY_HERO_DMG = { swarm: 6, fast: 8, armored: 15, flying: 11, boss: 24,
  healer: 5, splitter: 10, mini: 4, shielded: 13 };
function assignRole(type, counter) {
  if (type === 'boss') return 'boss';
  if (type === 'healer') return 'support';
  if (type === 'flying') return 'diver';
  if (type === 'armored' || type === 'shielded') return counter % 4 === 3 ? 'hunter' : 'wall';
  const hunterShare = type === 'fast' ? 0.55 : type === 'mini' ? 0.45 : 0.40;
  // Répartition déterministe par compteur : ~40 % chasseurs.
  const frac = ((counter * 0.6180339887) % 1);
  return frac < hunterShare ? 'hunter' : 'core';
}
function enemyTarget(e) {
  const h = state.hero;
  if (e.role === 'boss') return (h && !h.dead) ? { x: h.x, y: h.y, kind: 'hero' } : { x: state.core.x, y: state.core.y, kind: 'core' };
  if ((e.role === 'hunter' || e.role === 'diver') && h && !h.dead) return { x: h.x, y: h.y, kind: 'hero' };
  if (e.role === 'support') {
    // Reste en arrière du groupe : vise un point entre porte et alliés.
    let best = null, bestD = 1e9;
    for (const a of state.enemies) {
      if (a === e || a.dead || a.type === 'healer') continue;
      const d = Math.hypot(a.x - e.x, a.y - e.y);
      if (d < bestD) { bestD = d; best = a; }
    }
    if (best) {
      const gx = state.gates[e.gateIdx % state.gates.length].x;
      const gy = state.gates[e.gateIdx % state.gates.length].y;
      return { x: best.x + (gx - best.x) * 0.22, y: best.y + (gy - best.y) * 0.22, kind: 'support', ally: best };
    }
    return { x: state.core.x, y: state.core.y, kind: 'core' };
  }
  return { x: state.core.x, y: state.core.y, kind: 'core' };
}
function startWindup(e, target) {
  const dmgScale = 1 + state.levelIdx * 0.055 + Math.max(0, state.wave - 1) * 0.018;
  e.windup = {
    until: state.time + (e.type === 'boss' ? 0.75 : 0.6),
    kind: target.kind,
    x: target.x, y: target.y,
    r: target.kind === 'core' ? 1.9 : e.type === 'boss' ? 1.7 : 1.15,
    heroDmg: (ENEMY_HERO_DMG[e.type] || 7) * dmgScale * (e.elite ? 1.5 : 1) * (e.giant ? 1.5 : 1),
    coreDmg: e.type === 'boss' ? 2 : 1, // le Noyau encaisse : 1 par frappe, le danger est le nombre
  };
  e.atkCd = target.kind === 'core' ? 3.1 : e.type === 'boss' ? 1.9 : 1.45;
}
function resolveWindup(e) {
  const w = e.windup; e.windup = null;
  if (!w) return;
  const h = state.hero;
  if (w.kind === 'hero') {
    if (h && !h.dead && Math.hypot(h.x - w.x, h.y - w.y) <= w.r)
      damageHeroAction(w.heroDmg, e.x, e.y);
    spawnParticles(w.x, w.y, 'rgba(224,80,80,0.9)', 7, 2.4, 0.13, 0.35, 'debris');
  } else if (w.kind === 'core') {
    if (Math.hypot(state.core.x - e.x, state.core.y - e.y) <= 2.3)
      damageCore(w.coreDmg, e.x, e.y);
  }
}
function bossPattern(e) {
  const h = state.hero;
  const phase = e.hp <= e.maxHp * 0.33 ? 3 : e.hp <= e.maxHp * 0.66 ? 2 : 1;
  e.bossPhase = phase;
  const patterns = phase === 1 ? ['charge', 'summon', 'charge', 'ring']
    : phase === 2 ? ['ring', 'charge', 'rain', 'summon']
    : ['rain', 'charge', 'ring', 'charge', 'summon'];
  const kind = patterns[(e.patternIdx || 0) % patterns.length];
  e.patternIdx = (e.patternIdx || 0) + 1;
  e.patternCd = phase === 3 ? 3.6 : 4.4;
  e.vulnerableAfter = state.time + 1.15; // fenêtre après le pattern
  const tx = h && !h.dead ? h.x : state.core.x;
  const ty = h && !h.dead ? h.y : state.core.y;
  if (kind === 'charge') {
    const ang = Math.atan2(ty - e.y, tx - e.x);
    e.telegraph = { kind: 'line', x: e.x, y: e.y, angle: ang, len: 6.5, width: 1.5,
      until: state.time + 0.75, dur: 0.75 };
    e.chargeAt = state.time + 0.75;
    e.chargeDirX = Math.cos(ang); e.chargeDirY = Math.sin(ang);
    e.angle = ang;
    spawnFloating(e.x, e.y, 'CHARGE !', COL.heartHi, 15);
  } else if (kind === 'ring') {
    e.telegraph = { kind: 'ring', x: e.x, y: e.y, r: 3.6, until: state.time + 0.8, dur: 0.8 };
    e.ringAt = state.time + 0.8;
    spawnFloating(e.x, e.y, 'ONDE !', COL.heartHi, 15);
  } else if (kind === 'rain') {
    const n = phase === 3 ? 7 : 5;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + state.time;
      const rr = i === 0 ? 0 : 1.5 + (i % 3) * 0.8;
      state.telegraphs.push({ kind: 'rain', x: tx + Math.cos(a) * rr, y: ty + Math.sin(a) * rr,
        r: 1.05, at: state.time + 0.85 + i * 0.12, dur: 0.85, dmg: 17 * (1 + state.levelIdx * 0.05) });
    }
    spawnFloating(e.x, e.y, 'PLUIE DE FEU !', COL.heartHi, 15);
  } else { // summon
    spawnFloating(e.x, e.y, 'IL INVOQUE !', COL.heartHi, 15);
    spawnShockwave(e.x, e.y, '#ff8a5c', 2.6, 0.7);
    for (let i = 0; i < 3 + phase; i++) {
      const m = spawnEnemy(i % 2 ? 'fast' : 'swarm', e.gateIdx, e.hpMult);
      placeEnemyNear(m, e, 1.1 + i * 0.3, i * 1.7);
      m.age = 0.4;
    }
  }
  Sound.roar();
  state.lastBossPattern = { kind, phase, at: state.time };
}
function placeEnemyNear(m, e, dist, angle) {
  const a = angle === undefined ? hash(m.x * 7.1, m.y * 3.3 + state.spawnCounter) * Math.PI * 2 : angle;
  m.x = e.x + Math.cos(a) * dist;
  m.y = e.y + Math.sin(a) * dist;
  clampArena(m, 0.3);
  m.angle = Math.atan2(state.core.y - m.y, state.core.x - m.x);
}
function updateTelegraphs() {
  const h = state.hero;
  for (const t of state.telegraphs) {
    if (t.done || state.time < t.at) continue;
    t.done = true;
    spawnExplosion(t.x, t.y, t.r);
    spawnParticles(t.x, t.y, '#ffb347', 14, 3.6, 0.16, 0.5, 'fire');
    if (h && !h.dead && Math.hypot(h.x - t.x, h.y - t.y) <= t.r)
      damageHeroAction(t.dmg, t.x, t.y);
    if (Math.hypot(state.core.x - t.x, state.core.y - t.y) <= t.r + 0.6)
      damageCore(1, t.x, t.y);
  }
  state.telegraphs = state.telegraphs.filter(t => !t.done);
  // Projectiles ennemis (réserve : patterns futurs / pluie)
  for (const p of state.enemyProjectiles) { p.x += p.vx * 0.016; p.y += p.vy * 0.016; p.life -= 0.016; }
  state.enemyProjectiles = state.enemyProjectiles.filter(p => p.life > 0);
}
function updateEnemiesAction(scaled) {
  const blizzards = state.towers.filter(t => t.type === 'frost' && t.level >= 4 && t.pathIdx === 0)
    .map(t => ({ t, st: getTowerStats(t) }));
  const h = state.hero;
  for (const e of [...state.enemies]) {
    if (e.dead) continue;
    e.age += scaled;
    // Anti-coinçage : si un ennemi n'avance plus (décor/tour/coin),
    // il devient brièvement intangible et glisse vers sa cible.
    e.stuckT = (e.stuckT || 0) + scaled;
    if (e.stuckT > 3) {
      const tgt0 = enemyTarget(e);
      const dNow = Math.hypot(tgt0.x - e.x, tgt0.y - e.y);
      const moved = Math.hypot(e.x - (e.lastX ?? e.x), e.y - (e.lastY ?? e.y));
      if (((e.lastTargetDist !== undefined && dNow > e.lastTargetDist - 0.25) || moved < 0.3) &&
          dNow > 1.6 && !e.windup && state.time >= e.frozenUntil && state.time >= e.stunUntil)
        e.ghostUntil = state.time + 2.2;
      e.stuckT = 0; e.lastX = e.x; e.lastY = e.y; e.lastTargetDist = dNow;
    }
    if (e.hitFlash > 0) e.hitFlash -= scaled;
    if (e.elite === 'regen' && e.hp < e.maxHp)
      e.hp = Math.min(e.maxHp, e.hp + e.maxHp * 0.012 * scaled);
    // Brûlure (lance de feu)
    if (e.burnUntil && state.time < e.burnUntil) {
      damageEnemy(e, e.burnDps * scaled, { type: 'hero', owner: h, pierceArmor: true });
      if (e.dead) continue;
      if (Math.random() < scaled * 5) spawnParticles(e.x, e.y, '#ffb347', 1, 0.7, 0.11, 0.4, 'fire');
    }
    if (e.poison.length) {
      e.poison = e.poison.filter(pp => pp.until > state.time);
      const dps = e.poison.reduce((sum, pp) => sum + pp.dps, 0);
      if (dps > 0) {
        damageEnemy(e, dps * scaled, { pierceArmor: true, ignoreShield: true, type: 'poison', owner: e.poison[0].owner });
        if (e.dead) continue;
      }
    }
    if (e.shieldMax > 0 && e.shield < e.shieldMax && state.time - e.lastDamageAt > 4)
      e.shield = Math.min(e.shieldMax, e.shield + e.shieldMax * 0.22 * scaled);
    if (e.type === 'healer') {
      e.healCd -= scaled;
      if (e.healCd <= 0) {
        e.healCd = 2.2;
        let healedAny = 0;
        for (const a of state.enemies) {
          if (a === e || a.dead || a.hp >= a.maxHp) continue;
          if (Math.hypot(a.x - e.x, a.y - e.y) > 2.2) continue;
          const amount = Math.min(a.maxHp - a.hp, 14 * e.hpMult);
          a.hp += amount; healedAny += amount;
          spawnParticles(a.x, a.y, '#8fe8a8', 3, 0.8, 0.11, 0.6, 'spore');
          spawnFloating(a.x, a.y, '+' + Math.round(amount), '#8fe8a8', 11);
        }
        if (healedAny > 0) {
          state.stats.healed += healedAny; state.stats.lastHeal = healedAny;
          spawnShockwave(e.x, e.y, '#5fae7a', 2.2, 0.55);
        }
      }
    }
    // Vitesse de base (échelle arène : plus lente que l'ancien chemin)
    let sp = e.def.speed * 0.60 * (e.speedMult || 1);
    const modsE = state.relicMods || freshRelicMods();
    sp *= modsE.enemySpeedMult;
    if (state.weather === 'moon') sp *= 1.15;
    if (state.weather === 'wind' && e.flying) sp *= 1.10;
    if (state.gust && e.flying) sp *= 0.82;
    if (!e.flying) for (const zone of state.biomeZones) {
      if (Math.hypot(e.x - zone.x, e.y - zone.y) <= zone.r) { sp *= zone.slow; break; }
    }
    for (const bz of blizzards) {
      if (!e.flying && Math.hypot(e.x - bz.t.x, e.y - bz.t.y) <= bz.st.range) {
        if (e.elite !== 'frostImmune') sp *= 0.72;
        damageEnemy(e, bz.st.dmg * 0.55 * scaled, { owner: bz.t, type: 'frost' });
        if (e.dead) break;
        if (!bz.t._blizzardCounted) { bz.t._blizzardCounted = true; recordUlt('frost_blizzard', 0); }
      }
    }
    if (e.dead) continue;
    if (state.time < e.rootUntil) sp = 0;
    else if (state.time < e.frozenUntil && e.elite !== 'frostImmune') sp *= 0.12;
    else if (state.time < e.stunUntil) sp = 0;
    else if (state.time < e.slowUntil && e.elite !== 'frostImmune') sp *= e.slowFactor;
    if (e.poison.length) sp *= 0.88;

    e.atkCd -= scaled;
    const target = enemyTarget(e);
    const distT = Math.hypot(target.x - e.x, target.y - e.y);
    e.progress = Math.max(0, 1 - distT / 16);
    e.d = e.progress * 100;

    /* --- Boss : patterns de duel --- */
    if (e.type === 'boss') {
      if (e.vulnerableAfter && state.time >= e.vulnerableAfter && !e.vulnerableUntil) {
        e.vulnerableUntil = state.time + 2.5;
        e.vulnerableAfter = 0;
        spawnFloating(e.x, e.y, 'VULNÉRABLE !', COL.goldHi, 15);
      }
      if (e.chargeAt && state.time >= e.chargeAt) {
        e.chargeAt = 0; e.chargeT = 0.55; e.telegraph = null;
        e.chargeHitDone = false;
      }
      if (e.ringAt && state.time >= e.ringAt) {
        e.ringAt = 0; e.telegraph = null;
        e.ringWave = { r: 0.4, hitDone: false };
        spawnShockwave(e.x, e.y, '#ff8a5c', 3.6, 0.55);
        addShake(0.25, 4); Sound.meteor();
      }
      if (e.ringWave) {
        e.ringWave.r += scaled * 7.5;
        if (h && !h.dead && !e.ringWave.hitDone) {
          const dh = Math.hypot(h.x - e.x, h.y - e.y);
          if (Math.abs(dh - e.ringWave.r) < 0.55) {
            e.ringWave.hitDone = true;
            damageHeroAction(19 * (1 + state.levelIdx * 0.05), e.x, e.y);
          }
        }
        if (e.ringWave.r > 3.8) e.ringWave = null;
      }
      if (e.chargeT > 0) {
        e.chargeT -= scaled;
        e.x += e.chargeDirX * 8.5 * scaled;
        e.y += e.chargeDirY * 8.5 * scaled;
        clampArena(e, 0.5);
        spawnParticles(e.x, e.y, 'rgba(200,170,140,0.8)', 2, 1, 0.16, 0.4, 'smoke');
        if (h && !h.dead && !e.chargeHitDone && Math.hypot(h.x - e.x, h.y - e.y) < 1.05) {
          e.chargeHitDone = true;
          damageHeroAction(26 * (1 + state.levelIdx * 0.05), e.x, e.y);
        }
        if (Math.hypot(state.core.x - e.x, state.core.y - e.y) < 1.5 && !e.chargeCoreDone) {
          e.chargeCoreDone = true; damageCore(2, e.x, e.y);
        }
        continue;
      }
      e.patternCd = (e.patternCd === undefined ? 2.2 : e.patternCd) - scaled;
      const distHero = h && !h.dead ? Math.hypot(h.x - e.x, h.y - e.y) : 99;
      if (e.patternCd <= 0 && distHero < 8.5 && sp > 0) { bossPattern(e); continue; }
      if (e.telegraph) continue; // il prépare son pattern, immobile
    }

    /* --- Attaque télégraphiée --- */
    if (e.windup) {
      if (state.time >= e.windup.until) resolveWindup(e);
      continue; // immobile pendant la préparation : lisible, esquivable
    }
    const reach = target.kind === 'core' ? 1.75 : target.kind === 'hero' ? (e.flying ? 0.4 : 0.95) : 0;
    if (target.kind !== 'support' && distT <= reach && e.atkCd <= 0 && sp > 0) {
      if (e.flying && target.kind === 'hero') {
        // Piqué : télégraphe au sol sur la position du Gardien, puis plongeon.
        e.windup = { until: state.time + 0.65, kind: 'hero', x: h.x, y: h.y, r: 1.05,
          heroDmg: ENEMY_HERO_DMG.flying * (1 + state.levelIdx * 0.05), coreDmg: 1 };
        e.atkCd = 1.8;
        e.diveTo = { x: h.x, y: h.y };
      } else startWindup(e, target);
      continue;
    }
    if (e.flying && e.diveTo) { /* géré par windup ci-dessus */ }

    /* --- Steering : cible + séparation + contournement --- */
    let dx = target.x - e.x, dy = target.y - e.y;
    const dl = Math.hypot(dx, dy) || 1;
    dx /= dl; dy /= dl;
    // Le soigneur garde ses distances, fuit le Gardien.
    if (e.role === 'support' && distT < 1.6) { dx = -dx; dy = -dy; }
    if (e.role === 'support' && h && !h.dead) {
      const dh = Math.hypot(h.x - e.x, h.y - e.y);
      if (dh < 2.4) { dx += (e.x - h.x) / (dh || 1) * 1.2; dy += (e.y - h.y) / (dh || 1) * 1.2; }
    }
    // Séparation entre ennemis
    for (const o of state.enemies) {
      if (o === e || o.dead) continue;
      const ox = e.x - o.x, oy = e.y - o.y;
      const od = Math.hypot(ox, oy);
      const minD = (e.def.r + o.def.r) * 1.55;
      if (od > 0.01 && od < minD) { dx += ox / od * (minD - od) * 1.5; dy += oy / od * (minD - od) * 1.5; }
    }
    // Contournement des tours (elles bloquent, on glisse autour)
    if (!e.flying) for (const t of state.towers) {
      const ox = e.x - t.x, oy = e.y - t.y;
      const od = Math.hypot(ox, oy);
      if (od > 0.01 && od < 0.95) { dx += ox / od * (0.95 - od) * 2.2; dy += oy / od * (0.95 - od) * 2.2; }
    }
    // Le Gardien bloque les fonceurs au sol (mais pas les chasseurs : ils l'attaquent)
    if (!e.flying && h && !h.dead && target.kind === 'core') {
      const ox = e.x - h.x, oy = e.y - h.y;
      const od = Math.hypot(ox, oy);
      if (od > 0.01 && od < 0.85) { dx += ox / od * (0.85 - od) * 2.4; dy += oy / od * (0.85 - od) * 2.4; }
    }
    // Évitement du décor : répulsion + tangentielle (pas de coinçage)
    if (!e.flying) for (const d of allDecor()) {
      if (d.type === 'bush' || d.type === 'pool' || d.type === 'lava') continue;
      const ox = e.x - d.x, oy = e.y - d.y;
      const od = Math.hypot(ox, oy);
      if (od > 0.01 && od < 1.15) {
        const push = (1.15 - od) * 2.6;
        dx += ox / od * push + (-oy / od) * push * 0.7;
        dy += oy / od * push + (ox / od) * push * 0.7;
      }
    }
    const vl = Math.hypot(dx, dy) || 1;
    const stopDist = target.kind === 'core' ? 1.55 : target.kind === 'hero' ? 0.8 : 1.4;
    if (distT > stopDist || e.role === 'support') {
      let nx = e.x + dx / vl * sp * scaled;
      let ny = e.y + dy / vl * sp * scaled;
      if (!e.flying && state.time >= (e.ghostUntil || 0) && isObstacle(nx, ny, e.def.r * 0.8)) {
        // Glissement : essayer chaque axe, sinon contourner perpendiculairement
        if (!isObstacle(nx, e.y, e.def.r * 0.8)) ny = e.y;
        else if (!isObstacle(e.x, ny, e.def.r * 0.8)) nx = e.x;
        else { nx = e.x + (-dy / vl) * sp * scaled; ny = e.y + (dx / vl) * sp * scaled; }
      }
      // Ne pas traverser le Noyau
      if (Math.hypot(nx - state.core.x, ny - state.core.y) < 1.25 && target.kind !== 'core') {
        const a = Math.atan2(ny - state.core.y, nx - state.core.x);
        nx = state.core.x + Math.cos(a) * 1.25;
        ny = state.core.y + Math.sin(a) * 1.25;
      }
      e.x = nx; e.y = ny;
      clampArena(e, 0.3);
      e.angle = Math.atan2(dy, dx);
    } else {
      e.angle = Math.atan2(target.y - e.y, target.x - e.x);
    }
  }
  updateTelegraphs();
}

/* ============================================================
   Dons du Gardien (draft enrichi, mélangé aux dons tours)
   ============================================================ */
const HERO_DRAFTS = [
  { id:'fire_lance', icon:'♨', name:'Lance de feu', hero:true, rarity:'commun',
    desc:'Le combo enflamme : brûlure 2,2 s après chaque coup.',
    apply:()=>{ if (state.hero) state.hero.fireLance = true; } },
  { id:'ghost_dash', icon:'≋', name:'Dash fantôme', hero:true, rarity:'rare',
    desc:'+1 charge de dash, recharge −30 %. Esquive en chaîne.',
    apply:()=>{ const h=state.hero; if(h){ h.dashMax++; h.dashCharges=h.dashMax; h.dashCd*=0.7; } } },
  { id:'frost_aura', icon:'❄', name:'Aura de gel', hero:true, rarity:'commun',
    desc:'Les ennemis au sol près du Gardien sont ralentis à ×0,62.',
    apply:()=>{ if (state.hero) state.hero.frostAura = true; } },
  { id:'vampirism', icon:'♥', name:'Vampirisme', hero:true, rarity:'commun',
    desc:'Chaque élimination au corps à corps rend 3 PV au Gardien.',
    apply:()=>{ if (state.hero) state.hero.vampirism = (state.hero.vampirism||0)+3; } },
  { id:'onde_plus', icon:'◎', name:'Onde renforcée', hero:true, rarity:'commun',
    desc:'Onde du Gardien : dégâts +45 %, rayon +25 %, recharge −25 %.',
    apply:()=>{ const h=state.hero; if(h){ h.ondeMult=(h.ondeMult||1)*1.45; h.ondeArea=(h.ondeArea||1)*1.25; h.cdMult*=0.75; } } },
  { id:'ult_fast', icon:'★', name:'Jugement rapide', hero:true, rarity:'rare',
    desc:'L’ultime se charge 70 % plus vite (coups et éliminations).',
    apply:()=>{ if (state.hero) state.hero.ultRate = (state.hero.ultRate||1)*1.7; } },
  { id:'combo_dmg', icon:'⚔', name:'Combo dévastateur', hero:true, rarity:'commun',
    desc:'Dégâts du combo +28 %, le 3e temps projette plus loin.',
    apply:()=>{ if (state.hero) state.hero.dmg *= 1.28; } },
  { id:'swift', icon:'»', name:'Pas du vent', hero:true, rarity:'commun',
    desc:'Vitesse du Gardien +16 %, dash recharge −20 %.',
    apply:()=>{ const h=state.hero; if(h){ h.speed*=1.16; h.dashCd*=0.8; } } },
];
for (const c of DRAFT_POOL) if (c.id.startsWith('hero_')) c.hero = true;
for (const c of HERO_DRAFTS) if (!DRAFT_POOL.some(d => d.id === c.id)) DRAFT_POOL.push(c);

/* ============================================================
   Rendu action : Noyau, portes, télégraphes, minimap, boss
   ============================================================ */
function groundEllipse(x, y, r, style, width) {
  ctx.beginPath();
  for (let i = 0; i <= 36; i++) {
    const a = i / 36 * Math.PI * 2;
    const p = tileToIso(x + Math.cos(a) * r, y + Math.sin(a) * r);
    i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y);
  }
  ctx.closePath();
  if (style) { ctx.strokeStyle = style; ctx.lineWidth = width || 2; ctx.stroke(); }
}
function fillGround(x, y, r, style) {
  ctx.beginPath();
  for (let i = 0; i <= 36; i++) {
    const a = i / 36 * Math.PI * 2;
    const p = tileToIso(x + Math.cos(a) * r, y + Math.sin(a) * r);
    i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y);
  }
  ctx.closePath();
  ctx.fillStyle = style; ctx.fill();
}
function drawArenaGround() {
  // Sentiers discrets portes → Noyau (lecture des axes d'attaque)
  ctx.lineCap = 'round';
  for (const g of state.gates || []) {
    const a = tileToIso(g.x, g.y), b = tileToIso(state.core.x, state.core.y);
    const mx = (a.x + b.x) / 2 + (b.y - a.y) * 0.06, my = (a.y + b.y) / 2 - (b.x - a.x) * 0.06;
    for (const [w, style] of [[30, 'rgba(96,70,42,0.35)'], [19, 'rgba(138,102,62,0.38)'], [7, 'rgba(168,128,82,0.30)']]) {
      ctx.strokeStyle = style; ctx.lineWidth = w;
      ctx.beginPath(); ctx.moveTo(a.x, a.y);
      ctx.quadraticCurveTo(mx, my, b.x, b.y); ctx.stroke();
    }
  }
  // Cercle sacré autour du Noyau
  const pulse = 0.6 + Math.sin(state.realTime * 2.2) * 0.25;
  fillGround(state.core.x, state.core.y, 1.75, 'rgba(244,196,84,0.10)');
  groundEllipse(state.core.x, state.core.y, 1.75, `rgba(244,196,84,${pulse})`, 2.2);
  groundEllipse(state.core.x, state.core.y, 1.35, 'rgba(246,220,154,0.35)', 1.4);
}
function drawGates() {
  for (const g of state.gates || []) {
    const iso = tileToIso(g.x, g.y);
    const pulse = 0.65 + Math.sin(state.realTime * 3 + g.x) * 0.35;
    fillGround(g.x, g.y, 0.95, `rgba(160,40,40,${0.20 + pulse * 0.14})`);
    groundEllipse(g.x, g.y, 0.95, `rgba(224,80,80,${0.55 + pulse * 0.4})`, 2.4);
    // Arche de brume sombre
    ctx.save(); ctx.translate(iso.x, iso.y);
    ctx.fillStyle = 'rgba(24,16,28,0.88)'; ctx.strokeStyle = 'rgba(224,80,80,0.75)'; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-19, 2); ctx.quadraticCurveTo(-16, -34, 0, -40);
    ctx.quadraticCurveTo(16, -34, 19, 2); ctx.lineTo(11, 2);
    ctx.quadraticCurveTo(9, -24, 0, -29); ctx.quadraticCurveTo(-9, -24, -11, 2);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = `rgba(255,110,90,${0.5 + pulse * 0.5})`;
    ctx.beginPath(); ctx.arc(0, -35, 3.2, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
}
function drawCore() {
  const c = state.core; if (!c) return;
  const iso = tileToIso(c.x, c.y);
  if (drawSprite('core', iso.x, iso.y + 6, 118, 150, false)) {
    // halo + PV par-dessus le sprite
  } else {
    ctx.save(); ctx.translate(iso.x, iso.y);
    const t = state.realTime;
    const bob = Math.sin(t * 1.8) * 3;
    // Socle de pierre
    ctx.fillStyle = 'rgba(0,0,0,0.42)';
    ctx.beginPath(); ctx.ellipse(3, 5, 34, 12, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#5c665e'; ctx.strokeStyle = COL.outline; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(0, 2, 32, 12, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#78847800'; ctx.fillStyle = '#788478';
    ctx.beginPath(); ctx.ellipse(0, -2, 26, 9.5, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    // Racines dorées
    ctx.strokeStyle = 'rgba(201,162,75,0.85)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
    for (let i = 0; i < 5; i++) {
      const a = i / 5 * Math.PI * 2 + 0.4;
      ctx.beginPath(); ctx.moveTo(Math.cos(a) * 8, -4);
      ctx.quadraticCurveTo(Math.cos(a) * 20, 2, Math.cos(a) * 31, 5 + Math.sin(a) * 4);
      ctx.stroke();
    }
    // Halo
    const halo = ctx.createRadialGradient(0, -46 + bob, 4, 0, -46 + bob, 58);
    halo.addColorStop(0, 'rgba(246,220,154,0.55)');
    halo.addColorStop(1, 'rgba(246,220,154,0)');
    ctx.fillStyle = halo;
    ctx.beginPath(); ctx.arc(0, -46 + bob, 58, 0, Math.PI * 2); ctx.fill();
    // Cristal principal
    const flash = c.hitFlash > 0;
    const grad = ctx.createLinearGradient(-16, -86 + bob, 16, -12 + bob);
    grad.addColorStop(0, flash ? '#ffffff' : '#ffeec4');
    grad.addColorStop(0.45, flash ? '#ffb0a4' : '#f4c454');
    grad.addColorStop(1, '#b97e26');
    ctx.fillStyle = grad; ctx.strokeStyle = 'rgba(90,58,10,0.95)'; ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(0, -92 + bob); ctx.lineTo(17, -58 + bob); ctx.lineTo(10, -14 + bob);
    ctx.lineTo(0, -6 + bob); ctx.lineTo(-10, -14 + bob); ctx.lineTo(-17, -58 + bob);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    // Facettes
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.beginPath(); ctx.moveTo(0, -92 + bob); ctx.lineTo(8, -60 + bob); ctx.lineTo(0, -30 + bob);
    ctx.lineTo(-7, -60 + bob); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(120,72,16,0.45)';
    ctx.beginPath(); ctx.moveTo(17, -58 + bob); ctx.lineTo(10, -14 + bob); ctx.lineTo(0, -30 + bob);
    ctx.lineTo(8, -60 + bob); ctx.closePath(); ctx.fill();
    // Cristaux latéraux
    for (const [ox, s] of [[-24, 0.55], [24, 0.45]]) {
      ctx.fillStyle = '#e8b44a'; ctx.strokeStyle = 'rgba(90,58,10,0.9)'; ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(ox, -44 * s + bob * 0.5); ctx.lineTo(ox + 8 * s, -20 * s);
      ctx.lineTo(ox, -4); ctx.lineTo(ox - 8 * s, -20 * s);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    // Cœur battant
    const beat = 1 + Math.sin(t * 3.4) * 0.16;
    ctx.fillStyle = '#fff6da';
    ctx.beginPath(); ctx.arc(0, -48 + bob, 5.5 * beat, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  if (c.hitFlash > 0) c.hitFlash -= 0.016;
}
function drawTelegraphs() {
  // Télégraphes ennemis : zone rouge qui se remplit (~0,6 s)
  for (const e of state.enemies) {
    if (e.dead) continue;
    if (e.windup) {
      const w = e.windup;
      const remain = Math.max(0, w.until - state.time);
      const prog = 1 - remain / 0.65;
      fillGround(w.x, w.y, w.r, `rgba(224,50,50,${0.16 + prog * 0.30})`);
      groundEllipse(w.x, w.y, w.r, `rgba(255,90,70,${0.65 + prog * 0.35})`, 2.6);
      fillGround(w.x, w.y, w.r * Math.min(1, prog), 'rgba(255,70,50,0.30)');
    }
    if (e.telegraph) {
      const t = e.telegraph;
      const prog = 1 - Math.max(0, t.until - state.time) / t.dur;
      if (t.kind === 'line') {
        const a = tileToIso(t.x, t.y);
        const b = tileToIso(t.x + Math.cos(t.angle) * t.len, t.y + Math.sin(t.angle) * t.len);
        ctx.save(); ctx.lineCap = 'round';
        ctx.strokeStyle = `rgba(224,50,50,${0.30 + prog * 0.4})`;
        ctx.lineWidth = t.width * 34;
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
        ctx.strokeStyle = 'rgba(255,120,90,0.95)'; ctx.lineWidth = 2.4;
        ctx.setLineDash([9, 7]); ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
        ctx.setLineDash([]); ctx.restore();
      } else if (t.kind === 'ring') {
        fillGround(t.x, t.y, t.r, `rgba(224,50,50,${0.10 + prog * 0.16})`);
        groundEllipse(t.x, t.y, t.r, 'rgba(255,90,70,0.9)', 3);
        groundEllipse(t.x, t.y, 1.25, 'rgba(140,230,160,0.85)', 2.2); // zone sûre au centre
      }
    }
    if (e.ringWave) groundEllipse(e.x, e.y, e.ringWave.r, 'rgba(255,140,80,0.95)', 5);
    if (e.vulnerableUntil && state.time < e.vulnerableUntil) {
      const pulse = 0.6 + Math.sin(state.realTime * 8) * 0.4;
      groundEllipse(e.x, e.y, 1.25, `rgba(246,220,154,${pulse})`, 3.2);
    }
    // Anneau de rôle : chasseurs = rouge discret sous les pieds
    if (e.role === 'hunter' || e.role === 'diver')
      groundEllipse(e.x, e.y, 0.52, 'rgba(255,90,70,0.45)', 1.8);
  }
  for (const t of state.telegraphs || []) {
    const remain = Math.max(0, t.at - state.time);
    const prog = 1 - remain / t.dur;
    fillGround(t.x, t.y, t.r, `rgba(255,110,40,${0.18 + prog * 0.32})`);
    groundEllipse(t.x, t.y, t.r, 'rgba(255,150,70,0.95)', 2.6);
  }
  // Arc du combo du Gardien
  const h = state.hero;
  if (h && !h.dead && h.attackAnim > 0.15) {
    const step = ((h.comboStep - 1) % 3 + 3) % 3;
    const range = step === 2 ? 1.85 : 1.6;
    const arc = step === 2 ? 2.6 : 1.95;
    const prog = 1 - h.attackAnim;
    ctx.save();
    ctx.beginPath();
    const c = tileToIso(h.x, h.y);
    ctx.moveTo(c.x, c.y - 18);
    for (let i = 0; i <= 18; i++) {
      const a = h.angle - arc / 2 + arc * (i / 18);
      const p = tileToIso(h.x + Math.cos(a) * range, h.y + Math.sin(a) * range);
      ctx.lineTo(p.x, p.y - 18);
    }
    ctx.closePath();
    ctx.fillStyle = h.fireLance ? `rgba(255,150,60,${0.34 * h.attackAnim})` : `rgba(255,230,160,${0.30 * h.attackAnim})`;
    ctx.fill();
    ctx.strokeStyle = `rgba(255,246,218,${0.85 * h.attackAnim})`;
    ctx.lineWidth = 3; ctx.stroke();
    ctx.restore();
    void prog;
  }
}
function drawMinimapAndArrows() {
  if (state.phase !== 'assault' || state.gameOver) return;
  const lv = arenaLevel();
  const mw = 96, mh = Math.round(96 * lv.rows / lv.cols);
  const x0 = Math.max(10, view.w - mw - 10), y0 = 142;
  ctx.save();
  ctx.fillStyle = 'rgba(10,20,14,0.78)';
  ctx.strokeStyle = 'rgba(232,196,118,0.55)'; ctx.lineWidth = 1.4;
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(x0, y0, mw, mh, 10); else ctx.rect(x0, y0, mw, mh);
  ctx.fill(); ctx.stroke();
  const px = wx => x0 + (wx + 0.5) / lv.cols * mw;
  const py = wy => y0 + (wy + 0.5) / lv.rows * mh;
  for (const g of state.gates || []) {
    ctx.fillStyle = '#e05050';
    ctx.fillRect(px(g.x) - 2.5, py(g.y) - 2.5, 5, 5);
  }
  for (const t of state.towers) { ctx.fillStyle = '#8fd45c'; ctx.fillRect(px(t.x) - 1.8, py(t.y) - 1.8, 3.6, 3.6); }
  for (const e of state.enemies) {
    if (e.dead) continue;
    ctx.fillStyle = e.type === 'boss' ? '#ff7a30' : '#ff9a8a';
    ctx.beginPath(); ctx.arc(px(e.x), py(e.y), e.type === 'boss' ? 3.4 : 2, 0, Math.PI * 2); ctx.fill();
  }
  // Noyau : losange or
  ctx.fillStyle = COL.goldHi;
  ctx.beginPath();
  ctx.moveTo(px(state.core.x), py(state.core.y) - 5);
  ctx.lineTo(px(state.core.x) + 4, py(state.core.y));
  ctx.lineTo(px(state.core.x), py(state.core.y) + 5);
  ctx.lineTo(px(state.core.x) - 4, py(state.core.y));
  ctx.closePath(); ctx.fill();
  if (state.hero && !state.hero.dead) {
    ctx.fillStyle = '#ffffff'; ctx.strokeStyle = COL.gold; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(px(state.hero.x), py(state.hero.y), 3.4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
  ctx.restore();
  // Flèches de bord : Noyau et boss hors écran
  const arrow = (wx, wy, color, label) => {
    const s = tileToScreen(wx, wy);
    if (s.x > 30 && s.x < view.w - 30 && s.y > 90 && s.y < view.h - 120) return;
    const cx = Math.max(34, Math.min(view.w - 34, s.x));
    const cy = Math.max(120, Math.min(view.h - 150, s.y));
    const ang = Math.atan2(s.y - view.h / 2, s.x - view.w / 2);
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(ang);
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.moveTo(14, 0); ctx.lineTo(-8, -9); ctx.lineTo(-4, 0); ctx.lineTo(-8, 9);
    ctx.closePath(); ctx.fill();
    ctx.rotate(-ang);
    ctx.font = 'bold 11px ui-sans-serif, system-ui'; ctx.textAlign = 'center';
    ctx.fillStyle = '#fff3d6'; ctx.fillText(label, 0, -14);
    ctx.restore();
  };
  arrow(state.core.x, state.core.y, 'rgba(244,196,84,0.95)', 'NOYAU');
  const boss = state.enemies.find(e => e.type === 'boss' && !e.dead);
  if (boss) arrow(boss.x, boss.y, 'rgba(255,110,70,0.95)', 'BOSS');
}
function drawBossBar() {
  const boss = state.enemies.find(e => e.type === 'boss' && !e.dead);
  if (!boss) return;
  const w = Math.min(view.w * 0.52, 420);
  const cx = view.w * 0.42, x = cx - w / 2, y = view.w > view.h ? 150 : 202;
  const ratio = Math.max(0, boss.hp / boss.maxHp);
  ctx.save();
  ctx.fillStyle = 'rgba(14,10,10,0.88)';
  ctx.strokeStyle = 'rgba(255,140,90,0.85)'; ctx.lineWidth = 1.6;
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(x, y, w, 30, 12); else ctx.rect(x, y, w, 30);
  ctx.fill(); ctx.stroke();
  const grad = ctx.createLinearGradient(x, y, x + w, y);
  grad.addColorStop(0, '#a83c2a'); grad.addColorStop(1, '#e86a3a');
  ctx.fillStyle = grad;
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(x + 3, y + 15, (w - 6) * ratio, 11, 6); else ctx.rect(x + 3, y + 15, (w - 6) * ratio, 11);
  ctx.fill();
  // Seuils de phase
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  for (const f of [0.66, 0.33]) ctx.fillRect(x + 3 + (w - 6) * f, y + 14, 2, 13);
  ctx.fillStyle = '#ffe2cc';
  ctx.font = '800 12px ui-sans-serif, system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const vuln = boss.vulnerableUntil && state.time < boss.vulnerableUntil;
  ctx.fillText(`♛ ${boss.giant ? 'GÉANT DU NOYAU' : 'BOSS'} · Phase ${boss.bossPhase || 1}${vuln ? ' · VULNÉRABLE !' : ''}`, cx, y + 8.5);
  ctx.restore();
}
function drawHeroHud() {
  const h = state.hero;
  if (!h || state.phase !== 'assault') return;
  // PV + XP du Gardien, bas-gauche au-dessus du joystick virtuel
  const w = Math.min(190, view.w * 0.44), x = 12, y = view.w > view.h ? 54 : Math.max(250, view.h - 170);
  ctx.save();
  ctx.fillStyle = 'rgba(10,20,14,0.82)';
  ctx.strokeStyle = 'rgba(232,196,118,0.5)'; ctx.lineWidth = 1.3;
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(x, y, w, 40, 12); else ctx.rect(x, y, w, 40);
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#f2e8d2';
  ctx.font = '800 12px ui-sans-serif, system-ui'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText(h.dead ? `♞ Retour ${Math.max(0, Math.ceil(h.respawnAt - state.time))} s` : `♞ Gardien Niv.${h.level}`, x + 10, y + 11);
  const ratio = Math.max(0, h.hp / h.maxHp);
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fillRect(x + 10, y + 20, w - 20, 8);
  ctx.fillStyle = ratio > 0.35 ? '#8fd45c' : '#e05050';
  ctx.fillRect(x + 10, y + 20, (w - 20) * ratio, 8);
  ctx.fillStyle = 'rgba(244,196,84,0.9)';
  ctx.fillRect(x + 10, y + 31, (w - 20) * Math.min(1, h.xp / h.xpNext), 3.5);
  ctx.restore();
}

/* ============================================================
   Boutons de combat (DOM) + joystick visuel
   ============================================================ */
function bindCombatButtons() {
  const bind = (id, fn) => {
    const el = document.getElementById(id);
    if (!el || el._bound) return;
    el._bound = true;
    el.addEventListener('pointerdown', ev => { ev.preventDefault(); Sound.init(); fn(); updateUI(); });
  };
  bind('btn-attack', () => heroAttack());
  bind('btn-dash', () => heroDash());
  bind('btn-onde', () => usePower('hero'));
  bind('btn-ult', () => heroUlt());
  const build = document.getElementById('btn-build-mode');
  if (build && !build._bound) {
    build._bound = true;
    build.addEventListener('click', () => {
      Sound.init();
      state.buildMode = !state.buildMode;
      if (!state.buildMode) { state.buildTile = null; state.selectedExisting = null; }
      tapFeedback(state.buildMode ? 'Construction rapide : touche une case libre ou une tour' : 'Retour au combat');
      updateUI();
    });
  }
}
function updateCombatUI() {
  const h = state.hero;
  const setBtn = (id, ready, sub, frac) => {
    const el = document.getElementById(id);
    if (!el || !el.classList) return;
    el.classList.toggle('ready', !!ready);
    el.classList.toggle('cooling', !ready);
    const subEl = el.querySelector ? el.querySelector('.csub') : null;
    if (subEl) subEl.textContent = sub;
    const fill = el.querySelector ? el.querySelector('.cd-fill') : null;
    if (fill && fill.style) fill.style.height = `${Math.round(100 * (1 - Math.max(0, Math.min(1, frac))))}%`;
  };
  if (!h) return;
  setBtn('btn-attack', !h.dead && h.attackCd <= 0, h.dead ? 'Tombé' : `Combo ${((h.comboStep) % 3) + 1}`, h.attackCd <= 0 ? 1 : 1 - h.attackCd / h.cd);
  setBtn('btn-dash', !h.dead && h.dashCharges > 0,
    h.dashCharges > 0 ? `Dash ×${h.dashCharges}` : `${Math.ceil(h.dashRecharge)} s`,
    h.dashCharges >= h.dashMax ? 1 : h.dashCharges > 0 ? 0.75 : 1 - h.dashRecharge / h.dashCd);
  const ondeLeft = powerCooldownLeft('hero');
  setBtn('btn-onde', !h.dead && ondeLeft <= 0, ondeLeft > 0 ? `${Math.ceil(ondeLeft)} s` : 'Onde', ondeLeft <= 0 ? 1 : 1 - ondeLeft / POWERS.hero.cooldown);
  setBtn('btn-ult', !h.dead && h.ultCharge >= 100,
    h.ultCharge >= 100 ? 'ULTIME !' : `Ultime ${Math.floor(h.ultCharge)}%`, h.ultCharge / 100);
  const build = document.getElementById('btn-build-mode');
  if (build && build.classList) build.classList.toggle('active', !!state.buildMode);
  // Joystick visuel
  const joy = document.getElementById('joystick');
  if (joy && joy.style) {
    const j = state.joy;
    if (j && j.active) {
      joy.style.display = 'block';
      joy.style.left = `${j.ox - 62}px`;
      joy.style.top = `${j.oy - 62}px`;
      const knob = document.getElementById('joy-knob');
      if (knob && knob.style) {
        knob.style.transform = `translate(${j.dx * 38}px, ${j.dy * 38}px)`;
      }
    } else joy.style.display = 'none';
  }
}
loadSpriteAssets();
bindCombatButtons();

/* ============================================================
   Leçons top 5 mobile, incarnées (pas de slogan) :
   1 Subway Surfers : frôlement récompensé au dash.
   2 Roblox : personnalisation du Gardien débloquée, persistée.
   3 Candy Crush : retour sensoriel généreux (combo, frôlement,
     ultime, chiffres) + objectifs courts lisibles.
   4 Clash Royale : contre-picks lisibles dans l'aperçu d'assaut.
   5 Pokémon GO/Genshin : bestiaire + défi quotidien seedé.
   ============================================================ */
function checkNearMiss(scaled) {
  const h = state.hero;
  if (!h || h.dashT <= 0 || h.nearMissDone) return;
  for (const e of state.enemies) {
    if (e.dead) continue;
    const d = Math.hypot(e.x - h.x, e.y - h.y);
    const inWindup = e.windup && Math.hypot(h.x - e.windup.x, h.y - e.windup.y) <= e.windup.r;
    if (d < 1.05 || inWindup) {
      h.nearMissDone = true;
      h.ultCharge = Math.min(100, h.ultCharge + 9 * (h.ultRate || 1));
      state.gold += 3; state.totalGold += 3;
      state.combo++; state.comboTimer = 1.5;
      spawnFloating(h.x, h.y, 'FRÔLEMENT ! +3 or', COL.goldHi, 15);
      spawnParticles(h.x, h.y, COL.goldHi, 12, 3, 0.12, 0.45, 'spark');
      dramaticSlowmo(0.22, 0.55);
      Sound.draft();
      state.lastNearMiss = { at: state.time, enemy: e.type };
      state.uiDirty = true;
      break;
    }
  }
  void scaled;
}
const COSMETICS = [
  { id:'cape-rouge', name:'Cape rouge du Gardien', cape:'#7a2e3a', aura:'rgba(246,220,154,0.9)', trail:'#ffd98a', unlock:'De départ', test:()=>true },
  { id:'cape-foret', name:'Cape de la forêt', cape:'#2c5c40', aura:'rgba(143,212,92,0.95)', trail:'#a8e07a', unlock:'5 niveaux débloqués', test:()=>state.unlocked>=4 },
  { id:'cape-nuit', name:'Cape de nuit étoilée', cape:'#2c2c5c', aura:'rgba(160,180,255,0.95)', trail:'#b8c8ff', unlock:'15 étoiles', test:()=>state.stars.reduce((a,b)=>a+b,0)>=15 },
  { id:'cape-soleil', name:'Cape du soleil', cape:'#b97e26', aura:'rgba(255,190,80,1)', trail:'#ffb347', unlock:'8 succès', test:()=>Object.keys(state.achievements||{}).length>=8 },
  { id:'cape-noyau', name:'Cape du Noyau', cape:'#4a2c6c', aura:'rgba(220,180,255,1)', trail:'#e0b8ff', unlock:'Campagne terminée ou Sans fin vague 10', test:()=>state.unlocked>=14||(state.persist&&state.persist.endlessRecord>=10) },
];
function currentCosmetic() {
  const idx = (state.settings && state.settings.cosmetic) || 0;
  const c = COSMETICS[Math.min(idx, COSMETICS.length - 1)];
  return c && c.test() ? c : COSMETICS[0];
}
function cycleCosmetic() {
  if (!state.settings) state.settings = freshSettings();
  let idx = ((state.settings.cosmetic || 0) + 1) % COSMETICS.length;
  let guard = 0;
  while (!COSMETICS[idx].test() && guard++ < COSMETICS.length) idx = (idx + 1) % COSMETICS.length;
  state.settings.cosmetic = idx;
  saveProgress();
  return COSMETICS[idx];
}
const DAILY_OBJECTIVES = [
  { id:'no_sell', name:'Gagner un niveau sans vendre de tour', test:()=>state.challenge && !state.challenge.sold },
  { id:'no_power', name:'Gagner sans Météore/Nova/Bénédiction', test:()=>state.challenge && !state.challenge.usedPower },
  { id:'flawless', name:'Gagner avec au moins 80 % de vies', test:()=>state.lives >= LEVELS[state.levelIdx].lives * 0.8 },
  { id:'hero5', name:'Amener le Gardien au niveau 5 et gagner', test:()=>state.hero && state.hero.level >= 5 },
  { id:'combo', name:'Enchaîner un combo ×20 et gagner', test:()=>state.bestCombo >= 20 },
];
function dailyChallenge(dateStr) {
  const d = dateStr || new Date().toISOString().slice(0, 10);
  let seed = 0;
  for (const ch of d) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
  const obj = DAILY_OBJECTIVES[seed % DAILY_OBJECTIVES.length];
  return { date: d, ...obj };
}
function checkDailyOnWin() {
  const daily = dailyChallenge();
  if (!state.persist) state.persist = freshPersist();
  if (state.persist.dailyDoneDate === daily.date) return false;
  if (!daily.test()) return false;
  state.persist.dailyDoneDate = daily.date;
  state.persist.dailyWins = (state.persist.dailyWins || 0) + 1;
  state.achievementToast = { text: `Défi du jour réussi : ${daily.name}`, until: state.realTime + 4 };
  return true;
}
function recordBestiary(type, killed) {
  if (!state.persist) state.persist = freshPersist();
  if (!state.persist.bestiary) state.persist.bestiary = {};
  const b = state.persist.bestiary[type] || (state.persist.bestiary[type] = { seen: 0, kills: 0 });
  if (killed) b.kills++; else b.seen++;
}
const COUNTER_HINTS = {
  flying: 'Volants → Archer / Sniper / Tesla',
  armored: 'Blindés → Sniper perforant / Canon',
  shielded: 'Boucliers → Druide (poison traverse)',
  healer: 'Soigneurs → à tuer en premier',
  swarm: 'Essaim → Canon / Tesla / combo',
  splitter: 'Éclateurs → zone, loin du Noyau',
  boss: 'Boss → duel : dash les télégraphes, frappe en fenêtre vulnérable',
  fast: 'Rapides → Gel / cadence',
};
function counterHintFor(comp) {
  const counts = {};
  for (const t of comp) counts[t] = (counts[t] || 0) + 1;
  const priority = ['boss', 'flying', 'shielded', 'healer', 'armored', 'splitter', 'fast', 'swarm'];
  for (const t of priority) if (counts[t] >= (t === 'boss' ? 1 : 3)) return COUNTER_HINTS[t];
  return null;
}
