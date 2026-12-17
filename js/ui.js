/* NOYAU — interface : HUD, feuilles contextuelles, écrans, modales. */
/* ---------- Interface ---------- */
const $ = id => document.getElementById(id);
const uiCache = {};
function setText(id, value) {
  if (uiCache[id] !== value) { uiCache[id] = value; $(id).textContent = value; }
}

function syncBodyClasses() {
  try {
    const b = document.body;
    if (!b || !b.classList) return;
    b.classList.toggle('sheet-build', !!state.buildTile && !state.selectedExisting && !state.selectedHero);
    b.classList.toggle('sheet-tower', !!(state.selectedExisting || state.selectedHero));
    b.classList.toggle('wave-active', !!state.waveActive);
    b.classList.toggle('phase-build', state.phase !== 'assault');
    b.classList.toggle('phase-assault', state.phase === 'assault');
    b.classList.toggle('build-mode', !!state.buildMode);
    b.classList.toggle('targeting', !!state.targetingPower);
  } catch (e) {}
  const banner = document.getElementById('mode-banner');
  if (banner && banner.classList) {
    let txt = '';
    if (state.targetingPower === 'meteor') txt = '☄ Météore : touche la zone à frapper · ✕ pour annuler';
    else if (state.buildMode) txt = '⚒ Construction rapide : touche une case libre ou une tour';
    else if (state.buildTile) txt = 'Choisis la tour à construire sur cette case';
    else if (state.selectedTowerType) txt = `${TOWERS[state.selectedTowerType].name} : touche une case libre`;
    if (banner.textContent !== txt) banner.textContent = txt;
    banner.classList.toggle('show', !!txt);
  }
  const sub = document.getElementById('build-sub');
  if (sub && state.buildTile) {
    const sp = state.specialTileMap[`${state.buildTile.gx},${state.buildTile.gy}`];
    sub.textContent = sp ? `${SPECIAL_TILES[sp].icon} ${SPECIAL_TILES[sp].name} — ${SPECIAL_TILES[sp].desc}`
      : `Or disponible : ${state.gold} · touche une tour pour la poser`;
  }
}
function updateUI() {
  syncBodyClasses();
  setText('gold', String(state.gold));
  setText('lives', String(state.lives));
  setText('wave', isEndless() ? '∞ ' + state.wave : state.wave + '/10');
  setText('level', isEndless() ? '∞' : (state.levelIdx + 1) + '/15');

  document.querySelectorAll('.tower-btn').forEach(btn => {
    const t = btn.dataset.tower;
    const locked = !isTowerUnlocked(t);
    btn.classList.toggle('selected', state.selectedTowerType === t);
    btn.classList.toggle('unaffordable', state.gold < TOWERS[t].cost && !locked);
    btn.classList.toggle('locked', locked);
    const costEl = btn.querySelector ? btn.querySelector('.cost') : null;
    if (costEl) costEl.textContent = String(towerCost(t));
  });
  document.querySelectorAll('.power-btn').forEach(btn => {
    const id = btn.dataset.power, def = POWERS[id];
    const locked = !isPowerUnlocked(id);
    const left = powerCooldownLeft(id);
    btn.classList.toggle('locked', locked);
    btn.classList.toggle('ready', !locked && left <= 0);
    btn.classList.toggle('targeting', state.targetingPower === id);
    if (btn.style) btn.style.display = locked ? 'none' : '';
    const sub = btn.querySelector ? btn.querySelector('.psub') : null;
    if (sub) sub.textContent = locked ? `Niv. ${def.unlockLevel + 1}`
      : state.targetingPower === id ? 'Cible !'
      : left > 0 ? `${Math.ceil(left)} s`
      : id === 'hero' && state.hero && state.hero.dead ? 'Tombé'
      : 'Prêt';
    const fill = btn.querySelector ? btn.querySelector('.cd-fill') : null;
    if (fill && fill.style) fill.style.height = locked ? '100%' : (left > 0 ? `${Math.round(100 * (1 - left / def.cooldown))}%` : '0%');
  });
  {
    const row = $('bonus-row');
    if (row) {
      const chips = [];
      if (state.relic.chosen) chips.push(`<span class="bonus-chip rare" title="${state.relic.chosen.desc}">${state.relic.chosen.icon} ${state.relic.chosen.name}</span>`);
      const nextWeather = getWeather(state.levelIdx, Math.min(state.wave, 999));
      if (nextWeather !== 'calm' && !state.gameOver)
        chips.push(`<span class="bonus-chip" title="${WEATHERS[nextWeather].desc}">${WEATHERS[nextWeather].icon} ${WEATHERS[nextWeather].name}</span>`);
      const chDef = getChallenge(state.levelIdx);
      if (chDef && !state.gameOver)
        chips.push(`<span class="bonus-chip" title="${chDef.desc}">Défi ${chDef.icon} ${chDef.name}${state.challengeDone[state.levelIdx] ? ' ★' : ''}</span>`);
      for (const b of state.activeBonuses)
        chips.push(`<span class="bonus-chip${b.rarity === 'rare' ? ' rare' : ''}" title="${b.name}">${b.icon} ${b.name}</span>`);
      const html = chips.join('');
      if (row.innerHTML !== html) row.innerHTML = html;
      row.classList.toggle('show', chips.length > 0);
    }
  }

  const wavePanel = $('wave-panel'), towerPanel = $('tower-panel'), startBtn = $('start-btn');
  // Le bouton de lancement reste toujours visible (appel anticipé possible).
  if (state.gameOver) {
    startBtn.disabled = true;
    startBtn.innerHTML = state.won ? 'Terminé' : 'Défaite';
  } else if (!isEndless() && state.wave >= 10) {
    startBtn.disabled = true;
    startBtn.innerHTML = 'Dernière vague<small>tiens bon !</small>';
  } else if (state.waveActive) {
    const bonus = Math.min(40, 2 * (state.waveQueue.length + state.enemies.length));
    startBtn.disabled = false;
    startBtn.innerHTML = `Assaut ${state.wave + 1} en avance<small>+${bonus} or</small>`;
  } else {
    startBtn.disabled = false;
    startBtn.innerHTML = `▶ Lancer l'assaut ${state.wave + 1}`;
  }

  if (state.selectedHero && state.hero) {
    wavePanel.style.display = 'none';
    towerPanel.classList.add('show');
    buildHeroPanel();
  } else if (state.selectedExisting) {
    wavePanel.style.display = 'none';
    towerPanel.classList.add('show');
    buildTowerPanel(state.selectedExisting);
  } else {
    wavePanel.style.display = 'flex';
    towerPanel.classList.remove('show');
    const remaining = state.waveQueue.length + state.enemies.length;
    if (state.gameOver) {
      setText('wave-label', state.won ? 'Niveau terminé' : 'Défaite');
      $('wave-preview').innerHTML = '';
    } else if (!isEndless() && state.wave >= 10) {
      setText('wave-label', `Vague 10 — ${remaining} ennemi${remaining > 1 ? 's' : ''} restant${remaining > 1 ? 's' : ''}`);
      $('wave-preview').innerHTML = '';
    } else {
      const compData = getWaveComposition(state.levelIdx, state.wave);
      const comp = compData.comp;
      const counts = {};
      for (const t of comp) counts[t] = (counts[t] || 0) + 1;
      const eliteN = (compData.elites || []).filter(Boolean).length;
      const giantN = (compData.giants || []).filter(Boolean).length;
      const wNext = getWeather(state.levelIdx, state.wave);
      setText('wave-label', state.waveActive
        ? `⚔ Assaut ${state.wave} · ${remaining} restant${remaining > 1 ? 's' : ''}`
        : isEndless() ? `⚒ Construction · Sans fin, assaut ${state.wave + 1}`
        : `⚒ Construction · ${LEVELS[state.levelIdx].name}, assaut ${state.wave + 1}/10`);
      $('wave-preview').innerHTML =
        (wNext !== 'calm' ? `<span class="prev-chip" style="background:#b8d4e4" title="${WEATHERS[wNext].desc}">${WEATHERS[wNext].icon} ${WEATHERS[wNext].name}</span>` : '') +
        (eliteN ? `<span class="prev-chip" style="background:#f4c454">★ ${eliteN} élite${eliteN>1?'s':''}</span>` : '') +
        (giantN ? `<span class="prev-chip" style="background:#ff8a5c">♛ Boss géant</span>` : '') +
        Object.keys(counts)
        .map(type => `<span class="prev-chip" style="background:${ENEMY_TYPES[type].color}">${counts[type]}× ${ENEMY_TYPES[type].name}</span>`)
        .join('') +
        (counterHintFor(comp) ? `<span class="prev-chip" style="background:#f6dc9a">⚔ ${counterHintFor(comp)}</span>` : '');
    }
  }

  setText('btn-view-label', effectiveViewMode() === 'top' ? 'Vue : Dessus' : 'Vue : Iso');
  const undoBtn = document.getElementById('btn-undo');
  if (undoBtn) {
    const showUndo = state.lastPlacement && state.realTime - state.lastPlacement.at <= 6;
    undoBtn.classList.toggle('show', !!showUndo);
    if (showUndo) undoBtn.textContent = `↩ Annuler la pose (+${state.lastPlacement.cost})`;
  }
  const autoBtn = document.getElementById('btn-auto');
  if (autoBtn) {
    const on = !!(state.settings && state.settings.autoWave);
    autoBtn.textContent = on ? 'Vagues auto : oui' : 'Vagues auto : non';
    autoBtn.classList.toggle('active', on);
  }
  if (typeof updateCombatUI === 'function') updateCombatUI();
  setText('btn-speed', state.speed + '×');
  const pauseBtn = $('btn-pause');
  if (pauseBtn) { pauseBtn.textContent = state.paused ? '▶ Reprendre' : '⏸ Pause';
    pauseBtn.classList.toggle('active', state.paused); }
  const muteBtn = $('btn-mute');
  if (muteBtn) muteBtn.textContent = Sound.enabled ? '♪ Son : oui' : '♪ Son : non';
  state.uiDirty = false;
}

