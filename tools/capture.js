/* Captures rastérisées : scènes jouées par le bot du harness,
   opérations canvas enregistrées -> tools/rasterize.py -> PNG.
   L'overlay DOM est schématique (vraies tailles CSS, positions
   approximatives) : la capture prouve le canvas, pas le navigateur. */
const fs = require('fs');
const path = require('path');
const harness = fs.readFileSync(path.join(__dirname, '..', 'tests', 'harness.js'), 'utf8');
const head = harness.slice(0, harness.indexOf('/* ---- Tests ---- */'));
global.require = require; global.__dirname = path.join(__dirname, '..', 'tests');
require('vm').runInThisContext(head, { filename: 'harness-head.js' });

function playWaves(G, waves, maxSec = 240) {
  const S = G.state;
  for (let w = 0; w < waves; w++) {
    botRelic(G);
    botSpend(G, ['archer','cannon','archer','frost','tesla','sniper','druid','archer','cannon','frost','tesla','sniper'], 12);
    if (S.draft.active) botDraft(G);
    G.startWave();
    let t = 0;
    while (S.waveActive && t < maxSec) { botCombat(G, {}); G.update(1/30); t += 1/30; }
    if (S.draft.active) botDraft(G);
    if (S.gameOver || S.won) break;
  }
}
function scene(name, view, setup) {
  const { G, ops } = makeGame(view);
  const meta = setup(G);
  ops.length = 0;
  G.render();
  const out = { name, view, ops, meta };
  fs.mkdirSync(path.join(__dirname, '..', 'captures'), { recursive: true });
  fs.writeFileSync(path.join(__dirname, '..', 'captures', name + '.json'), JSON.stringify(out));
  console.log(name, 'ops', ops.length, JSON.stringify(meta));
}

scene('01-portrait-assaut', { w: 390, h: 640 }, G => {
  G.initLevel(5); botRelic(G);
  playWaves(G, 3);
  botSpend(G, ['archer','cannon','tesla','sniper'], 12);
  G.startWave();
  for (let i = 0; i < 30 * 14; i++) { botCombat(G, {}); G.update(1/30); }
  G.heroAttack();
  return { phase: G.state.phase, enemies: G.state.enemies.length, towers: G.state.towers.length,
           heroHp: Math.round(G.state.hero.hp), wave: G.state.wave };
});
scene('02-paysage-assaut', { w: 844, h: 300 }, G => {
  G.initLevel(7); botRelic(G);
  playWaves(G, 4);
  botSpend(G, ['archer','cannon','tesla','sniper'], 12);
  G.startWave();
  for (let i = 0; i < 30 * 12; i++) { botCombat(G, {}); G.update(1/30); }
  G.heroAttack();
  return { phase: G.state.phase, enemies: G.state.enemies.length, towers: G.state.towers.length,
           heroHp: Math.round(G.state.hero.hp), wave: G.state.wave };
});
scene('03-portrait-construction', { w: 390, h: 640 }, G => {
  G.initLevel(0); botRelic(G);
  botSpend(G, ['archer','cannon','frost','tesla'], 6);
  for (let i = 0; i < 60; i++) G.update(1/30);
  return { phase: G.state.phase, towers: G.state.towers.length, gold: G.state.gold };
});
/* Scènes caméra bornée : Gardien collé à un bord (le vide brun
   d'avant), Gardien au centre, bord en paysage. Ennemis replacés
   autour du Gardien, 1 s d'update pour laisser la caméra se poser. */
