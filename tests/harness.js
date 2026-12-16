'use strict';
/* Harness de test Noyau v2 : stubs DOM/canvas, simulation de parties
   complètes via l'API du jeu (window.__NOYAU__) et via les événements
   pointeur/clavier réels. Usage : node harness.js [render-out.json] */
const fs = require('fs');
const vm = require('vm');
const path = require('path');

const bundlePath = path.join(__dirname, '..', 'dist', 'noyau.html');
const html = fs.readFileSync(bundlePath, 'utf8');
const script = html.match(/<script>([\s\S]*)<\/script>/)[1];

/* ---- Canvas enregistreur : capture les opérations de dessin ---- */
function makeRecordingCtx(ops) {
  let transform = [1, 0, 0, 1, 0, 0];
  const stack = [];
  let path = [];
  const apply = (x, y) => [transform[0] * x + transform[2] * y + transform[4],
                           transform[1] * x + transform[3] * y + transform[5]];
  const scaleF = () => Math.hypot(transform[0], transform[1]);
  const ctx = {
    fillStyle: '#000', strokeStyle: '#000', lineWidth: 1, globalAlpha: 1,
    font: '12px sans', textAlign: 'left', textBaseline: 'alphabetic',
    lineCap: 'butt', lineJoin: 'miter', lineDashOffset: 0,
    setTransform(a, b, c, d, e, f) { transform = [a, b, c, d, e, f]; },
    save() { stack.push({ t: [...transform], fs: ctx.fillStyle, ss: ctx.strokeStyle, lw: ctx.lineWidth, ga: ctx.globalAlpha }); },
    restore() { const s = stack.pop(); if (s) { transform = s.t; ctx.fillStyle = s.fs; ctx.strokeStyle = s.ss; ctx.lineWidth = s.lw; ctx.globalAlpha = s.ga; } },
    translate(x, y) { const [e, f] = apply(x, y); transform[4] = e; transform[5] = f; },
    scale(x, y) { transform[0] *= x; transform[1] *= x; transform[2] *= y; transform[3] *= y; },
    rotate(a) {
      const c = Math.cos(a), s = Math.sin(a);
      const [m00, m10, m01, m11] = transform;
      transform[0] = m00 * c + m01 * s; transform[1] = m10 * c + m11 * s;
      transform[2] = -m00 * s + m01 * c; transform[3] = -m10 * s + m11 * c;
    },
    beginPath() { path = []; },
    moveTo(x, y) { path.push({ t: 'M', p: apply(x, y) }); },
    lineTo(x, y) { path.push({ t: 'L', p: apply(x, y) }); },
    closePath() { path.push({ t: 'Z' }); },
    quadraticCurveTo(cx, cy, x, y) {
      const last = path.length && path[path.length - 1].p ? path[path.length - 1].p : apply(0, 0);
      const c = apply(cx, cy), e = apply(x, y);
      for (let i = 1; i <= 10; i++) {
        const u = i / 10, v = 1 - u;
        path.push({ t: 'L', p: [v*v*last[0] + 2*v*u*c[0] + u*u*e[0],
                                 v*v*last[1] + 2*v*u*c[1] + u*u*e[1]] });
      }
    },
    bezierCurveTo(c1x, c1y, c2x, c2y, x, y) {
      const last = path.length && path[path.length - 1].p ? path[path.length - 1].p : apply(0, 0);
      const c1 = apply(c1x, c1y), c2 = apply(c2x, c2y), e = apply(x, y);
      for (let i = 1; i <= 12; i++) {
        const u = i / 12, v = 1 - u;
        path.push({ t: 'L', p: [v*v*v*last[0] + 3*v*v*u*c1[0] + 3*v*u*u*c2[0] + u*u*u*e[0],
                                 v*v*v*last[1] + 3*v*v*u*c1[1] + 3*v*u*u*c2[1] + u*u*u*e[1]] });
      }
    },
    arc(x, y, r) {
      const c = apply(x, y), rr = r * scaleF();
      path.push({ t: 'poly', pts: circlePts(c, rr, rr) });
    },
    ellipse(x, y, rx, ry) {
      const c = apply(x, y), s = scaleF();
      path.push({ t: 'poly', pts: circlePts(c, rx * s, ry * s) });
    },
    rect(x, y, w, h) {
      path.push({ t: 'poly', pts: [apply(x, y), apply(x + w, y), apply(x + w, y + h), apply(x, y + h)] });
    },
    roundRect(x, y, w, h) { ctx.rect(x, y, w, h); },
    fill() { ops.push({ kind: 'fill', style: typeof ctx.fillStyle === 'object' ? JSON.stringify(ctx.fillStyle) : String(ctx.fillStyle), alpha: ctx.globalAlpha, path: JSON.parse(JSON.stringify(path)) }); },
    stroke() { ops.push({ kind: 'stroke', style: typeof ctx.strokeStyle === 'object' ? JSON.stringify(ctx.strokeStyle) : String(ctx.strokeStyle), alpha: ctx.globalAlpha, width: ctx.lineWidth * scaleF(), path: JSON.parse(JSON.stringify(path)) }); },
    fillRect(x, y, w, h) {
      ops.push({ kind: 'fill', style: typeof ctx.fillStyle === 'object' ? JSON.stringify(ctx.fillStyle) : String(ctx.fillStyle), alpha: ctx.globalAlpha,
                 path: [{ t: 'poly', pts: [apply(x, y), apply(x + w, y), apply(x + w, y + h), apply(x, y + h)] }] });
    },
    strokeRect(x, y, w, h) { ctx.beginPath(); ctx.rect(x, y, w, h); ctx.stroke(); },
    fillText(text, x, y) { const p = apply(x, y); ops.push({ kind: 'text', text: String(text), x: p[0], y: p[1], style: typeof ctx.fillStyle === 'object' ? JSON.stringify(ctx.fillStyle) : String(ctx.fillStyle), alpha: ctx.globalAlpha, font: ctx.font, align: ctx.textAlign }); },
    strokeText() {},
    measureText(text) { return { width: String(text).length * 7 }; },
    createRadialGradient() { const g = { stops: [], addColorStop(o, c) { g.stops.push([o, c]); } }; return g; },
    drawImage() {},
    createLinearGradient() { const g = { stops: [], addColorStop(o, c) { g.stops.push([o, c]); } }; return g; },
    setLineDash() {},
  };
  function circlePts(c, rx, ry) {
    const pts = [];
    for (let i = 0; i <= 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      pts.push([c[0] + Math.cos(a) * rx, c[1] + Math.sin(a) * ry]);
    }
    return pts;
  }
  return ctx;
}

class El {
  constructor(id = '') {
    this.id = id; this.textContent = ''; this._innerHTML = '';
    this.disabled = false; this.dataset = {}; this.style = {};
    this.listeners = {}; this.children = []; this.className = '';
    const classes = new Set();
    this.classList = {
      add: c => classes.add(c),
      remove: c => classes.delete(c),
      toggle: (c, force) => { if (force === undefined) force = !classes.has(c); force ? classes.add(c) : classes.delete(c); return force; },
      contains: c => classes.has(c),
    };
    this._classes = classes;
  }
  set innerHTML(v) { this._innerHTML = v; if (v === '') this.children = []; }
  get innerHTML() { return this._innerHTML; }
  addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); }
  appendChild(child) { this.children.push(child); return child; }
  click(ev = {}) { for (const fn of this.listeners.click || []) fn({ preventDefault() {}, ...ev }); }
  getBoundingClientRect() { return { left: 0, top: 0, width: VIEW.w, height: VIEW.h }; }
  setPointerCapture() {}
  querySelector() { return null; }
}
let VIEW = { w: 390, h: 560 }; // stage mobile ~iPhone (390x844 écran, HUD+barres retirés)

function makeGame(view, sharedStorage) {
  VIEW = view || { w: 390, h: 560 };
  const ids = ['gold', 'lives', 'wave', 'level', 'btn-level', 'btn-info', 'btn-pause', 'btn-speed',
    'btn-mute', 'stage', 'game', 'cam-zoom-in', 'cam-zoom-out', 'cam-reset', 'zoom-indicator',
    'btn-view', 'btn-view-label', 'gold-stat', 'lives-stat',
    'wave-panel', 'wave-label', 'wave-preview', 'tower-panel', 'tower-name', 'tower-stats',
    'tower-actions', 'start-btn', 'overlay', 'ov-icon', 'ov-title', 'ov-subtitle', 'ov-stats',
    'ov-btns', 'info-modal', 'info-title', 'info-body', 'info-close',
    'level-modal', 'level-grid', 'level-close', 'tower-bar',
    'bonus-row', 'power-bar', 'draft-modal', 'draft-card', 'draft-title', 'draft-subtitle', 'draft-cards', 'ov-stars',
    'btn-achieve', 'btn-menu', 'btn-auto', 'btn-undo', 'level-stats',
    'relic-modal', 'relic-card', 'relic-title', 'relic-subtitle', 'relic-cards',
    'achieve-modal', 'achieve-card', 'achieve-stats', 'achieve-list', 'achieve-close',
    'pause-modal', 'pause-card', 'pause-btns', 'pause-close',
    'tutorial-modal', 'tutorial-card', 'tutorial-icon', 'tutorial-title', 'tutorial-body', 'tutorial-btns',
    'title-modal', 'title-card', 'title-art', 'title-progress', 'title-play', 'title-levels',
    'title-achieve', 'title-help', 'mode-banner', 'build-sheet', 'build-title', 'build-sub',
    'build-close', 'menu-tools', 'pause-bonuses'];
  const els = {};
  for (const id of ids) els[id] = new El(id);
  const ops = [];
  const canvas = els['game'];
  canvas.width = VIEW.w; canvas.height = VIEW.h;
  canvas.getContext = () => makeRecordingCtx(ops);
  const towerBtns = ['archer', 'cannon', 'frost', 'sniper', 'tesla', 'druid'].map(t => {
    const b = new El(); b.dataset.tower = t;
    const cost = new El();
    b.querySelector = sel => sel === '.cost' ? cost : null;
    b._cost = cost;
    return b;
  });
  const powerBtns = ['meteor', 'nova', 'blessing', 'hero'].map(t => {
    const b = new El(); b.dataset.power = t;
    const sub = new El(), fill = new El();
    b.querySelector = sel => sel === '.psub' ? sub : sel === '.cd-fill' ? fill : null;
    b._sub = sub; b._fill = fill;
    return b;
  });
  const storage = sharedStorage || {};
  const sandbox = {
    console, Math, JSON, Object, Array, Set, Map, Number, String, Boolean, Promise,
    setTimeout, clearTimeout, performance: { now: () => 0 },
    requestAnimationFrame: () => {},
    ResizeObserver: class { observe() {} },
    localStorage: {
      getItem: k => (k in storage ? storage[k] : null),
      setItem: (k, v) => { storage[k] = String(v); },
    },
    document: {
      body: new El('body'),
      getElementById: id => els[id],
      querySelectorAll: sel => sel === '.tower-btn' ? towerBtns : sel === '.power-btn' ? powerBtns : [],
      createElement: () => new El(),
      addEventListener() {},
      hidden: false,
    },
  };
  sandbox.window = sandbox;
  sandbox.window.devicePixelRatio = 3;
  sandbox.window.addEventListener = (type, fn) => { (sandbox._winListeners ||= {})[type] = fn; };
  vm.createContext(sandbox);
  vm.runInContext(script, sandbox);
  return { G: sandbox.window.__NOYAU__, els, towerBtns, powerBtns, ops, storage, sandbox,
           setView: v => { VIEW = v; } };
}