function buildTowerPanel(t) {
  const def = TOWERS[t.type], st = getTowerStats(t);
  const pathName = t.pathIdx !== null ? ' · ' + def.paths[t.pathIdx].name : '';
  setText('tower-name', `${def.name} Niv.${t.level}${pathName}`);
  setText('tower-stats',
    `DPS ${(st.dmg * st.multi / st.cd).toFixed(0)} · Portée ${st.range.toFixed(1)}` +
    (st.area ? ` · Zone ${st.area.toFixed(1)}` : '') +
    (st.slow ? ` · Ralentit à ×${st.slow.toFixed(2)}` : '') +
    (st.chain ? ` · Chaîne ${st.chain} cibles` : '') +
    (st.poisonDps ? ` · Poison ${st.poisonDps.toFixed(0)}/s ×${st.poisonMax} piles` : '') +
    (st.tile ? ` · ${SPECIAL_TILES[st.tile].icon} ${SPECIAL_TILES[st.tile].name}` : '') +
    ` · ${t.kills} kills`);
  const actions = $('tower-actions');
  actions.innerHTML = '';

  const mkBtn = (html, cls, disabled, onClick) => {
    const b = document.createElement('button');
    b.className = 'mini-btn ' + cls;
    b.innerHTML = html;
    b.disabled = !!disabled;
    b.addEventListener('click', onClick);
    actions.appendChild(b);
    return b;
  };

  if (t.level === 1 && t.pathIdx === null) {
    // Choix de spécialisation : les deux voies, effets chiffrés avant achat.
    def.paths.forEach((path, idx) => {
      const tier = path.tiers[0];
      const mods = state.relicMods || freshRelicMods();
      const cost = Math.round(tier.cost * mods.towerCostMult * mods.upgradeCostMult);
      mkBtn(`${path.name} — ${cost} or<small>${tier.desc} Ultime : ${ULTIMATES[t.type][idx].name}.</small>`, 'upgrade',
        state.gold < cost, () => { Sound.init(); upgradeTower(t, idx); updateUI(); });
    });
  } else {
    const path = def.paths[t.pathIdx];
    const nextTier = path.tiers[t.level - 1];
    if (!nextTier) mkBtn(`Niveau max — Ultime ${ULTIMATES[t.type][t.pathIdx].name}`, 'upgrade', true, () => {});
    else { const cost = upgradeCost(t);
      mkBtn(`${nextTier.ultimate ? '★ ULTIME ' : 'Améliorer — '}${nextTier.ultimate ? nextTier.name + ' — ' : ''}${cost} or<small>${nextTier.desc}</small>`, 'upgrade',
        state.gold < cost, () => { Sound.init(); upgradeTower(t); updateUI(); }); }
  }
  const modeLabel = TARGET_MODES.find(m => m.id === t.targetMode).label;
  mkBtn(`Cible : ${modeLabel}`, 'info', false, () => {
    const i = TARGET_MODES.findIndex(m => m.id === t.targetMode);
    t.targetMode = TARGET_MODES[(i + 1) % TARGET_MODES.length].id;
    updateUI();
  });
  mkBtn(`Vendre +${sellValue(t)}`, 'sell', false, () => { Sound.init(); sellTower(t); updateUI(); });
  mkBtn('Détails', 'info', false, () => showInfoModal(t.type));
  mkBtn('✕ Fermer', 'info', false, () => { state.selectedExisting = null; updateUI(); });
}

