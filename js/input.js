/* NOYAU — entrées tactiles et clavier : un geste = une intention. */
/* ---------- Entrées (tactile + souris) ---------- */
function getCanvasPos(ev) {
  const rect = canvas.getBoundingClientRect();
  return { x: ev.clientX - rect.left, y: ev.clientY - rect.top };
}
function tileAtPointer(ev) {
  const p = getCanvasPos(ev);
  const tile = screenToTile(p.x, p.y);
  const gx = Math.round(tile.x), gy = Math.round(tile.y);
  const level = LEVELS[state.levelIdx];
  if (gx >= 0 && gy >= 0 && gx < level.cols && gy < level.rows) return { gx, gy };
  return null;
}
let pointer = { down: false, startX: 0, startY: 0, lastX: 0, lastY: 0, moved: false, pointerId: null };
let heroDrag = false;
function heroAtPointer(ev) {
  if (!state.hero || state.hero.dead || state.selectedTowerType) return false;
  const p = getCanvasPos(ev);
  const screen = tileToScreen(state.hero.x, state.hero.y);
  return Math.hypot(p.x - screen.x, p.y - (screen.y - 24 * camera.zoom)) < Math.max(30, 38 * camera.zoom);
}
const pointers = new Map();
let lastPinchDist = 0;

canvas.addEventListener('pointerdown', (ev) => {
  Sound.init();
  try { canvas.setPointerCapture(ev.pointerId); } catch (e) {}
  pointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
  if (pointers.size === 1) {
    pointer = { down: true, startX: ev.clientX, startY: ev.clientY,
                lastX: ev.clientX, lastY: ev.clientY, moved: false, pointerId: ev.pointerId };
    state.hoverTile = tileAtPointer(ev);
    if (heroAtPointer(ev)) { heroDrag = true; state.selectedHero = true; state.selectedExisting = null; }
  } else if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    lastPinchDist = Math.hypot(b.x - a.x, b.y - a.y);
    pointer.moved = true;
  }
});
canvas.addEventListener('pointermove', (ev) => {
  // Survol souris sans bouton enfoncé : aperçu de pose.
  if (ev.pointerType === 'mouse' && !pointers.has(ev.pointerId)) {
    state.hoverTile = tileAtPointer(ev);
    return;
  }
  if (!pointers.has(ev.pointerId)) return;
  pointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
  state.hoverTile = tileAtPointer(ev);
  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    const dist = Math.hypot(b.x - a.x, b.y - a.y);
    if (lastPinchDist > 0) {
      const mid = getCanvasPos({ clientX: (a.x + b.x) / 2, clientY: (a.y + b.y) / 2 });
      zoomAt(mid.x, mid.y, dist / lastPinchDist);
    }
    lastPinchDist = dist;
    pointer.moved = true;
  } else if (pointers.size === 1 && pointer.down && heroDrag) {
    const tile = screenToTile(...Object.values(getCanvasPos(ev)));
    moveHero(tile.x, tile.y);
    if (Math.hypot(ev.clientX - pointer.startX, ev.clientY - pointer.startY) > 10) pointer.moved = true;
  } else if (pointers.size === 1 && pointer.down) {
    const dx = ev.clientX - pointer.lastX, dy = ev.clientY - pointer.lastY;
    if (Math.hypot(ev.clientX - pointer.startX, ev.clientY - pointer.startY) > 14) {
      pointer.moved = true;
      camera.targetPanX += dx; camera.targetPanY += dy;
      camera.panX = camera.targetPanX; camera.panY = camera.targetPanY;
      camera.userMoved = true;
      pointer.lastX = ev.clientX; pointer.lastY = ev.clientY;
    }
  }
});
function endPointer(ev, cancelled) {
  pointers.delete(ev.pointerId);
  if (pointers.size === 0) {
    if (!cancelled && pointer.down && !pointer.moved && ev.pointerId === pointer.pointerId) handleTap(ev);
    if (heroDrag && pointer.moved) { tapFeedback('Le Gardien se déplace'); updateUI(); }
    heroDrag = false;
    pointer.down = false; pointer.pointerId = null; lastPinchDist = 0;
  }
}
canvas.addEventListener('pointerup', (ev) => endPointer(ev, false));
canvas.addEventListener('pointercancel', (ev) => endPointer(ev, true));
canvas.addEventListener('pointerleave', () => { if (!pointer.down) state.hoverTile = null; });
canvas.addEventListener('wheel', (ev) => {
  ev.preventDefault(); Sound.init();
  const p = getCanvasPos(ev);
  zoomAt(p.x, p.y, ev.deltaY < 0 ? 1.13 : 1 / 1.13);
  showZoomIndicator();
}, { passive: false });