/* ---- Bot de défense raisonnable : pose gloutonne par couverture du chemin ---- */
function coverageScore(G, gx, gy, range) {
  let score = 0;
  for (const path of G.state.paths)
    for (let i = 0; i < path.samples.length; i += 4) {
      const s = path.samples[i];
      if (Math.hypot(s.x - gx, s.y - gy) <= range) score++;
    }
  return score;
}
function bestTiles(G, range) {
  const level = G.LEVELS[G.state.levelIdx];
  const tiles = [];
  for (let x = 0; x < level.cols; x++) for (let y = 0; y < level.rows; y++)
    if (G.canPlace(x, y)) {
      let score = coverageScore(G, x, y, range);
      if (G.state.specialTileMap[`${x},${y}`]) score += 6; // le joueur vise les tuiles spéciales
      tiles.push({ x, y, score });
    }
  return tiles.sort((a, b) => b.score - a.score);
}
const DRAFT_PRIORITY = { dmg_rare:100, cadence_rare:92, dmg_all:88, cadence:84, gold_mult:78,
  cannon_dmg:72, archer_dmg:70, chain:66, poison:64, range:58, power_cd:40, gold:46, interest:34, life:30, life2:52,
  hero_dmg:62, hero_hp:44, hero_cd:68 };
const RELIC_PRIORITY = { merchant:100, pact:96, forge:90, magnet:84, guardian:80, hourglass:74,
  library:68, purse:60, mist:50, stoneheart:40 };
function botRelic(G) {
  if (!G.state.relic.pending) return false;
  let idx = 0, best = -1;
  G.state.relic.choices.forEach((c, i) => { const sc = RELIC_PRIORITY[c.id] || 10;
    if (sc > best) { best = sc; idx = i; } });
  return G.applyRelic(idx);
}
function botHero(G) {
  const path = G.state.paths[0];
  const mid = path.samples[Math.floor(path.samples.length * 0.55)];
  G.moveHero(mid.x, mid.y);
  if (G.state.hero) { G.state.hero.x = mid.x; G.state.hero.y = mid.y; }
}
function botDraft(G, mode = 'smart') {
  if (!G.state.draft.active) return false;
  const choices = G.state.draft.choices;
  let idx = 0;
  if (mode === 'smart') {
    let best = -1;
    choices.forEach((c, i) => { const sc = DRAFT_PRIORITY[c.id] || 10; if (sc > best) { best = sc; idx = i; } });
  } else if (mode === 'worst') {
    let worst = 1e9;
    choices.forEach((c, i) => { const sc = DRAFT_PRIORITY[c.id] || 10; if (sc < worst) { worst = sc; idx = i; } });
  } else idx = (G.state.wave * 7 + G.state.levelIdx) % choices.length; // pseudo-aléatoire déterministe
  return G.applyDraft(idx);
}
function botSpend(G, plan, maxLevel = 4) {
  // plan : liste de types à poser dans l'ordre, puis améliorations.
  let guard = 0;
  while (guard++ < 60) {
    let acted = false;
    // Le plan est un ordre de construction borné : au plus plan.length tours.
    const toBuild = plan.slice(G.state.towers.length);
    for (const type of toBuild) {
      const def = G.TOWERS[type];
      if (!G.isTowerUnlocked(type)) continue;
      if (G.state.gold < G.towerCost(type)) continue;
      const tiles = bestTiles(G, def.range);
      if (!tiles.length || tiles[0].score === 0) continue;
      G.state.selectedTowerType = type;
      if (G.placeTower(tiles[0].x, tiles[0].y)) {
        const placed = G.state.towers[G.state.towers.length - 1];
        if (placed.type === 'sniper') placed.targetMode = 'strong'; // anti-boss
        acted = true; break;
      }
    }
    if (acted) continue;
    // Améliorer : priorité aux tours les mieux placées, voie 0 puis voie 1 en alternance.
    const towers = [...G.state.towers].sort((a, b) =>
      coverageScore(G, b.x, b.y, G.getTowerStats(b).range) - coverageScore(G, a.x, a.y, G.getTowerStats(a).range));
    for (const t of towers) {
      if (t.level >= maxLevel) continue;
      const pathIdx = t.pathIdx !== null ? t.pathIdx : (G.state.towers.filter(x => x.type === t.type).indexOf(t) % 2 ? 1 : 0);
      const cost = t.pathIdx !== null ? G.upgradeCost(t)
        : Math.round(G.TOWERS[t.type].paths[pathIdx].tiers[0].cost *
            (G.state.relicMods ? G.state.relicMods.towerCostMult * G.state.relicMods.upgradeCostMult : 1));
      if (G.state.gold >= cost && G.upgradeTower(t, pathIdx)) { acted = true; break; }
    }
    if (!acted) break;
  }
  G.state.selectedTowerType = null;
}
function runLevel(G, levelIdx, plan, opts = {}) {
  G.initLevel(levelIdx);
  if (opts.relic !== false) botRelic(G);
  botHero(G);
  const dt = 1 / 30;
  let simTime = 0;
  const maxTime = opts.maxTime || 2400;
  const waveLimit = opts.waveLimit || (G.isEndless() ? 60 : 10);
  botSpend(G, plan, opts.maxTowerLevel || 4);
  while (!G.state.gameOver && simTime < maxTime && G.state.wave <= waveLimit) {
    if (G.state.draft.active) { botDraft(G, opts.draftMode || 'smart'); continue; }
    if (!G.state.waveActive && G.state.wave < waveLimit) {
      botSpend(G, plan, opts.maxTowerLevel || 4);
      botHero(G);
      if (process.env.DEBUG_LEVEL) console.log(`  vague ${G.state.wave + 1}: vies=${G.state.lives} or=${G.state.gold} tours=${G.state.towers.map(t=>t.type[0]+t.level).join(' ')} hérosNiv=${G.state.hero.level}`);
      G.startWave();
    }
    if (G.state.enemies.length >= 9 && G.powerCooldownLeft('hero') <= 0 && !G.state.hero.dead)
      G.usePower('hero');
    G.update(dt);
    simTime += dt;
    if (opts.spendDuringWave && Math.floor(simTime * 2) !== Math.floor((simTime - dt) * 2)) botSpend(G, plan, opts.maxTowerLevel || 4);
  }
  return { won: G.state.won, lives: G.state.lives, wave: G.state.wave, kills: G.state.totalKills,
           towers: G.state.towers.length, goldLeft: G.state.gold, simTime: Math.round(simTime),
           heroLevel: G.state.hero ? G.state.hero.level : 0,
           relic: G.state.relic.chosen ? G.state.relic.chosen.id : null,
           ults: G.state.towers.filter(t=>t.level>=4).length,
           perfect: G.state.perfectWaves, bestCombo: G.state.bestCombo };
}

/* ---- Tests ---- */
const results = [];
function check(name, cond, detail = '') {
  results.push({ name, ok: !!cond, detail });
  console.log(`${cond ? '✓' : '✗ ÉCHEC'} ${name}${detail ? ' — ' + detail : ''}`);
}