function buildHeroPanel() {
  const h = state.hero;
  setText('tower-name', `♞ Gardien du Noyau — Niv.${h.level}`);
  setText('tower-stats', h.dead
    ? `Tombé au combat · retour dans ${Math.max(0, Math.ceil(h.respawnAt - state.time))} s au Noyau`
    : `PV ${Math.ceil(h.hp)}/${h.maxHp} · Combo ${h.dmg.toFixed(0)} dégâts · Ultime ${Math.floor(h.ultCharge)}% · XP ${h.xp}/${h.xpNext} · ${h.kills} kills`);
  const actions = $('tower-actions');
  actions.innerHTML = '';
  const mkBtn = (html, cls, disabled, onClick) => {
    const b = document.createElement('button');
    b.className = 'mini-btn ' + cls; b.innerHTML = html; b.disabled = !!disabled;
    b.addEventListener('click', onClick); actions.appendChild(b); return b;
  };
  const left = powerCooldownLeft('hero');
  mkBtn(left > 0 ? `Onde du Gardien (${Math.ceil(left)} s)` : 'Onde du Gardien !',
    'upgrade', left > 0 || h.dead, () => { Sound.init(); usePower('hero'); updateUI(); });
  mkBtn('Joystick pouce gauche · boutons pouce droit', 'info', false, () => {
    tapFeedback('Joystick à gauche, Attaque/Dash/Onde/Ultime à droite'); updateUI(); });
  mkBtn('Fermer', 'info', false, () => { state.selectedHero = false; updateUI(); });
}
function showOverlay(won) {
  $('ov-icon').innerHTML = won
    ? '<svg viewBox="0 0 64 64" fill="none" stroke="#0d1418" stroke-width="3"><path d="M18 10 H46 V24 Q46 38 32 42 Q18 38 18 24 Z" fill="#f4c454"/><rect x="28" y="42" width="8" height="10" fill="#f4c454"/><rect x="22" y="52" width="20" height="6" fill="#f4c454"/><polygon points="32,20 36,26 32,32 28,26" fill="#0d1418" stroke="none"/></svg>'
    : '<svg viewBox="0 0 64 64" fill="none" stroke="#0d1418" stroke-width="3"><path d="M32 8 L52 14 V30 Q52 46 32 56 Q12 46 12 30 V14 Z" fill="#e05050"/><path d="M32 16 L26 26 L34 34 L28 44 L32 52" stroke-linecap="round"/></svg>';
  $('ov-title').textContent = won ? 'Niveau terminé' : 'Défaite';
  const starsEl = document.getElementById('ov-stars');
  if (starsEl) starsEl.textContent = won ? '★'.repeat(state.lastStars || 0) + '☆'.repeat(3 - (state.lastStars || 0)) : '';
  $('ov-subtitle').textContent = won
    ? `${LEVELS[state.levelIdx].name} — toutes les vagues repoussées, ${state.lives} vie${state.lives > 1 ? 's' : ''} restante${state.lives > 1 ? 's' : ''}.` +
      (state.challengeWon ? ` Défi relevé : étoile bonus ★ !` : '') +
      (state.levelIdx === 9 ? ' Mode Sans fin débloqué !' : '')
    : isEndless() ? `Sans fin : tu as tenu ${state.wave} vague${state.wave > 1 ? 's' : ''}. Record : ${state.persist ? state.persist.endlessRecord : state.wave}.`
    : `Tu as atteint la vague ${state.wave}/10 du niveau ${state.levelIdx + 1} (${LEVELS[state.levelIdx].name}).`;
  $('ov-stats').innerHTML = `
    <div class="ov-stat"><div class="label">Vagues</div><div class="value">${isEndless() ? state.wave + ' ∞' : state.wave + '/10'}</div></div>
    <div class="ov-stat"><div class="label">Éliminations</div><div class="value">${state.totalKills}</div></div>
    <div class="ov-stat"><div class="label">Or gagné</div><div class="value" style="color:#f4c454">${state.totalGold}</div></div>
    <div class="ov-stat"><div class="label">${isEndless() ? 'Record sans fin' : 'Niveau'}</div><div class="value">${isEndless() ? (state.persist ? state.persist.endlessRecord : state.wave) : (state.levelIdx + 1) + '/15'}</div></div>`;
  const btns = $('ov-btns');
  btns.innerHTML = '';
  const mk = (label, primary, fn) => {
    const b = document.createElement('button');
    b.className = 'ov-btn' + (primary ? ' primary' : '');
    b.textContent = label;
    b.addEventListener('click', fn);
    btns.appendChild(b);
  };
  if (won && state.levelIdx < 14) mk('Niveau suivant', true, () => { hideOverlay(); initLevel(state.levelIdx + 1, { showRelic: true }); });
  if (won && state.levelIdx === 14) mk('Mode Sans fin ∞', true, () => { hideOverlay(); initLevel(ENDLESS_IDX, { showRelic: true }); });
  mk(won ? 'Rejouer' : 'Réessayer', !won, () => { hideOverlay(); initLevel(state.levelIdx, { showRelic: true }); });
  mk('Niveaux', false, () => { hideOverlay(); showLevelModal(); });
  $('overlay').classList.add('show');
  state.uiDirty = true;
}
function hideOverlay() { $('overlay').classList.remove('show'); }

