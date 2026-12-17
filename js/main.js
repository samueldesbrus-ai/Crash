/* NOYAU — démarrage, écran-titre, boucle, poignée de test. */
/* ---------- Écran-titre ---------- */
function showTitle() {
  state.titleOpen = true;
  const prog = document.getElementById('title-progress');
  if (prog) {
    const stars = state.stars.reduce((a, b) => a + b, 0);
    prog.textContent = state.unlocked > 0 || stars > 0
      ? `Niveau ${Math.min(state.levelIdx + 1, 15)} · ★ ${stars}/45 · record Sans fin : vague ${state.persist ? state.persist.endlessRecord : 0}`
      : 'Incarne le Gardien · 15 arènes · 6 tours de soutien';
  }
  const play = document.getElementById('title-play');
  if (play) play.textContent = state.unlocked > 0 ? `Continuer — niveau ${Math.min(state.levelIdx + 1, 15)}` : 'Incarner le Gardien';
  openModal('title-modal');
}
function closeTitle() {
  state.titleOpen = false;
  const m = document.getElementById('title-modal');
  if (m && m.classList) m.classList.remove('show');
  state.paused = false;
  if (!state.tutorialSeen) showTutorial(0);
  else if (state.relic.pending) showRelicModal();
  updateUI();
}
onBtn('title-play', () => { Sound.init(); closeTitle(); });
onBtn('title-levels', () => { Sound.init(); closeTitle(); showLevelModal(); });
onBtn('title-achieve', () => { Sound.init(); closeTitle(); showAchievementsModal(); });
onBtn('title-help', () => { Sound.init(); closeTitle(); showInfoModal(); });

/* ---------- Démarrage ---------- */
const save = loadSave();
state.unlocked = save.unlocked;
state.stars = save.stars || state.stars;
state.challengeDone = save.challengeDone || state.challengeDone;
state.achievements = save.achievements || {};
state.persist = save.persist || freshPersist();
state.settings = save.settings || freshSettings();
state.tutorialSeen = !!save.tutorialSeen;
state.endlessRecord = state.persist.endlessRecord || 0;
state.viewMode = save.viewMode;
applySettings();
setupCanvas();
{
  const startIdx = save.lastLevel === ENDLESS_IDX && state.unlocked >= 10
    ? ENDLESS_IDX : Math.min(save.lastLevel, state.unlocked);
  initLevel(startIdx, { showRelic: state.tutorialSeen });
  document.getElementById('title-art').src = TITLE_ART;
showTitle();
}
updateUI();

let resizeTimer = null;
let lastStagePortrait = view.h > view.w;
function onStageResize() {
  setupCanvas();
  const nowPortrait = view.h > view.w;
  // Rotation de l'appareil : on recadre toujours (le joueur ne perd
  // pas la carte), mais un choix de vue manuel n'est jamais écrasé.
  if (nowPortrait !== lastStagePortrait) { lastStagePortrait = nowPortrait; snapCameraToHero(); }
  state.uiDirty = true;
}
new ResizeObserver(() => {
  onStageResize();
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(onStageResize, 120);
}).observe(document.getElementById('stage'));

let lastT = performance.now();
let uiTimer = 0;
function loop(now) {
  const dt = Math.min(0.05, (now - lastT) / 1000);
  lastT = now;
  update(dt);
  render();
  uiTimer += dt;
  if (state.uiDirty || uiTimer > 0.15) { updateUI(); uiTimer = 0; }
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

/* Poignée de test (harness Node) : état et fonctions du jeu. */
window.__NOYAU__ = { state, camera, view, TOWERS, ENEMY_TYPES, LEVELS, POWERS, SPECIAL_TILES, LEVEL_NEWS,
  ULTIMATES, BIOMES, WEATHERS, RELICS, CHALLENGES, ACHIEVEMENTS, ELITE_TRAITS, ENDLESS_IDX,
  getWeather, getRelicChoices, applyRelic, showRelicModal, getChallenge,
  moveHero, useHeroAbility, gainHeroXp, damageHero, triggerUltimate,
  evaluateAchievements, unlockAchievement, undoPlacement, towerCost, upgradeCost,
  levelBiome, isEndless, showLevelModal, showAchievementsModal, showPauseModal, showTutorial,
  freshRelicMods, Sound,
  usePower, powerCooldownLeft, isTowerUnlocked, isPowerUnlocked, applyPoison, fireTesla,
  getDraftChoices, applyDraft, openDraft, calcStars, dayFactor, DRAFT_POOL, enemyPos,
  initLevel, startWave, placeTower, upgradeTower, sellTower, sellValue,
  getWaveComposition, getTowerStats, canPlace, update, render, updateUI,
  tileToScreen, screenToTile, fitMapToScreen, setupCanvas, damageEnemy,
  showTitle, closeTitle, dramaticSlowmo, syncBodyClasses,
  heroAttack, heroDash, heroUlt, setHeroMove, damageCore, setupArena,
  assignRole, enemyTarget, bossPattern, SPRITES, spriteReady, loadSpriteAssets,
  actionZoom, snapCameraToHero, clampCameraPan, arenaCameraBounds, CAMERA_MARGIN_TILES,
  HERO_DRAFTS, COSMETICS, currentCosmetic, cycleCosmetic,
  dailyChallenge, counterHintFor, checkNearMiss,
  isPortrait: () => PORTRAIT, tilePx: () => (PORTRAIT ? PORTRAIT_TILE : TILE_W) * camera.zoom,
  toggleViewMode, setViewMode, effectiveViewMode, onStageResize, spawnExplosion, spawnCoins, spawnEnemy,
  FX_CAPS, backdropInfo: () => state.backdropInfo };