function zoomAt(px, py, factor) {
  const before = screenToTile(px, py);
  camera.targetZoom = Math.max(0.15, Math.min(2.6, camera.targetZoom * factor));
  camera.zoom = camera.targetZoom;
  const after = tileToScreen(before.x, before.y);
  camera.targetPanX += px - after.x;
  camera.targetPanY += py - after.y;
  camera.panX = camera.targetPanX; camera.panY = camera.targetPanY;
  camera.userMoved = true;
}

function tapFeedback(text) {
  state.tapFeedback = { text, until: state.realTime + 2.4 };
}
function handleTap(ev) {
  if (state.gameOver) return;
  const p = getCanvasPos(ev);
  const tile = tileAtPointer(ev);
  state.focusTile = tile;
  if (state.targetingPower === 'meteor') {
    if (tile) usePower('meteor', tile.gx, tile.gy);
    else { state.targetingPower = null; tapFeedback('Météore annulé'); }
    updateUI();
    return;
  }
  // Pose en priorité quand un type est sélectionné : avant, la zone
  // de touche des tours existantes volait les taps sur les cases
  // voisines et la pose semblait ne pas répondre.
  if (state.selectedTowerType && tile) {
    if (placeTower(tile.gx, tile.gy)) { state.tapFeedback = null; }
    else tapFeedback(state.gold < TOWERS[state.selectedTowerType].cost
      ? 'Pas assez d\'or pour cette tour'
      : 'Case impossible : chemin, décor ou occupée');
    updateUI();
    return;
  }
  // Gardien : tap sur lui = sélection, tap ailleurs = destination.
  if (heroAtPointer(ev)) {
    state.selectedHero = true; state.selectedExisting = null; state.buildTile = null;
    tapFeedback('Gardien sélectionné : touche sa destination');
    updateUI();
    return;
  }
  if (state.selectedHero && tile) {
    moveHero(tile.gx, tile.gy);
    tapFeedback('Le Gardien se déplace');
    updateUI();
    return;
  }
  // Sélection d'une tour existante (zone généreuse, décalée vers le haut du sprite).
  for (const t of state.towers) {
    const screen = tileToScreen(t.x, t.y);
    if (Math.hypot(p.x - screen.x, p.y - (screen.y - 18 * camera.zoom)) < Math.max(26, 34 * camera.zoom)) {
      state.selectedExisting = t; state.selectedHero = false; state.buildTile = null;
      updateUI();
      return;
    }
  }
  state.selectedExisting = null; state.selectedHero = false;
  if (tile && canPlace(tile.gx, tile.gy)) {
    // Geste principal de la refonte : toucher une case libre ouvre
    // la feuille de construction pour CETTE case.
    state.buildTile = { gx: tile.gx, gy: tile.gy };
    state.hoverTile = tile;
    state.tapFeedback = null;
    updateUI();
    return;
  }
  state.buildTile = null;
  if (tile) tapFeedback('Case impossible : chemin, décor ou occupée');
  updateUI();
}