/* Modale d'aide : met le jeu en pause le temps de lire. */
let pausedBeforeModal = false;
function openModal(id) {
  pausedBeforeModal = state.paused;
  state.paused = true;
  $(id).classList.add('show');
  state.uiDirty = true;
}
function closeModal(id) {
  $(id).classList.remove('show');
  state.paused = pausedBeforeModal;
  state.uiDirty = true;
}
function showInfoModal(focusTower) {
  $('info-title').textContent = 'Aide — tours et ennemis';
  let html = '<p><strong>Tu incarnes le Gardien.</strong> Phase Construction (calme) : pose et améliore tes tours de soutien autour du Noyau-cristal, au centre de l\'arène. Phase Assaut : les créatures entrent par les portes rouges — environ 40 % te chassent (anneau rouge), les autres foncent sur le Noyau. Joystick flottant pouce gauche, boutons pouce droit : Attaque (combo de lance en 3 temps), Dash (esquive invincible un instant), Onde, Ultime chargé par les éliminations. Les zones rouges au sol télégraphient les attaques : sors-en ou dash à travers. Pendant l\'assaut, le bouton ⚒ ouvre la construction rapide. Le bouton « Vue » bascule Dessus/Iso (Dessus recommandé en action).</p>';
  html += '<h4>Pouvoirs actifs</h4>';
  for (const id of Object.keys(POWERS)) { const pw = POWERS[id];
    html += `<div class="enemy-row"><span><strong>${pw.name}</strong> (niveau ${pw.unlockLevel + 1}, recharge ${pw.cooldown} s) — ${pw.desc}</span></div>`; }
  html += '<h4>Synergies</h4><div class="enemy-row"><span><strong>Brise-glace</strong> : un Canon qui touche un ennemi gelé (Gel ou Nova) fait +60 % de dégâts.</span></div>' +
    '<div class="enemy-row"><span><strong>Poison conducteur</strong> : si la foudre Tesla touche un ennemi empoisonné, le poison se propage à tous les ennemis chaînés.</span></div>';
  html += '<h4>Tuiles spéciales</h4>';
  for (const k of Object.keys(SPECIAL_TILES)) { const st2 = SPECIAL_TILES[k];
    html += `<div class="enemy-row"><span><strong>${st2.icon} ${st2.name}</strong> — ${st2.desc} Touche la case pour la voir.</span></div>`; }
  html += '<h4>Dons de la forêt</h4><p>Après chaque assaut repoussé (sauf le 10e), choisis 1 bonus parmi 3 cartes — toujours au moins un don du Gardien : dégâts, or, vie, portée, cadence, lance de feu, dash fantôme, aura de gel, vampirisme… Les dons se cumulent pour le niveau et s\'affichent sous la carte. Les cartes violettes sont rares et plus fortes.</p>';
  html += '<h4>Étoiles</h4><p>Victoire avec au moins 80 % de tes vies : 3 étoiles. Au moins 50 % : 2 étoiles. Sinon 1 étoile. Elles sont sauvegardées et visibles au choix du niveau.</p>';
  html += '<h4>Le Gardien du Noyau</h4><p>C\'est toi. Combo de lance en 3 temps (le 3e projette), dash à i-frames, Onde qui repousse et rallie les tours, Ultime « Jugement du Noyau » chargé par les éliminations. Tu bloques les fonceurs au sol. Si tu tombes : retour au Noyau après 7 s, −30 or, ultime à moitié vidé. Le draft mélange dons de tours et dons du Gardien (lance de feu, dash fantôme, aura de gel, vampirisme…). Les boss se battent en duel : charge, onde en anneau (reste au centre ou sors du cercle), pluie de feu, invocation — après chaque pattern, ils sont VULNÉRABLES (×1,6 dégâts).</p>';
  html += '<h4>Reliques et défis</h4><p>Au début de chaque niveau, choisis 1 relique parmi 3 : un modificateur qui change la partie (or contre vies, tours moins chères mais ennemis plus rapides, draft à 4 cartes…). Chaque niveau a aussi un défi optionnel (sans pouvoir, sans vendre, 6 tours max, sans fuite) qui rapporte une étoile bonus.</p>';
  html += '<h4>Ultimes</h4><p>Chaque voie de spécialisation a un palier 3 ultime (tour niveau 4) : pluie de flèches, obus sismique, blizzard permanent, tir transperçant, tempête qui frappe toute la carte, racines de l\'arbre ancien… Anneau doré et runes en orbite.</p>';
  html += '<h4>Élites et météo</h4><p>Dès le niveau 5, des ennemis élites à aura dorée (★) : PV et butin majorés, un trait (régénération, vitesse, cuirasse, immunité gel ou poison). La météo de chaque vague est annoncée dans l\'aperçu : pluie (Tesla renforcée), vent portant (Archer/Sniper renforcés), brouillard (portées réduites, butin +30 %), pleine lune (ennemis rapides, butin +40 %).</p>';
  html += '<h4>Combo et vague parfaite</h4><p>Les éliminations rapprochées enchaînent un combo : tous les 5 kills, le butin augmente de 6 % (max +36 %). Une vague repoussée sans fuite rapporte un bonus d\'or de vague parfaite.</p>';
  html += '<h4>Campagne et Sans fin</h4><p>15 niveaux, dont 5 biomes : Marais (eau qui ralentit, poison renforcé), Cimes enneigées (gel renforcé, rafales), Terres volcaniques (éruptions sur le chemin, canon renforcé), Ruines anciennes (7 tuiles spéciales), Cœur du Noyau (double boss, géant à phases). Après le niveau 10 : mode Sans fin, vagues procédurales de plus en plus dures, record sauvegardé.</p>';
  html += '<h4>Comparaison rapide des tours</h4><table class="compare-table"><tr><th>Tour</th><th>Prix</th><th>DPS</th><th>Portée</th><th>Rôle</th></tr>' +
    [['archer','polyvalent'],['cannon','zone'],['frost','ralentit'],['sniper','anti-boss'],['tesla','chaîne'],['druid','poison']]
    .map(([type,role]) => { const d = TOWERS[type];
      return `<tr><td style="color:${d.color}"><strong>${d.name}</strong></td><td>${towerCost(type)}</td><td>${(d.damage/d.cooldown).toFixed(0)}</td><td>${d.range}</td><td>${role}</td></tr>`; }).join('') +
    '</table><p>DPS de base, hors spécialisations, dons, tuiles et météo. Bouton ★ : succès et statistiques. Bouton ☰ : pause, recommencer, options (vagues auto, tremblements, texte, contraste). Vitesse jusqu\'à ×4. Après une pose, « Annuler la pose » rembourse tout pendant 6 s.</p>';
  html += '<h4>Ennemis</h4>';
  for (const type of Object.keys(ENEMY_TYPES)) {
    const e = ENEMY_TYPES[type];
    html += `<div class="enemy-row"><span class="enemy-dot" style="background:${e.color}"></span>` +
      `<span><strong>${e.name}</strong> — ${e.desc}<br><span class="weak">Faiblesse : ${e.weak} · ${e.hp} PV de base · −${e.leak} vie${e.leak > 1 ? 's' : ''} si il passe</span></span></div>`;
  }
  html += '<h4>Tours</h4>';
  const order = focusTower ? [focusTower, ...Object.keys(TOWERS).filter(t => t !== focusTower)] : Object.keys(TOWERS);
  for (const type of order) {
    const def = TOWERS[type];
    html += `<div class="path-block"><div class="path-name" style="color:${def.color}">${def.name} — ${def.cost} or</div>` +
      `<div class="tier">${def.desc} DPS ${(def.damage / def.cooldown).toFixed(0)}, portée ${def.range}.</div>`;
    for (const path of def.paths) {
      html += `<div class="tier"><strong>${path.name}</strong> : ` +
        path.tiers.map(tier => `${tier.cost} or — ${tier.desc}`).join(' Puis ') + '</div>';
    }
    html += '</div>';
  }
  $('info-body').innerHTML = html;
  openModal('info-modal');
}
function showLevelModal() {
  const grid = $('level-grid');
  grid.innerHTML = '';
  const statsEl = document.getElementById('level-stats');
  if (statsEl && state.persist) {
    const totalStars = state.stars.reduce((a,b)=>a+b,0);
    const totalCh = state.challengeDone.filter(Boolean).length;
    statsEl.textContent = `★ ${totalStars}/45 étoiles · défis ${totalCh}/15 · record Sans fin : vague ${state.persist.endlessRecord}`;
  }
  for (let idx = 0; idx < 15; idx++) {
    const level = LEVELS[idx];
    const b = document.createElement('button');
    b.className = 'level-btn' + (idx === state.levelIdx ? ' current' : '');
    const st2 = state.stars[idx] || 0;
    const ch = getChallenge(idx);
    b.innerHTML = `${idx + 1}<span class="lstars">${'★'.repeat(st2)}${'☆'.repeat(3 - st2)}${state.challengeDone[idx] ? ' +★' : ''}</span>` +
      `<small>${idx <= state.unlocked ? level.name : 'Verrouillé'}</small>` +
      (levelBiome(idx) !== 'forest' ? `<span class="lbiome">${BIOMES[levelBiome(idx)].icon} ${BIOMES[levelBiome(idx)].name}</span>` : '') +
      (LEVEL_NEWS[idx] ? `<span class="lnews">${LEVEL_NEWS[idx]}</span>` : '') +
      (ch ? `<span class="lnews">Défi ${ch.icon} ${ch.name}</span>` : '');
    b.disabled = idx > state.unlocked;
    b.addEventListener('click', () => { closeModal('level-modal'); initLevel(idx, { showRelic: true }); });
    grid.appendChild(b);
  }
  const endlessBtn = document.createElement('button');
  const endlessUnlocked = state.unlocked >= 10;
  endlessBtn.className = 'level-btn endless' + (state.levelIdx === ENDLESS_IDX ? ' current' : '');
  endlessBtn.innerHTML = `∞ Sans fin<span class="lstars">${endlessUnlocked ? 'record : vague ' + (state.persist ? state.persist.endlessRecord : 0) : 'termine le niveau 10 pour débloquer'}</span>` +
    `<small>${endlessUnlocked ? 'Vagues procédurales, difficulté croissante, draft sans fin' : 'Verrouillé'}</small>`;
  endlessBtn.disabled = !endlessUnlocked;
  endlessBtn.addEventListener('click', () => { closeModal('level-modal'); initLevel(ENDLESS_IDX, { showRelic: true }); });
  grid.appendChild(endlessBtn);
  openModal('level-modal');
}
function showAchievementsModal() {
  evaluateAchievements();
  const P = state.persist || freshPersist();
  const statsEl = document.getElementById('achieve-stats');
  if (statsEl) statsEl.innerHTML =
    `Parties : <strong>${P.games}</strong> · Victoires : <strong>${P.wins}</strong><br>` +
    `Éliminations : <strong>${P.kills}</strong> · Or gagné : <strong>${P.gold}</strong><br>` +
    `Boss vaincus : <strong>${P.bosses}</strong> · Élites : <strong>${P.elites}</strong> · Vagues parfaites : <strong>${P.perfect}</strong><br>` +
    `Meilleur combo : <strong>×${P.bestCombo}</strong> · Record Sans fin : <strong>vague ${P.endlessRecord}</strong> · Ultimes découverts : <strong>${(P.ultTypes||[]).length}/12</strong><br>` +
    `Défi du jour : <strong>${dailyChallenge().name}</strong> · réussis : <strong>${P.dailyWins || 0}</strong><br>` +
    `Bestiaire : ` + Object.keys(ENEMY_TYPES).map(t => {
      const b = (P.bestiary || {})[t];
      return b && b.seen ? `${ENEMY_TYPES[t].name} ×${b.kills}` : `<span style="opacity:.45">${ENEMY_TYPES[t].name} ?</span>`;
    }).join(' · ');
  const list = document.getElementById('achieve-list');
  if (list) {
    list.innerHTML = '';
    for (const a of ACHIEVEMENTS) {
      const done = !!(state.achievements && state.achievements[a.id]);
      const row = document.createElement('div');
      row.className = 'ach-row' + (done ? '' : ' locked');
      row.innerHTML = `<span class="aicon">${done ? a.icon : '☆'}</span><span><strong>${a.name}</strong>${done ? ' ✓' : ''}<small>${a.desc}</small></span>`;
      list.appendChild(row);
    }
  }
  openModal('achieve-modal');
}
function showPauseModal() {
  const box = document.getElementById('pause-btns');
  if (!box) return;
  box.innerHTML = '';
  const mk = (label, active, fn) => {
    const b = document.createElement('button');
    b.className = 'menu-btn' + (active ? ' active' : '');
    b.textContent = label;
    b.addEventListener('click', fn);
    box.appendChild(b);
    return b;
  };
  const st = state.settings || freshSettings();
  mk(`Vagues automatiques : ${st.autoWave ? 'oui' : 'non'}`, st.autoWave, () => {
    st.autoWave = !st.autoWave;
    if (st.autoWave && !state.waveActive && !state.gameOver) state.autoWaveAt = state.time + 2.5;
    saveProgress(); showPauseModal(); updateUI(); });
  mk(`Attaque automatique : ${st.autoAttack ? 'oui' : 'non'}`, st.autoAttack, () => {
    st.autoAttack = !st.autoAttack; saveProgress(); showPauseModal(); updateUI(); });
  mk(`Réduire les tremblements : ${st.reduceShake ? 'oui' : 'non'}`, st.reduceShake, () => {
    st.reduceShake = !st.reduceShake; saveProgress(); showPauseModal(); });
  mk(`Texte plus grand : ${st.largeText ? 'oui' : 'non'}`, st.largeText, () => {
    st.largeText = !st.largeText; applySettings(); saveProgress(); showPauseModal(); });
  mk(`Contraste renforcé : ${st.highContrast ? 'oui' : 'non'}`, st.highContrast, () => {
    st.highContrast = !st.highContrast; applySettings(); saveProgress(); showPauseModal(); });
  mk(`♞ Apparence du Gardien : ${currentCosmetic().name}`, false, () => {
    const c = cycleCosmetic();
    tapFeedback(`Apparence : ${c.name}`);
    showPauseModal(); updateUI(); });
  mk(`☀ Défi du jour : ${dailyChallenge().name}${state.persist && state.persist.dailyDoneDate === dailyChallenge().date ? ' ✓' : ''}`, false, () => {
    tapFeedback('Défi du jour : ' + dailyChallenge().name); updateUI(); });
  mk('★ Succès, bestiaire et statistiques', false, () => { closeModal('pause-modal'); showAchievementsModal(); });
  mk('↻ Recommencer le niveau', false, () => { closeModal('pause-modal'); initLevel(state.levelIdx, { showRelic: true }); });
  mk('▦ Quitter vers les niveaux', false, () => { closeModal('pause-modal'); showLevelModal(); });
  openModal('pause-modal');
}
const TUTORIAL = [
  { icon:'♞', title:'Tu es le Gardien', body:'Le Noyau-cristal brille au centre de l\'arène. D\'abord la Construction, au calme : touche une case libre près du Noyau, choisis une tour de soutien, elle se pose aussitôt. Puis lance l\'assaut quand tu es prêt — ou en avance, pour un bonus d\'or.' },
  { icon:'⚔', title:'Joystick, combo, dash', body:'Pendant l\'assaut : joystick flottant sous ton pouce gauche, boutons sous le pouce droit. Attaque enchaîne un combo de lance en 3 temps, Dash te rend invincible un instant. Les zones rouges au sol annoncent les frappes ennemies : sors-en ! Environ 40 % des créatures te chassent, les autres foncent sur le Noyau.' },
  { icon:'★', title:'Dons, boss, ultime', body:'Après chaque assaut repoussé, choisis un don : tours ou Gardien (lance de feu, dash fantôme, aura de gel…). Ton Ultime se charge en éliminant. Les boss se battent en duel à patterns télégraphiés, puis deviennent VULNÉRABLES : c\'est le moment de frapper. Bonne défense !' },
];
function showTutorial(step) {
  state.tutorialStep = step;
  const t = TUTORIAL[step];
  const icon = document.getElementById('tutorial-icon');
  const title = document.getElementById('tutorial-title');
  const body = document.getElementById('tutorial-body');
  const btns = document.getElementById('tutorial-btns');
  if (!icon || !btns) return;
  icon.textContent = t.icon; title.textContent = `${t.title} (${step + 1}/3)`;
  body.textContent = t.body;
  btns.innerHTML = '';
  const finish = () => {
    state.tutorialSeen = true; state.tutorialStep = -1;
    const modal = document.getElementById('tutorial-modal');
    if (modal && modal.classList) modal.classList.remove('show');
    saveProgress();
    if (state.relic.pending) showRelicModal();
    updateUI();
  };
  const skip = document.createElement('button');
  skip.className = 'ov-btn'; skip.textContent = 'Passer';
  skip.addEventListener('click', finish);
  btns.appendChild(skip);
  const next = document.createElement('button');
  next.className = 'ov-btn primary';
  next.textContent = step < 2 ? 'Suivant' : 'Jouer !';
  next.addEventListener('click', () => step < 2 ? showTutorial(step + 1) : finish());
  btns.appendChild(next);
  const modal = document.getElementById('tutorial-modal');
  if (modal && modal.classList) modal.classList.add('show');
}