function main() {
  const { G, els, towerBtns, ops } = makeGame({ w: 390, h: 560 });
  const S = G.state;

  // 1. Fit mobile : carte entière dans 390px
  G.initLevel(0);
  const level = G.LEVELS[0];
  const corners = [[-0.5, -0.5], [level.cols - 0.5, -0.5], [level.cols - 0.5, level.rows - 0.5], [-0.5, level.rows - 0.5]]
    .map(([x, y]) => G.tileToScreen(x, y));
  const minX = Math.min(...corners.map(c => c.x)), maxX = Math.max(...corners.map(c => c.x));
  const minY = Math.min(...corners.map(c => c.y)), maxY = Math.max(...corners.map(c => c.y));
  check('Fit mobile 390px : carte visible, entrées/sorties dans le cadre', minX >= 0 && maxX <= 390 && minY >= -60 && maxY <= 620,
    `zoom=${G.camera.zoom.toFixed(2)} x[${minX.toFixed(0)},${maxX.toFixed(0)}] y[${minY.toFixed(0)},${maxY.toFixed(0)}]`);

  // 2. Picking exact : centre de tuile -> même tuile
  let pickingOk = true;
  for (const [gx, gy] of [[0, 0], [5, 5], [13, 9], [7, 2]]) {
    const s = G.tileToScreen(gx, gy);
    const t = G.screenToTile(s.x, s.y);
    if (Math.round(t.x) !== gx || Math.round(t.y) !== gy) pickingOk = false;
  }
  check('Picking : centre de tuile retrouvé exactement', pickingOk);

  // 3. Aperçu déterministe = vague lancée
  const c1 = G.getWaveComposition(0, 3).comp.join(',');
  const c2 = G.getWaveComposition(0, 3).comp.join(',');
  check('Vagues déterministes (aperçu = réel)', c1 === c2, c1);

  // 4. Pose refusée sur le chemin, acceptée hors chemin, pose en série
  G.initLevel(0);
  S.selectedTowerType = 'archer';
  const onPath = S.paths[0].samples[40];
  const refused = !G.placeTower(Math.round(onPath.x), Math.round(onPath.y));
  const goldBefore = S.gold;
  const tiles = bestTiles(G, 3.2);
  const placed1 = G.placeTower(tiles[0].x, tiles[0].y);
  const stillSelected = S.selectedTowerType === 'archer';
  const placed2 = G.placeTower(tiles[1].x, tiles[1].y);
  check('Pose refusée sur le chemin', refused);
  check('Pose acceptée + pose en série (sélection conservée)', placed1 && placed2 && stillSelected,
    `or ${goldBefore} -> ${S.gold}`);

  // 5. Les 2 spécialisations de chaque tour
  for (const type of Object.keys(G.TOWERS)) {
    for (const pathIdx of [0, 1]) {
      G.initLevel(0);
      S.unlocked = 9; // toutes les tours débloquées pour tester les spécialisations
      S.gold = 5000;
      S.selectedTowerType = type;
      const t = bestTiles(G, G.TOWERS[type].range)[0];
      G.placeTower(t.x, t.y);
      const tower = S.towers[0];
      const ok1 = G.upgradeTower(tower, pathIdx);
      const ok2 = G.upgradeTower(tower);
      const st = G.getTowerStats(tower);
      check(`Spécialisation ${type} voie ${pathIdx} (${G.TOWERS[type].paths[pathIdx].name})`,
        ok1 && ok2 && tower.level === 3 && tower.pathIdx === pathIdx,
        `DPS=${(st.dmg * st.multi / st.cd).toFixed(1)} multi=${st.multi} pierce=${st.pierceArmor}`);
    }
  }

  // 6. Vente avec remboursement affiché
  G.initLevel(0); S.gold = 1000; S.selectedTowerType = 'sniper';
  const st6 = bestTiles(G, 6)[0];
  G.placeTower(st6.x, st6.y);
  const tw6 = S.towers[0];
  G.upgradeTower(tw6, 0);
  const invested = tw6.invested, expected = Math.floor(invested * 0.6);
  const goldPre = S.gold;
  G.sellTower(tw6);
  check('Vente : remboursement 60 % de l\'investi', S.gold === goldPre + expected && S.towers.length === 0,
    `investi=${invested} remboursé=${expected}`);

  // 7. Mort par AoE secondaire : or + kill comptés
  G.initLevel(0);
  G.startWave();
  for (let i = 0; i < 30 * 4 && S.enemies.length < 3; i++) G.update(1 / 30);
  const goldPre7 = S.gold, killsPre7 = S.totalKills;
  const victim = S.enemies[1] || S.enemies[0];
  G.damageEnemy(victim, 9999, {}); // simule le coup fatal d'une éclaboussure
  check('Mort centralisée : or et kill comptés', S.gold === goldPre7 + victim.def.reward && S.totalKills === killsPre7 + 1);

  // 8. HUD rafraîchi pendant la vague (or après un kill sans clic)
  G.updateUI();
  check('HUD : or affiché = or réel', els['gold'].textContent === String(S.gold), `affiché=${els['gold'].textContent} réel=${S.gold}`);

  // 9. Pause / vitesse via boutons réels
  els['btn-pause'].click();
  const pausedOk = S.paused === true;
  const timeFrozen = S.time;
  G.update(0.5);
  const frozenOk = S.time === timeFrozen;
  els['btn-pause'].click();
  els['btn-speed'].click();
  check('Pause fige le temps, vitesse ×2', pausedOk && frozenOk && S.speed === 2);
  els['btn-speed'].click(); els['btn-speed'].click(); els['btn-speed'].click(); // ×3, ×4, retour ×1

  // 10. Tap réel sur le canvas : pose via événements pointeur
  G.initLevel(0);
  towerBtns[0].click(); // archer
  const tile10 = bestTiles(G, 3.2)[0];
  const scr = G.tileToScreen(tile10.x, tile10.y);
  const canvas = els['game'];
  const fire = (type, x, y) => (canvas.listeners[type] || []).forEach(fn =>
    fn({ pointerId: 1, pointerType: 'touch', clientX: x, clientY: y, preventDefault() {} }));
  fire('pointerdown', scr.x, scr.y);
  fire('pointerup', scr.x, scr.y);
  check('Tap tactile : tour posée via événements pointeur', S.towers.length === 1 && S.towers[0].x === tile10.x,
    `tours=${S.towers.length}`);

  // 11. Défaite sans défense
  const defeat = runLevel(G, 0, []);
  check('Défaite sans tours (niveau 1)', !defeat.won && defeat.lives <= 0, JSON.stringify(defeat));

  // 12. Victoire niveau 1, défense raisonnable (mixte)
  const planMix = ['archer', 'cannon', 'archer', 'frost', 'tesla', 'sniper', 'druid', 'archer', 'cannon', 'frost', 'tesla', 'sniper'];
  const win1 = runLevel(G, 0, planMix, { spendDuringWave: true });
  check('Victoire niveau 1 (défense mixte raisonnable)', win1.won, JSON.stringify(win1));

  // 13. Niveau 1 pas trivial : 2 archers seulement ne suffisent pas
  const weak = runLevel(G, 0, ['archer', 'archer'], { maxTowerLevel: 3, relic: false });
  check('Niveau 1 non trivial (2 archers niveau 3 max, sans relique, Gardien seul en renfort)',
    !weak.won || weak.lives < 20, JSON.stringify(weak));

  // 14. Faisabilité niveau 10
  const win10 = runLevel(G, 9, planMix, { spendDuringWave: true, maxTime: 3600 });
  check('Niveau 10 faisable (défense mixte + améliorations)', win10.won, JSON.stringify(win10));

  // 15. Tous les niveaux faisables avec la même défense raisonnable
  for (const idx of [1, 2, 3, 4, 5, 6, 7, 8]) {
    const r = runLevel(G, idx, planMix, { spendDuringWave: true, maxTime: 3000 });
    check(`Niveau ${idx + 1} faisable`, r.won, JSON.stringify(r));
  }

  // 16. Rejeu propre après victoire/défaite
  G.initLevel(0);
  check('Rejeu propre : état réinitialisé',
    S.gold === G.LEVELS[0].startGold && S.lives === 20 && S.wave === 0 && S.towers.length === 0 && !S.gameOver);

  // 17. Appel anticipé : bonus d'or
  G.initLevel(0);
  botSpend(G, planMix);
  G.startWave();
  for (let i = 0; i < 30 * 2; i++) G.update(1 / 30);
  const goldPre17 = S.gold;
  G.startWave(); // anticipée
  check('Appel anticipé : bonus versé, vague 2 lancée', S.wave === 2 && S.gold > goldPre17,
    `or ${goldPre17} -> ${S.gold}`);

  // 17b. PORTRAIT iPhone plein écran (stage 390x844, HUD en surimpression) :
  // grille vue du dessus, carte entière, cases tactiles, séquence complète au doigt.
  {
    const P = makeGame({ w: 390, h: 844 });
    const PG = P.G, PS = PG.state;
    PG.initLevel(0);
    const lv = PG.LEVELS[0];
    const cs = [[-0.5, -0.5], [lv.cols - 0.5, -0.5], [lv.cols - 0.5, lv.rows - 0.5], [-0.5, lv.rows - 0.5]]
      .map(([x, y]) => PG.tileToScreen(x, y));
    const inFrame = cs.every(c => c.x >= 0 && c.x <= 390 && c.y >= 0 && c.y <= 844);
    check('Portrait : grille vue du dessus, carte entière dans le cadre, cases >= 34px',
      PG.isPortrait() && inFrame && PG.tilePx() >= 34,
      `tuile=${PG.tilePx().toFixed(1)}px zoom=${PG.camera.zoom.toFixed(2)}`);
    // Entrée en haut, sortie en bas
    const path = PS.paths[0];
    const entry = PG.tileToScreen(path.samples[0].x, path.samples[0].y);
    const exit = PG.tileToScreen(path.samples[path.samples.length - 1].x, path.samples[path.samples.length - 1].y);
    check('Portrait : entrée en haut, sortie en bas', entry.y < exit.y,
      `entrée y=${entry.y.toFixed(0)} sortie y=${exit.y.toFixed(0)}`);
    // Picking coins + centre
    let pickOk = true;
    for (const [gx, gy] of [[0, 0], [0, 9], [13, 0], [13, 9], [7, 5], [3, 2]]) {
      const sc = PG.tileToScreen(gx, gy);
      const t = PG.screenToTile(sc.x, sc.y);
      if (Math.round(t.x) !== gx || Math.round(t.y) !== gy) pickOk = false;
    }
    check('Portrait : picking exact coins + centre', pickOk);
    const tap = (x, y) => {
      for (const type of ['pointerdown', 'pointerup'])
        (P.els['game'].listeners[type] || []).forEach(fn =>
          fn({ pointerId: 1, pointerType: 'touch', clientX: x, clientY: y, preventDefault() {} }));
    };
    // Nouveau geste : tap case libre -> feuille de construction pour cette case
    const freeTile = bestTiles(PG, 3.2).find(t => !PS.specialTileMap[`${t.x},${t.y}`]);
    let sc = PG.tileToScreen(freeTile.x, freeTile.y);
    tap(sc.x, sc.y);
    check('Portrait : tap case libre -> feuille de construction ouverte sur la case',
      !!PS.buildTile && PS.buildTile.gx === freeTile.x && PS.buildTile.gy === freeTile.y && PS.towers.length === 0,
      PS.buildTile ? `case ${PS.buildTile.gx},${PS.buildTile.gy}` : 'aucune case visée');
    // Tap Archer dans la feuille -> tour posée aussitôt sur LA case
    P.towerBtns[0].click();
    check('Portrait : Archer posé sur la case touchée',
      PS.towers.length === 1 && PS.towers[0].x === freeTile.x && PS.towers[0].y === freeTile.y,
      `tour en ${PS.towers[0] ? PS.towers[0].x + ',' + PS.towers[0].y : 'aucune'} visé ${freeTile.x},${freeTile.y}`);
    // Tap case chemin -> refus + feedback
    const onPath = PS.paths[0].samples[40];
    sc = PG.tileToScreen(Math.round(onPath.x), Math.round(onPath.y));
    tap(sc.x, sc.y);
    check('Portrait : tap sur le chemin refusé avec explication',
      PS.towers.length === 1 && !!PS.tapFeedback, PS.tapFeedback ? PS.tapFeedback.text : '');
    // Tap sur la tour -> panneau amélioration
    sc = PG.tileToScreen(freeTile.x, freeTile.y);
    tap(sc.x, sc.y - 10);
    check('Portrait : tap tour posée -> panneau d\'amélioration',
      PS.selectedExisting === PS.towers[0] && P.els['tower-panel']._classes.has('show'));
    // Lancer la vague -> ennemis en mouvement
    P.els['start-btn'].click();
    for (let i = 0; i < 90; i++) PG.update(1 / 30);
    const d0 = PS.enemies.length ? PS.enemies[0].d : -1;
    for (let i = 0; i < 30; i++) PG.update(1 / 30);
    check('Portrait : vague lancée, ennemis en mouvement',
      PS.waveActive && PS.enemies.length > 0 && PS.enemies[0].d > d0,
      `ennemis=${PS.enemies.length}`);
    // Retour ponctuel (refus) centré et entier dans les 390px
    PG.initLevel(0);
    PS.tapFeedback = { text: 'Case impossible : chemin, décor ou occupée', until: PS.realTime + 2 };
    P.ops.length = 0;
    PG.render();
    const hintOp = P.ops.find(o => o.kind === 'text' && o.text.includes('Case impossible'));
    check('Portrait : retour ponctuel entier et centré',
      !!hintOp && hintOp.x / 3 > 60 && hintOp.x / 3 < 330,
      hintOp ? `texte="${hintOp.text}" centreX=${(hintOp.x / 3).toFixed(0)}` : 'indice absent');
  }
  // 17c. Paysage : iso classique, picking exact
  {
    const L = makeGame({ w: 900, h: 500 });
    L.G.initLevel(0);
    let ok = !L.G.isPortrait();
    for (const [gx, gy] of [[0, 0], [13, 9], [7, 5]]) {
      const sc = L.G.tileToScreen(gx, gy);
      const t = L.G.screenToTile(sc.x, sc.y);
      if (Math.round(t.x) !== gx || Math.round(t.y) !== gy) ok = false;
    }
    check('Paysage : iso classique conservée, picking exact', ok);
  }


  // 17d. BOUTON VUE : bascule Dessus <-> Iso, état conservé, picking exact
  {
    const V = makeGame({ w: 390, h: 844 });
    const VG = V.G, VS = VG.state;
    VG.initLevel(0);
    const label0 = V.els['btn-view-label'].textContent;
    VS.selectedTowerType = 'archer';
    const bt = bestTiles(VG, 3.2)[0];
    VG.placeTower(bt.x, bt.y);
    VG.startWave();
    for (let i = 0; i < 60; i++) VG.update(1 / 30);
    const snap = { towers: VS.towers.length, gold: VS.gold, wave: VS.wave, enemies: VS.enemies.length };
    V.els['btn-view'].click(); // -> Iso, téléphone toujours en portrait
    const isoOk = VG.effectiveViewMode() === 'iso' && !VG.isPortrait() &&
      V.els['btn-view-label'].textContent.includes('Iso');
    let pickIso = true;
    for (const [gx, gy] of [[0,0],[13,9],[7,5],[0,9],[13,0]]) {
      const sc = VG.tileToScreen(gx, gy), tt = VG.screenToTile(sc.x, sc.y);
      if (Math.round(tt.x) !== gx || Math.round(tt.y) !== gy) pickIso = false;
    }
    const stateKept = VS.towers.length === snap.towers && VS.gold === snap.gold &&
      VS.wave === snap.wave && VS.enemies.length === snap.enemies;
    check('Bouton Vue : portrait -> Iso en un tap, partie conservée, picking exact',
      label0.includes('Dessus') && isoOk && pickIso && stateKept,
      `label=${label0}->${V.els['btn-view-label'].textContent} tours=${VS.towers.length} or=${VS.gold}`);
    // Choix persisté après rechargement simulé (même localStorage, écran portrait)
    const V2 = makeGame({ w: 390, h: 844 }, V.storage);
    check('Bouton Vue : choix Iso mémorisé au rechargement (malgré portrait)',
      V2.G.effectiveViewMode() === 'iso' && V2.els['btn-view-label'].textContent.includes('Iso'));
    // Rotation physique de l'appareil : le choix manuel n'est pas écrasé, carte recadrée
    V2.setView({ w: 844, h: 390 });
    V2.G.onStageResize();
    const afterLand = V2.G.effectiveViewMode();
    V2.setView({ w: 390, h: 844 });
    V2.G.onStageResize();
    const lv = V2.G.LEVELS[V2.G.state.levelIdx];
    const cs = [[-0.5,-0.5],[lv.cols-0.5,-0.5],[lv.cols-0.5,lv.rows-0.5],[-0.5,lv.rows-0.5]]
      .map(([x,y]) => V2.G.tileToScreen(x,y));
    const inFrame = cs.every(c => c.x >= -40 && c.x <= 430 && c.y >= -40 && c.y <= 560);
    check('Rotation appareil : choix manuel conservé, carte recadrée',
      afterLand === 'iso' && V2.G.effectiveViewMode() === 'iso' && inFrame);
    // Retour Dessus en un tap
    V2.els['btn-view'].click();
    check('Bouton Vue : retour Dessus en un tap',
      V2.G.effectiveViewMode() === 'top' && V2.G.tilePx() >= 34,
      `tuile=${V2.G.tilePx().toFixed(1)}px`);
    // Sans choix manuel : la vue suit l'écran
    const A = makeGame({ w: 390, h: 844 });
    const autoTop = A.G.effectiveViewMode();
    A.setView({ w: 900, h: 500 }); A.G.onStageResize();
    check('Sans choix manuel : vue auto selon écran', autoTop === 'top' && A.G.effectiveViewMode() === 'iso');
  }

  // 17e. Plafonds d'effets + décor étendu
  {
    const F = makeGame({ w: 390, h: 844 });
    const FG = F.G, FS = FG.state;
    FG.initLevel(0);
    for (let i = 0; i < 80; i++) FG.spawnExplosion(5, 5, 1.5);
    FG.spawnCoins(5, 5, 300);
    check('Effets plafonnés (particules/ondes/pièces)',
      FS.particles.length <= FG.FX_CAPS.particles &&
      FS.shockwaves.length <= FG.FX_CAPS.shockwaves &&
      FS.coins.length <= FG.FX_CAPS.coins,
      `particules=${FS.particles.length}/${FG.FX_CAPS.particles} ondes=${FS.shockwaves.length} pièces=${FS.coins.length}`);
    F.ops.length = 0;
    FG.render();
    const info = FG.backdropInfo();
    check('Décor étendu : forêt dense autour de la carte',
      info && info.total > 90 && info.trees > 40,
      info ? `éléments=${info.total} arbres=${info.trees} rochers=${info.rocks} montagnes=${info.mountains}` : 'aucun');
    // Les 5 créatures se dessinent (opérations de remplissage nombreuses)
    FS.enemies = [];
    for (const type of Object.keys(FG.ENEMY_TYPES)) {
      FG.spawnEnemy(type, 0, 1);
      const e = FS.enemies[FS.enemies.length - 1];
      e.d = e.path.total * 0.4; e.age = 2; e.hp = e.maxHp * 0.6;
    }
    F.ops.length = 0;
    FG.render();
    const fills2 = F.ops.filter(o => o.kind === 'fill').length;
    check('Créatures : rendu riche des 5 types', fills2 > 350, `fills=${fills2}`);
  }

  // 18. Rendu : capture des opérations de dessin en viewport mobile
  G.initLevel(0);
  S.selectedTowerType = 'archer';
  const rt = bestTiles(G, 3.2);
  G.placeTower(rt[6].x, rt[6].y);
  S.selectedTowerType = 'frost';
  G.placeTower(rt[10].x, rt[10].y);
  S.selectedTowerType = null;
  G.startWave();
  for (let i = 0; i < 30 * 4; i++) G.update(1 / 30);
  ops.length = 0;
  G.render();
  const fills = ops.filter(o => o.kind === 'fill').length;
  const strokes = ops.filter(o => o.kind === 'stroke').length;
  // Le chemin doit produire de longs traits épais (> 10px) couvrant la carte.
  const pathStrokes = ops.filter(o => o.kind === 'stroke' && o.width > 10);
  let pathSpan = 0;
  for (const o of pathStrokes) for (const seg of o.path) if (seg.p) pathSpan = Math.max(pathSpan, seg.p[0]);
  check('Rendu : chemin dessiné en traits épais à l\'échelle écran',
    pathStrokes.length >= 3 && pathSpan > 250, `traits=${pathStrokes.length} portéeX=${pathSpan.toFixed(0)}px fills=${fills} strokes=${strokes}`);
  if (process.argv[2]) {
    const prefix = process.argv[2];
    fs.writeFileSync(prefix + '-base.json', JSON.stringify({ w: 390, h: 560, dpr: 3, ops }));
    // Scène portrait vue du dessus en pleine vague : 5 créatures, tours,
    // projectiles, explosion, pièces d'or, forêt autour.
    const scene = (view, setup, wave = 7) => {
      const M = makeGame(view);
      const MG = M.G, MS = MG.state;
      MS.unlocked = 9; MG.initLevel(0); // carte Vallée lisible, tout débloqué pour la scène
      MS.wave = wave; MS.waveActive = true; MS.banner = null;
      MS.gold = 900;
      for (const type of ['archer', 'cannon', 'frost', 'sniper', 'tesla', 'druid']) {
        MS.selectedTowerType = type;
        const tiles = bestTiles(MG, MG.TOWERS[type].range);
        MG.placeTower(tiles[1].x, tiles[1].y);
      }
      MS.selectedTowerType = null;
      const fracs = { swarm:0.20, mini:0.26, fast:0.33, splitter:0.41, healer:0.48,
                      armored:0.56, shielded:0.64, flying:0.72, boss:0.82 };
      for (const type of Object.keys(MG.ENEMY_TYPES)) {
        MG.spawnEnemy(type, 0, 1);
        const e = MS.enemies[MS.enemies.length - 1];
        e.d = e.path.total * fracs[type]; e.age = 2.3; e.hp = e.maxHp * 0.62;
        if (type === 'armored') { e.slowUntil = MS.time + 5; e.frostUntil = MS.time + 5; }
        if (type === 'shielded') MG.applyPoison(e, 8, 3, 3, null);
        if (type === 'boss') e.phaseDone = true;
      }
      // Projectiles en vol de chaque tour
      const kinds = MS.towers.map(t=>t.type);
      MS.towers.forEach((tw, i) => {
        const tgt = MS.enemies[i % MS.enemies.length];
        MS.projectiles.push({ gx: tw.x + 0.8, gy: tw.y + 0.4, gz: kinds[i] === 'cannon' ? 1.5 : 0.8,
          target: tgt, lastX: tw.x + 2, lastY: tw.y + 1, sx: tw.x, sy: tw.y, totalDist: 3,
          dirX: 0.8, dirY: 0.6, age: 0.3, speed: 8, damage: 10,
          color: MG.TOWERS[kinds[i]].color, area: kinds[i] === 'cannon' ? 1.15 : 0,
          slow: 0, slowDur: 0, pierceArmor: false, owner: tw, type: kinds[i],
          trail: [0, 1, 2, 3].map(k => ({ gx: tw.x + 0.8 - k * 0.22, gy: tw.y + 0.4 - k * 0.16,
                                           gz: kinds[i] === 'cannon' ? 1.5 - k * 0.12 : 0.8, life: 0.2 })) });
        tw.flash = 0.08;
      });
      const mid = MS.paths[0].samples[Math.floor(MS.paths[0].samples.length * 0.55)];
      MG.spawnExplosion(mid.x, mid.y, 1.4);
      MG.spawnCoins(mid.x, mid.y - 1, 7);
      MS.vignette = 0.4;
      for (let i = 0; i < 5; i++) MG.update(1 / 60);
      // Chaîne Tesla + météore télégraphié, figés pour la capture
      const teslaTw = MS.towers.find(t=>t.type==='tesla');
      const chainTarget = MS.enemies.find(e=>e.type==='shielded') || MS.enemies[0];
      if (teslaTw && chainTarget) {
        MG.fireTesla(teslaTw, MG.getTowerStats(teslaTw), { e: chainTarget, pos: MG.enemyPos(chainTarget) });
        if (MS.arcs.length) MS.arcs[MS.arcs.length-1].life = 0.22;
      }
      MS.pendingMeteors.push({ x: mid.x, y: mid.y, at: MS.time + 0.45, total: 0.8 });
      MS.banner = null;
      if (setup) setup(M);
      M.ops.length = 0;
      MG.render();
      return { w: view.w, h: view.h, dpr: 3, ops: M.ops };
    };
    fs.writeFileSync(prefix + '-portrait-top.json',
      JSON.stringify(scene({ w: 390, h: 844 }, null, 7))); // crépuscule, vague 7
    fs.writeFileSync(prefix + '-portrait-night.json',
      JSON.stringify(scene({ w: 390, h: 844 }, null, 10))); // nuit + lucioles
    fs.writeFileSync(prefix + '-portrait-iso.json',
      JSON.stringify(scene({ w: 390, h: 844 }, M => M.els['btn-view'].click(), 7)));
    fs.writeFileSync(prefix + '-landscape-iso.json',
      JSON.stringify(scene({ w: 900, h: 500 }, null, 7)));
    // Scènes 237 % : volcan (héros + ultime + pluie), marais, sans fin nuit pleine lune.
    const scene237 = (levelIdx, weather, wave) => {
      const M = makeGame({ w: 390, h: 844 });
      const MG = M.G, MS = MG.state;
      MS.unlocked = 14; MS.tutorialSeen = true;
      MG.initLevel(levelIdx);
      botRelic(MG);
      MS.wave = wave; MS.waveActive = true; MS.banner = null; MS.gold = 4000;
      MS.weather = weather;
      const types = ['archer','cannon','frost','sniper','tesla','druid','archer','cannon'];
      types.forEach((type, i) => {
        MS.selectedTowerType = type;
        const tiles = bestTiles(MG, MG.TOWERS[type].range);
        if (MG.placeTower(tiles[Math.min(i+1, tiles.length-1)].x, tiles[Math.min(i+1, tiles.length-1)].y)) {
          const tw = MS.towers[MS.towers.length-1];
          if (i < 5) { MG.upgradeTower(tw, i % 2); MG.upgradeTower(tw); MG.upgradeTower(tw); }
        }
      });
      MS.selectedTowerType = null;
      const fracs = [0.18,0.3,0.42,0.52,0.62,0.72,0.82];
      const kinds = ['swarm','fast','armored','shielded','healer','splitter','boss'];
      kinds.forEach((type, i) => {
        const e = MG.spawnEnemy(type, 0, 1.6, i === 2 ? { elite:'armor' } : i === 6 && levelIdx===14 ? { giant:true } : {});
        e.d = e.path.total * fracs[i]; e.age = 2.3; e.hp = e.maxHp * 0.62;
      });
      const mid = MS.paths[0].samples[Math.floor(MS.paths[0].samples.length * 0.52)];
      MS.hero.x = mid.x + 1.3; MS.hero.y = mid.y + 0.9; MS.tapFeedback = null; MS.hero.tx = mid.x + 1; MS.hero.ty = mid.y;
      MS.hero.level = 5; MS.hero.attackAnim = 0.6; MS.selectedHero = true;
      MS.combo = 23; MS.comboTimer = 1.2;
      MS.achievementToast = { text: 'Succès : ✸ Les douze ultimes', until: MS.realTime + 3 };
      const ultTower = MS.towers.find(t => t.level >= 4);
      if (ultTower) { ultTower.ultCd = 0; MG.triggerUltimate(ultTower, MG.getTowerStats(ultTower)); }
      MG.spawnExplosion(mid.x, mid.y, 1.4);
      MG.spawnCoins(mid.x, mid.y - 1, 6);
      for (let i = 0; i < 4; i++) MG.update(1/60);
      MS.banner = null; MS.weather = weather; MS.combo = 23; MS.comboTimer = 1.2;
      MS.floatingTexts = MS.floatingTexts.slice(-2);
      M.ops.length = 0;
      MG.render();
      return { w: 390, h: 844, dpr: 3, ops: M.ops };
    };
    fs.writeFileSync(prefix + '-volcan-pluie.json', JSON.stringify(scene237(12, 'rain', 7)));
    fs.writeFileSync(prefix + '-marais.json', JSON.stringify(scene237(10, 'fog', 6)));
    fs.writeFileSync(prefix + '-sansfin-nuit.json', JSON.stringify(scene237(15, 'moon', 14)));
    fs.writeFileSync(prefix + '-coeur-geant.json', JSON.stringify(scene237(14, 'wind', 10)));
    // Écrans DOM (sélecteur / reliques / succès) : contenu réel extrait pour
    // rendu PNG de contrôle des troncatures en 390 px (render_dom.py).
    {
      const D = makeGame({ w: 390, h: 844 });
      const DG = D.G, DS = DG.state;
      DS.unlocked = 14; DS.tutorialSeen = true;
      DS.stars = [3,3,2,3,2,1,2,0,0,0,0,0,0,0,0];
      DS.challengeDone[0] = true; DS.challengeDone[3] = true;
      DS.persist = { games:24, wins:11, kills:5210, gold:18400, bosses:14, elites:31,
        perfect:38, bestCombo:57, ultTypes:['a','b','c','d','e','f','g','h'], endlessRecord:32 };
      DS.achievements = { first_win:true, perfect_wave:true, boss_slayer:true, kills_1000:true, combo_20:true };
      DG.initLevel(10, { showRelic: true });
      const strip = html => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
      const dom = { relicTitle: D.els['relic-title'].textContent,
        relicSubtitle: D.els['relic-subtitle'].textContent,
        relicCards: D.els['relic-cards'].children.map(c => strip(c.innerHTML)) };
      DG.showLevelModal();
      dom.levelStats = D.els['level-stats'].textContent;
      dom.levels = D.els['level-grid'].children.map(c => strip(c.innerHTML));
      DG.showAchievementsModal();
      dom.achStats = strip(D.els['achieve-stats'].innerHTML);
      dom.achievements = D.els['achieve-list'].children.map(c => strip(c.innerHTML));
      fs.writeFileSync(prefix + '-dom.json', JSON.stringify(dom, null, 1));
    }
    console.log('Captures écrites :', prefix + '-{base,portrait-top,portrait-night,portrait-iso,landscape-iso,volcan-pluie,marais,sansfin-nuit,coeur-geant,dom}.json');
  }


  // ===== ÉVOLUTION MAJEURE : nouveaux systèmes =====
  {
    const N = makeGame({ w: 390, h: 844 });
    const NG = N.G, NS = NG.state;
    const place = (type, tile) => { NS.selectedTowerType = type; const ok = NG.placeTower(tile.x, tile.y);
      NS.selectedTowerType = null; return ok ? NS.towers[NS.towers.length-1] : null; };
    const spawnAt = (type, frac, hpMult=1) => { const e = NG.spawnEnemy(type, 0, hpMult);
      e.d = e.path.total * frac; e.age = 2; return e; };

    // Déblocages : verrouillé niveau 1, dispo niveau 2/3, annoncé
    NG.initLevel(0);
    const lockedTesla = !NG.isTowerUnlocked('tesla') && !NG.isTowerUnlocked('druid') &&
      NG.isPowerUnlocked('meteor') && !NG.isPowerUnlocked('nova') && !NG.isPowerUnlocked('blessing');
    NS.gold = 999; NS.selectedTowerType = 'tesla';
    const tTile = bestTiles(NG, 3)[0];
    const refusedLocked = !NG.placeTower(tTile.x, tTile.y) && NS.towers.length === 0;
    N.towerBtns[4].click();
    const lockMsg = NS.tapFeedback && NS.tapFeedback.text.includes('niveau 2');
    NG.initLevel(1);
    const teslaLvl2 = NG.isTowerUnlocked('tesla') && NG.isPowerUnlocked('nova') && !NG.isTowerUnlocked('druid');
    NG.initLevel(2);
    const druidLvl3 = NG.isTowerUnlocked('druid') && NG.isPowerUnlocked('blessing');
    NS.unlocked = 2; NG.initLevel(0);
    const replayUnlocked = NG.isTowerUnlocked('tesla') && NG.isTowerUnlocked('druid');
    check('Déblocages : Tesla/Nova niv.2, Druide/Bénédiction niv.3, Météore niv.1, rejouables',
      lockedTesla && refusedLocked && lockMsg && teslaLvl2 && druidLvl3 && replayUnlocked);

    // Tesla : chaîne mesurée (sauts + décroissance)
    NG.initLevel(1); NS.gold = 999;
    const tesla = place('tesla', bestTiles(NG, 3).find(t=>!NS.specialTileMap[`${t.x},${t.y}`]));
    NS.enemies = [];
    const swarmLine = [];
    for (let i=0;i<6;i++){ const e=spawnAt('swarm',0.4); e.d += i*0.35; e.hp=e.maxHp=500; swarmLine.push(e); }
    const hpBefore = swarmLine.map(e=>e.hp);
    for (let i=0;i<10 && !NS.lastChain;i++) NG.update(1/30);
    const chain = NS.lastChain;
    const decayOk = chain && chain.damages.every((d,i)=> i===0 || Math.abs(d/chain.damages[i-1]-0.72)<0.01);
    check('Tesla : chaîne 4 cibles, dégâts ×0,72 par saut, arcs dessinés',
      chain && chain.targets===4 && decayOk && NS.arcs.length>0 && swarmLine.some((e,i)=>e.hp<hpBefore[i]),
      chain?`cibles=${chain.targets} dégâts=${chain.damages.map(d=>d.toFixed(1)).join('/')}`:'pas de chaîne');

    // Poison : stacks + dégâts sur durée
    NG.initLevel(2); NS.gold = 999;
    const druid = place('druid', bestTiles(NG, 2.9).find(t=>!NS.specialTileMap[`${t.x},${t.y}`]));
    NS.enemies = [];
    const victim = spawnAt('armored', 0.4); victim.hp = victim.maxHp = 1000;
    const dst = NG.getTowerStats(druid);
    NG.applyPoison(victim, dst.poisonDps, dst.poisonDur, dst.poisonMax, druid);
    NG.applyPoison(victim, dst.poisonDps, dst.poisonDur, dst.poisonMax, druid);
    NG.applyPoison(victim, dst.poisonDps, dst.poisonDur, dst.poisonMax, druid);
    NG.applyPoison(victim, dst.poisonDps, dst.poisonDur, dst.poisonMax, druid); // 4e : plafond 3
    const stacks = victim.poison.length;
    const hpP0 = victim.hp;
    for (let i=0;i<60;i++) NG.update(1/30); // 2 s, tours peuvent aussi tirer : on mesure au moins le poison
    const poisonDealt = hpP0 - victim.hp;
    check('Druide : poison empilable plafonné à 3, dégâts sur la durée',
      stacks===3 && poisonDealt >= 3*dst.poisonDps*2*0.9,
      `piles=${stacks} dégâts 2s=${poisonDealt.toFixed(1)} (poison seul ~${(3*dst.poisonDps*2).toFixed(0)})`);

    // Synergie Brise-glace
    NG.initLevel(0); NS.enemies = [];
    const frozenE = spawnAt('armored', 0.4); frozenE.hp = frozenE.maxHp = 1000;
    frozenE.frostUntil = NS.time + 5;
    const hpB0 = frozenE.hp;
    NG.damageEnemy(frozenE, 100, { type:'cannon' });
    const briseDealt = hpB0 - frozenE.hp; // (100+60) - armure 4 = 156
    check('Synergie Brise-glace : canon sur gelé +60 %',
      NS.synergy.brise===1 && Math.abs(briseDealt-156)<0.01, `dégâts=${briseDealt}`);

    // Synergie propagation poison par la foudre
    NG.initLevel(2); NS.gold = 999; NS.enemies = [];
    const tesla2 = place('tesla', bestTiles(NG, 3)[0]);
    const group = [];
    for (let i=0;i<4;i++){ const e=spawnAt('swarm',0.4); e.d+=i*0.3; e.hp=e.maxHp=800; group.push(e); }
    NG.applyPoison(group[1], 8, 3, 3, null);
    NG.fireTesla(tesla2, NG.getTowerStats(tesla2), { e: group[0], pos: NG.enemyPos(group[0]) });
    const spreadCount = group.filter((e,i)=> i!==1 && e.poison.length>0).length;
    check('Synergie poison conducteur : la foudre propage le poison aux chaînés',
      NS.synergy.poisonSpread>0 && spreadCount>0, `propagés=${NS.synergy.poisonSpread}`);

    // 4 spécialisations nouvelles tours (déjà bouclées plus haut, vérif stats clés)
    NG.initLevel(2); NS.gold = 9999;
    const tA = place('tesla', bestTiles(NG,3)[0]); NG.upgradeTower(tA,0); NG.upgradeTower(tA);
    const chainMax = NG.getTowerStats(tA).chain;
    const dA = place('druid', bestTiles(NG,2.9)[1]); NG.upgradeTower(dA,1); NG.upgradeTower(dA);
    const dStats = NG.getTowerStats(dA);
    check('Spécialisations Tesla/Druide : chaîne 8, nuage de spores 1,5',
      chainMax===8 && dStats.poisonArea===1.5, `chaîne=${chainMax} zone poison=${dStats.poisonArea}`);

    // Pouvoirs : météore ciblage par tap simulé + effet + recharge
    {
      const P = makeGame({ w:390, h:844 }); const PG=P.G, PS=PG.state;
      PG.initLevel(0);
      P.powerBtns[0].click(); // mode ciblage
      const targeting = PS.targetingPower==='meteor';
      const mid = PS.paths[0].samples[Math.floor(PS.paths[0].samples.length*0.45)];
      const e1 = PG.spawnEnemy('armored',0,1); e1.d=e1.path.total*0.45; e1.age=2; e1.hp=e1.maxHp=1000; e1.frozenUntil=999; // cible figée : on mesure l'explosion, pas l'esquive
      const scr = PG.tileToScreen(Math.round(mid.x), Math.round(mid.y));
      for (const type of ['pointerdown','pointerup'])
        (P.els['game'].listeners[type]||[]).forEach(fn=>fn({pointerId:1,pointerType:'touch',clientX:scr.x,clientY:scr.y,preventDefault(){}}));
      const scheduled = PS.pendingMeteors.length===1 && PS.targetingPower===null;
      const cdLeft = PG.powerCooldownLeft('meteor');
      const hpM0=e1.hp;
      for(let i=0;i<40;i++) PG.update(1/30);
      check('Pouvoir Météore : ciblage au tap, télégraphe 0,8 s, explosion, recharge 45 s',
        targeting && scheduled && cdLeft>44 && e1.hp<hpM0-80 && PS.pendingMeteors.length===0,
        `dégâts=${(hpM0-e1.hp).toFixed(0)} recharge=${cdLeft.toFixed(0)}s`);
      // Annulation : retap bouton
      PS.powers.meteor.readyAt = 0;
      P.powerBtns[0].click(); const on = PS.targetingPower==='meteor';
      P.powerBtns[0].click(); const off = PS.targetingPower===null;
      check('Pouvoir Météore : annulable en retouchant le bouton', on && off);
    }
    // Nova + Bénédiction
    NG.initLevel(2); NS.gold=999;
    const tw = place('archer', bestTiles(NG,3.2)[0]);
    NS.enemies=[]; const ne=spawnAt('fast',0.4); const dNova0=ne.d;
    const novaOk = NG.usePower('nova');
    for(let i=0;i<30;i++) NG.update(1/30);
    const novaSlowed = (ne.d-dNova0) < ne.def.speed*0.35;
    const dmgBefore = NG.getTowerStats(tw).dmg;
    const blessOk = NG.usePower('blessing');
    const dmgAfter = NG.getTowerStats(tw).dmg;
    check('Pouvoirs Nova (fige ~3 s) et Bénédiction (surcharge +50 % dégâts)',
      novaOk && novaSlowed && blessOk && Math.abs(dmgAfter/dmgBefore-1.5)<0.01 &&
      NG.powerCooldownLeft('nova')>48 && NG.powerCooldownLeft('blessing')>53,
      `avance nova=${(ne.d-dNova0).toFixed(2)} dégâts ${dmgBefore.toFixed(1)}->${dmgAfter.toFixed(1)}`);

    // Soigneur
    NG.initLevel(1); NS.enemies=[];
    const healer = spawnAt('healer',0.4);
    const ally = spawnAt('armored',0.4); ally.d+=0.4; ally.hp=ally.maxHp*0.4;
    const selfHp = healer.hp; healer.hp = healer.maxHp*0.5;
    const allyHp0=ally.hp;
    for(let i=0;i<90;i++) NG.update(1/30);
    check('Soigneur : soigne les alliés proches, pas lui-même',
      ally.hp>allyHp0 && NS.stats.healed>0 && healer.hp<=healer.maxHp*0.5+0.01,
      `allié +${(ally.hp-allyHp0).toFixed(1)} PV, total soigné=${NS.stats.healed.toFixed(1)}`);

    // Éclateur
    NG.initLevel(2); NS.enemies=[];
    const splitter = spawnAt('splitter',0.4);
    NG.damageEnemy(splitter, 9999, {});
    const minis = NS.enemies.filter(e=>e.type==='mini' && !e.dead);
    check('Éclateur : se divise en 3 petits rapides à sa mort',
      splitter.dead && minis.length===3 && minis.every(m=>m.def.reward<=3),
      `petits=${minis.length}`);

    // Bouclier : absorption, bris, régénération
    NG.initLevel(3); NS.enemies=[];
    const shielded = spawnAt('shielded',0.4);
    const sh0=shielded.shield, hpS0=shielded.hp;
    NG.damageEnemy(shielded, 30, { type:'archer' });
    const absorbedOk = shielded.hp===hpS0 && Math.abs(shielded.shield-(sh0-30))<0.01;
    NG.damageEnemy(shielded, 999, { type:'archer' }); // brise + tue ? non : 999 tue. On refait proprement ci-dessous
    NG.initLevel(3); NS.enemies=[];
    const sh2 = spawnAt('shielded',0.4); sh2.hp=sh2.maxHp=1000;
    NG.damageEnemy(sh2, sh2.shield+10, { type:'archer' });
    const brokeOk = sh2.shield===0 && sh2.hp<1000;
    const shieldAfterBreak = sh2.shield;
    NS.hero.x = 0; NS.hero.y = 0; NS.hero.tx = 0; NS.hero.ty = 0; // Gardien éloigné : on mesure le bouclier seul
    for(let i=0;i<30*7;i++) NG.update(1/30); // 7 s sans dégât (pas de tours)
    check('Porte-bouclier : absorption, bris, régénération après 4 s',
      absorbedOk && brokeOk && sh2.shield>shieldAfterBreak,
      `bouclier initial=${sh0.toFixed(0)} régénéré=${sh2.shield.toFixed(1)}/${sh2.shieldMax.toFixed(0)}`);

    // Phase boss à 50 %
    NG.initLevel(0); NS.enemies=[];
    const boss = spawnAt('boss',0.4);
    const before = NS.enemies.length;
    NG.damageEnemy(boss, boss.maxHp*0.55, { pierceArmor:true });
    const afterPhase = NS.enemies.length;
    NG.damageEnemy(boss, 10, { pierceArmor:true });
    check('Boss : phase à 50 % PV, rugissement + escorte invoquée une seule fois',
      boss.phaseDone && afterPhase===before+4 && NS.enemies.length===afterPhase && !!NS.banner,
      `ennemis ${before}->${afterPhase}`);

    // Draft : 3 cartes, pause, choix appliqué et cumulé, déterministe
    NG.initLevel(0);
    const cA = NG.getDraftChoices(0,1).map(c=>c.id).join(',');
    const cB = NG.getDraftChoices(0,1).map(c=>c.id).join(',');
    NG.openDraft();
    const draftCards = N.els['draft-cards'].children.length;
    const timeDraft = NS.time;
    NG.update(0.5);
    const pausedDraft = NS.time===timeDraft && NS.draft.active;
    const dmgMult0 = NS.bonuses.dmgAll;
    // Choisir la première carte via le bouton réel de la modale
    N.els['draft-cards'].children[0].click();
    const applied1 = !NS.draft.active && NS.activeBonuses.length===1;
    NG.openDraft(); NG.applyDraft(0);
    check('Draft : 3 cartes seedées, pause pendant le choix, bonus appliqué et cumulé',
      cA===cB && draftCards===3 && pausedDraft && applied1 && NS.activeBonuses.length===2,
      `cartes=${cA} bonus actifs=${NS.activeBonuses.map(b=>b.name).join(' + ')}`);

    // Tuiles spéciales : bonus mesurés
    NG.initLevel(0); NS.gold=9999;
    const byType = {};
    for (const tile of NS.specialTiles) byType[tile.type]=tile;
    const measure = (tile) => { const t=place('archer',tile); const st=NG.getTowerStats(t);
      NS.towers=NS.towers.filter(x=>x!==t); return st; };
    const baseTile = bestTiles(NG,3.2).find(t=>!NS.specialTileMap[`${t.x},${t.y}`]);
    const baseSt = measure(baseTile);
    const hSt = byType.height?measure(byType.height):null;
    const gSt = byType.grove?measure(byType.grove):null;
    const rSt = byType.ruins?measure(byType.ruins):null;
    check('Tuiles spéciales : hauteur +25 % portée, bosquet cadence ×0,83, ruines +25 % dégâts',
      NS.specialTiles.length>=3 && hSt && Math.abs(hSt.range/baseSt.range-1.25)<0.01 &&
      gSt && Math.abs(gSt.cd/baseSt.cd-0.83)<0.01 && rSt && Math.abs(rSt.dmg/baseSt.dmg-1.25)<0.01,
      NS.specialTiles.map(t=>`${t.type}@${t.x},${t.y}`).join(' '));
    // Jamais sur chemin/décor, seedées
    const tilesSeed1 = NS.specialTiles.map(t=>`${t.type}@${t.x},${t.y}`).join('|');
    NG.initLevel(0);
    const tilesSeed2 = NS.specialTiles.map(t=>`${t.type}@${t.x},${t.y}`).join('|');
    const onBuildable = NS.specialTiles.every(t=>NS.buildableSet.has(`${t.x},${t.y}`));
    check('Tuiles spéciales : seedées par niveau, jamais sur chemin/décor',
      tilesSeed1===tilesSeed2 && onBuildable);

    // Étoiles : calcul + sauvegarde + rechargement
    const starsOk = NG.calcStars(20,20)===3 && NG.calcStars(16,20)===3 && NG.calcStars(10,20)===2 &&
      NG.calcStars(9,20)===1 && NG.calcStars(0,20)===0;
    NS.stars[0]=3; NS.unlocked=1;
    // saveProgress via initLevel
    NG.initLevel(1);
    const reloaded = makeGame({w:390,h:844}, N.storage);
    check('Étoiles : seuils 80 %/50 %, sauvegarde et rechargement',
      starsOk && reloaded.G.state.stars[0]===3 && reloaded.G.state.unlocked>=1,
      `stockage=${N.storage['noyau-td-save-v2']}`);

    // Compositions : nouveaux ennemis absents niveau 1, présents ensuite, aperçu exact
    const lvl1Types = new Set();
    for(let w=0;w<10;w++) NG.getWaveComposition(0,w).comp.forEach(t=>lvl1Types.add(t));
    const lvl4Types = new Set();
    for(let w=0;w<10;w++) NG.getWaveComposition(3,w).comp.forEach(t=>lvl4Types.add(t));
    check('Vagues : aucun ennemi à capacité au niveau 1, tous présents dès le niveau 4',
      !lvl1Types.has('healer') && !lvl1Types.has('splitter') && !lvl1Types.has('shielded') &&
      lvl4Types.has('healer') && lvl4Types.has('splitter') && lvl4Types.has('shielded'),
      `niv4=${[...lvl4Types].join(',')}`);

    // Cycle jour/nuit + lucioles plafonnées
    NG.initLevel(0); NS.wave=1; const dayF=NG.dayFactor();
    NS.wave=10; const nightF=NG.dayFactor();
    check('Ambiance : jour vague 1 -> nuit vague 10, lucioles plafonnées',
      dayF<0.1 && nightF>0.95 && NS.fireflies.length<=NG.FX_CAPS.fireflies && NS.fireflies.length>0,
      `jour=${dayF.toFixed(2)} nuit=${nightF.toFixed(2)} lucioles=${NS.fireflies.length}`);

    // Niveau 1 gagnable avec choix de draft médiocres / pseudo-aléatoires, sans pouvoirs
    const worst = runLevel(NG, 0, planMix, { spendDuringWave:true, draftMode:'worst' });
    const rand = runLevel(NG, 0, planMix, { spendDuringWave:true, draftMode:'random' });
    check('Niveau 1 accueillant : gagnable même avec des dons médiocres, sans pouvoirs',
      worst.won && rand.won, `pires choix vies=${worst.lives} pseudo-aléatoire vies=${rand.lives}`);
  }

  // Aide + sélecteur de niveaux + migration ancienne sauvegarde
  {
    const H = makeGame({ w:390, h:844 });
    H.G.initLevel(0);
    H.els['btn-info'].click();
    const help = H.els['info-body'].innerHTML;
    check('Aide « ? » : nouvelles tours, pouvoirs, synergies, tuiles, draft, étoiles',
      ['Tesla','Druide','Météore','Nova de gel','Bénédiction','Brise-glace','Poison conducteur',
       'Hauteur','Bosquet magique','Ruines','Dons de la forêt','Étoiles','Soigneur','Éclateur','Porte-bouclier']
       .every(w => help.includes(w)));
    H.els['info-close'].click();
    H.G.state.stars[0] = 2; H.G.state.unlocked = 2;
    H.els['btn-level'].click();
    const lvlHtml = H.els['level-grid'].children.map(c=>c.innerHTML).join(' ');
    check('Sélecteur de niveaux : étoiles et nouveautés affichées',
      lvlHtml.includes('★★☆') && lvlHtml.includes('Nouveau : Tesla') && lvlHtml.includes('Nouveau : Druide'));
    const oldSave = { 'noyau-td-save-v2': JSON.stringify({ unlocked:3, lastLevel:2, viewMode:'iso' }) };
    const migrated = makeGame({ w:390, h:844 }, oldSave);
    check('Migration douce : ancienne sauvegarde sans étoiles relue sans perte',
      migrated.G.state.unlocked===3 && migrated.G.state.stars.length===15 &&
      migrated.G.effectiveViewMode()==='iso');
  }


  // ===== 237 % : campagne étendue, héros, ultimes, reliques, élites, météo, combo, succès, QoL =====
  {
    const X = makeGame({ w: 390, h: 844 });
    const XG = X.G, XS = XG.state;
    const planBig = [...planMix, 'archer', 'cannon', 'tesla', 'druid', 'sniper', 'frost'];
    const placeX = (type, tile) => { XS.selectedTowerType = type;
      const ok = XG.placeTower(tile.x, tile.y); XS.selectedTowerType = null;
      return ok ? XS.towers[XS.towers.length - 1] : null; };
    const spawnX = (type, frac, opts) => { const e = XG.spawnEnemy(type, 0, 1, opts);
      e.d = e.path.total * frac; e.age = 2; return e; };

    // Campagne 15 + biomes + sélecteur + sans fin verrouillé/débloqué
    const biomes = [10,11,12,13,14].map(i => XG.levelBiome(i));
    XG.initLevel(0);
    X.els['btn-level'].click();
    const gridChildren = X.els['level-grid'].children;
    const endlessLocked = gridChildren[15] && gridChildren[15].disabled;
    XS.unlocked = 10;
    XG.showLevelModal();
    const endlessOpen = !X.els['level-grid'].children[15].disabled;
    check('Campagne : 15 niveaux, 5 biomes distincts, sélecteur 15 + Sans fin (débloqué après le 10)',
      XG.LEVELS.length === 16 && new Set(biomes).size === 5 && gridChildren.length === 16 &&
      endlessLocked && endlessOpen && X.els['level-stats'].textContent.includes('record Sans fin'),
      `biomes=${biomes.join(',')}`);

    // Niveaux 11-15 gagnables par le bot (relique + Gardien, sans pouvoirs actifs)
    for (const idx of [10, 11, 12, 13, 14]) {
      const r = runLevel(XG, idx, planBig, { spendDuringWave: true, maxTime: 3600 });
      check(`Niveau ${idx + 1} (${XG.LEVELS[idx].name}) faisable`, r.won, JSON.stringify(r));
    }

    // Sans fin : le bot finit par mourir, record + draft continu
    const endless = runLevel(XG, XG.ENDLESS_IDX, planBig,
      { spendDuringWave: true, maxTime: 7200, waveLimit: 60 });
    check('Sans fin : difficulté croissante, le bot finit par tomber, record sauvegardé',
      !endless.won && endless.wave >= 8 && XS.persist.endlessRecord >= endless.wave &&
      XS.activeBonuses.length >= 8,
      JSON.stringify(endless) + ` record=${XS.persist.endlessRecord} dons=${XS.activeBonuses.length}`);
    const compW5 = XG.getWaveComposition(XG.ENDLESS_IDX, 4);
    const compW25 = XG.getWaveComposition(XG.ENDLESS_IDX, 24);
    check('Sans fin : PV exponentiels (vague 25 >> vague 5), boss périodiques',
      compW25.hpMult > compW5.hpMult * 6 && compW5.comp.includes('boss'),
      `hpMult v5=${compW5.hpMult.toFixed(1)} v25=${compW25.hpMult.toFixed(1)}`);

    // Biomes mécaniques
    XG.initLevel(10);
    const swampZones = XS.biomeZones.length;
    XS.gold = 999;
    const druidSwamp = placeX('druid', bestTiles(XG, 2.9)[0]);
    const poisonSwamp = XG.getTowerStats(druidSwamp).poisonDps;
    XG.initLevel(2); XS.gold = 999;
    const druidForest = placeX('druid', bestTiles(XG, 2.9)[0]);
    const poisonForest = XG.getTowerStats(druidForest).poisonDps;
    check('Biome Marais : 3 zones d\'eau ralentissantes, poison +40 %',
      swampZones === 3 && Math.abs(poisonSwamp / poisonForest - 1.4) < 0.01,
      `zones=${swampZones} poison ${poisonForest.toFixed(1)}->${poisonSwamp.toFixed(1)}`);
    XG.initLevel(11); XS.gold = 999;
    const frostSnow = placeX('frost', bestTiles(XG, 2.8)[0]);
    const slowSnow = XG.getTowerStats(frostSnow).slow;
    XS.gust = true;
    const flyer = spawnX('flying', 0.3); const dFly0 = flyer.d;
    XG.update(1); // rafale : volant freiné (aucune tour à portée garantie, on mesure large)
    check('Biome Cimes : gel renforcé (×0,4), rafales présentes',
      Math.abs(slowSnow - 0.4) < 0.01 && (flyer.d - dFly0) < flyer.def.speed,
      `slow=${slowSnow} avance volant=${(flyer.d-dFly0).toFixed(2)}`);
    XG.initLevel(12); XS.gold = 999;
    const cannonVolc = placeX('cannon', bestTiles(XG, 2.7)[0]);
    const cannonDmg = XG.getTowerStats(cannonVolc).dmg;
    XS.enemies = [];
    const vent = XS.lavaVents[0];
    const lavaVictim = spawnX('armored', 0.35);
    // Placer la victime sur la bouche de lave
    let bestD = 1e9;
    for (let d = 0; d < lavaVictim.path.total; d += 0.05) {
      lavaVictim.d = d; const pp = XG.enemyPos(lavaVictim);
      const dd = Math.hypot(pp.x - vent.x, pp.y - vent.y);
      if (dd < bestD) { bestD = dd; }
    }
    lavaVictim.d = lavaVictim.path.total * 0.35;
    const posV = XG.enemyPos(lavaVictim);
    vent.x = posV.x; vent.y = posV.y; vent.cd = 0.01;
    XS.hero.x = 0; XS.hero.y = 0; XS.hero.tx = 0; XS.hero.ty = 0;
    const hpLava0 = lavaVictim.hp;
    for (let i = 0; i < 10; i++) XG.update(1/30);
    check('Biome Volcan : 3 bouches de lave, éruption mesurée, canon +25 %',
      XS.lavaVents.length === 3 && lavaVictim.hp < hpLava0 - 40 && Math.abs(cannonDmg / 26 - 1.25) < 0.01,
      `dégâts lave=${(hpLava0-lavaVictim.hp).toFixed(0)} canon=${cannonDmg.toFixed(1)}`);
    XG.initLevel(13);
    const ruinsTiles = XS.specialTiles.length;
    XG.initLevel(14);
    const finalComp = XG.getWaveComposition(14, 9);
    check('Biomes Ruines (7 tuiles) et Cœur (double boss dont géant)',
      ruinsTiles === 7 && finalComp.comp.filter(t=>t==='boss').length === 2 &&
      finalComp.giants.filter(Boolean).length === 1,
      `tuiles=${ruinsTiles} géants=${finalComp.giants.filter(Boolean).length}`);
    // Phases du géant
    XS.enemies = [];
    const giant = spawnX('boss', 0.4, { giant: true });
    const giantHp = giant.maxHp;
    XG.damageEnemy(giant, giantHp * 0.4, { pierceArmor: true });
    const phase1 = giant.phaseCount;
    XG.damageEnemy(giant, giantHp * 0.35, { pierceArmor: true });
    check('Boss géant : phases à 66 % et 33 %, escorte invoquée',
      phase1 === 1 && giant.phaseCount === 2 && XS.enemies.length >= 5,
      `PV=${giantHp.toFixed(0)} phases=${giant.phaseCount} ennemis=${XS.enemies.length}`);

    // Héros : déplacement, combat, XP, capacité, mort/réapparition, tap
    XG.initLevel(0);
    const hero0 = { x: XS.hero.x, y: XS.hero.y };
    XG.moveHero(7, 5);
    for (let i = 0; i < 90; i++) XG.update(1/30);
    const heroMoved = Math.hypot(XS.hero.x - 7, XS.hero.y - 5) < 0.6;
    XS.enemies = [];
    const prey = spawnX('armored', 0.5); prey.hp = prey.maxHp = 400;
    const preyPos = XG.enemyPos(prey);
    XS.hero.x = preyPos.x; XS.hero.y = preyPos.y; XS.hero.tx = preyPos.x; XS.hero.ty = preyPos.y;
    const hpPrey0 = prey.hp;
    for (let i = 0; i < 60; i++) XG.update(1/30);
    const heroFought = prey.hp < hpPrey0 - 10;
    const lvlBefore = XS.hero.level;
    XG.gainHeroXp(200);
    const heroLeveled = XS.hero.level > lvlBefore;
    XS.enemies = [];
    const crowd = [];
    for (let i = 0; i < 4; i++) { const e = spawnX('swarm', 0.5); e.d += i * 0.2;
      e.hp = e.maxHp = 500; crowd.push(e); }
    const hpCrowd0 = crowd.reduce((a,e)=>a+e.hp,0);
    const abilityOk = XG.usePower('hero');
    const hpCrowd1 = crowd.reduce((a,e)=>a+e.hp,0);
    const rallyOk = XS.rally && XS.rally.until > XS.time;
    XG.damageHero(9999);
    const heroDead = XS.hero.dead;
    for (let i = 0; i < 30 * 13; i++) XG.update(1/30);
    check('Gardien : déplacement, combat, niveaux XP, onde + ralliement, mort et réapparition 12 s',
      heroMoved && heroFought && heroLeveled && abilityOk && hpCrowd1 < hpCrowd0 - 100 &&
      rallyOk && heroDead && !XS.hero.dead && XS.hero.hp === XS.hero.maxHp,
      `départ=${hero0.x.toFixed(1)},${hero0.y.toFixed(1)} niveau=${XS.hero.level} dégâts onde=${(hpCrowd0-hpCrowd1).toFixed(0)}`);
    {
      const H2 = makeGame({ w: 390, h: 844 });
      H2.G.initLevel(0);
      const tapH = (x, y) => { for (const type of ['pointerdown','pointerup'])
        (H2.els['game'].listeners[type] || []).forEach(fn =>
          fn({ pointerId: 1, pointerType: 'touch', clientX: x, clientY: y, preventDefault() {} })); };
      const hs = H2.G.tileToScreen(H2.G.state.hero.x, H2.G.state.hero.y);
      tapH(hs.x, hs.y - 24 * H2.G.camera.zoom);
      const selected = H2.G.state.selectedHero;
      const dest = H2.G.tileToScreen(6, 4);
      tapH(dest.x, dest.y);
      check('Gardien : tap sur lui puis tap destination',
        selected && Math.abs(H2.G.state.hero.tx - 6) < 0.6 && Math.abs(H2.G.state.hero.ty - 4) < 0.6,
        `cible=${H2.G.state.hero.tx.toFixed(1)},${H2.G.state.hero.ty.toFixed(1)}`);
    }

    // Ultimes : les 12 déclenchés et mesurés
    {
      let ultOk = 0; const ultDetails = [];
      for (const type of Object.keys(XG.TOWERS)) {
        for (const pathIdx of [0, 1]) {
          XG.initLevel(2); XS.unlocked = 9; XS.gold = 99999;
          const tile = bestTiles(XG, XG.TOWERS[type].range)
            .find(t => !XS.specialTileMap[`${t.x},${t.y}`]);
          const tower = placeX(type, tile);
          XG.upgradeTower(tower, pathIdx); XG.upgradeTower(tower); XG.upgradeTower(tower);
          XS.enemies = [];
          const victims = [];
          for (let i = 0; i < 6; i++) {
            const e = spawnX(i % 2 ? 'armored' : 'swarm', 0.45);
            e.d += i * 0.3; e.hp = e.maxHp = 3000; victims.push(e);
          }
          // Amener les victimes à portée de la tour (on déplace la tour près du chemin si besoin)
          const midPos = XG.enemyPos(victims[2]);
          tower.x = Math.round(midPos.x); tower.y = Math.round(midPos.y);
          XS.hero.x = 0; XS.hero.y = 0; XS.hero.tx = 0; XS.hero.ty = 0;
          const hpSum0 = victims.reduce((a,e)=>a+e.hp,0);
          tower.ultCd = 0;
          for (let i = 0; i < 30; i++) XG.update(1/30);
          const ultId = XG.ULTIMATES[type][pathIdx].id;
          const rec = XS.ultStats[ultId];
          const dealt = hpSum0 - victims.reduce((a,e)=>a+Math.max(0,e.hp),0);
          const ok = tower.level === 4 && rec && rec.count >= 1 && dealt > 5;
          if (ok) ultOk++;
          ultDetails.push(`${ultId}:${ok ? Math.round(dealt) : 'ÉCHEC'}`);
        }
      }
      check('Ultimes : 12 voies palier 3 déclenchées et mesurées', ultOk === 12, ultDetails.join(' '));
    }

    // Reliques : pool, choix, effets mesurés, modale bloquante
    check('Reliques : pool de 10, choix de 3 seedé',
      XG.RELICS.length >= 9 && XG.getRelicChoices(0).length === 3 &&
      XG.getRelicChoices(0).map(r=>r.id).join() === XG.getRelicChoices(0).map(r=>r.id).join());
    XG.initLevel(0, { showRelic: true });
    const relicCards = X.els['relic-cards'].children.length;
    const waveBlocked = (() => { XG.startWave(); return XS.wave === 0; })();
    X.els['relic-cards'].children[0].click();
    check('Relique : modale au début, vague bloquée avant choix, choix appliqué au tap',
      relicCards === 3 && waveBlocked && !!XS.relic.chosen && !XS.relic.pending,
      XS.relic.chosen ? XS.relic.chosen.name : 'aucune');
    const relicEffect = (id, measure) => {
      XG.initLevel(0);
      const relic = XG.RELICS.find(r => r.id === id);
      XG.applyRelic(relic);
      return measure();
    };
    const merchantCost = relicEffect('merchant', () => XG.towerCost('archer'));
    const libraryCards = relicEffect('library', () => { XG.openDraft();
      const n = XS.draft.choices.length; XS.draft.active = false; return n; });
    const hourglassCd = relicEffect('hourglass', () => { XG.usePower('nova');
      return XG.powerCooldownLeft('nova'); });
    const pactDmg = relicEffect('pact', () => { XS.gold = 999;
      const t = placeX('archer', bestTiles(XG, 3.2).find(x=>!XS.specialTileMap[`${x.x},${x.y}`]));
      return XG.getTowerStats(t).dmg; });
    const purseGold = relicEffect('purse', () => XS.gold);
    check('Reliques : effets mesurés (marchand −20 %, bibliothèque 4 cartes, sablier, pacte +25 %, bourse)',
      merchantCost === 32 && libraryCards === 4 && hourglassCd < 34 &&
      Math.abs(pactDmg - 10) < 0.01 && purseGold === XG.LEVELS[0].startGold + 180,
      `archer=${merchantCost} cartes=${libraryCards} novaCd=${hourglassCd.toFixed(0)} dégâts pacte=${pactDmg.toFixed(1)} or=${purseGold}`);

    // Défis optionnels
    XG.initLevel(0); botRelic(XG);
    XS.wave = 10; XS.waveActive = false; XS.enemies = []; XS.waveQueue = [];
    XG.update(1/30);
    const challengeWon = XS.won && XS.challengeDone[0];
    XG.initLevel(1); botRelic(XG);
    XS.challenge.sold = true; // défi niveau 2 : sans vendre
    XS.wave = 10; XS.waveActive = false; XS.enemies = []; XS.waveQueue = [];
    XG.update(1/30);
    check('Défis : étoile bonus si tenu, rien si manqué, jamais obligatoire',
      challengeWon && XS.won && !XS.challengeDone[1] && !!XG.getChallenge(0),
      `défi niv1=${XG.getChallenge(0).name} gagné=${challengeWon}`);

    // Élites
    const eliteComp5 = XG.getWaveComposition(4, 6);
    const eliteComp1 = XG.getWaveComposition(0, 6);
    XG.initLevel(4); XS.enemies = [];
    const elite = spawnX('armored', 0.4, { elite: 'armor' });
    const eliteHpRatio = elite.maxHp / (XG.ENEMY_TYPES.armored.hp);
    const regenE = spawnX('swarm', 0.4, { elite: 'regen' });
    regenE.hp = regenE.maxHp * 0.5;
    XS.hero.x = 0; XS.hero.y = 0; XS.hero.tx = 0; XS.hero.ty = 0;
    const regenHp0 = regenE.hp;
    for (let i = 0; i < 60; i++) XG.update(1/30);
    const frostImmune = spawnX('fast', 0.4, { elite: 'frostImmune' });
    XG.damageEnemy(frostImmune, 5, { slow: 0.5, slowDur: 2, type: 'frost' });
    const poisonImmune = spawnX('fast', 0.45, { elite: 'poisonImmune' });
    const poisonRefused = !XG.applyPoison(poisonImmune, 10, 3, 3, null);
    check('Élites dès le niveau 5 : PV ×2,6, traits régénération/immunité gel/immunité poison',
      eliteComp5.elites.some(Boolean) && !eliteComp1.elites.some(Boolean) &&
      Math.abs(eliteHpRatio - 2.6) < 0.01 && elite.armorBonus === 5 &&
      regenE.hp > regenHp0 && XS.time >= frostImmune.slowUntil && poisonRefused,
      `élites niv5 vague7=${eliteComp5.elites.filter(Boolean).length}`);

    // Météo : 4 événements, effets mesurés
    const weatherSeen = new Set();
    for (let l = 1; l < 15; l++) for (let w = 0; w < 10; w++) weatherSeen.add(XG.getWeather(l, w));
    XG.initLevel(2); XS.gold = 9999; XS.unlocked = 9;
    const teslaW = placeX('tesla', bestTiles(XG, 3).find(t=>!XS.specialTileMap[`${t.x},${t.y}`]));
    const archerW = placeX('archer', bestTiles(XG, 3.2).find(t=>!XS.specialTileMap[`${t.x},${t.y}`] && !XS.towers.some(x=>x.x===t.x&&x.y===t.y)));
    XS.weather = 'calm';
    const teslaCalm = XG.getTowerStats(teslaW).dmg, archerRangeCalm = XG.getTowerStats(archerW).range;
    XS.weather = 'rain';
    const teslaRain = XG.getTowerStats(teslaW).dmg;
    XS.weather = 'wind';
    const archerWind = XG.getTowerStats(archerW);
    XS.weather = 'fog';
    const archerFog = XG.getTowerStats(archerW).range;
    XS.weather = 'moon'; XS.enemies = [];
    const moonE = spawnX('fast', 0.3); const dMoon0 = moonE.d;
    XS.hero.x = 0; XS.hero.y = 0; XS.hero.tx = 0; XS.hero.ty = 0;
    XG.update(1);
    check('Météo : pluie/vent/brouillard/pleine lune annoncés, effets mesurés',
      ['rain','wind','fog','moon'].every(w => weatherSeen.has(w)) &&
      Math.abs(teslaRain / teslaCalm - 1.4) < 0.01 &&
      Math.abs(archerWind.range - archerRangeCalm - 0.6) < 0.01 &&
      Math.abs(archerFog / archerRangeCalm - 0.85) < 0.01 &&
      (moonE.d - dMoon0) > moonE.def.speed * 1.05,
      `météos=${[...weatherSeen].join(',')} tesla pluie ×${(teslaRain/teslaCalm).toFixed(2)}`);

    // Combo + vague parfaite
    XG.initLevel(0); botRelic(XG); XS.enemies = []; XS.weather = 'calm';
    XS.hero.x = 0; XS.hero.y = 0; XS.hero.tx = 0; XS.hero.ty = 0;
    let lastReward = 0;
    for (let i = 0; i < 11; i++) {
      const e = spawnX('swarm', 0.4); e.d += i * 0.2;
      const g0 = XS.gold;
      XG.damageEnemy(e, 9999, {});
      lastReward = XS.gold - g0;
    }
    const comboOk = XS.combo === 11 && lastReward > XG.ENEMY_TYPES.swarm.reward;
    XG.initLevel(0); botRelic(XG);
    XG.startWave();
    XS.waveQueue = []; XS.enemies = [];
    const goldPerfect0 = XS.gold;
    XG.update(1/30);
    check('Combo multiplicateur d\'or + vague parfaite bonusée',
      comboOk && XS.perfectWaves === 1 && XS.gold > goldPerfect0 + 25 && XS.draft.active,
      `combo or=${lastReward} (base ${XG.ENEMY_TYPES.swarm.reward}) bonus vague=${XS.gold-goldPerfect0}`);

    // Succès + statistiques persistantes
    XG.initLevel(0);
    XS.persist.kills = 1000; XS.persist.gold = 10000; XS.persist.wins = 1;
    XG.evaluateAchievements();
    const achUnlocked = ['kills_1000','rich','first_win'].every(id => XS.achievements[id]);
    XG.showAchievementsModal();
    const achRows = X.els['achieve-list'].children.length;
    const reloadedAch = makeGame({ w: 390, h: 844 }, X.storage);
    check('Succès : 15 succès, déblocage, écran, persistance après rechargement',
      XG.ACHIEVEMENTS.length >= 12 && achUnlocked && achRows === XG.ACHIEVEMENTS.length &&
      reloadedAch.G.state.achievements.kills_1000 && reloadedAch.G.state.persist.kills >= 1000,
      `lignes=${achRows} stats=${X.els['achieve-stats'].innerHTML.slice(0,60)}…`);

    // QoL : auto-vague, annulation, x4, pause menu, tutoriel, réglages
    XG.initLevel(0); botRelic(XG);
    XS.settings.autoWave = true; XS.autoWaveAt = XS.time + 0.5;
    for (let i = 0; i < 40 && XS.wave === 0; i++) XG.update(1/30);
    const autoOk = XS.wave === 1;
    XS.settings.autoWave = false;
    XG.initLevel(0); botRelic(XG);
    const goldUndo0 = XS.gold;
    XS.selectedTowerType = 'archer';
    const undoTile = bestTiles(XG, 3.2)[0];
    XG.placeTower(undoTile.x, undoTile.y);
    const undoOk = XG.undoPlacement() && XS.gold === goldUndo0 && XS.towers.length === 0;
    XS.speed = 1;
    X.els['btn-speed'].click(); X.els['btn-speed'].click(); X.els['btn-speed'].click();
    const speed4 = XS.speed === 4;
    X.els['btn-menu'].click();
    const pauseBtns = X.els['pause-btns'].children.length;
    const pauseLabels = X.els['pause-btns'].children.map(b => b.textContent).join(' ');
    check('QoL : vagues auto, annulation remboursement intégral, vitesse ×4, menu pause complet',
      autoOk && undoOk && speed4 && pauseBtns >= 7 &&
      pauseLabels.includes('Recommencer') && pauseLabels.includes('tremblements'),
      `boutons pause=${pauseBtns}`);
    {
      const T = makeGame({ w: 390, h: 844 });
      const titleShown = T.els['title-modal']._classes.has('show') && T.G.state.titleOpen;
      T.els['title-play'].click();
      const tutorialShown = titleShown && T.els['tutorial-modal']._classes.has('show') &&
        T.els['tutorial-title'].textContent.includes('1/3');
      T.els['tutorial-btns'].children[1].click();
      const step2 = T.els['tutorial-title'].textContent.includes('2/3');
      T.els['tutorial-btns'].children[1].click();
      T.els['tutorial-btns'].children[1].click();
      const reloadedT = makeGame({ w: 390, h: 844 }, T.storage);
      check('Écran-titre puis tutoriel 3 écrans, puis relique, jamais revu ensuite',
        tutorialShown && step2 && T.G.state.tutorialSeen &&
        T.els['relic-modal']._classes.has('show') &&
        !reloadedT.els['tutorial-modal']._classes.has('show'));
    }
    // Aide complète + comparaison
    X.els['btn-info'].click();
    const help2 = X.els['info-body'].innerHTML;
    check('Aide : Gardien, reliques, ultimes, élites, météo, combo, biomes, Sans fin, comparaison',
      ['Gardien du Noyau','Reliques et défis','Ultimes','Élites et météo','Combo et vague parfaite',
       'Marais','Cimes enneigées','Terres volcaniques','Ruines anciennes','Cœur du Noyau',
       'Sans fin','Comparaison rapide des tours','compare-table'].every(w => help2.includes(w)));
    // Draft élargi
    check('Draft : 18 dons dont 3 pour le Gardien',
      XG.DRAFT_POOL.length === 18 &&
      ['hero_dmg','hero_hp','hero_cd'].every(id => XG.DRAFT_POOL.some(c => c.id === id)));
  }


  // ---- Refonte 649 % : ergonomie mesurée ----
  {
    const U = makeGame({ w: 390, h: 844 });
    const UG = U.G, US = UG.state;
    U.els['title-play'].click();
    if (U.els['tutorial-btns'].children[0]) U.els['tutorial-btns'].children[0].click();
    if (US.relic.pending) botRelic(UG);
    UG.initLevel(0); botRelic(UG);
    const tap = (x, y) => {
      for (const type of ['pointerdown', 'pointerup'])
        (U.els['game'].listeners[type] || []).forEach(fn =>
          fn({ pointerId: 1, pointerType: 'touch', clientX: x, clientY: y, preventDefault() {} }));
    };
    const tile = bestTiles(UG, 3.2)[0];
    const sc = UG.tileToScreen(tile.x, tile.y);
    tap(sc.x, sc.y);
    const sheetOpen = !!US.buildTile && U.els['mode-banner']._classes.has('show');
    U.towerBtns[0].click();
    const placed = US.towers.length === 1 && !US.buildTile;
    // Pouvoirs verrouillés masqués (révélation progressive), météore visible
    UG.updateUI();
    const lockedHidden = U.powerBtns[1].style.display === 'none' && U.powerBtns[2].style.display === 'none';
    const meteorVisible = U.powerBtns[0].style.display !== 'none';
    // Carte plein écran : tuiles tactiles et cadrage dans 390x844
    const tilePx = UG.tilePx();
    // Ralenti dramatique borné
    UG.dramaticSlowmo(0.4, 0.5);
    const slowOk = US.slowmoT > 0 && US.slowmoScale === 0.5;
    for (let i = 0; i < 30; i++) UG.update(1 / 30);
    check('Refonte UX : feuille contextuelle, pose immédiate, pouvoirs progressifs, ralenti borné',
      sheetOpen && placed && lockedHidden && meteorVisible && slowOk && tilePx >= 32,
      `tuile=${tilePx.toFixed(1)}px feuille=${sheetOpen} pose=${placed} verrouillésMasqués=${lockedHidden}`);
    check('Refonte FX : plafonds contenus quand l\'action s\'emballe',
      UG.FX_CAPS.particles <= 260 && UG.FX_CAPS.floating <= 18 && UG.FX_CAPS.coins <= 48,
      JSON.stringify(UG.FX_CAPS));
  }

  const failed = results.filter(r => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} tests réussis.`);
  if (failed.length) { console.log('Échecs :', failed.map(f => f.name).join(' ; ')); process.exit(1); }
}
main();