function stageAssaultAt(G, hx, hy) {
  const S = G.state;
  G.initLevel(5); botRelic(G);
  playWaves(G, 2);
  botSpend(G, ['archer','cannon','tesla','sniper'], 12);
  G.startWave();
  for (let i = 0; i < 30 * 6; i++) { botCombat(G, {}); G.update(1/30); }
  S.hero.x = hx; S.hero.y = hy; S.hero.vx = 0; S.hero.vy = 0;
  S.hero.hp = S.hero.maxHp;
  S.enemies.slice(0, 5).forEach((e, i) => {
    e.x = hx + 1.6 + i * 0.8; e.y = hy + 2.2 - i * 0.55; e.age = 2; e.dead = false;
  });
  G.setHeroMove(0, 0);
  for (let i = 0; i < 30; i++) G.update(1/30);
  G.heroAttack();
  const hs = G.tileToScreen(S.hero.x, S.hero.y);
  const tl = G.screenToTile(0, 0), br = G.screenToTile(G.view.w, G.view.h);
  return { phase: S.phase, enemies: S.enemies.length, towers: S.towers.length,
           hero: [+S.hero.x.toFixed(2), +S.hero.y.toFixed(2)],
           heroScreen: [Math.round(hs.x), Math.round(hs.y)],
           visibleTiles: { x: [+tl.x.toFixed(2), +br.x.toFixed(2)],
                           y: [+tl.y.toFixed(2), +br.y.toFixed(2)] },
           arena: [G.LEVELS[S.levelIdx].cols, G.LEVELS[S.levelIdx].rows],
           zoom: +G.camera.zoom.toFixed(3), viewMode: G.effectiveViewMode() };
}
scene('05-portrait-bord-assaut', { w: 390, h: 640 }, G =>
  stageAssaultAt(G, 8, 0.6));
// Centre arène niv. 5 (Noyau en 11,9) : Gardien juste à côté.
scene('06-portrait-centre-assaut', { w: 390, h: 640 }, G =>
  stageAssaultAt(G, 13.5, 10.5));
scene('07-paysage-bord-assaut', { w: 844, h: 300 }, G =>
  stageAssaultAt(G, 0.6, 9));

scene('04-portrait-boss-duel', { w: 390, h: 640 }, G => {
  G.initLevel(4); botRelic(G);
  playWaves(G, 6);
  botSpend(G, ['archer','cannon','tesla','sniper','druid'], 12);
  const S = G.state;
  S.enemies = [];
  const boss = G.spawnEnemy('boss', 0, 1);
  boss.x = S.hero.x + 4.2; boss.y = S.hero.y - 1; boss.age = 2; boss.patternCd = 0;
  for (let i = 0; i < 5; i++) {
    const e = G.spawnEnemy(i % 2 ? 'fast' : 'swarm', i % S.gates.length, 1);
    e.x = S.hero.x + 2.5 + i * 0.7; e.y = S.hero.y + 1.8 - i * 0.5; e.age = 2;
  }
  S.phase = 'assault'; S.waveActive = true;
  for (let i = 0; i < 30 * 1.2; i++) { botCombat(G, {}); G.update(1/30); }
  return { phase: S.phase, bossHp: Math.round(boss.hp), pattern: S.lastBossPattern && S.lastBossPattern.kind,
           telegraphs: S.telegraphs.length };
});

/* Scènes viewports réduits (chrome Safari/app) — non-régression overlays */
scene('08-assaut-393x700-toast', { w: 393, h: 700 }, G => {
  G.initLevel(0); botRelic(G);
  botSpend(G, ['archer','cannon'], 6);
  G.startWave();
  for (let i = 0; i < 30 * 3; i++) { botCombat(G, {}); G.update(1/30); }
  G.state.buildMode = true; G.updateUI();
  return { phase: G.state.phase, enemies: G.state.enemies.length, wave: G.state.wave,
           buildMode: G.state.buildMode };
});
scene('09-construction-390x660', { w: 390, h: 660 }, G => {
  G.initLevel(0); botRelic(G);
  botSpend(G, ['archer','cannon','frost'], 6);
  for (let i = 0; i < 60; i++) G.update(1/30);
  return { phase: G.state.phase, towers: G.state.towers.length };
});
scene('10-draft-390x660', { w: 390, h: 660 }, G => {
  G.initLevel(0); botRelic(G);
  botSpend(G, ['archer','cannon','archer'], 8);
  G.startWave();
  let t = 0;
  while (G.state.waveActive && t < 180) { botCombat(G, {}); G.update(1/30); t += 1/30; }
  return { phase: G.state.phase, draft: G.state.draft.active,
           choices: G.state.draft.choices.map(c => c.name) };
});
scene('11-assaut-430x740', { w: 430, h: 740 }, G => {
  G.initLevel(2); botRelic(G);
  playWaves(G, 2);
  botSpend(G, ['archer','cannon','tesla'], 10);
  G.startWave();
  for (let i = 0; i < 30 * 3; i++) { botCombat(G, {}); G.update(1/30); }
  return { phase: G.state.phase, enemies: G.state.enemies.length, wave: G.state.wave };
});
