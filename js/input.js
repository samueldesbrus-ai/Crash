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
function heroAtPointer(ev) {
  if (!state.hero || state.hero.dead || state.selectedTowerType) return false;
  const p = getCanvasPos(ev);
  const screen = tileToScreen(state.hero.x, state.hero.y);
  return Math.hypot(p.x - screen.x, p.y - (screen.y - 30 * camera.zoom)) < Math.max(34, 42 * camera.zoom);
}
let pointer = { down: false, startX: 0, startY: 0, lastX: 0, lastY: 0, moved: false, pointerId: null };
const pointers = new Map();
let lastPinchDist = 0;
let joyPointerId = null;

/* ACTION DIRECTE — entrées :
   - Pouce gauche (moitié gauche) : glisser = joystick flottant du
     Gardien ; tap court = construction/inspection (phase calme ou
     construction rapide).
   - Pouce droit : boutons de combat DOM (Attaque/Dash/Onde/Ultime).
   - Pincement : zoom manuel temporaire. Molette : zoom.
   Un geste = une intention, jamais de pan qui vole le joystick. */
canvas.addEventListener('pointerdown', (ev) => {
  Sound.init();
  try { canvas.setPointerCapture(ev.pointerId); } catch (e) {}
  pointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
  if (pointers.size === 1) {
    pointer = { down: true, startX: ev.clientX, startY: ev.clientY,
                lastX: ev.clientX, lastY: ev.clientY, moved: false, pointerId: ev.pointerId };
    state.hoverTile = tileAtPointer(ev);
  } else if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    lastPinchDist = Math.hypot(b.x - a.x, b.y - a.y);
    pointer.moved = true;
    stopJoystick();
  }
});
function stopJoystick() {
  joyPointerId = null;
  if (state.joy) state.joy.active = false;
  setHeroMove(0, 0);
  state.uiDirty = true;
}
canvas.addEventListener('pointermove', (ev) => {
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
      state.manualZoom = Math.max(0.55, Math.min(1.9, (state.manualZoom || 1) * dist / lastPinchDist));
      showZoomIndicator();
    }
    lastPinchDist = dist;
    pointer.moved = true;
    return;
  }
  if (pointers.size !== 1 || !pointer.down) return;
  const dx = ev.clientX - pointer.startX, dy = ev.clientY - pointer.startY;
  const dist = Math.hypot(dx, dy);
  if (dist > 14) pointer.moved = true;
  // Joystick : seulement si le geste naît dans la moitié gauche,
  // ou s'il est déjà le joystick actif.
  const rect = canvas.getBoundingClientRect();
  const startRelX = pointer.startX - rect.left;
  const joyZone = startRelX < view.w * 0.52;
  if (pointer.moved && (joyZone || joyPointerId === ev.pointerId) &&
      !state.draft.active) {
    joyPointerId = ev.pointerId;
    const maxR = 56;
    const mag = Math.min(1, Math.max(0, (dist - 10) / maxR));
    const nx = dist > 0 ? dx / dist : 0, ny = dist > 0 ? dy / dist : 0;
    state.joy = { active: true, id: ev.pointerId,
      ox: pointer.startX - rect.left, oy: pointer.startY - rect.top,
      dx: nx * mag, dy: ny * mag, mag };
    if (mag > 0.08) {
      const w = screenVecToWorld(nx * mag, ny * mag);
      const wl = Math.hypot(w.x, w.y) || 1;
      setHeroMove(w.x / wl * mag, w.y / wl * mag);
      if (state.hero) state.hero.autoTarget = false;
    } else setHeroMove(0, 0);
    state.uiDirty = true;
  }
});
function endPointer(ev, cancelled) {
  pointers.delete(ev.pointerId);
  if (joyPointerId === ev.pointerId) stopJoystick();
  if (pointers.size === 0) {
    if (!cancelled && pointer.down && !pointer.moved && ev.pointerId === pointer.pointerId) handleTap(ev);
    pointer.down = false; pointer.pointerId = null; lastPinchDist = 0;
  }
}
canvas.addEventListener('pointerup', (ev) => endPointer(ev, false));
canvas.addEventListener('pointercancel', (ev) => endPointer(ev, true));
canvas.addEventListener('pointerleave', () => { if (!pointer.down) state.hoverTile = null; });
canvas.addEventListener('wheel', (ev) => {
  ev.preventDefault(); Sound.init();
  state.manualZoom = Math.max(0.55, Math.min(1.9, (state.manualZoom || 1) * (ev.deltaY < 0 ? 1.12 : 1 / 1.12)));
  showZoomIndicator();
}, { passive: false });

function zoomAt(px, py, factor) {
  // Zoom manuel borné, caméra toujours centrée Gardien.
  state.manualZoom = Math.max(0.55, Math.min(1.9, (state.manualZoom || 1) * factor));
  void px; void py;
}