/* ---------- Initialisation d'un niveau ---------- */
function initLevel(idx, opts = {}) {
  const level = LEVELS[idx];
  state.levelIdx = idx;
  state.gold = level.startGold;
  state.lives = level.lives;
  state.wave = 0; state.waveActive = false; state.waveQueue = []; state.wavesLaunched = 0;
  state.enemies = []; state.towers = []; state.projectiles = [];
  state.particles = []; state.floatingTexts = []; state.shockwaves = [];
  state.coins = []; state.vignette = 0; state.shakeT = 0; state.shakeMag = 0;
  state.arcs = []; state.pendingMeteors = []; state.targetingPower = null;
  state.powers = { meteor:{readyAt:0}, nova:{readyAt:0}, blessing:{readyAt:0}, hero:{readyAt:0} };
  state.overchargeUntil = 0; state.novaFxT = 0; state.lastChain = null; state.lastStars = 0;
  state.synergy = { brise:0, poisonSpread:0 }; state.stats = { healed:0, lastHeal:0, shieldAbsorbed:0 };
  state.draft = { active:false, choices:[], wave:0 }; state.bonuses = freshBonuses(); state.activeBonuses = [];
  if (!state.persist) state.persist = freshPersist();
  if (!state.settings) state.settings = freshSettings();
  if (!state.achievements) state.achievements = {};
  state.endlessRecord = state.persist.endlessRecord || 0;
  state.relic = { choices: getRelicChoices(idx), pending: true, chosen: null };
  state.relicModalShown = false;
  state.relicMods = freshRelicMods();
  state.challenge = { usedPower:false, sold:false, towersPeak:0, leaked:false };
  state.challengeWon = false;
  state.weather = 'calm'; state.combo = 0; state.comboTimer = 0; state.bestCombo = 0;
  state.leaksThisWave = 0; state.perfectEligible = true; state.perfectWaves = 0;
  state.ultStats = {}; state.lastPlacement = null; state.rally = null;
  state.selectedHero = false; state.gameCounted = false; state.achievementToast = null;
  state.gust = false; state.gustT = 7;
  state.autoWaveAt = state.settings.autoWave ? 6 : 0;
  for (const mid of ['relic-modal','achieve-modal','pause-modal']) {
    const m = document.getElementById(mid);
    if (m && m.classList) m.classList.remove('show');
  }
  const draftModal = document.getElementById('draft-modal');
  if (draftModal && draftModal.classList) draftModal.classList.remove('show');
  invalidateBackdrop();
  state.time = 0;
  state.selectedTowerType = null; state.selectedExisting = null; state.buildTile = null; state.selectedHero = false; state.hoverTile = null;
  state.focusTile = null; state.tapFeedback = null;
  state.gameOver = false; state.won = false;
  state.speed = 1; state.paused = false;
  state.totalKills = 0; state.totalGold = 0; state.banner = null;

  state.paths = [];
  const pathsArr = [level.path];
  if (level.path2) pathsArr.push(level.path2);
  for (const waypoints of pathsArr) {
    const samples = generatePath(waypoints);
    const distances = computeDistances(samples);
    state.paths.push({ waypoints, samples, distances, total: distances[distances.length - 1] });
  }

  state.terrain = [];
  for (let x = 0; x < level.cols; x++) for (let y = 0; y < level.rows; y++)
    state.terrain.push({ x, y, n: hash(x, y), n2: hash(x * 3 + 1, y * 3 + 2), n3: hash(x * 7 + 3, y * 7 + 4) });

  state.buildableSet = new Set();
  for (let x = 0; x < level.cols; x++) for (let y = 0; y < level.rows; y++) {
    let ok = true;
    for (const path of state.paths) {
      for (let i = 0; i < path.samples.length; i += 2) {
        const s = path.samples[i];
        if (Math.hypot(s.x - x, s.y - y) < 0.72) { ok = false; break; }
      }
      if (!ok) break;
    }
    if (ok) for (const d of level.decor || []) if (d.x === x && d.y === y) { ok = false; break; }
    if (ok) state.buildableSet.add(`${x},${y}`);
  }

  // Tuiles spéciales seedées : 4 par niveau, cases constructibles,
  // espacées, à des endroits intéressants mais pas tous optimaux
  // (on pioche dans le haut du classement de couverture, pas que le n°1).
  {
    const rng = mulberry32(31000 + idx * 733);
    const coverage = (x, y) => {
      let sc = 0;
      for (const path of state.paths) for (let i = 0; i < path.samples.length; i += 4) {
        const sm = path.samples[i];
        if (Math.hypot(sm.x - x, sm.y - y) <= 3.2) sc++;
      }
      return sc;
    };
    const cand = [...state.buildableSet].map(k => { const [x,y]=k.split(',').map(Number);
      return { x, y, score: coverage(x,y) + rng() * 14 }; })
      .filter(c => c.score > 4).sort((a,b)=>b.score-a.score);
    const tileCount = levelBiome(idx) === 'ruins' ? 7 : 4;
    const types = ['height','grove','ruins','height','grove','ruins','height'];
    state.specialTiles = []; state.specialTileMap = {};
    const picks = [0.02, 0.14, 0.28, 0.42, 0.56, 0.7, 0.84];
    for (let i = 0; i < tileCount && cand.length; i++) {
      let chosen = null;
      const startAt = Math.min(cand.length - 1, Math.floor(cand.length * picks[i]));
      for (let j = startAt; j < cand.length; j++) {
        const c = cand[j];
        if (state.specialTiles.every(t => Math.hypot(t.x-c.x, t.y-c.y) >= 3)) { chosen = c; break; }
      }
      if (!chosen) chosen = cand.find(c => !state.specialTiles.some(t=>t.x===c.x&&t.y===c.y));
      if (!chosen) break;
      const tile = { x: chosen.x, y: chosen.y, type: types[i] };
      state.specialTiles.push(tile);
      state.specialTileMap[`${tile.x},${tile.y}`] = tile.type;
    }
  }
  // Lucioles (nuit) : positions seedées, plafond fixe.
  {
    const rng = mulberry32(9900 + idx * 57);
    state.fireflies = [];
    for (let i = 0; i < FX_CAPS.fireflies; i++)
      state.fireflies.push({ x: rng() * level.cols, y: rng() * level.rows,
        phase: rng() * Math.PI * 2, speed: 0.4 + rng() * 0.7 });
  }

  // Zones de biome : marais (eau qui ralentit) et bouches de lave.
  state.biomeZones = []; state.lavaVents = [];
  if (levelBiome(idx) === 'swamp') {
    const rngZ = mulberry32(73000 + idx * 389);
    for (const frac of [0.3, 0.55, 0.8]) {
      const path = state.paths[Math.floor(rngZ() * state.paths.length)];
      const sm = path.samples[Math.floor(path.samples.length * frac)];
      state.biomeZones.push({ x: sm.x, y: sm.y, r: 1.55, slow: 0.75 });
    }
  }
  if (levelBiome(idx) === 'volcano') {
    for (const [pi, frac, cd] of [[0,0.35,3.5],[0,0.62,6],[0,0.85,4.8]]) {
      const path = state.paths[pi % state.paths.length];
      const sm = path.samples[Math.floor(path.samples.length * frac)];
      state.lavaVents.push({ x: sm.x, y: sm.y, cd });
    }
  }
  setupArena(idx);
  state.hero = freshHero();
  snapCameraToHero();
  if (isEndless()) state.banner = { text: 'MODE SANS FIN', sub: `Record : vague ${state.endlessRecord} — tiens le plus longtemps possible`,
    start: state.realTime, duration: 2.2 };
  else if (LEVEL_NEWS[idx]) state.banner = { text: `NIVEAU ${idx + 1}`, sub: LEVEL_NEWS[idx], start: state.realTime, duration: 2.0 };
  saveProgress();
  state.uiDirty = true;
  updateUI();
  if (opts.showRelic) showRelicModal();
}

