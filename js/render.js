/* NOYAU — rendu : terrain, décor, tours, projectiles, effets, ambiance. */
/* ---------- Rendu ---------- */
function render() {
  ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
  const grad = ctx.createRadialGradient(view.w / 2, view.h / 2, 0, view.w / 2, view.h / 2,
                                        Math.max(view.w, view.h) * 0.72);
  grad.addColorStop(0, '#1d3320'); grad.addColorStop(1, '#0a1710');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, view.w, view.h);

  // Backdrop dans les deux vues : c'est lui qui remplit l'écran
  // au-delà des bords de l'arène (lisière forêt/brume du biome,
  // pré-rendue en canvas tampon : 2 drawImage/frame). Sans lui, la
  // vue Dessus montrait un grand fond uni quand le Gardien longeait
  // un bord (retour Samuel, capture 01). Couche arrière seulement :
  // rien ne masque le Gardien près du bord sud.
  drawBackdropLayer('back');
  applyCamera();
  drawTerrain();
  drawArenaGround();
  drawBiomeZones();
  drawSpecialTiles();
  drawLavaVents();
  drawMeteorTelegraphs();
  drawTelegraphs();
  drawGates();

  // Tri de profondeur commun : décor, tours, ennemis, projectiles, particules.
  const drawList = [];
  const level = LEVELS[state.levelIdx];
  for (const d of allDecor()) drawList.push({ depth: tileToIso(d.x, d.y).y, draw: () => drawDecorItem(d) });
  if (state.core) drawList.push({ depth: tileToIso(state.core.x, state.core.y).y, draw: () => drawCore() });
  for (const t of state.towers) drawList.push({ depth: tileToIso(t.x, t.y).y, draw: () => drawTower(t) });
  for (const e of state.enemies) {
    const pos = enemyPos(e);
    drawList.push({ depth: tileToIso(pos.x, pos.y).y + (e.flying ? 0.5 : 0), draw: () => drawEnemy(e, pos) });
  }
  if (state.hero) drawList.push({ depth: tileToIso(state.hero.x, state.hero.y).y + 0.4, draw: () => drawHero() });
  for (const p of state.projectiles) drawList.push({ depth: tileToIso(p.gx, p.gy).y + 2, draw: () => drawProjectile(p) });
  for (const pa of state.particles) drawList.push({ depth: tileToIso(pa.gx, pa.gy).y + 4, draw: () => drawParticle(pa) });
  drawList.sort((a, b) => a.depth - b.depth);
  for (const item of drawList) item.draw(); // décor/ennemis hors écran : coût borné par l'arène
  drawArcs();
  drawShockwaves();
  drawMistAndFireflies();
  // Pas de couche forêt « front » en action : elle masquait le
  // Gardien près du bord sud. La lisibilité prime (retour Samuel).

  ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
  drawDayCycle();
  drawWeatherFx();
  drawCoins();
  drawComboHud();
  drawMinimapAndArrows();
  drawBossBar();
  drawHeroHud();
  drawHealthBars();
  drawFloatingTexts();
  drawVignette();
  drawBanner();
  drawHint();
}