document.querySelectorAll('.tower-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    Sound.init();
    const t = btn.dataset.tower;
    if (!isTowerUnlocked(t)) {
      tapFeedback(`${TOWERS[t].name} se débloque au niveau ${TOWERS[t].unlockLevel + 1}`);
      Sound.error(); updateUI(); return;
    }
    state.selectedExisting = null; state.selectedHero = false;
    if (state.buildTile) {
      state.selectedTowerType = t;
      if (placeTower(state.buildTile.gx, state.buildTile.gy)) {
        state.buildTile = null; state.selectedTowerType = null; state.tapFeedback = null;
      } else {
        tapFeedback(state.gold < towerCost(t) ? `Pas assez d'or pour ${TOWERS[t].name}` : 'Case impossible');
        state.selectedTowerType = null;
      }
      updateUI(); return;
    }
    state.selectedTowerType = state.selectedTowerType === t ? null : t;
    if (state.selectedTowerType && state.gold < towerCost(t)) Sound.error();
    updateUI();
  });
});
$('start-btn').addEventListener('click', () => { Sound.init(); state.buildTile = null; startWave(); updateUI(); });
const buildClose = document.getElementById('build-close');
if (buildClose) buildClose.addEventListener('click', () => { state.buildTile = null; state.selectedTowerType = null; updateUI(); });
const modeBanner = document.getElementById('mode-banner');
if (modeBanner) { modeBanner.style.pointerEvents = 'auto'; modeBanner.addEventListener('click', () => {
  state.targetingPower = null; state.buildTile = null; state.selectedTowerType = null; state.selectedHero = false; updateUI();
}); }
document.querySelectorAll('.power-btn').forEach(btn => {
  btn.addEventListener('click', () => { Sound.init(); usePower(btn.dataset.power); updateUI(); });
});
$('btn-pause').addEventListener('click', () => { Sound.init(); state.paused = !state.paused; updateUI(); });
$('btn-speed').addEventListener('click', () => {
  Sound.init();
  const sp = [1, 2, 3, 4];
  state.speed = sp[(sp.indexOf(state.speed) + 1) % sp.length];
  updateUI();
});
const onBtn = (id, fn) => { const el = document.getElementById(id); if (el) el.addEventListener('click', fn); };
onBtn('btn-menu', () => { Sound.init(); showPauseModal(); });
onBtn('btn-achieve', () => { Sound.init(); showAchievementsModal(); });
onBtn('achieve-close', () => closeModal('achieve-modal'));
onBtn('pause-close', () => closeModal('pause-modal'));
onBtn('btn-undo', () => { Sound.init(); undoPlacement(); });
onBtn('btn-auto', () => {
  Sound.init();
  if (!state.settings) state.settings = freshSettings();
  state.settings.autoWave = !state.settings.autoWave;
  if (state.settings.autoWave && !state.waveActive && !state.gameOver) state.autoWaveAt = state.time + 2.5;
  tapFeedback(state.settings.autoWave ? 'Vagues automatiques : oui' : 'Vagues automatiques : non');
  saveProgress(); updateUI();
});
$('btn-mute').addEventListener('click', () => { Sound.init(); Sound.enabled = !Sound.enabled; Sound.setMusicEnabled(Sound.enabled); updateUI(); });
$('btn-info').addEventListener('click', () => { Sound.init(); showInfoModal(); });
$('btn-level').addEventListener('click', () => { Sound.init(); showLevelModal(); });
$('info-close').addEventListener('click', () => closeModal('info-modal'));
$('level-close').addEventListener('click', () => closeModal('level-modal'));

function showZoomIndicator() {
  const el = $('zoom-indicator');
  el.textContent = Math.round(camera.targetZoom * 100) + '%';
  el.classList.add('show');
  clearTimeout(showZoomIndicator._t);
  showZoomIndicator._t = setTimeout(() => el.classList.remove('show'), 1200);
}
onBtn('cam-zoom-in', () => { zoomAt(view.w / 2, view.h / 2, 1.25); showZoomIndicator(); });
onBtn('cam-zoom-out', () => { zoomAt(view.w / 2, view.h / 2, 1 / 1.25); showZoomIndicator(); });
onBtn('cam-reset', () => { fitMapToScreen(); closeModal('pause-modal'); showZoomIndicator(); });
$('btn-view').addEventListener('click', () => { Sound.init(); toggleViewMode(); });

window.addEventListener('keydown', (ev) => {
  if (ev.key === ' ') { ev.preventDefault(); if (!state.gameOver) { startWave(); updateUI(); } }
  else if (ev.key === 'p' || ev.key === 'P') { state.paused = !state.paused; updateUI(); }
  else if (ev.key === 'Escape') {
    state.selectedTowerType = null; state.selectedExisting = null; state.selectedHero = false; state.targetingPower = null; state.buildTile = null;
    closeModal('info-modal'); closeModal('level-modal'); closeModal('achieve-modal'); closeModal('pause-modal');
    updateUI();
  }
  else if (ev.key === 'v' || ev.key === 'V') { toggleViewMode(); }
  else if (ev.key === 'h' || ev.key === 'H') { usePower('hero'); updateUI(); }
  else if (ev.key === 'u' || ev.key === 'U') { undoPlacement(); }
  else if (ev.key === '+' || ev.key === '=') { zoomAt(view.w / 2, view.h / 2, 1.15); showZoomIndicator(); }
  else if (ev.key === '-') { zoomAt(view.w / 2, view.h / 2, 1 / 1.15); showZoomIndicator(); }
  else if (['1', '2', '3', '4', '5', '6'].includes(ev.key)) {
    const t = ['archer', 'cannon', 'frost', 'sniper', 'tesla', 'druid'][Number(ev.key) - 1];
    if (!isTowerUnlocked(t)) { tapFeedback(`${TOWERS[t].name} : niveau ${TOWERS[t].unlockLevel + 1}`); updateUI(); return; }
    state.selectedExisting = null;
    state.selectedTowerType = state.selectedTowerType === t ? null : t;
    updateUI();
  }
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && state.waveActive && !state.gameOver) { state.paused = true; state.uiDirty = true; }
});