function tapFeedback(text) {
  state.tapFeedback = { text, until: state.realTime + 2.4 };
}
function handleTap(ev) {
  if (state.gameOver) return;
  if (state.phase === 'assault' && (state.buildTile || state.selectedExisting || state.selectedHero)) {
    state.buildTile = null; state.selectedExisting = null; state.selectedHero = false;
    state.selectedTowerType = null; updateUI(); return;
  }
  const p = getCanvasPos(ev);
  const tile = tileAtPointer(ev);
  state.focusTile = tile;
  if (state.targetingPower === 'meteor') {
    if (tile) usePower('meteor', tile.gx, tile.gy);
    else { state.targetingPower = null; tapFeedback('Météore annulé'); }
    updateUI();
    return;
  }
  const canBuildHere = state.phase !== 'assault' || state.buildMode;
  if (state.selectedTowerType && tile && canBuildHere) {
    if (placeTower(tile.gx, tile.gy)) { state.tapFeedback = null; }
    else tapFeedback(state.gold < towerCost(state.selectedTowerType)
      ? 'Pas assez d\'or pour cette tour'
      : 'Case impossible : décor, Noyau, porte ou occupée');
    updateUI();
    return;
  }
  // Tap sur le Gardien : fiche d'inspection (jamais un déplacement)
  if (heroAtPointer(ev)) {
    state.selectedHero = true; state.selectedExisting = null; state.buildTile = null;
    updateUI();
    return;
  }
  for (const t of state.towers) {
    const screen = tileToScreen(t.x, t.y);
    if (Math.hypot(p.x - screen.x, p.y - (screen.y - 20 * camera.zoom)) < Math.max(30, 38 * camera.zoom)) {
      state.selectedExisting = t; state.selectedHero = false; state.buildTile = null;
      updateUI();
      return;
    }
  }
  state.selectedExisting = null; state.selectedHero = false;
  if (tile && canPlace(tile.gx, tile.gy)) {
    if (canBuildHere) {
      state.buildTile = { gx: tile.gx, gy: tile.gy };
      state.hoverTile = tile;
      state.tapFeedback = null;
    } else {
      tapFeedback('⚒ Touche Construire pour poser une tour en plein assaut');
    }
    updateUI();
    return;
  }
  state.buildTile = null;
  if (tile && canBuildHere) tapFeedback('Case impossible : décor, Noyau, porte ou occupée');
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
if (modeBanner) modeBanner.style.pointerEvents = 'none'; // toast : ne bloque jamais le tactile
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
for (const mid of ['info-modal','level-modal','achieve-modal','pause-modal']) {
  const m = document.getElementById(mid);
  if (m) m.addEventListener('click', ev => { if (ev.target === m) closeModal(mid); });
}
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
onBtn('cam-reset', () => { state.manualZoom = 1; snapCameraToHero(); closeModal('pause-modal'); showZoomIndicator(); });
$('btn-view').addEventListener('click', () => { Sound.init(); toggleViewMode(); });

const KEY_DIRS = { ArrowUp:[0,-1], ArrowDown:[0,1], ArrowLeft:[-1,0], ArrowRight:[1,0],
  z:[0,-1], s:[0,1], q:[-1,0], d:[1,0], w:[0,-1], a:[-1,0] };
function refreshKeyMove() {
  let x = 0, y = 0;
  for (const k of Object.keys(state.keys || {})) {
    if (!state.keys[k]) continue;
    const d = KEY_DIRS[k];
    if (d) { x += d[0]; y += d[1]; }
  }
  if (x || y) {
    const w = screenVecToWorld(x, y);
    const wl = Math.hypot(w.x, w.y) || 1;
    setHeroMove(w.x / wl, w.y / wl);
    if (state.hero) state.hero.autoTarget = false;
  } else if (!state.joy || !state.joy.active) setHeroMove(0, 0);
}
window.addEventListener('keydown', (ev) => {
  const key = ev.key.length === 1 ? ev.key.toLowerCase() : ev.key;
  if (!state.keys) state.keys = {};
  if (KEY_DIRS[key]) { ev.preventDefault(); state.keys[key] = true; refreshKeyMove(); return; }
  if (ev.key === ' ') {
    ev.preventDefault();
    if (state.phase === 'assault') heroAttack();
    else if (!state.gameOver) { startWave(); updateUI(); }
  }
  else if (key === 'j' || key === 'x') heroAttack();
  else if (key === 'k' || key === 'c' || ev.key === 'Shift') heroDash();
  else if (key === 'l' || key === 'h') { usePower('hero'); updateUI(); }
  else if (key === 'u' && state.hero && state.hero.ultCharge >= 100) heroUlt();
  else if (key === 'b') { state.buildMode = !state.buildMode; updateUI(); }
  else if (key === 'p') { state.paused = !state.paused; updateUI(); }
  else if (ev.key === 'Escape') {
    state.selectedTowerType = null; state.selectedExisting = null; state.selectedHero = false;
    state.targetingPower = null; state.buildTile = null; state.buildMode = false;
    closeModal('info-modal'); closeModal('level-modal'); closeModal('achieve-modal'); closeModal('pause-modal');
    updateUI();
  }
  else if (key === 'v') { toggleViewMode(); }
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
window.addEventListener('keyup', (ev) => {
  const key = ev.key.length === 1 ? ev.key.toLowerCase() : ev.key;
  if (state.keys && KEY_DIRS[key]) { state.keys[key] = false; refreshKeyMove(); }
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && state.waveActive && !state.gameOver) { state.paused = true; state.uiDirty = true; }
});