/* Cycle jour -> crépuscule -> nuit sur les 10 vagues. */
function dayFactor() {
  if (state.weather === 'moon' && state.waveActive) return 1;
  if (isEndless()) {
    // Cycle jour/nuit qui tourne toutes les 10 vagues, nuit plus longue.
    const w = (state.wave + (state.waveActive ? 0.5 : 0)) % 10;
    return Math.max(0, Math.min(1, (w - 0.5) / 7));
  }
  // 0 = plein jour (vague 1), 1 = nuit profonde (vague 10)
  const w = Math.max(0, Math.min(10, state.wave + (state.waveActive ? 0.5 : 0)));
  return Math.max(0, Math.min(1, (w - 1) / 9));
}
function drawDayCycle() {
  const f = dayFactor();
  if (f <= 0.02 && state.novaFxT <= 0) return;
  // Crépuscule orangé au milieu, nuit bleue ensuite.
  const dusk = Math.sin(Math.min(1, f * 1.15) * Math.PI) * 0.24;
  if (dusk > 0.01) { ctx.fillStyle = `rgba(255,138,60,${dusk})`; ctx.fillRect(0,0,view.w,view.h); }
  const night = Math.max(0, (f - 0.35) / 0.65) * 0.46;
  if (night > 0.01) { ctx.fillStyle = `rgba(16,24,58,${night})`; ctx.fillRect(0,0,view.w,view.h); }
  if (state.novaFxT > 0) {
    const a = Math.min(0.4, state.novaFxT * 0.5);
    ctx.fillStyle = `rgba(150,220,240,${a})`; ctx.fillRect(0,0,view.w,view.h);
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (let i = 0; i < 26; i++) {
      const x = hash(i*3, 7) * view.w, y = hash(i*7, 3) * view.h, sz = 3 + hash(i,9)*6;
      ctx.beginPath(); ctx.moveTo(x, y-sz); ctx.lineTo(x+sz*0.4, y+sz*0.5); ctx.lineTo(x-sz*0.4, y+sz*0.5);
      ctx.closePath(); ctx.fill();
    }
  }
}
function drawSpecialTiles() {
  for (const tile of state.specialTiles) {
    const iso = tileToIso(tile.x, tile.y);
    const occupied = state.towers.some(t => t.x === tile.x && t.y === tile.y);
    const pulse = 0.75 + Math.sin(state.realTime * 2.4 + tile.x) * 0.25;
    tileDiamond(iso);
    ctx.fillStyle = tile.type === 'height' ? 'rgba(200,190,170,0.35)'
      : tile.type === 'grove' ? 'rgba(120,220,110,0.30)' : 'rgba(240,200,110,0.30)';
    ctx.fill();
    ctx.strokeStyle = tile.type === 'height' ? `rgba(230,220,200,${pulse})`
      : tile.type === 'grove' ? `rgba(150,240,130,${pulse})` : `rgba(244,196,84,${pulse})`;
    ctx.lineWidth = 1.8 / camera.zoom; ctx.stroke();
    if (occupied) continue;
    ctx.save(); ctx.translate(iso.x, iso.y);
    ctx.strokeStyle = 'rgba(10,18,24,0.9)'; ctx.lineWidth = 1.6;
    if (tile.type === 'height') {
      ctx.fillStyle = '#9a948a';
      ctx.beginPath(); ctx.moveTo(-13,4); ctx.lineTo(-6,-8); ctx.lineTo(2,-13); ctx.lineTo(10,-6); ctx.lineTo(14,4);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#e8eef0';
      ctx.beginPath(); ctx.moveTo(-2,-11); ctx.lineTo(2,-13); ctx.lineTo(6,-9); ctx.lineTo(1,-8); ctx.closePath(); ctx.fill();
    } else if (tile.type === 'grove') {
      for (const [ox,oy,r] of [[-8,0,7],[0,-6,9],[8,0,7]]) {
        ctx.fillStyle = '#4c8a3c'; ctx.beginPath(); ctx.arc(ox,oy,r,0,Math.PI*2); ctx.fill(); ctx.stroke();
      }
      ctx.fillStyle = '#d8f098';
      for (let i=0;i<5;i++){ ctx.beginPath(); ctx.arc(Math.sin(state.realTime*2+i*2)*10, -8+Math.cos(state.realTime*1.7+i)*5, 1.7, 0, Math.PI*2); ctx.fill(); }
    } else {
      ctx.fillStyle = '#c8b088';
      for (const ox of [-10,0,10]) { ctx.fillRect(ox-2.5,-12+(ox===0?3:0),5,15-(ox===0?3:0)); ctx.strokeRect(ox-2.5,-12+(ox===0?3:0),5,15-(ox===0?3:0)); }
      ctx.fillRect(-14,-15,28,4); ctx.strokeRect(-14,-15,28,4);
    }
    ctx.fillStyle = 'rgba(10,18,24,0.85)';
    ctx.font = 'bold 10px ui-sans-serif, system-ui'; ctx.textAlign='center'; ctx.textBaseline='middle';
    ctx.fillText(SPECIAL_TILES[tile.type].icon, 0, 12);
    ctx.restore();
  }
}
function drawMeteorTelegraphs() {
  for (const m of state.pendingMeteors) {
    const remain = Math.max(0, m.at - state.time);
    const prog = 1 - remain / m.total;
    ctx.save();
    ctx.strokeStyle = `rgba(255,120,60,${0.55 + prog*0.45})`; ctx.lineWidth = 2.4 / camera.zoom;
    ctx.setLineDash([8/camera.zoom, 6/camera.zoom]);
    ctx.beginPath();
    for (let i=0;i<=40;i++){ const a=i/40*Math.PI*2;
      const pp=tileToIso(m.x+Math.cos(a)*POWERS.meteor.area, m.y+Math.sin(a)*POWERS.meteor.area);
      i?ctx.lineTo(pp.x,pp.y):ctx.moveTo(pp.x,pp.y); }
    ctx.closePath(); ctx.stroke(); ctx.setLineDash([]);
    const iso = tileToIso(m.x, m.y);
    ctx.fillStyle = `rgba(0,0,0,${0.18+prog*0.4})`;
    ctx.beginPath(); ctx.ellipse(iso.x, iso.y, 8+prog*30, (8+prog*30)*0.45, 0, 0, Math.PI*2); ctx.fill();
    // Météore qui tombe
    const fall = prog*prog;
    const mx = iso.x + (1-fall)*130, my = iso.y - (1-fall)*190;
    ctx.fillStyle = 'rgba(255,160,70,0.75)';
    ctx.beginPath(); ctx.moveTo(mx,my); ctx.lineTo(mx+34,my-52); ctx.lineTo(mx+12,my-8); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#5a4030'; ctx.strokeStyle='rgba(10,18,24,0.9)'; ctx.lineWidth=2;
    ctx.beginPath(); ctx.arc(mx,my,7+prog*5,0,Math.PI*2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffb347'; ctx.beginPath(); ctx.arc(mx-2,my-2,3.5+prog*2,0,Math.PI*2); ctx.fill();
    ctx.restore();
  }
  if (state.targetingPower === 'meteor' && state.hoverTile) {
    drawRangeCircle(state.hoverTile.gx, state.hoverTile.gy, POWERS.meteor.area, 'rgba(255,140,70,0.8)');
  }
}
function drawArcs() {
  for (const arc of state.arcs) {
    const alpha = Math.max(0, arc.life / arc.maxLife);
    for (let seg = 0; seg < arc.pts.length - 1; seg++) {
      const a = tileToIso(arc.pts[seg].x, arc.pts[seg].y, arc.pts[seg].gz || 0.6);
      const b = tileToIso(arc.pts[seg+1].x, arc.pts[seg+1].y, arc.pts[seg+1].gz || 0.6);
      for (const [width, style] of [[7,'rgba(70,170,255,0.45)'],[3.4,'rgba(150,220,255,0.98)'],[1.6,'#ffffff']]) {
        ctx.save(); ctx.globalAlpha = alpha; ctx.strokeStyle = style; ctx.lineWidth = width;
        ctx.lineCap='round'; ctx.lineJoin='round';
        ctx.beginPath(); ctx.moveTo(a.x,a.y);
        const steps = 7;
        for (let i=1;i<steps;i++){
          const t=i/steps;
          const jx=(hash(arc.seed+seg*10+i, Math.floor(state.realTime*24))-0.5)*13;
          const jy=(hash(arc.seed+i*3, seg+Math.floor(state.realTime*24))-0.5)*13;
          ctx.lineTo(a.x+(b.x-a.x)*t+jx, a.y+(b.y-a.y)*t+jy);
        }
        ctx.lineTo(b.x,b.y); ctx.stroke(); ctx.restore();
      }
    }
  }
}
function drawMistAndFireflies() {
  const f = dayFactor();
  // Brume qui dérive lentement.
  ctx.save();
  for (let i=0;i<7;i++){
    const lv = LEVELS[state.levelIdx];
    const gx = ((hash(i*7,3)*lv.cols + state.realTime*0.14*(i%2?1:-0.6)) % (lv.cols+4) + lv.cols+4) % (lv.cols+4) - 2;
    const gy = hash(i*11,5)*lv.rows;
    const iso = tileToIso(gx, gy);
    ctx.fillStyle = `rgba(215,232,220,${0.05 + f*0.05})`;
    ctx.beginPath(); ctx.ellipse(iso.x, iso.y, 85, 20, 0, 0, Math.PI*2); ctx.fill();
  }
  ctx.restore();
  if (f < 0.45) return;
  const alpha = Math.min(1, (f-0.45)/0.4);
  for (const ff of state.fireflies) {
    const x = ff.x + Math.sin(state.realTime*ff.speed + ff.phase)*0.5;
    const y = ff.y + Math.cos(state.realTime*ff.speed*0.8 + ff.phase)*0.5;
    const iso = tileToIso(x, y, 0.35 + Math.sin(state.realTime*1.3+ff.phase)*0.12);
    const glow = (0.35 + 0.65*Math.max(0, Math.sin(state.realTime*2.2 + ff.phase*3))) * alpha;
    ctx.fillStyle = `rgba(255,230,140,${glow*0.35})`;
    ctx.beginPath(); ctx.arc(iso.x, iso.y, 6, 0, Math.PI*2); ctx.fill();
    ctx.fillStyle = `rgba(255,244,180,${glow})`;
    ctx.beginPath(); ctx.arc(iso.x, iso.y, 1.9, 0, Math.PI*2); ctx.fill();
  }
}
function drawCoins() {
  for (const c of state.coins) {
    if (c.t < 0) continue;
    const t = Math.min(1, c.t);
    const ease = t * t * (3 - 2 * t);
    const x = c.x0 + (c.x1 - c.x0) * ease;
    const y = c.y0 + (c.y1 - c.y0) * ease - Math.sin(t * Math.PI) * c.arc;
    const squash = Math.abs(Math.cos(c.spin + t * 11)) * 0.75 + 0.25;
    ctx.save();
    ctx.globalAlpha = t > 0.92 ? (1 - t) / 0.08 : 1;
    ctx.fillStyle = '#f4c454'; ctx.strokeStyle = '#8a6414'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.ellipse(x, y, 6.5 * squash, 6.5, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffe29a';
    ctx.beginPath(); ctx.ellipse(x - 1.5 * squash, y - 1.5, 2.4 * squash, 2.4, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
}
function drawVignette() {
  if (state.vignette <= 0.01) return;
  const g = ctx.createRadialGradient(view.w / 2, view.h / 2, Math.min(view.w, view.h) * 0.34,
                                     view.w / 2, view.h / 2, Math.max(view.w, view.h) * 0.72);
  g.addColorStop(0, 'rgba(170,24,24,0)');
  g.addColorStop(1, `rgba(170,24,24,${0.55 * state.vignette})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, view.w, view.h);
}

function tileDiamond(iso) {
  const ux = (BASIS.ax + BASIS.bx) / 2, uy = (BASIS.ay + BASIS.by) / 2;
  const vx = (BASIS.ax - BASIS.bx) / 2, vy = (BASIS.ay - BASIS.by) / 2;
  ctx.beginPath();
  ctx.moveTo(iso.x + ux, iso.y + uy);
  ctx.lineTo(iso.x + vx, iso.y + vy);
  ctx.lineTo(iso.x - ux, iso.y - uy);
  ctx.lineTo(iso.x - vx, iso.y - vy);
  ctx.closePath();
}

/* ---------- Décor étendu : forêt / montagnes autour de la carte ----------
   Le terrain jouable ne change pas (équilibrage intact), mais l'écran
   se remplit : sol prolongé, ceinture de forêt en plusieurs plans,
   rochers et montagnes selon le niveau, chemin qui sort de la forêt.
   Pré-rendu en deux canvas tampons (arrière / avant) régénérés au
   changement de niveau, de vue ou de taille : zéro coût par frame.
   Sans canvas tampon (harness), dessin direct équivalent. */
const LEVEL_THEMES = [
  { ground:[66,112,54],  deep:[26,52,30],  tree:'round', rock:0.10, mountain:false }, // Vallée
  { ground:[62,108,52],  deep:[24,50,30],  tree:'mixed', rock:0.12, mountain:false }, // Fourche
  { ground:[56,100,50],  deep:[20,44,28],  tree:'round', rock:0.10, mountain:false }, // Détour
  { ground:[70,104,58],  deep:[30,50,34],  tree:'pine',  rock:0.30, mountain:true  }, // Goulot
  { ground:[58,116,66],  deep:[22,56,44],  tree:'round', rock:0.08, mountain:false }, // Île
  { ground:[48,96,48],   deep:[16,42,26],  tree:'mixed', rock:0.10, mountain:false }, // Serpent
  { ground:[64,102,58],  deep:[28,48,36],  tree:'pine',  rock:0.24, mountain:true  }, // Citadelle
  { ground:[112,92,58],  deep:[64,44,30],  tree:'pine',  rock:0.42, mountain:true  }, // Canyon
  { ground:[60,98,60],   deep:[24,46,38],  tree:'pine',  rock:0.30, mountain:true  }, // Bastion
  { ground:[62,78,52],   deep:[26,30,26],  tree:'pine',  rock:0.40, mountain:true  }, // Noyau
  { ground:[52,96,74],   deep:[18,44,40],  tree:'round', rock:0.08, mountain:false }, // Marais
  { ground:[168,188,196],deep:[96,122,140],tree:'pine',  rock:0.34, mountain:true  }, // Cimes
  { ground:[84,58,48],   deep:[40,26,24],  tree:'pine',  rock:0.52, mountain:true  }, // Volcan
  { ground:[96,104,72],  deep:[44,50,36],  tree:'mixed', rock:0.36, mountain:false }, // Ruines
  { ground:[58,62,78],   deep:[22,24,40],  tree:'pine',  rock:0.44, mountain:true  }, // Cœur
  { ground:[50,56,72],   deep:[18,20,36],  tree:'pine',  rock:0.44, mountain:true  }, // Sans fin
];
let backdropCache = null;
function invalidateBackdrop() { backdropCache = null; }
function backdropKey() {
  return [state.levelIdx, effectiveViewMode(), view.w, view.h].join('|');
}
function backdropGeometry() {
  const level = LEVELS[state.levelIdx];
  const ext = PORTRAIT ? 5 : 8;
  const gx0 = -ext, gy0 = -ext, gx1 = level.cols - 1 + ext, gy1 = level.rows - 1 + ext;
  const corners = [tileToIso(gx0 - 0.5, gy0 - 0.5), tileToIso(gx1 + 0.5, gy0 - 0.5),
                   tileToIso(gx1 + 0.5, gy1 + 0.5), tileToIso(gx0 - 0.5, gy1 + 0.5)];
  const xs = corners.map(c => c.x), ys = corners.map(c => c.y);
  return { level, ext, gx0, gy0, gx1, gy1,
           minX: Math.min(...xs), maxX: Math.max(...xs),
           minY: Math.min(...ys) - 90, maxY: Math.max(...ys) + 30 };
}
function distToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const len2 = dx * dx + dy * dy || 1;
  let t = ((px - ax) * dx + (py - ay) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (ax + dx * t), py - (ay + dy * t));
}
function pathExtensions() {
  // Clairières devant les portes d'apparition.
  const segs = [];
  for (const g of state.gates || []) {
    const dx = g.x - state.core.x, dy = g.y - state.core.y;
    const l = Math.hypot(dx, dy) || 1;
    segs.push({ x0: g.x + dx / l * 4.5, y0: g.y + dy / l * 4.5, x1: g.x, y1: g.y });
  }
  return segs;
}
function backdropVegetation(geo) {
  const { level, gx0, gy0, gx1, gy1 } = geo;
  const theme = LEVEL_THEMES[state.levelIdx];
  const segs = pathExtensions();
  const items = [];
  for (let gx = gx0; gx <= gx1; gx++) for (let gy = gy0; gy <= gy1; gy++) {
    if (gx >= 0 && gy >= 0 && gx < level.cols && gy < level.rows) continue;
    const dist = Math.max(-gx, gx - (level.cols - 1), -gy, gy - (level.rows - 1));
    const h1 = hash(gx * 3.1 + state.levelIdx * 17, gy * 2.7);
    const density = Math.min(0.94, 0.5 + dist * 0.14);
    if (h1 > density) continue;
    const jx = gx + (hash(gx, gy * 5) - 0.5) * 0.7;
    const jy = gy + (hash(gx * 5, gy) - 0.5) * 0.7;
    // Clairière le long des prolongements du chemin : il sort de la forêt.
    if (segs.some(sg => distToSegment(jx, jy, sg.x0, sg.y0, sg.x1, sg.y1) < 0.85)) continue;
    const h2 = hash(gx * 7.3, gy * 6.1 + state.levelIdx);
    let type = 'tree';
    if (theme.mountain && dist >= 4 && h2 < 0.16) type = 'mountain';
    else if (h2 < theme.rock) type = 'rock';
    else if (h2 > 0.9) type = 'bush';
    else if (theme.tree === 'pine' || (theme.tree === 'mixed' && h2 > 0.55)) type = 'pine';
    const iso = tileToIso(jx, jy);
    items.push({ type, x: iso.x, y: iso.y, dist,
      scale: (0.75 + hash(gy, gx * 3) * 0.55) * (1 + Math.min(0.5, dist * 0.06)),
      seed: hash(gx * 11, gy * 13) });
  }
  items.sort((a, b) => a.y - b.y);
  return items;
}
function drawBackdropTree(c, x, y, s, seed, dark) {
  const greens = dark ? [[30,64,34],[40,82,40],[56,104,50]] : [[40,86,42],[56,112,52],[84,140,68]];
  c.fillStyle = 'rgba(0,0,0,0.32)';
  c.beginPath(); c.ellipse(x + 9 * s, y + 3, 21 * s, 7 * s, 0, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#4c3624'; c.strokeStyle = 'rgba(10,18,24,0.85)'; c.lineWidth = 1.6;
  c.beginPath();
  c.moveTo(x - 4 * s, y); c.lineTo(x + 4 * s, y);
  c.lineTo(x + 2.4 * s, y - 17 * s); c.lineTo(x - 2.4 * s, y - 17 * s);
  c.closePath(); c.fill(); c.stroke();
  const blobs = [[0,-26,20],[-13,-20,14],[13,-21,15],[0,-38,15],[-7,-33,12],[8,-34,12]];
  blobs.forEach(([ox, oy, r], i) => {
    const col = greens[Math.min(2, Math.floor(i / 2))];
    c.fillStyle = `rgb(${col[0]},${col[1]},${col[2]})`;
    c.strokeStyle = 'rgba(10,18,24,0.8)'; c.lineWidth = 1.5;
    c.beginPath(); c.arc(x + ox * s, y + oy * s, r * s, 0, Math.PI * 2); c.fill(); c.stroke();
  });
  c.fillStyle = 'rgba(150,190,110,0.5)';
  c.beginPath(); c.arc(x - 6 * s, y - 40 * s, 5 * s, 0, Math.PI * 2); c.fill();
}
function drawBackdropPine(c, x, y, s, seed, dark) {
  const greens = dark ? [[24,54,36],[32,72,44],[44,92,54]] : [[32,72,44],[44,94,54],[62,118,68]];
  c.fillStyle = 'rgba(0,0,0,0.32)';
  c.beginPath(); c.ellipse(x + 8 * s, y + 3, 17 * s, 6 * s, 0, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#43301f';
  c.fillRect(x - 3 * s, y - 12 * s, 6 * s, 12 * s);
  for (let i = 0; i < 3; i++) {
    const w = (21 - i * 5) * s, baseY = y - (10 + i * 13) * s, topY = baseY - 20 * s;
    const col = greens[i];
    c.fillStyle = `rgb(${col[0]},${col[1]},${col[2]})`;
    c.strokeStyle = 'rgba(10,18,24,0.85)'; c.lineWidth = 1.5;
    c.beginPath();
    c.moveTo(x - w, baseY); c.lineTo(x, topY); c.lineTo(x + w, baseY);
    c.lineTo(x + w * 0.55, baseY - 4 * s); c.lineTo(x - w * 0.55, baseY - 4 * s);
    c.closePath(); c.fill(); c.stroke();
  }
}
function drawBackdropRock(c, x, y, s, seed, warm) {
  c.fillStyle = 'rgba(0,0,0,0.35)';
  c.beginPath(); c.ellipse(x + 7 * s, y + 3, 20 * s, 7 * s, 0, 0, Math.PI * 2); c.fill();
  const pts = [];
  for (let i = 0; i < 7; i++) {
    const a = seed * 6 + (i / 7) * Math.PI * 2;
    const r = 18 * s * (0.65 + hash(seed * 20 + i, i * 3) * 0.45);
    pts.push([x + Math.cos(a) * r, y + Math.sin(a) * r * 0.52 - 8 * s]);
  }
  c.fillStyle = warm ? '#8a6a50' : '#6e6a60';
  c.strokeStyle = 'rgba(10,18,24,0.9)'; c.lineWidth = 1.8;
  c.beginPath(); pts.forEach(([px, py], i) => i ? c.lineTo(px, py) : c.moveTo(px, py));
  c.closePath(); c.fill(); c.stroke();
  c.fillStyle = warm ? '#a8875f' : '#8f8a7c';
  c.beginPath(); c.moveTo(pts[0][0], pts[0][1]); c.lineTo(pts[1][0], pts[1][1]);
  c.lineTo(x, y - 10 * s); c.closePath(); c.fill();
}
function drawBackdropMountain(c, x, y, s, seed, warm) {
  const w = 62 * s, h = 78 * s;
  c.fillStyle = 'rgba(0,0,0,0.3)';
  c.beginPath(); c.ellipse(x + 12 * s, y + 4, w * 0.62, 10 * s, 0, 0, Math.PI * 2); c.fill();
  c.fillStyle = warm ? '#7d5a40' : '#5d6670';
  c.strokeStyle = 'rgba(10,18,24,0.9)'; c.lineWidth = 2;
  c.beginPath();
  c.moveTo(x - w, y); c.lineTo(x - w * 0.34, y - h * 0.55); c.lineTo(x - 6 * s, y - h);
  c.lineTo(x + w * 0.4, y - h * 0.5); c.lineTo(x + w, y);
  c.closePath(); c.fill(); c.stroke();
  c.fillStyle = warm ? '#99755a' : '#7c8794';
  c.beginPath();
  c.moveTo(x - 6 * s, y - h); c.lineTo(x + w * 0.4, y - h * 0.5); c.lineTo(x + w, y);
  c.lineTo(x + 10 * s, y); c.closePath(); c.fill();
  c.fillStyle = (state.levelIdx === 9 || state.levelIdx >= 12) ? '#ff7a30' : '#e8eef0';
  c.beginPath();
  c.moveTo(x - 6 * s, y - h); c.lineTo(x + 8 * s, y - h * 0.82); c.lineTo(x - 1 * s, y - h * 0.76);
  c.lineTo(x - 12 * s, y - h * 0.84); c.closePath(); c.fill();
}
function drawBackdrop(c, layer) {
  const geo = backdropGeometry();
  const theme = LEVEL_THEMES[state.levelIdx];
  const warm = state.levelIdx === 7 || state.levelIdx === 9 || state.levelIdx === 12 || state.levelIdx >= 14;
  if (layer === 'back') {
    // Sol prolongé tout autour, qui s'assombrit vers la forêt profonde.
    const ux = (BASIS.ax + BASIS.bx) / 2, uy = (BASIS.ay + BASIS.by) / 2;
    const vx = (BASIS.ax - BASIS.bx) / 2, vy = (BASIS.ay - BASIS.by) / 2;
    for (let gx = geo.gx0; gx <= geo.gx1; gx++) for (let gy = geo.gy0; gy <= geo.gy1; gy++) {
      const dist = Math.max(0, -gx, gx - (geo.level.cols - 1), -gy, gy - (geo.level.rows - 1));
      const f = Math.min(1, dist / 3.5);
      const n = (hash(gx * 3, gy * 7) - 0.5) * 16;
      const col = theme.ground.map((v, i) => Math.max(8, Math.round(v + (theme.deep[i] - v) * f + n)));
      const iso = tileToIso(gx, gy);
      c.fillStyle = `rgb(${col[0]},${col[1]},${col[2]})`;
      c.beginPath();
      c.moveTo(iso.x + ux, iso.y + uy); c.lineTo(iso.x + vx, iso.y + vy);
      c.lineTo(iso.x - ux, iso.y - uy); c.lineTo(iso.x - vx, iso.y - vy);
      c.closePath(); c.fill();
    }
    // Prolongements du chemin dans la forêt.
    c.lineCap = 'round'; c.lineJoin = 'round';
    for (const sg of pathExtensions()) {
      // Le chemin se fond dans la forêt : segments de plus en plus
      // fins et translucides, légère courbe, pas de « planche » droite.
      const a = tileToIso(sg.x0, sg.y0), b = tileToIso(sg.x1, sg.y1);
      const mx = (a.x + b.x) / 2 + (b.y - a.y) * 0.08, my = (a.y + b.y) / 2 - (b.x - a.x) * 0.08;
      const passes = [[COL.pathEdge, 0.5, 1], [COL.pathBase, 0.4, 1], [COL.pathLight, 0.15, 0.7]];
      for (const [col, wMul, aMul] of passes) {
        for (let i = 0; i < 6; i++) {
          const t0 = i / 6, t1 = (i + 1) / 6;
          const q = t => ({ x: (1-t)*(1-t)*a.x + 2*(1-t)*t*mx + t*t*b.x,
                            y: (1-t)*(1-t)*a.y + 2*(1-t)*t*my + t*t*b.y });
          const p0 = q(t0), p1 = q(t1);
          c.strokeStyle = rgba(col, aMul * (0.25 + 0.75 * t0));
          c.lineWidth = TILE_W * wMul * (0.45 + 0.55 * t0);
          c.beginPath(); c.moveTo(p0.x, p0.y); c.lineTo(p1.x, p1.y); c.stroke();
        }
      }
    }
  }
  const items = backdropVegetation(geo);
  const frontY = Math.max(...[tileToIso(-0.5, geo.level.rows - 0.5).y,
                              tileToIso(geo.level.cols - 0.5, geo.level.rows - 0.5).y,
                              tileToIso(geo.level.cols - 0.5, -0.5).y]) - (PORTRAIT ? 26 : 8);
  let trees = 0, rocks = 0, mountains = 0;
  for (const it of items) {
    const isFront = it.y > frontY;
    if ((layer === 'front') !== isFront) continue;
    const dark = it.dist >= 3;
    if (it.type === 'mountain') { drawBackdropMountain(c, it.x, it.y, it.scale, it.seed, warm); mountains++; }
    else if (it.type === 'rock') { drawBackdropRock(c, it.x, it.y, it.scale, it.seed, warm); rocks++; }
    else if (it.type === 'pine') { drawBackdropPine(c, it.x, it.y, it.scale, it.seed, dark); trees++; }
    else if (it.type === 'bush') { drawBackdropTree(c, it.x, it.y, it.scale * 0.55, it.seed, dark); trees++; }
    else { drawBackdropTree(c, it.x, it.y, it.scale, it.seed, dark); trees++; }
  }
  if (layer === 'back') {
    // Teinte de biome sur la lisière (le terrain opaque, dessiné
    // ensuite, recouvre l'intérieur de l'arène : seul l'extérieur
    // est teinté). Mouchetures déterministes : neige, braises,
    // spores, éclats — pré-rendues dans le tampon, zéro coût/frame.
    const biomeFx = {
      snow:    { wash: 'rgba(190,216,232,0.20)', dot: 'rgba(240,248,252,0.75)' },
      volcano: { wash: 'rgba(96,32,20,0.24)',    dot: 'rgba(255,138,60,0.80)' },
      core:    { wash: 'rgba(38,34,84,0.26)',    dot: 'rgba(140,220,240,0.75)' },
      swamp:   { wash: 'rgba(18,64,58,0.22)',    dot: 'rgba(170,240,190,0.65)' },
      ruins:   { wash: 'rgba(122,96,52,0.18)',   dot: 'rgba(232,204,140,0.60)' },
    }[levelBiome(state.levelIdx)];
    if (biomeFx) {
      c.fillStyle = biomeFx.wash;
      c.fillRect(geo.minX, geo.minY, geo.maxX - geo.minX, geo.maxY - geo.minY);
      c.fillStyle = biomeFx.dot;
      for (let i = 0; i < 130; i++) {
        const px = geo.minX + hash(i * 3.7, state.levelIdx * 9 + 1) * (geo.maxX - geo.minX);
        const py = geo.minY + hash(i * 5.3, 7) * (geo.maxY - geo.minY);
        c.beginPath(); c.arc(px, py, 1.1 + hash(i, 11) * 1.8, 0, Math.PI * 2); c.fill();
      }
    }
    // Brume de lisière.
    for (let i = 0; i < 14; i++) {
      const gx = geo.gx0 + hash(i * 7, state.levelIdx) * (geo.gx1 - geo.gx0);
      const gy = hash(i * 13, 4) < 0.5 ? geo.gy0 + hash(i, 2) * 3 : geo.gy1 - hash(i, 3) * 3;
      const iso = tileToIso(gx, gy);
      c.fillStyle = 'rgba(210,228,214,0.055)';
      c.beginPath(); c.ellipse(iso.x, iso.y, 90, 22, 0, 0, Math.PI * 2); c.fill();
    }
    state.backdropInfo = { trees, rocks, mountains, total: items.length };
  }
}
function drawEdgeForest(c, w, h) {
  // Forêt profonde plein écran, sous le backdrop : visible seulement
  // là où l'arène+lisière ne couvre pas l'écran (coins du losange
  // iso, zoom dézoomé). Canopée dérivée du thème du niveau (neige
  // pâle, volcan brun-rouge, cœur ardoise…) + brume : elle se lit
  // comme de la forêt dans la brume, pas comme un fond uni.
  // Pré-rendue une fois dans le tampon `edge` (voir buildBackdropCache).
  const theme = LEVEL_THEMES[state.levelIdx];
  const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
  const shades = [mix(theme.deep, theme.ground, 0.22),
                  mix(theme.deep, theme.ground, 0.42),
                  mix(theme.deep, theme.ground, 0.62)];
  const rgb = col => `rgb(${col[0]},${col[1]},${col[2]})`;
  c.fillStyle = rgb(theme.deep);
  c.fillRect(0, 0, w, h);
  const step = 44;
  for (let y = -step; y < h + step; y += step * 0.72) {
    for (let x = -step; x < w + step; x += step) {
      const jx = x + (hash(x * 0.7, y * 1.3 + state.levelIdx) - 0.5) * 22;
      const jy = y + (hash(x * 1.1, y * 0.6) - 0.5) * 16;
      const r = 24 + hash(x, y * 2) * 15;
      const shade = hash(x * 3, y * 5);
      c.fillStyle = rgb(shades[shade > 0.66 ? 2 : shade > 0.33 ? 1 : 0]);
      c.beginPath(); c.arc(jx, jy, r, 0, Math.PI * 2); c.fill();
      const hi = mix(theme.ground, [235, 245, 225], 0.35);
      c.fillStyle = `rgba(${hi[0]},${hi[1]},${hi[2]},0.16)`;
      c.beginPath(); c.arc(jx - r * 0.3, jy - r * 0.35, r * 0.42, 0, Math.PI * 2); c.fill();
    }
  }
  // Mouchetures de biome + nappes de brume.
  const dot = { snow: 'rgba(240,248,252,0.8)', volcano: 'rgba(255,138,60,0.85)',
                core: 'rgba(140,220,240,0.8)', swamp: 'rgba(170,240,190,0.7)',
                ruins: 'rgba(232,204,140,0.65)' }[levelBiome(state.levelIdx)];
  if (dot) {
    c.fillStyle = dot;
    for (let i = 0; i < 90; i++) {
      c.beginPath();
      c.arc(hash(i * 7.1, 3) * w, hash(i * 3.9, state.levelIdx + 5) * h,
            1 + hash(i, 13) * 1.7, 0, Math.PI * 2);
      c.fill();
    }
  }
  for (let i = 0; i < 10; i++) {
    c.fillStyle = 'rgba(212,230,218,0.06)';
    c.beginPath();
    c.ellipse(hash(i * 11, 2) * w, hash(i * 5, 9) * h,
              90 + hash(i, 4) * 90, 20 + hash(i, 6) * 16, 0, 0, Math.PI * 2);
    c.fill();
  }
}
function buildBackdropCache() {
  const geo = backdropGeometry();
  const worldW = geo.maxX - geo.minX, worldH = geo.maxY - geo.minY;
  let scale = Math.min(1.7, Math.max(0.35, camera.zoom * view.dpr));
  scale = Math.min(scale, 2200 / worldW, 2200 / worldH);
  const mk = () => {
    try {
      const cv = document.createElement('canvas');
      if (!cv || !cv.getContext) return null;
      cv.width = Math.max(2, Math.round(worldW * scale));
      cv.height = Math.max(2, Math.round(worldH * scale));
      const c = cv.getContext('2d');
      if (!c) return null;
      c.setTransform(scale, 0, 0, scale, -geo.minX * scale, -geo.minY * scale);
      return { cv, c };
    } catch (e) { return null; }
  };
  const back = mk(), front = mk();
  if (!back || !front) { backdropCache = { key: backdropKey(), direct: true, geo }; return backdropCache; }
  drawBackdrop(back.c, 'back');
  drawBackdrop(front.c, 'front');
  let edge = null;
  try {
    edge = document.createElement('canvas');
    edge.width = Math.round(view.w * view.dpr);
    edge.height = Math.round(view.h * view.dpr);
    const ec = edge.getContext('2d');
    ec.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
    drawEdgeForest(ec, view.w, view.h);
  } catch (e) { edge = null; }
  backdropCache = { key: backdropKey(), direct: false, geo, scale,
                    zoom: camera.zoom, back: back.cv, front: front.cv, edge };
  return backdropCache;
}
function drawBackdropLayer(layer) {
  if (!backdropCache || backdropCache.key !== backdropKey() ||
      (!backdropCache.direct && camera.zoom > backdropCache.zoom * 1.9)) buildBackdropCache();
  const bc = backdropCache;
  if (bc.direct) {
    if (layer === 'back') {
      ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
      drawEdgeForest(ctx, view.w, view.h);
    }
    applyCamera(); drawBackdrop(ctx, layer); return;
  }
  if (layer === 'back' && bc.edge) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(bc.edge, 0, 0);
  }
  const sh = shakeOffset();
  const tl = tileToScreen(0, 0); // origine monde -> écran (sans shake)
  const originX = view.w / 2 + camera.panX, originY = view.h / 2 + camera.panY;
  void tl;
  const dx = originX + bc.geo.minX * camera.zoom + sh.x;
  const dy = originY + bc.geo.minY * camera.zoom + sh.y;
  const dw = (bc.geo.maxX - bc.geo.minX) * camera.zoom;
  const dh = (bc.geo.maxY - bc.geo.minY) * camera.zoom;
  ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
  ctx.drawImage(layer === 'front' ? bc.front : bc.back, dx, dy, dw, dh);
}

function drawTerrain() {
  const level = LEVELS[state.levelIdx];
  // Culling caméra : l'arène est plus grande que l'écran.
  const c1 = screenToTile(-90, -90), c2 = screenToTile(view.w + 90, view.h + 90);
  const c3 = screenToTile(view.w + 90, -90), c4 = screenToTile(-90, view.h + 90);
  const minX = Math.min(c1.x, c2.x, c3.x, c4.x) - 1, maxX = Math.max(c1.x, c2.x, c3.x, c4.x) + 1;
  const minY = Math.min(c1.y, c2.y, c3.y, c4.y) - 1, maxY = Math.max(c1.y, c2.y, c3.y, c4.y) + 1;
  for (const t of state.terrain) {
    if (t.x < minX || t.x > maxX || t.y < minY || t.y > maxY) continue;
    const iso = tileToIso(t.x, t.y);
    const checker = 0; // plus de damier : le sol est organique
    const v = (t.n - 0.5) * 11 + (t.n2 - 0.5) * 6 + checker;
    const themeG = (LEVEL_THEMES[state.levelIdx] || LEVEL_THEMES[0]).ground;
    const r = Math.max(16, Math.min(235, themeG[0] + v));
    const g = Math.max(16, Math.min(235, themeG[1] + v));
    const b = Math.max(16, Math.min(235, themeG[2] + v));
    ctx.fillStyle = `rgb(${r | 0},${g | 0},${b | 0})`;
    tileDiamond(iso);
    ctx.fill();
    // Tache organique de sous-bois (casse la grille, sans bruit)
    if (t.n2 > 0.42) {
      const bx = iso.x + (t.n - 0.5) * TILE_W * 0.34, by = iso.y + (t.n3 - 0.5) * TILE_H * 0.4;
      ctx.fillStyle = t.n > 0.5 ? 'rgba(24,44,26,0.16)' : 'rgba(150,180,105,0.10)';
      ctx.beginPath();
      ctx.ellipse(bx, by, TILE_W * (0.16 + t.n * 0.14), TILE_H * (0.2 + t.n2 * 0.16), t.n * 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
    if (t.n3 > 0.84) {
      const dx = (t.n - 0.5) * TILE_W * 0.3, dy = (t.n2 - 0.5) * TILE_H * 0.25;
      ctx.strokeStyle = 'rgba(130,180,95,0.8)'; ctx.lineWidth = 1.4;
      ctx.beginPath();
      const sway = Math.sin(state.realTime * 1.8 + t.x * 1.3 + t.y) * 1.6;
      ctx.moveTo(iso.x + dx, iso.y + dy); ctx.lineTo(iso.x + dx - 2 + sway, iso.y + dy - 5);
      ctx.moveTo(iso.x + dx, iso.y + dy); ctx.lineTo(iso.x + dx + 1 + sway, iso.y + dy - 6);
      ctx.moveTo(iso.x + dx, iso.y + dy); ctx.lineTo(iso.x + dx + 3 + sway, iso.y + dy - 4);
      ctx.stroke();
    } else if (t.n3 < 0.1) {
      const dx = (t.n - 0.5) * TILE_W * 0.25, dy = (t.n2 - 0.5) * TILE_H * 0.2;
      ctx.fillStyle = t.n > 0.5 ? '#f4d068' : '#f0a0b0';
      ctx.beginPath(); ctx.arc(iso.x + dx, iso.y + dy, 1.8, 0, Math.PI * 2); ctx.fill();
    }
  }

  // Texture terrain peinte (asset) en voile, teintée par le biome
  if (spriteReady('terrain-grass') && ctx.createPattern) {
    try {
      const pat = ctx.createPattern(SPRITES.images['terrain-grass'], 'repeat');
      if (pat) {
        ctx.save();
        ctx.globalAlpha = 0.34;
        ctx.fillStyle = pat;
        const tl = tileToIso(minX, minY), br = tileToIso(maxX, maxY);
        ctx.fillRect(Math.min(tl.x, br.x) - 60, Math.min(tl.y, br.y) - 60,
          Math.abs(br.x - tl.x) + 120, Math.abs(br.y - tl.y) + 120);
        ctx.restore();
      }
    } catch (e) {}
  }
  // Bordure de carte
  const corners = [tileToIso(-0.5, -0.5), tileToIso(level.cols - 0.5, -0.5),
                   tileToIso(level.cols - 0.5, level.rows - 0.5), tileToIso(-0.5, level.rows - 0.5)];
  ctx.strokeStyle = 'rgba(232,196,118,0.20)'; ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(corners[0].x, corners[0].y);
  for (let i = 1; i < 4; i++) ctx.lineTo(corners[i].x, corners[i].y);
  ctx.closePath(); ctx.stroke();
  ctx.strokeStyle = 'rgba(6,14,9,0.55)'; ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(corners[0].x, corners[0].y);
  for (let i = 1; i < 4; i++) ctx.lineTo(corners[i].x, corners[i].y);
  ctx.closePath(); ctx.stroke();

  if (state.selectedTowerType) {
    for (const key of state.buildableSet) {
      const [x, y] = key.split(',').map(Number);
      if (state.towers.some(t => t.x === x && t.y === y)) continue;
      tileDiamond(tileToIso(x, y));
      ctx.fillStyle = 'rgba(244,196,84,0.20)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(244,196,84,0.45)';
      ctx.lineWidth = 1.2 / camera.zoom;
      ctx.stroke();
    }
  }
  if (state.focusTile) {
    tileDiamond(tileToIso(state.focusTile.gx, state.focusTile.gy));
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 2.4 / camera.zoom;
    ctx.stroke();
  }

  if (state.hoverTile && state.selectedTowerType) {
    const { gx, gy } = state.hoverTile;
    const valid = canPlace(gx, gy) && state.gold >= TOWERS[state.selectedTowerType].cost;
    ctx.fillStyle = valid ? 'rgba(244,196,84,0.4)' : 'rgba(224,80,80,0.35)';
    tileDiamond(tileToIso(gx, gy));
    ctx.fill();
    if (valid) {
      const tileB = state.specialTileMap[`${gx},${gy}`];
      drawRangeCircle(gx, gy, TOWERS[state.selectedTowerType].range * (tileB === 'height' ? 1.25 : 1), 'rgba(244,196,84,0.55)');
    }
  }
}

/* Portée exacte : projection iso du cercle en coordonnées de grille. */
function drawRangeCircle(gx, gy, range, color) {
  ctx.save();
  ctx.strokeStyle = color; ctx.lineWidth = 2 / camera.zoom;
  ctx.setLineDash([7 / camera.zoom, 5 / camera.zoom]);
  ctx.lineDashOffset = -state.realTime * 24 / camera.zoom;
  ctx.beginPath();
  for (let i = 0; i <= 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    const iso = tileToIso(gx + Math.cos(a) * range, gy + Math.sin(a) * range);
    if (i === 0) ctx.moveTo(iso.x, iso.y); else ctx.lineTo(iso.x, iso.y);
  }
  ctx.closePath();
  ctx.fillStyle = 'rgba(244,196,84,0.07)';
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

/* Chemin dessiné en pixels iso (c'était le bug critique de la v2 d'origine). */
function drawPaths() { /* remplacé par drawArenaGround/drawGates (action directe) */ }
function drawSpawnExitMarkers() { /* remplacé par drawArenaGround/drawGates (action directe) */ }
function drawDecorItem(d) {
  const iso = tileToIso(d.x, d.y);
  const spriteName = { tree:'decor-tree', pine:'decor-pine', rock:'decor-rock', bush:'decor-bush',
    pool:'terrain-water', lava:'terrain-lava', pillar:'decor-pillar', crystal:'decor-crystal' }[d.type];
  if (spriteName && drawSprite(spriteName, iso.x, iso.y + 4, d.type === 'pool' || d.type === 'lava' ? 62 : 74, d.type === 'pool' || d.type === 'lava' ? 40 : 92, false)) return;
  const n = hash(d.x, d.y);
  const scale = 0.85 + n * 0.35;
  if (d.type === 'tree') drawTree(iso.x, iso.y, scale, n);
  else if (d.type === 'rock') drawRock(iso.x, iso.y, scale, n);
  else if (d.type === 'bush') drawBush(iso.x, iso.y, scale);
  else if (d.type === 'pool') {
    const wob = Math.sin(state.realTime * 1.6 + d.x * 2) * 2;
    ctx.fillStyle = 'rgba(46,110,120,0.85)'; ctx.strokeStyle = 'rgba(140,220,210,0.7)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.ellipse(iso.x, iso.y, 24 + wob, 11, 0, 0, Math.PI*2); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(190,240,230,0.55)';
    ctx.beginPath(); ctx.ellipse(iso.x, iso.y, 13 + wob, 5.5, 0, 0.4, 2.6); ctx.stroke();
    ctx.fillStyle = '#7ab84c';
    ctx.beginPath(); ctx.ellipse(iso.x - 9, iso.y - 2, 6, 2.6, 0.4, 0, Math.PI*2); ctx.fill();
  } else if (d.type === 'pine') {
    ctx.fillStyle = 'rgba(0,0,0,0.32)';
    ctx.beginPath(); ctx.ellipse(iso.x + 7, iso.y + 3, 18, 6, 0, 0, Math.PI*2); ctx.fill();
    ctx.fillStyle = '#43301f'; ctx.fillRect(iso.x - 3, iso.y - 12, 6, 12);
    for (let i = 0; i < 3; i++) {
      const w = 22 - i * 5, baseY = iso.y - 10 - i * 13;
      ctx.fillStyle = ['#2c5c40','#386c4c','#e8f2f6'][i === 2 ? 2 : i];
      if (i === 2) ctx.fillStyle = '#3f7a58';
      ctx.strokeStyle = COL.outline; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(iso.x - w, baseY); ctx.lineTo(iso.x, baseY - 21);
      ctx.lineTo(iso.x + w, baseY); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(240,248,252,0.9)';
      ctx.beginPath(); ctx.moveTo(iso.x - w*0.45, baseY - 10); ctx.lineTo(iso.x, baseY - 21);
      ctx.lineTo(iso.x + w*0.45, baseY - 10); ctx.lineTo(iso.x, baseY - 6); ctx.closePath(); ctx.fill();
    }
  } else if (d.type === 'lava') {
    const pulse = 0.6 + Math.sin(state.realTime * 2.6 + d.x * 3) * 0.4;
    ctx.fillStyle = '#3a2018'; ctx.strokeStyle = COL.outline; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.ellipse(iso.x, iso.y, 23, 10, 0, 0, Math.PI*2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = `rgba(255,${110 + Math.round(pulse*60)},36,0.95)`;
    ctx.beginPath(); ctx.ellipse(iso.x, iso.y, 16, 6.5, 0, 0, Math.PI*2); ctx.fill();
    ctx.fillStyle = '#ffd98a';
    ctx.beginPath(); ctx.ellipse(iso.x - 4, iso.y - 1, 6, 2.4, 0, 0, Math.PI*2); ctx.fill();
  } else if (d.type === 'pillar') {
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath(); ctx.ellipse(iso.x + 6, iso.y + 3, 17, 6, 0, 0, Math.PI*2); ctx.fill();
    ctx.fillStyle = '#b8b09a'; ctx.strokeStyle = COL.outline; ctx.lineWidth = 1.8;
    ctx.fillRect(iso.x - 7, iso.y - 38, 14, 38); ctx.strokeRect(iso.x - 7, iso.y - 38, 14, 38);
    ctx.fillRect(iso.x - 10, iso.y - 44, 20, 7); ctx.strokeRect(iso.x - 10, iso.y - 44, 20, 7);
    ctx.strokeStyle = 'rgba(90,84,66,0.8)'; ctx.lineWidth = 1.4;
    for (const ox of [-3.5, 0, 3.5]) { ctx.beginPath(); ctx.moveTo(iso.x + ox, iso.y - 36);
      ctx.lineTo(iso.x + ox, iso.y - 3); ctx.stroke(); }
    ctx.fillStyle = '#6a9a4c';
    ctx.beginPath(); ctx.arc(iso.x - 7, iso.y - 30, 5, 0, Math.PI*2); ctx.fill();
    ctx.beginPath(); ctx.arc(iso.x + 8, iso.y - 16, 4, 0, Math.PI*2); ctx.fill();
  } else if (d.type === 'crystal') {
    const pulse = 0.55 + Math.sin(state.realTime * 2.2 + d.x) * 0.45;
    ctx.fillStyle = `rgba(170,130,255,${0.20 + pulse*0.18})`;
    ctx.beginPath(); ctx.arc(iso.x, iso.y - 20, 26, 0, Math.PI*2); ctx.fill();
    ctx.fillStyle = '#8a6ad8'; ctx.strokeStyle = COL.outline; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.moveTo(iso.x, iso.y - 46); ctx.lineTo(iso.x + 10, iso.y - 18);
    ctx.lineTo(iso.x + 4, iso.y); ctx.lineTo(iso.x - 6, iso.y); ctx.lineTo(iso.x - 11, iso.y - 20);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#d8c8ff';
    ctx.beginPath(); ctx.moveTo(iso.x, iso.y - 46); ctx.lineTo(iso.x + 5, iso.y - 22);
    ctx.lineTo(iso.x - 1, iso.y - 14); ctx.closePath(); ctx.fill();
  }
}
function drawTree(x, y, scale, seed) {
  const sway = Math.sin(state.realTime * 1.2 + seed * 10) * 1.6;
  const s = scale;
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.ellipse(x + 8 * s, y + 3, 20 * s, 7 * s, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = rgb(COL.trunk); ctx.strokeStyle = COL.outline; ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(x - 4.5 * s, y); ctx.lineTo(x + 4.5 * s, y);
  ctx.lineTo(x + 3 * s, y - 18 * s); ctx.lineTo(x - 3 * s, y - 18 * s);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  const layers = [
    { cy: -24 * s, r: 19 * s, color: COL.leafDark },
    { cy: -34 * s, r: 16 * s, color: COL.leafMid },
    { cy: -43 * s, r: 12 * s, color: COL.leafHi },
  ];
  layers.forEach((L, i) => {
    const wobble = Math.sin(state.realTime * 2 + seed * 5 + i) * 0.8;
    ctx.fillStyle = rgb(L.color); ctx.strokeStyle = COL.outline; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.arc(x + sway + wobble, y + L.cy, L.r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  });
  ctx.fillStyle = rgba(COL.leafHi, 0.75);
  ctx.beginPath(); ctx.arc(x + sway - 5 * s, y - 40 * s, 5.5 * s, 0, Math.PI * 2); ctx.fill();
}
function drawRock(x, y, scale, seed) {
  const s = scale, rot = seed * Math.PI * 2;
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.ellipse(x + 6 * s, y + 3, 19 * s, 6.5 * s, 0, 0, Math.PI * 2); ctx.fill();
  const pts = [];
  for (let i = 0; i < 6; i++) {
    const a = rot + (i / 6) * Math.PI * 2;
    const r = 17 * s * (0.7 + hash(seed * 10 + i, i) * 0.35);
    pts.push({ x: x + Math.cos(a) * r, y: y + Math.sin(a) * r * 0.5 - 9 * s });
  }
  ctx.fillStyle = rgb(COL.rock); ctx.strokeStyle = COL.outline; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < 6; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = rgb(COL.rockHi);
  ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y); ctx.lineTo(pts[1].x, pts[1].y);
  ctx.lineTo(x, y - 9 * s); ctx.closePath(); ctx.fill();
}
function drawBush(x, y, scale) {
  const s = scale;
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath(); ctx.ellipse(x + 4 * s, y + 2, 17 * s, 6 * s, 0, 0, Math.PI * 2); ctx.fill();
  for (let i = 0; i < 3; i++) {
    const ox = (i - 1) * 10 * s, oy = -8 * s - (i === 1 ? 6 * s : 0);
    ctx.fillStyle = rgb(i === 1 ? COL.leafHi : COL.leafMid);
    ctx.strokeStyle = COL.outline; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.arc(x + ox, y + oy, 11 * s, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
}

function drawTower(t) {
  const def = TOWERS[t.type];
  const iso = tileToIso(t.x, t.y);
  const x = iso.x, y = iso.y;
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath(); ctx.ellipse(x + 4, y + 2, 22, 9, 0, 0, Math.PI * 2); ctx.fill();
  if (state.selectedExisting === t) drawRangeCircle(t.x, t.y, getTowerStats(t).range, 'rgba(244,196,84,0.6)');

  const spawnScale = Math.min(1, t.age * 4);
  const bounce = spawnScale < 1 ? 1 + 0.3 * Math.sin(spawnScale * Math.PI) : 1;
  if (drawSprite(spriteForTower(t), x, y + 4, 76 * bounce, 96 * bounce, false)) {
    // Anneau d'ultime + niveau par-dessus le sprite
    if (t.level >= 4) groundEllipse(t.x, t.y, 0.62, 'rgba(246,220,154,0.85)', 2.4);
    ctx.fillStyle = COL.goldHi; ctx.font = 'bold 11px ui-sans-serif, system-ui'; ctx.textAlign = 'center';
    if (t.level > 1) ctx.fillText('★'.repeat(t.level - 1), x, y - 92 * bounce);
    return;
  }
  ctx.save(); ctx.translate(x, y); ctx.scale(bounce * 1.18, bounce * 1.18);

  ctx.fillStyle = '#39434a'; ctx.strokeStyle = COL.outline; ctx.lineWidth = 2;
  ctx.save(); ctx.scale(0.6, 0.6);
  tileDiamond({ x: 0, y: 0 });
  ctx.fill(); ctx.stroke();
  ctx.restore();
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.beginPath(); ctx.ellipse(0, -3, 13, 5, 0, 0, Math.PI * 2); ctx.fill();

  // Direction du canon convertie en espace écran iso.
  const dirIso = tileToIso(Math.cos(t.angle), Math.sin(t.angle));
  const screenAngle = Math.atan2(dirIso.y, dirIso.x);

  if (t.type === 'archer') {
    ctx.fillStyle = '#8a6a42'; ctx.fillRect(-8, -30, 16, 22);
    ctx.strokeStyle = COL.outline; ctx.lineWidth = 2; ctx.strokeRect(-8, -30, 16, 22);
    ctx.fillStyle = def.color;
    ctx.beginPath(); ctx.moveTo(-11, -30); ctx.lineTo(0, -40); ctx.lineTo(11, -30);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = COL.cream; ctx.beginPath(); ctx.arc(0, -34, 3, 0, Math.PI * 2); ctx.fill();
  } else if (t.type === 'cannon') {
    ctx.fillStyle = '#5a5050';
    ctx.beginPath(); ctx.moveTo(-14, 0); ctx.lineTo(-12, -22); ctx.lineTo(12, -22); ctx.lineTo(14, 0);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#3a3434'; ctx.fillRect(-10, -20, 20, 5);
    ctx.save(); ctx.translate(0, -18); ctx.rotate(screenAngle);
    if (t.recoil > 0) ctx.translate(-t.recoil * 4, 0);
    ctx.fillStyle = '#2a2a2e'; ctx.strokeStyle = COL.outline; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-2, -5); ctx.lineTo(15, -3); ctx.lineTo(15, 3); ctx.lineTo(-2, 5);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = def.color; ctx.beginPath(); ctx.arc(14, 0, 3, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  } else if (t.type === 'frost') {
    const glow = 0.5 + Math.sin(state.realTime * 3 + t.x) * 0.2;
    ctx.fillStyle = def.color; ctx.strokeStyle = COL.outline; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-12, 0); ctx.lineTo(-8, -20); ctx.lineTo(8, -20); ctx.lineTo(12, 0);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, -44); ctx.lineTo(6, -25); ctx.lineTo(0, -20); ctx.lineTo(-6, -25);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = `rgba(255,255,255,${glow})`;
    ctx.beginPath(); ctx.moveTo(0, -44); ctx.lineTo(3, -30); ctx.lineTo(0, -26);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = def.color;
    ctx.beginPath(); ctx.moveTo(-10, -18); ctx.lineTo(-6, -27); ctx.lineTo(-2, -18);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(2, -18); ctx.lineTo(6, -27); ctx.lineTo(10, -18);
    ctx.closePath(); ctx.fill(); ctx.stroke();
  } else if (t.type === 'sniper') {
    ctx.fillStyle = '#4a4444'; ctx.fillRect(-7, -38, 14, 30);
    ctx.strokeStyle = COL.outline; ctx.lineWidth = 2; ctx.strokeRect(-7, -38, 14, 30);
    ctx.fillStyle = def.color;
    ctx.beginPath(); ctx.moveTo(-10, -38); ctx.lineTo(10, -38); ctx.lineTo(8, -42); ctx.lineTo(-8, -42);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.save(); ctx.translate(0, -40); ctx.rotate(screenAngle);
    ctx.fillStyle = '#2a2a2e'; ctx.strokeStyle = COL.outline; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-2, -2); ctx.lineTo(23, -1); ctx.lineTo(23, 1); ctx.lineTo(-2, 2);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
  } else if (t.type === 'tesla') {
    // Arbre mort + cristal conducteur
    ctx.strokeStyle = '#3a2c20'; ctx.lineWidth = 5; ctx.lineCap='round';
    ctx.beginPath(); ctx.moveTo(0,0); ctx.quadraticCurveTo(-2,-16,0,-30); ctx.stroke();
    ctx.lineWidth = 3;
    for (const [bx,by] of [[-13,-24],[12,-27],[-9,-34],[10,-37]]) {
      ctx.beginPath(); ctx.moveTo(0,-24); ctx.quadraticCurveTo(bx*0.6, by+4, bx, by); ctx.stroke();
    }
    const pulse = 0.6 + Math.sin(state.realTime*5 + t.x*2)*0.4;
    ctx.fillStyle = `rgba(120,210,255,${0.3*pulse})`;
    ctx.beginPath(); ctx.arc(0,-38,17,0,Math.PI*2); ctx.fill();
    ctx.fillStyle = def.color; ctx.strokeStyle = COL.outline; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0,-52); ctx.lineTo(7,-38); ctx.lineTo(0,-30); ctx.lineTo(-7,-38);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#eaf8ff';
    ctx.beginPath(); ctx.moveTo(0,-52); ctx.lineTo(3.5,-40); ctx.lineTo(0,-36); ctx.closePath(); ctx.fill();
    // Mini-arcs idle entre branches
    ctx.strokeStyle = `rgba(170,225,255,${0.5*pulse})`; ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-11,-25); ctx.lineTo(-5,-31); ctx.lineTo(-8,-34); ctx.lineTo(0,-39);
    ctx.moveTo(10,-28); ctx.lineTo(5,-33); ctx.lineTo(8,-36); ctx.lineTo(1,-40);
    ctx.stroke();
  } else if (t.type === 'druid') {
    // Souche à champignons
    ctx.fillStyle = '#6a4c2e'; ctx.strokeStyle = COL.outline; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-13,0); ctx.lineTo(-10,-20); ctx.lineTo(10,-20); ctx.lineTo(13,0);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#a87e50';
    ctx.beginPath(); ctx.ellipse(0,-20,10.5,4,0,0,Math.PI*2); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(70,48,26,0.8)'; ctx.lineWidth=1.3;
    ctx.beginPath(); ctx.ellipse(0,-20,6,2.3,0,0,Math.PI*2); ctx.stroke();
    for (const [mx,my,ms,mc] of [[-8,-24,1,'#c85a4a'],[3,-29,1.25,'#a8d84a'],[10,-22,0.8,'#e0a84a']]) {
      ctx.fillStyle = '#e8dcc4'; ctx.strokeStyle = COL.outline; ctx.lineWidth=1.4;
      ctx.fillRect(mx-2*ms, my, 4*ms, 7*ms);
      ctx.fillStyle = mc;
      ctx.beginPath(); ctx.arc(mx, my, 7*ms, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      ctx.beginPath(); ctx.arc(mx-2.5*ms, my-3*ms, 1.4*ms, 0, Math.PI*2); ctx.fill();
      ctx.beginPath(); ctx.arc(mx+2.5*ms, my-2*ms, 1.1*ms, 0, Math.PI*2); ctx.fill();
    }
    // Spores qui flottent
    ctx.fillStyle = 'rgba(190,240,140,0.85)';
    for (let i=0;i<6;i++){
      const a = state.realTime*1.1 + i*1.05 + t.x;
      ctx.beginPath(); ctx.arc(Math.cos(a)*13, -30 + Math.sin(a*1.4)*6, 1.7, 0, Math.PI*2); ctx.fill();
    }
  }
  // Lumière chaude la nuit / surcharge
  const nightF = Math.max(0, (dayFactor()-0.35)/0.65);
  if (nightF > 0.05 || state.time < state.overchargeUntil) {
    const over = state.time < state.overchargeUntil;
    ctx.fillStyle = over ? 'rgba(200,245,140,0.30)' : `rgba(255,196,110,${0.22*nightF})`;
    ctx.beginPath(); ctx.arc(0,-26, over?30:24, 0, Math.PI*2); ctx.fill();
  }
  if (t.flash > 0) {
    const fa = Math.min(1, t.flash / 0.09);
    const tipY = t.type === 'cannon' ? -18 : t.type === 'frost' ? -42 : t.type === 'sniper' ? -40 : t.type === 'tesla' ? -44 : t.type === 'druid' ? -32 : -36;
    ctx.save();
    ctx.globalAlpha = fa * 0.85;
    ctx.fillStyle = t.type === 'frost' ? '#bfeaf2' : t.type === 'tesla' ? '#bfeaff' : t.type === 'druid' ? '#d8f098' : '#ffd98a';
    ctx.beginPath(); ctx.arc(Math.cos(screenAngle) * 13, tipY + Math.sin(screenAngle) * 6, 8 * fa + 2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(Math.cos(screenAngle) * 13, tipY + Math.sin(screenAngle) * 6, 3.4 * fa + 1, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  if (t.level >= 4) {
    // Ultime : anneau doré au sol, runes en orbite, couronne de lumière.
    const pulse = 0.6 + Math.sin(state.realTime * 3 + t.x * 2) * 0.4;
    ctx.strokeStyle = `rgba(244,196,84,${0.55 + pulse*0.4})`; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.ellipse(0, 1, 24, 10, 0, 0, Math.PI*2); ctx.stroke();
    ctx.fillStyle = COL.goldHi;
    for (let i = 0; i < 5; i++) {
      const a = state.realTime * 1.7 + i * (Math.PI*2/5) + t.x;
      ctx.save(); ctx.translate(Math.cos(a)*21, -26 + Math.sin(a)*9); ctx.rotate(a);
      ctx.fillRect(-2.4, -2.4, 4.8, 4.8); ctx.restore();
    }
    ctx.fillStyle = `rgba(255,224,150,${0.16 + pulse*0.12})`;
    ctx.beginPath(); ctx.arc(0, -28, 30, 0, Math.PI*2); ctx.fill();
  }
  if (t.level > 1) {
    for (let i = 0; i < t.level - 1; i++) {
      ctx.fillStyle = COL.gold; ctx.strokeStyle = COL.outline; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(-12 + i * 12, -56, 3.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
  }
  ctx.restore();
}

/* ---------- Ennemis : créatures dessinées, pas des formes ----------
   Palette sombre et organique, silhouettes fortes, lisibles à ~36px.
   Chaque type a sa démarche : scuttling, galop, pas lourd, vol, souffle. */
function creatureShadow(x, y, r, flying) {
  ctx.fillStyle = flying ? 'rgba(0,0,0,0.3)' : 'rgba(0,0,0,0.42)';
  ctx.beginPath();
  ctx.ellipse(x, y + 3, r * (flying ? 0.8 : 0.92), r * 0.34, 0, 0, Math.PI * 2);
  ctx.fill();
}
/* Projectiles distincts par tour : flèche, obus en cloche, éclat de
   gel, tracer de sniper. Traînées et ombres au sol. */
function drawProjectile(p) {
  const iso = tileToIso(p.gx, p.gy, p.gz);
  const groundIso = tileToIso(p.gx, p.gy, 0);
  // Ombre au sol (grossit quand l'obus descend)
  const shadowR = p.type === 'cannon' ? Math.max(3, 8 - p.gz * 2.6) : 3;
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath(); ctx.ellipse(groundIso.x, groundIso.y, shadowR, shadowR * 0.45, 0, 0, Math.PI * 2); ctx.fill();

  const dirIso = tileToIso(p.dirX || 1, p.dirY || 0);
  const ang = Math.atan2(dirIso.y, dirIso.x);
  const projSprite = { archer:'weapon-arrow', cannon:'weapon-shell', frost:'weapon-frost-shard',
    sniper:'weapon-arrow', druid:'weapon-spores', tesla:'weapon-lightning' }[p.type];
  if (projSprite && spriteReady(projSprite)) {
    ctx.save(); ctx.translate(iso.x, iso.y); ctx.rotate(ang);
    drawSprite(projSprite, 0, 10, 34, 20, false);
    ctx.restore();
    return;
  }

  if (p.type === 'sniper') {
    // Tracer lumineux
    if (p.trail.length > 1) {
      ctx.save(); ctx.lineCap = 'round';
      for (let i = 1; i < p.trail.length; i++) {
        const a = tileToIso(p.trail[i - 1].gx, p.trail[i - 1].gy, p.trail[i - 1].gz || p.gz);
        const b = tileToIso(p.trail[i].gx, p.trail[i].gy, p.trail[i].gz || p.gz);
        ctx.globalAlpha = (i / p.trail.length) * 0.75;
        ctx.strokeStyle = '#e6d9ff'; ctx.lineWidth = 2.6;
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      }
      const last = p.trail[p.trail.length - 1];
      const li = tileToIso(last.gx, last.gy, last.gz || p.gz);
      ctx.globalAlpha = 0.9; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(li.x, li.y); ctx.lineTo(iso.x, iso.y); ctx.stroke();
      ctx.restore();
    }
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(iso.x, iso.y, 2.6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(180,150,255,0.55)';
    ctx.beginPath(); ctx.arc(iso.x, iso.y, 5.5, 0, Math.PI * 2); ctx.fill();
    return;
  }

  // Traînée douce pour flèche / gel / obus
  for (let i = 0; i < p.trail.length; i++) {
    const tr = p.trail[i];
    const ti = tileToIso(tr.gx, tr.gy, tr.gz || p.gz);
    ctx.globalAlpha = (tr.life / 0.26) * (p.type === 'cannon' ? 0.16 : 0.4);
    ctx.fillStyle = p.type === 'cannon' ? '#5a524a' : p.color;
    ctx.beginPath();
    ctx.arc(ti.x, ti.y, Math.max(1.4, (p.type === 'cannon' ? 5 : 3.2) - i * 0.3), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  ctx.save(); ctx.translate(iso.x, iso.y); ctx.rotate(ang);
  ctx.strokeStyle = 'rgba(8,14,10,0.92)'; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  if (p.type === 'cannon') {
    const grad = ctx.createRadialGradient(-2, -2.5, 1, 0, 0, 7);
    grad.addColorStop(0, '#6a625a'); grad.addColorStop(0.55, '#38322c'); grad.addColorStop(1, '#1c1916');
    ctx.fillStyle = grad; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(0, 0, 6.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,150,60,0.9)';
    ctx.beginPath(); ctx.arc(-4.5, 0, 1.8 + Math.sin(state.realTime * 30) * 0.5, 0, Math.PI * 2); ctx.fill();
  } else if (p.type === 'druid') {
    const grad = ctx.createRadialGradient(-2,-2,1,0,0,8);
    grad.addColorStop(0,'#e2f8b0'); grad.addColorStop(0.6,'#a8d84a'); grad.addColorStop(1,'#5d8a2a');
    ctx.fillStyle=grad; ctx.lineWidth=1.4;
    ctx.beginPath(); ctx.arc(0,0,6,0,Math.PI*2); ctx.fill(); ctx.stroke();
    ctx.fillStyle='rgba(255,255,255,0.85)';
    for(const [ox,oy] of [[-2,-2],[2.5,0.5],[-0.5,3]]){ctx.beginPath();ctx.arc(ox,oy,1.3,0,Math.PI*2);ctx.fill();}
  } else if (p.type === 'frost') {
    ctx.rotate(state.realTime * 9 + p.gx);
    const grad = ctx.createLinearGradient(0, -8, 0, 8);
    grad.addColorStop(0, '#eafcff'); grad.addColorStop(0.5, '#8fd8e8'); grad.addColorStop(1, '#3f96b4');
    ctx.fillStyle = grad; ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(0, -8.5); ctx.lineTo(3.6, -1.5); ctx.lineTo(5.5, 3); ctx.lineTo(0, 8.5);
    ctx.lineTo(-5.5, 3); ctx.lineTo(-3.6, -1.5);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(0, -8.5); ctx.lineTo(0, 8.5); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-3.6, -1.5); ctx.lineTo(3.6, -1.5); ctx.stroke();
  } else {
    // Flèche : fût, pointe acier, empennage
    ctx.strokeStyle = '#7a5a34'; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.moveTo(-9, 0); ctx.lineTo(6, 0); ctx.stroke();
    ctx.fillStyle = '#cfd8de'; ctx.strokeStyle = 'rgba(8,14,10,0.9)'; ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(11.5, 0); ctx.lineTo(4.5, -3); ctx.lineTo(6.2, 0); ctx.lineTo(4.5, 3);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#b8d488';
    ctx.beginPath();
    ctx.moveTo(-9, 0); ctx.lineTo(-13.5, -4.2); ctx.lineTo(-11, 0); ctx.lineTo(-13.5, 4.2);
    ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  ctx.restore();
}

function drawParticle(pa) {
  const iso = tileToIso(pa.gx, pa.gy, pa.gz);
  const a = Math.max(0, Math.min(1, pa.life / pa.maxLife));
  const base = pa.size * 16;
  ctx.save();
  if (pa.kind === 'smoke') {
    ctx.globalAlpha = a * 0.34;
    ctx.fillStyle = pa.color;
    const r = base * (1.7 - a * 0.8) + 2;
    ctx.beginPath(); ctx.arc(iso.x, iso.y, r, 0, Math.PI * 2); ctx.fill();
  } else if (pa.kind === 'fire') {
    ctx.globalAlpha = a;
    ctx.fillStyle = pa.color;
    ctx.beginPath(); ctx.arc(iso.x, iso.y, base * a + 1, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,236,180,0.9)';
    ctx.beginPath(); ctx.arc(iso.x, iso.y, (base * a + 1) * 0.45, 0, Math.PI * 2); ctx.fill();
  } else if (pa.kind === 'debris' || pa.kind === 'ice') {
    ctx.globalAlpha = Math.min(1, a * 1.4);
    ctx.translate(iso.x, iso.y); ctx.rotate(pa.rot || 0);
    ctx.fillStyle = pa.color;
    const s = base * 0.62 + 1;
    ctx.beginPath();
    if (pa.kind === 'ice') {
      ctx.moveTo(0, -s); ctx.lineTo(s * 0.5, s * 0.6); ctx.lineTo(-s * 0.5, s * 0.6);
    } else {
      ctx.moveTo(-s, -s * 0.4); ctx.lineTo(s * 0.7, -s); ctx.lineTo(s, s * 0.6); ctx.lineTo(-s * 0.5, s);
    }
    ctx.closePath(); ctx.fill();
  } else if (pa.kind === 'soul') {
    const sway = Math.sin(state.realTime * 4 + pa.gx * 3) * 3;
    ctx.globalAlpha = a * 0.85;
    ctx.fillStyle = 'rgba(190,240,214,0.35)';
    ctx.beginPath(); ctx.arc(iso.x + sway, iso.y, base * 1.15, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#eafff2';
    ctx.beginPath();
    ctx.moveTo(iso.x + sway, iso.y - base * 1.5);
    ctx.quadraticCurveTo(iso.x + sway + base * 0.75, iso.y - base * 0.2, iso.x + sway, iso.y + base * 0.8);
    ctx.quadraticCurveTo(iso.x + sway - base * 0.75, iso.y - base * 0.2, iso.x + sway, iso.y - base * 1.5);
    ctx.fill();
  } else if (pa.kind === 'spore' || pa.kind === 'leaf') {
    ctx.globalAlpha = Math.min(1, a * 1.4);
    ctx.translate(iso.x, iso.y); ctx.rotate((pa.rot || 0) + state.realTime * 1.5);
    ctx.fillStyle = pa.color;
    const s = base * 0.7 + 1.2;
    ctx.beginPath();
    ctx.moveTo(0,-s); ctx.quadraticCurveTo(s*0.8,0,0,s); ctx.quadraticCurveTo(-s*0.8,0,0,-s);
    ctx.fill();
  } else if (pa.kind === 'heart') {
    ctx.globalAlpha = Math.min(1, a * 1.5);
    ctx.translate(iso.x, iso.y); ctx.rotate((pa.rot || 0) * 0.4);
    const s = base * 0.75 + 1.5;
    ctx.fillStyle = pa.color;
    ctx.beginPath();
    ctx.moveTo(0, s * 0.9);
    ctx.quadraticCurveTo(-s * 1.3, -s * 0.1, -s * 0.62, -s * 0.72);
    ctx.quadraticCurveTo(-s * 0.2, -s * 1.05, 0, -s * 0.45);
    ctx.quadraticCurveTo(s * 0.2, -s * 1.05, s * 0.62, -s * 0.72);
    ctx.quadraticCurveTo(s * 1.3, -s * 0.1, 0, s * 0.9);
    ctx.fill();
  } else {
    ctx.globalAlpha = a;
    ctx.fillStyle = pa.color;
    ctx.beginPath(); ctx.arc(iso.x, iso.y, base * a + 0.6, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

function drawShockwaves() {
  for (const sw of state.shockwaves) {
    const iso = tileToIso(sw.gx, sw.gy);
    const alpha = sw.life / sw.maxLife;
    ctx.save();
    if (sw.kind === 'flash') {
      ctx.globalAlpha = alpha * 0.5;
      ctx.fillStyle = sw.color;
      ctx.beginPath();
      for (let i = 0; i <= 32; i++) {
        const a = (i / 32) * Math.PI * 2;
        const pp = tileToIso(sw.gx + Math.cos(a) * sw.radius, sw.gy + Math.sin(a) * sw.radius);
        if (i === 0) ctx.moveTo(pp.x, pp.y); else ctx.lineTo(pp.x, pp.y);
      }
      ctx.closePath(); ctx.fill();
      ctx.restore();
      continue;
    }
    ctx.globalAlpha = alpha * 0.85;
    ctx.strokeStyle = sw.color; ctx.lineWidth = 3;
    ctx.beginPath();
    for (let i = 0; i <= 40; i++) {
      const a = (i / 40) * Math.PI * 2;
      const p = tileToIso(sw.gx + Math.cos(a) * sw.radius, sw.gy + Math.sin(a) * sw.radius);
      if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
    }
    ctx.closePath(); ctx.stroke();
    ctx.restore();
  }
}


function drawBiomeZones() {
  for (const zone of state.biomeZones) {
    const iso = tileToIso(zone.x, zone.y);
    const wob = Math.sin(state.realTime * 1.8 + zone.x * 2) * 3;
    ctx.fillStyle = 'rgba(52,120,128,0.55)';
    ctx.strokeStyle = 'rgba(150,225,215,0.75)'; ctx.lineWidth = 1.8 / camera.zoom;
    ctx.beginPath(); ctx.ellipse(iso.x, iso.y, zone.r * 34 + wob, zone.r * 16, 0, 0, Math.PI*2);
    ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(200,245,235,0.5)';
    ctx.beginPath(); ctx.ellipse(iso.x, iso.y, zone.r * 20 + wob, zone.r * 9, 0, 0.5, 2.8); ctx.stroke();
    ctx.fillStyle = 'rgba(220,250,240,0.9)';
    ctx.font = 'bold 11px ui-sans-serif, system-ui'; ctx.textAlign = 'center';
    ctx.fillText('≈ ralenti', iso.x, iso.y + 3);
  }
}
function drawLavaVents() {
  for (const vent of state.lavaVents) {
    const iso = tileToIso(vent.x, vent.y);
    const prog = 1 - Math.max(0, vent.cd) / 6.5;
    ctx.fillStyle = 'rgba(60,28,18,0.9)';
    ctx.beginPath(); ctx.ellipse(iso.x, iso.y, 20, 9, 0, 0, Math.PI*2); ctx.fill();
    ctx.fillStyle = `rgba(255,${100 + Math.round(prog*80)},36,${0.55 + prog*0.45})`;
    ctx.beginPath(); ctx.ellipse(iso.x, iso.y, 13, 5.5, 0, 0, Math.PI*2); ctx.fill();
    ctx.strokeStyle = `rgba(255,140,60,${0.35 + prog*0.6})`; ctx.lineWidth = 2 / camera.zoom;
    ctx.beginPath(); ctx.ellipse(iso.x, iso.y, 1.45 * 34, 1.45 * 16, 0, 0, Math.PI*2); ctx.stroke();
    if (prog > 0.8) {
      ctx.fillStyle = '#ffd98a'; ctx.font = 'bold 12px ui-sans-serif, system-ui'; ctx.textAlign = 'center';
      ctx.fillText('!', iso.x, iso.y - 14);
    }
  }
}
function drawHero() {
  const h = state.hero; if (!h) return;
  const iso = tileToIso(h.x, h.y);
  const x = iso.x, y = iso.y;
  if (h.dead) {
    const left = Math.max(0, Math.ceil(h.respawnAt - state.time));
    const home = tileToIso(h.homeX, h.homeY);
    ctx.save(); ctx.globalAlpha = 0.75;
    ctx.strokeStyle = COL.gold; ctx.lineWidth = 2; ctx.setLineDash([5,4]);
    ctx.beginPath(); ctx.ellipse(home.x, home.y, 17, 8, 0, 0, Math.PI*2); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = COL.goldHi; ctx.font = 'bold 12px ui-sans-serif, system-ui'; ctx.textAlign = 'center';
    ctx.fillText(`♞ ${left} s`, home.x, home.y - 14);
    ctx.restore();
    return;
  }
  const dirIso = tileToIso(Math.cos(h.angle), Math.sin(h.angle));
  const flip = dirIso.x < 0 ? -1 : 1;
  const walk = h.moving ? Math.sin(h.walkPhase) : 0;
  const bob = h.moving ? Math.abs(Math.cos(h.walkPhase)) * 2.4 : Math.sin(state.realTime * 2) * 0.8;
  // Portée du combo quand on inspecte le Gardien
  if (state.selectedHero) drawRangeCircle(h.x, h.y, 1.7, 'rgba(255,217,138,0.75)');
  // I-frames du dash : anneau clair
  if (state.time < h.iframeUntil) {
    groundEllipse(h.x, h.y, 0.62, 'rgba(255,246,218,0.9)', 2.6);
  }
  if (state.rally && state.time < state.rally.until) {
    const pulse = 0.5 + Math.sin(state.realTime * 5) * 0.5;
    ctx.strokeStyle = `rgba(255,217,138,${0.35 + pulse*0.4})`; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.ellipse(x, y + 2, 3.2 * 32, 3.2 * 15, 0, 0, Math.PI*2); ctx.stroke();
  }
  ctx.fillStyle = 'rgba(0,0,0,0.42)';
  ctx.beginPath(); ctx.ellipse(x + 3, y + 3, 16, 6.5, 0, 0, Math.PI*2); ctx.fill();
  ctx.strokeStyle = currentCosmetic().aura; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.ellipse(x, y + 2, 15, 6.5, 0, 0, Math.PI*2); ctx.stroke();
  if (drawSprite(spriteForHero(h), x, y + 3 - bob, 72, 92, flip < 0)) {
    const bw2 = 38, ratio2 = Math.max(0, h.hp / h.maxHp);
    ctx.fillStyle = 'rgba(8,14,10,0.85)'; ctx.fillRect(x - bw2/2 - 1, y - 102, bw2 + 2, 6);
    ctx.fillStyle = ratio2 > 0.35 ? '#8fd45c' : '#e05050';
    ctx.fillRect(x - bw2/2, y - 101, bw2 * ratio2, 4);
    return;
  }
  ctx.save(); ctx.translate(x, y - bob); ctx.scale(flip * 1.34, 1.34);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  // Cape
  const capeWave = Math.sin(state.realTime * 3.2 + h.walkPhase * 0.4) * 3;
  ctx.fillStyle = currentCosmetic().cape; ctx.strokeStyle = COL.outline; ctx.lineWidth = 1.8;
  ctx.beginPath(); ctx.moveTo(-4, -34); ctx.quadraticCurveTo(-17, -22 + capeWave, -14, -2);
  ctx.quadraticCurveTo(-7, -7, -3, -3); ctx.closePath(); ctx.fill(); ctx.stroke();
  // Jambes en marche
  ctx.strokeStyle = '#3c4652'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(0, -14); ctx.lineTo(walk * 7, -1); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, -14); ctx.lineTo(-walk * 7, -1); ctx.stroke();
  ctx.fillStyle = '#2c241c';
  ctx.beginPath(); ctx.ellipse(walk * 7 + 2, -1, 4.4, 2.4, 0, 0, Math.PI*2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(-walk * 7 + 2, -1, 4.4, 2.4, 0, 0, Math.PI*2); ctx.fill();
  // Torse armure + tabard
  ctx.fillStyle = '#5c6c7c'; ctx.strokeStyle = COL.outline; ctx.lineWidth = 1.8;
  ctx.beginPath(); ctx.moveTo(-8, -15); ctx.lineTo(-7, -33); ctx.quadraticCurveTo(0, -37, 7, -33);
  ctx.lineTo(8, -15); ctx.quadraticCurveTo(0, -11, -8, -15); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#f4c454';
  ctx.beginPath(); ctx.moveTo(-3.4, -34); ctx.lineTo(3.4, -34); ctx.lineTo(2.4, -15);
  ctx.lineTo(0, -18); ctx.lineTo(-2.4, -15); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#0d1418';
  ctx.beginPath(); ctx.moveTo(0, -31); ctx.lineTo(2.2, -27); ctx.lineTo(0, -23); ctx.lineTo(-2.2, -27);
  ctx.closePath(); ctx.fill();
  // Bouclier
  ctx.fillStyle = '#8a6a34'; ctx.strokeStyle = COL.outline; ctx.lineWidth = 1.8;
  ctx.beginPath(); ctx.moveTo(-11, -32); ctx.lineTo(-4, -32); ctx.lineTo(-4.6, -18);
  ctx.quadraticCurveTo(-7.5, -13, -10.4, -18); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#f4c454'; ctx.beginPath(); ctx.arc(-7.5, -25, 2.4, 0, Math.PI*2); ctx.fill();
  // Tête + casque à plume
  ctx.fillStyle = '#e8c39a'; ctx.strokeStyle = COL.outline; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.arc(1, -40, 6.4, 0, Math.PI*2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#aebac4';
  ctx.beginPath(); ctx.arc(1, -41.5, 6.8, Math.PI * 0.95, Math.PI * 2.05); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillRect(-5.8, -42.5, 13.6, 2.6);
  ctx.strokeStyle = '#d84a5c'; ctx.lineWidth = 3.4;
  ctx.beginPath(); ctx.moveTo(-3, -47);
  ctx.quadraticCurveTo(-9, -52 + capeWave * 0.4, -14, -48 + capeWave); ctx.stroke();
  ctx.fillStyle = '#1c2228'; ctx.beginPath(); ctx.arc(4.2, -39.5, 1.15, 0, Math.PI*2); ctx.fill();
  // Lance : repos ou frappe
  const swing = h.attackAnim > 0 ? Math.sin((1 - h.attackAnim) * Math.PI) : 0;
  ctx.save(); ctx.translate(7, -29); ctx.rotate(-0.5 + swing * 1.15);
  ctx.strokeStyle = '#6a4c2e'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(-4, 12); ctx.lineTo(13, -22); ctx.stroke();
  ctx.fillStyle = '#e8f2f6'; ctx.strokeStyle = COL.outline; ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.moveTo(13, -30); ctx.lineTo(16.5, -20); ctx.lineTo(10.5, -19);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#f4c454'; ctx.fillRect(9.5, -19.5, 5, 2.6);
  ctx.restore();
  if (swing > 0.25) {
    ctx.strokeStyle = `rgba(255,230,160,${swing * 0.85})`; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(9, -28, 21, -1.5 + swing, -0.1 + swing); ctx.stroke();
  }
  if (h.hitFlash > 0) {
    ctx.globalAlpha = Math.min(0.6, h.hitFlash * 4); ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.ellipse(0, -26, 13, 22, 0, 0, Math.PI*2); ctx.fill(); ctx.globalAlpha = 1;
  }
  ctx.restore();
  // Barre de PV + niveau
  const bw = 34, ratio = Math.max(0, h.hp / h.maxHp);
  ctx.fillStyle = 'rgba(8,14,10,0.85)'; ctx.fillRect(x - bw/2 - 1, y - 72, bw + 2, 6);
  ctx.fillStyle = ratio > 0.35 ? '#8fd45c' : '#e05050';
  ctx.fillRect(x - bw/2, y - 71, bw * ratio, 4);
  ctx.fillStyle = COL.goldHi; ctx.font = 'bold 10px ui-sans-serif, system-ui'; ctx.textAlign = 'center';
  ctx.fillText(`♞ Niv.${h.level}`, x, y - 76);
}
function drawWeatherFx() {
  const w = state.weather;
  if (w === 'rain') {
    ctx.strokeStyle = 'rgba(165,205,235,0.55)'; ctx.lineWidth = 1.3; ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i < 64; i++) {
      const x = (hash(i*3,7) * (view.w + 80) + state.realTime * 130) % (view.w + 80) - 40;
      const y = (hash(i*7,3) * view.h + state.realTime * 430) % view.h;
      ctx.moveTo(x, y); ctx.lineTo(x - 4, y + 13);
    }
    ctx.stroke();
  } else if (w === 'fog') {
    for (let i = 0; i < 9; i++) {
      const x = ((hash(i*11,5) * view.w + state.realTime * (10 + i*2)) % (view.w + 220)) - 110;
      const y = hash(i*5,9) * view.h;
      ctx.fillStyle = 'rgba(205,220,224,0.13)';
      ctx.beginPath(); ctx.ellipse(x, y, 105, 24, 0, 0, Math.PI*2); ctx.fill();
    }
  } else if (w === 'wind' || state.gust) {
    ctx.strokeStyle = 'rgba(220,240,235,0.5)'; ctx.lineWidth = 1.6; ctx.lineCap = 'round';
    for (let i = 0; i < 16; i++) {
      const x = ((hash(i*13,2) * (view.w + 160) + state.realTime * 260) % (view.w + 160)) - 80;
      const y = hash(i*3,11) * view.h;
      ctx.beginPath(); ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + 26, y - 5, x + 52, y + 1); ctx.stroke();
    }
  } else if (w === 'moon') {
    const mx = view.w - 52, my = 52;
    ctx.fillStyle = 'rgba(240,244,220,0.16)';
    ctx.beginPath(); ctx.arc(mx, my, 30, 0, Math.PI*2); ctx.fill();
    ctx.fillStyle = '#f2f0d8';
    ctx.beginPath(); ctx.arc(mx, my, 17, 0, Math.PI*2); ctx.fill();
    ctx.fillStyle = 'rgba(200,202,180,0.8)';
    for (const [ox,oy,r] of [[-5,-3,3.4],[5,4,2.6],[3,-7,2]]) {
      ctx.beginPath(); ctx.arc(mx+ox, my+oy, r, 0, Math.PI*2); ctx.fill();
    }
  }
  if (levelBiome(state.levelIdx) === 'snow') {
    ctx.fillStyle = 'rgba(245,250,252,0.85)';
    for (let i = 0; i < 46; i++) {
      const x = (hash(i*7,13) * view.w + Math.sin(state.realTime + i) * 14 + state.realTime * 22) % view.w;
      const y = (hash(i*11,7) * view.h + state.realTime * 52) % view.h;
      ctx.beginPath(); ctx.arc(x, y, 1.6 + hash(i,3)*1.6, 0, Math.PI*2); ctx.fill();
    }
  }
}
function drawComboHud() {
  let y = state.phase === 'assault' ? 202 : 142;
  if (state.combo >= 5) {
    const mult = 1 + Math.min(0.36, Math.floor(state.combo / 5) * 0.06);
    const label = `COMBO ×${state.combo} · or ×${mult.toFixed(1).replace('.', ',')}`;
    ctx.font = 'bold 13px ui-sans-serif, system-ui'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    const tw = ctx.measureText(label).width;
    ctx.fillStyle = 'rgba(38,30,10,0.9)'; ctx.strokeStyle = COL.gold; ctx.lineWidth = 1.5;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(6, y, tw + 28, 27, 13); else ctx.rect(6, y, tw + 28, 27);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = COL.goldHi; ctx.fillText(label, 16, y + 14);
    ctx.fillStyle = 'rgba(244,196,84,0.75)';
    ctx.fillRect(14, y + 22, (tw + 4) * Math.max(0, state.comboTimer / 1.5), 2.4);
    y += 34;
  }
  if (state.achievementToast && state.realTime < state.achievementToast.until) {
    const label = state.achievementToast.text;
    ctx.font = 'bold 12.5px ui-sans-serif, system-ui'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    const tw = Math.min(view.w - 130, ctx.measureText(label).width);
    ctx.fillStyle = 'rgba(20,34,26,0.92)'; ctx.strokeStyle = '#8fd45c'; ctx.lineWidth = 1.5;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(6, y, tw + 20, 27, 13); else ctx.rect(6, y, tw + 20, 27);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#d8f4c8'; ctx.fillText(label, 16, y + 14);
  }
}

function drawHealthBars() {
  for (const e of state.enemies) {
    if (e.dead || e.hp >= e.maxHp) continue;
    const pos = enemyPos(e);
    const screen = tileToScreen(pos.x, pos.y, e.flying ? 0.55 : 0);
    const r = e.def.r * ENEMY_PX * camera.zoom;
    const ratio = Math.max(0, e.hp / e.maxHp);
    const barW = Math.max(15, r * 1.65);
    const barH = e.type === 'boss' ? 5 : 3.5;
    const barX = screen.x - barW / 2;
    const barY = screen.y - r * 2.35 - barH - 4;
    ctx.fillStyle = 'rgba(10,18,24,0.9)';
    ctx.fillRect(barX - 1, barY - 1, barW + 2, barH + 2);
    ctx.fillStyle = (e.elite || e.giant) ? COL.goldHi : ratio > 0.5 ? COL.olive : ratio > 0.25 ? COL.gold : COL.heart;
    ctx.fillRect(barX, barY, barW * ratio, barH);
    if (e.shieldMax > 0 && e.shield > 0) {
      ctx.fillStyle = 'rgba(10,18,24,0.9)'; ctx.fillRect(barX-1, barY-barH-3, barW+2, barH+1);
      ctx.fillStyle = '#7ac8f0'; ctx.fillRect(barX, barY-barH-2, barW * (e.shield/e.shieldMax), barH-1);
    }
  }
}

function drawFloatingTexts() {
  for (const ft of state.floatingTexts) {
    const screen = tileToScreen(ft.gx, ft.gy, ft.gz);
    const a = Math.max(0, ft.life / ft.maxLife);
    ctx.globalAlpha = Math.min(1, a * 1.6);
    ctx.font = `bold ${ft.size}px ui-sans-serif, system-ui`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.strokeStyle = 'rgba(10,18,24,0.9)'; ctx.lineWidth = 4;
    ctx.strokeText(ft.text, screen.x, screen.y);
    ctx.fillStyle = ft.color;
    ctx.fillText(ft.text, screen.x, screen.y);
  }
  ctx.globalAlpha = 1;
}

function drawBanner() {
  if (!state.banner) return;
  const elapsed = state.realTime - state.banner.start;
  const total = state.banner.duration;
  if (elapsed > total) return;
  let alpha, yOff;
  if (elapsed < 0.3) { alpha = elapsed / 0.3; yOff = (1 - elapsed / 0.3) * -30; }
  else if (elapsed < total - 0.4) { alpha = 1; yOff = 0; }
  else { alpha = 1 - (elapsed - (total - 0.4)) / 0.4; yOff = ((elapsed - (total - 0.4)) / 0.4) * -30; }
  const cx = view.w / 2, cy = Math.max(190, view.h * 0.34) + yOff;
  ctx.save(); ctx.globalAlpha = alpha;
  ctx.fillStyle = 'rgba(14,26,19,0.9)'; ctx.strokeStyle = 'rgba(232,196,118,0.8)'; ctx.lineWidth = 1.5;
  const bw = Math.min(view.w - 40, 280), bh = 80;
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(cx - bw / 2, cy - bh / 2, bw, bh, 20);
  else ctx.rect(cx - bw / 2, cy - bh / 2, bw, bh);
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#f6dc9a'; ctx.font = '700 27px Georgia, serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(state.banner.text, cx, cy - 12);
  ctx.fillStyle = '#e6dcc0';
  let subSize = 14;
  ctx.font = `600 ${subSize}px ui-sans-serif, system-ui`;
  while (subSize > 10 && ctx.measureText(state.banner.sub).width > bw - 24) {
    subSize -= 1; ctx.font = `600 ${subSize}px ui-sans-serif, system-ui`;
  }
  ctx.fillText(state.banner.sub, cx, cy + 19);
  ctx.restore();
}

function drawHint() {
  // Le guidage vit dans le bandeau de mode et la barre d'action ;
  // le canvas ne montre que les retours ponctuels (refus, info).
  if (state.gameOver || !state.tapFeedback || state.realTime >= state.tapFeedback.until) return;
  const hint = state.tapFeedback.text;
  ctx.font = '800 14px ui-sans-serif, system-ui';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const maxW = Math.min(view.w * 0.84, 420);
  const words = hint.split(' '); const lines = [''];
  for (const word of words) {
    const trial = lines[lines.length - 1] ? lines[lines.length - 1] + ' ' + word : word;
    if (ctx.measureText(trial).width > maxW - 32 && lines.length < 2) lines.push(word);
    else lines[lines.length - 1] = trial;
  }
  const bw = Math.min(maxW, Math.max(...lines.map(l => ctx.measureText(l).width)) + 32);
  const bh = lines.length > 1 ? 58 : 40;
  const bx = (view.w - bw) / 2, by = Math.max(150, view.h - 300);
  ctx.fillStyle = 'rgba(20,32,24,0.92)';
  ctx.strokeStyle = 'rgba(232,196,118,0.65)'; ctx.lineWidth = 1.5;
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(bx, by, bw, bh, 20);
  else ctx.rect(bx, by, bw, bh);
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#f2e8d2';
  lines.forEach((l, i) => ctx.fillText(l, bx + bw / 2, by + bh / 2 + (i - (lines.length - 1) / 2) * 18));
}

