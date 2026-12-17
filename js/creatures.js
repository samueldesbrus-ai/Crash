/* NOYAU — créatures ennemies dessinées en vectoriel animé. */
function drawEnemy(e, pos) {
  const ground = tileToIso(pos.x, pos.y);
  const iso = tileToIso(pos.x, pos.y, e.flying ? 0.55 : 0);
  const x = iso.x, y = iso.y;
  const def = e.def;
  const r = def.r * ENEMY_PX * (e.giant ? 1.45 : e.elite ? 1.18 : 1);
  const dirIso = tileToIso(Math.cos(pos.angle), Math.sin(pos.angle));
  const face = Math.atan2(dirIso.y, dirIso.x);
  const flip = Math.cos(face) < 0 ? -1 : 1;
  const t = state.realTime;
  const walk = e.age * (e.type === 'fast' ? 13 : e.type === 'swarm' ? 17 : 7.5);
  const slowed = state.time < e.slowUntil;

  creatureShadow(ground.x, ground.y, r, e.flying);
  if (e.elite || e.giant) {
    const pulse = 0.6 + Math.sin(state.realTime * 4 + e.age * 3) * 0.4;
    ctx.strokeStyle = e.giant ? `rgba(255,90,50,${0.6+pulse*0.4})` : `rgba(244,196,84,${0.55+pulse*0.45})`;
    ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.ellipse(ground.x, ground.y + 2, r*1.25, r*0.5, 0, 0, Math.PI*2); ctx.stroke();
    ctx.fillStyle = e.giant ? '#ff8a5c' : COL.goldHi;
    ctx.font = 'bold 13px ui-sans-serif, system-ui'; ctx.textAlign = 'center';
    ctx.fillText(e.giant ? '♛' : '★', ground.x, ground.y - r*2.05);
  }
  if (state.time < e.rootUntil) {
    ctx.strokeStyle = '#5c7a34'; ctx.lineWidth = 3; ctx.lineCap = 'round';
    for (let i = 0; i < 5; i++) {
      const a = i * 1.26 + e.age;
      ctx.beginPath();
      ctx.moveTo(ground.x + Math.cos(a)*r*0.9, ground.y + 2);
      ctx.quadraticCurveTo(ground.x + Math.cos(a)*r*0.5, ground.y - r*0.7,
        ground.x + Math.cos(a + 0.7)*r*0.35, ground.y - r*0.25);
      ctx.stroke();
    }
  }

  // Sprite individuel si disponible (repli vectoriel sinon).
  // L'ombre, les auras et les flashes restent gérés par le moteur.
  if (drawSprite(spriteForEnemy(e), x, ground.y + 3, r * 3.1, r * 3.6, flip < 0)) {
    if (e.hitFlash > 0) {
      ctx.save(); ctx.globalAlpha = Math.min(0.55, e.hitFlash * 5);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.ellipse(x, y - r * 0.7, r * 1.05, r * 1.25, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    return;
  }
  const spawnScale = Math.min(1, e.age * 4);
  const bounce = spawnScale < 1 ? 1 + 0.25 * Math.sin(spawnScale * Math.PI) : 1;
  const bob = e.flying ? Math.sin(t * 6 + e.age * 4) * 2.2
            : Math.abs(Math.sin(walk)) * (e.type === 'boss' || e.type === 'armored' ? 1.1 : 1.8);

  ctx.save();
  ctx.translate(x, y - r * 0.5 - bob);
  ctx.scale(bounce, bounce);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(8,14,10,0.92)';

  if (e.type === 'swarm') drawSwarmBeetle(r, face, walk, t + e.age);
  else if (e.type === 'fast') drawFastWolf(r, face, walk);
  else if (e.type === 'armored') drawArmoredColossus(r, flip, walk);
  else if (e.type === 'flying') drawFlyingBat(r, flip, t, e.age);
  else if (e.type === 'boss') drawBossOgre(r, flip, walk, t);
  else if (e.type === 'healer') drawHealerMoth(r, flip, t, e.age);
  else if (e.type === 'splitter') drawSplitterShroom(r, flip, walk, t);
  else if (e.type === 'mini') drawMiniSlime(r, flip, walk);
  else if (e.type === 'shielded') drawShieldTurtle(r, flip, walk);

  // Lumière rasante chaude : le haut des créatures accroche la lumière.
  ctx.strokeStyle = 'rgba(255,226,170,0.4)'; ctx.lineWidth = Math.max(1.4, r * 0.09);
  ctx.beginPath(); ctx.ellipse(0, -r * 0.18, r * 0.92, r * 0.8, 0, Math.PI * 1.12, Math.PI * 1.72); ctx.stroke();
  // Flash de dégât : voile blanc bref sur le corps.
  if (e.hitFlash > 0) {
    ctx.globalAlpha = Math.min(0.65, e.hitFlash * 5);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.ellipse(0, -r * 0.15, r * 0.95, r * 0.85, 0, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
  }
  // Poison : teinte verte, bulles, piles.
  if (e.poison.length) {
    ctx.fillStyle = 'rgba(140,220,80,0.20)';
    ctx.beginPath(); ctx.ellipse(0,-r*0.1,r*1.1,r*0.95,0,0,Math.PI*2); ctx.fill();
    ctx.fillStyle = '#a8d84a';
    for (let i=0;i<Math.min(5,e.poison.length);i++){
      ctx.beginPath(); ctx.arc(-r*0.5+i*r*0.25, -r*1.25, Math.max(1.8,r*0.1), 0, Math.PI*2); ctx.fill();
    }
    for (let i=0;i<4;i++){
      const bx = Math.sin(t*3+i*2+e.age)*r*0.7, by = -r*0.5 - ((t*0.7+i*0.27)%1)*r*0.8;
      ctx.globalAlpha=0.7; ctx.beginPath(); ctx.arc(bx,by,Math.max(1.4,r*0.09),0,Math.PI*2); ctx.fill(); ctx.globalAlpha=1;
    }
  }
  // Bouclier : bulle visible, intensité selon charge.
  if (e.shield > 0) {
    const ratio = e.shield / e.shieldMax;
    ctx.fillStyle = `rgba(120,200,240,${0.10+ratio*0.14})`;
    ctx.strokeStyle = `rgba(160,225,255,${0.45+ratio*0.5})`; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(0,-r*0.15,r*1.28,r*1.18,0,0,Math.PI*2); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth=1.6;
    ctx.beginPath(); ctx.ellipse(0,-r*0.15,r*1.28,r*1.18,0,-2.4,-1.5); ctx.stroke();
  }
  // Soigneur : aura pulsante.
  if (e.type === 'healer') {
    const pulse = 0.5 + Math.sin(t*3.2)*0.5;
    ctx.strokeStyle = `rgba(120,240,160,${0.25+pulse*0.4})`; ctx.lineWidth=2;
    ctx.beginPath(); ctx.ellipse(0,r*0.55,r*(1.5+pulse*0.5),r*0.55,0,0,Math.PI*2); ctx.stroke();
  }
  // Gel : cristaux de glace accrochés au corps.
  if (slowed) {
    ctx.fillStyle = 'rgba(168,226,240,0.9)';
    ctx.strokeStyle = 'rgba(70,140,170,0.9)'; ctx.lineWidth = 1.1;
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.6;
      const cx = Math.cos(a) * r * 0.85, cy = Math.sin(a) * r * 0.7 - r * 0.15;
      const s = r * (0.22 + (i % 2) * 0.1);
      ctx.beginPath();
      ctx.moveTo(cx, cy - s); ctx.lineTo(cx + s * 0.45, cy + s * 0.4);
      ctx.lineTo(cx - s * 0.45, cy + s * 0.4); ctx.closePath();
      ctx.fill(); ctx.stroke();
    }
    ctx.fillStyle = 'rgba(120,200,225,0.16)';
    ctx.beginPath(); ctx.ellipse(0, -r * 0.1, r * 1.15, r, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

/* Essaim : scarabée des mousses, carapace segmentée, six pattes, mandibules. */
function drawSwarmBeetle(r, face, walk, t) {
  ctx.save(); ctx.rotate(face);
  // Pattes qui trottinent
  ctx.strokeStyle = '#2e2416'; ctx.lineWidth = Math.max(1.6, r * 0.16);
  for (const side of [-1, 1]) for (let i = 0; i < 3; i++) {
    const lx = r * (0.45 - i * 0.42);
    const swing = Math.sin(walk + i * 2.1 + (side > 0 ? Math.PI : 0)) * r * 0.22;
    ctx.beginPath();
    ctx.moveTo(lx, side * r * 0.45);
    ctx.lineTo(lx + swing - r * 0.1, side * r * 0.95);
    ctx.lineTo(lx + swing + r * 0.18, side * r * 1.12);
    ctx.stroke();
  }
  // Abdomen segmenté
  const grad = ctx.createRadialGradient(-r * 0.2, -r * 0.3, r * 0.2, 0, 0, r * 1.25);
  grad.addColorStop(0, '#8ba04c'); grad.addColorStop(0.6, '#5f7434'); grad.addColorStop(1, '#3d5024');
  ctx.fillStyle = grad; ctx.strokeStyle = 'rgba(8,14,10,0.92)'; ctx.lineWidth = Math.max(1.5, r * 0.13);
  ctx.beginPath(); ctx.ellipse(-r * 0.12, 0, r * 0.95, r * 0.72, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = 'rgba(30,42,18,0.75)'; ctx.lineWidth = Math.max(1.2, r * 0.1);
  for (let i = 0; i < 3; i++) {
    const sx = -r * (0.05 + i * 0.34);
    ctx.beginPath(); ctx.ellipse(sx, 0, r * 0.16, r * (0.66 - i * 0.1), 0, -1.2, 1.2); ctx.stroke();
  }
  // Élytres entrouverts
  ctx.strokeStyle = 'rgba(24,34,14,0.9)'; ctx.lineWidth = Math.max(1.4, r * 0.11);
  ctx.beginPath(); ctx.moveTo(r * 0.55, 0); ctx.quadraticCurveTo(-r * 0.2, r * 0.1, -r * 1.0, r * 0.06); ctx.stroke();
  // Tête, mandibules, antennes
  ctx.fillStyle = '#46592a';
  ctx.beginPath(); ctx.ellipse(r * 0.72, 0, r * 0.42, r * 0.4, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = '#241a0e'; ctx.lineWidth = Math.max(1.6, r * 0.15);
  for (const side of [-1, 1]) {
    const chomp = Math.sin(t * 9 + side) * r * 0.07;
    ctx.beginPath();
    ctx.moveTo(r * 1.02, side * r * 0.18);
    ctx.quadraticCurveTo(r * 1.3, side * (r * 0.3 + chomp), r * 1.38, side * (r * 0.1 + chomp));
    ctx.stroke();
    ctx.lineWidth = Math.max(1.1, r * 0.09);
    ctx.beginPath();
    ctx.moveTo(r * 0.85, side * r * 0.3);
    ctx.quadraticCurveTo(r * 1.25, side * r * 0.62, r * 1.45, side * r * 0.55 + Math.sin(t * 7 + side * 2) * r * 0.08);
    ctx.stroke();
    ctx.lineWidth = Math.max(1.6, r * 0.15);
  }
  // Yeux ambrés (trois, façon insecte)
  ctx.fillStyle = '#ffb84d';
  for (const [ex, ey, er] of [[0.86, -0.2, 0.13], [0.86, 0.2, 0.13], [0.98, 0, 0.1]]) {
    ctx.beginPath(); ctx.arc(r * ex, r * ey, Math.max(1.3, r * er), 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

/* Rapide : loup sombre élancé, crinière, queue en panache, galop. */
function drawFastWolf(r, face, walk) {
  ctx.save(); ctx.rotate(face);
  const gallop = Math.sin(walk);
  // Queue en panache
  ctx.fillStyle = '#4a3421'; ctx.strokeStyle = 'rgba(8,14,10,0.92)'; ctx.lineWidth = Math.max(1.4, r * 0.11);
  ctx.beginPath();
  ctx.moveTo(-r * 0.95, -r * 0.1);
  ctx.quadraticCurveTo(-r * 1.65, -r * (0.5 + gallop * 0.12), -r * 1.8, r * 0.12);
  ctx.quadraticCurveTo(-r * 1.35, r * 0.3, -r * 0.9, r * 0.25);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  // Pattes (galop : avant/arrière en opposition)
  ctx.strokeStyle = '#3a2a1a'; ctx.lineWidth = Math.max(2, r * 0.2);
  const leg = (hx, phase) => {
    const sw = Math.sin(walk + phase) * r * 0.5;
    ctx.beginPath();
    ctx.moveTo(hx, r * 0.32);
    ctx.lineTo(hx + sw * 0.5, r * 0.72);
    ctx.lineTo(hx + sw, r * 1.02);
    ctx.stroke();
  };
  leg(r * 0.55, 0); leg(r * 0.4, 0.7); leg(-r * 0.6, Math.PI); leg(-r * 0.75, Math.PI + 0.7);
  // Corps élancé
  const grad = ctx.createLinearGradient(0, -r * 0.7, 0, r * 0.6);
  grad.addColorStop(0, '#7d5636'); grad.addColorStop(0.55, '#5d3f26'); grad.addColorStop(1, '#402b18');
  ctx.fillStyle = grad; ctx.strokeStyle = 'rgba(8,14,10,0.92)'; ctx.lineWidth = Math.max(1.5, r * 0.12);
  ctx.beginPath();
  ctx.moveTo(-r * 1.05, -r * 0.12);
  ctx.quadraticCurveTo(-r * 0.5, -r * 0.62, r * 0.25, -r * 0.58);
  ctx.quadraticCurveTo(r * 0.85, -r * 0.52, r * 0.95, -r * 0.18);
  ctx.quadraticCurveTo(r * 0.7, r * 0.42, r * 0.1, r * 0.48);
  ctx.quadraticCurveTo(-r * 0.65, r * 0.5, -r * 1.05, -r * 0.12);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  // Crinière sombre sur le dos
  ctx.fillStyle = '#33241a';
  ctx.beginPath();
  ctx.moveTo(-r * 0.7, -r * 0.45);
  for (let i = 0; i < 5; i++) {
    const mx = -r * 0.7 + i * r * 0.34;
    ctx.lineTo(mx + r * 0.14, -r * (0.78 - Math.abs(i - 2) * 0.07));
    ctx.lineTo(mx + r * 0.3, -r * 0.5);
  }
  ctx.quadraticCurveTo(r * 0.4, -r * 0.28, -r * 0.2, -r * 0.3);
  ctx.quadraticCurveTo(-r * 0.6, -r * 0.3, -r * 0.7, -r * 0.45);
  ctx.closePath(); ctx.fill();
  // Tête : museau, oreilles pointues, crocs
  ctx.fillStyle = '#6b4a2e'; ctx.strokeStyle = 'rgba(8,14,10,0.92)'; ctx.lineWidth = Math.max(1.4, r * 0.11);
  ctx.beginPath();
  ctx.moveTo(r * 0.72, -r * 0.55);
  ctx.lineTo(r * 0.88, -r * 0.98); ctx.lineTo(r * 1.02, -r * 0.6);
  ctx.lineTo(r * 1.5, -r * 0.22); ctx.lineTo(r * 1.56, r * 0.02);
  ctx.lineTo(r * 1.18, r * 0.2); ctx.lineTo(r * 0.78, r * 0.34);
  ctx.quadraticCurveTo(r * 0.58, -r * 0.1, r * 0.72, -r * 0.55);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#241a10';
  ctx.beginPath(); ctx.ellipse(r * 1.5, -r * 0.08, r * 0.1, r * 0.09, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f2ead8';
  ctx.beginPath();
  ctx.moveTo(r * 1.3, r * 0.1); ctx.lineTo(r * 1.22, r * 0.3); ctx.lineTo(r * 1.12, r * 0.12);
  ctx.closePath(); ctx.fill();
  // Œil ambré
  ctx.fillStyle = '#ffb84d';
  ctx.beginPath(); ctx.arc(r * 1.02, -r * 0.34, Math.max(1.5, r * 0.11), 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#1a1208';
  ctx.beginPath(); ctx.arc(r * 1.04, -r * 0.34, Math.max(0.8, r * 0.05), 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

/* Blindé : colosse en armure, plaques rivetées, heaume à fente. */
function drawArmoredColossus(r, flip, walk) {
  const step = Math.sin(walk);
  const sway = step * r * 0.06;
  ctx.save(); ctx.translate(sway, 0); ctx.scale(flip, 1);
  // Jambes lourdes
  ctx.fillStyle = '#4c4238'; ctx.strokeStyle = 'rgba(8,14,10,0.92)'; ctx.lineWidth = Math.max(1.6, r * 0.12);
  for (const side of [-1, 1]) {
    const lift = Math.max(0, Math.sin(walk + (side > 0 ? 0 : Math.PI))) * r * 0.14;
    ctx.beginPath();
    ctx.moveTo(side * r * 0.34 - r * 0.2, r * 0.42);
    ctx.lineTo(side * r * 0.34 + r * 0.2, r * 0.42);
    ctx.lineTo(side * r * 0.38 + r * 0.24, r * 1.02 - lift);
    ctx.lineTo(side * r * 0.38 - r * 0.28, r * 1.02 - lift);
    ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  // Bras massifs qui balancent
  for (const side of [-1, 1]) {
    const swing = Math.sin(walk + (side > 0 ? Math.PI : 0)) * r * 0.18;
    ctx.fillStyle = '#5d6a78';
    ctx.beginPath();
    ctx.ellipse(side * r * 0.92, r * 0.05 + swing * 0.4, r * 0.3, r * 0.52, side * 0.25, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#3f4a56';
    ctx.beginPath(); ctx.arc(side * r * 1.0, r * 0.55 + swing, r * 0.26, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
  // Torse : plaques d'acier superposées
  const grad = ctx.createLinearGradient(-r, -r, r, r);
  grad.addColorStop(0, '#93a3b4'); grad.addColorStop(0.5, '#68788a'); grad.addColorStop(1, '#47545f');
  ctx.fillStyle = grad; ctx.lineWidth = Math.max(1.8, r * 0.13);
  ctx.beginPath();
  ctx.moveTo(-r * 0.78, -r * 0.55);
  ctx.quadraticCurveTo(0, -r * 0.85, r * 0.78, -r * 0.55);
  ctx.lineTo(r * 0.66, r * 0.55);
  ctx.quadraticCurveTo(0, r * 0.78, -r * 0.66, r * 0.55);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = 'rgba(28,36,44,0.8)'; ctx.lineWidth = Math.max(1.3, r * 0.09);
  for (let i = 0; i < 3; i++) {
    const py = -r * 0.28 + i * r * 0.34;
    ctx.beginPath(); ctx.moveTo(-r * (0.72 - i * 0.05), py);
    ctx.quadraticCurveTo(0, py + r * 0.16, r * (0.72 - i * 0.05), py); ctx.stroke();
  }
  ctx.beginPath(); ctx.moveTo(0, -r * 0.72); ctx.lineTo(0, r * 0.66); ctx.stroke();
  // Rivets
  ctx.fillStyle = '#c8d4de';
  for (const [rx, ry] of [[-0.58,-0.42],[0.58,-0.42],[-0.62,0.05],[0.62,0.05],[-0.5,0.5],[0.5,0.5]]) {
    ctx.beginPath(); ctx.arc(r * rx, r * ry, Math.max(1.2, r * 0.07), 0, Math.PI * 2); ctx.fill();
  }
  // Épaulières
  ctx.fillStyle = '#7c8c9e'; ctx.strokeStyle = 'rgba(8,14,10,0.92)'; ctx.lineWidth = Math.max(1.6, r * 0.12);
  for (const side of [-1, 1]) {
    ctx.beginPath(); ctx.ellipse(side * r * 0.82, -r * 0.52, r * 0.36, r * 0.3, side * 0.4, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
  }
  // Heaume à crête, fente lumineuse
  ctx.fillStyle = '#5d6a78';
  ctx.beginPath();
  ctx.moveTo(-r * 0.42, -r * 0.62);
  ctx.quadraticCurveTo(-r * 0.44, -r * 1.28, 0, -r * 1.34);
  ctx.quadraticCurveTo(r * 0.44, -r * 1.28, r * 0.42, -r * 0.62);
  ctx.quadraticCurveTo(0, -r * 0.48, -r * 0.42, -r * 0.62);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#8a3b2c';
  ctx.beginPath();
  ctx.moveTo(-r * 0.1, -r * 1.3);
  ctx.quadraticCurveTo(r * 0.05, -r * 1.62, r * 0.34, -r * 1.5);
  ctx.quadraticCurveTo(r * 0.16, -r * 1.3, r * 0.12, -r * 1.22);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffd76a';
  ctx.fillRect(-r * 0.3, -r * 0.98, r * 0.6, Math.max(2.2, r * 0.13));
  ctx.fillStyle = 'rgba(20,26,32,0.9)';
  for (let i = 0; i < 3; i++) ctx.fillRect(-r * 0.18 + i * r * 0.16, -r * 0.8, r * 0.07, r * 0.2);
  ctx.restore();
}

/* Volant : gargouille-chauve-souris, ailes membraneuses, crocs. */
function drawFlyingBat(r, flip, t, age) {
  const flap = Math.sin(t * 11 + age * 6);
  ctx.save(); ctx.scale(flip, 1);
  // Ailes membraneuses festonnées
  for (const side of [-1, 1]) {
    const lift = flap * r * 0.55;
    ctx.fillStyle = 'rgba(84,66,110,0.92)';
    ctx.strokeStyle = 'rgba(8,14,10,0.92)'; ctx.lineWidth = Math.max(1.5, r * 0.11);
    ctx.beginPath();
    ctx.moveTo(side * r * 0.3, -r * 0.25);
    ctx.quadraticCurveTo(side * r * 1.1, -r * 0.95 - lift, side * r * 1.85, -r * 0.75 - lift);
    ctx.quadraticCurveTo(side * r * 1.55, -r * 0.2 - lift * 0.6, side * r * 1.62, r * 0.28 - lift * 0.35);
    ctx.quadraticCurveTo(side * r * 1.2, r * 0.05, side * r * 1.18, r * 0.55);
    ctx.quadraticCurveTo(side * r * 0.8, r * 0.3, side * r * 0.42, r * 0.45);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    // Doigts de l'aile
    ctx.strokeStyle = 'rgba(40,30,58,0.85)'; ctx.lineWidth = Math.max(1.2, r * 0.09);
    for (const [tx, ty] of [[1.85,-0.75],[1.62,0.28],[1.18,0.55]]) {
      ctx.beginPath();
      ctx.moveTo(side * r * 0.32, -r * 0.2);
      ctx.quadraticCurveTo(side * r * tx * 0.62, r * ty * 0.5 - lift * 0.5, side * r * tx, r * ty - lift * (ty < 0 ? 1 : 0.35));
      ctx.stroke();
    }
    // Griffe d'aile
    ctx.fillStyle = '#d8cfc0';
    ctx.beginPath();
    ctx.moveTo(side * r * 0.32, -r * 0.42); ctx.lineTo(side * r * 0.5, -r * 0.72); ctx.lineTo(side * r * 0.56, -r * 0.36);
    ctx.closePath(); ctx.fill();
  }
  // Queue
  ctx.strokeStyle = '#4a3a5e'; ctx.lineWidth = Math.max(2, r * 0.16);
  ctx.beginPath();
  ctx.moveTo(0, r * 0.55);
  ctx.quadraticCurveTo(-r * 0.2, r * 1.0, r * 0.15 + Math.sin(t * 5 + age) * r * 0.15, r * 1.25);
  ctx.stroke();
  // Corps fourré
  const grad = ctx.createRadialGradient(-r * 0.15, -r * 0.35, r * 0.15, 0, 0, r * 1.05);
  grad.addColorStop(0, '#7a6698'); grad.addColorStop(0.6, '#584672'); grad.addColorStop(1, '#3c2f50');
  ctx.fillStyle = grad; ctx.strokeStyle = 'rgba(8,14,10,0.92)'; ctx.lineWidth = Math.max(1.6, r * 0.12);
  ctx.beginPath(); ctx.ellipse(0, r * 0.05, r * 0.52, r * 0.68, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = 'rgba(216,204,232,0.35)';
  ctx.beginPath(); ctx.ellipse(0, r * 0.28, r * 0.3, r * 0.4, 0, 0, Math.PI * 2); ctx.fill();
  // Oreilles pointues
  ctx.fillStyle = '#584672'; ctx.strokeStyle = 'rgba(8,14,10,0.92)'; ctx.lineWidth = Math.max(1.4, r * 0.1);
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * r * 0.18, -r * 0.72);
    ctx.lineTo(side * r * 0.42, -r * 1.28);
    ctx.lineTo(side * r * 0.52, -r * 0.62);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#a87a8c';
    ctx.beginPath();
    ctx.moveTo(side * r * 0.3, -r * 0.74); ctx.lineTo(side * r * 0.42, -r * 1.08); ctx.lineTo(side * r * 0.46, -r * 0.68);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#584672';
  }
  // Museau, crocs, yeux rouges
  ctx.fillStyle = '#6b5588';
  ctx.beginPath(); ctx.ellipse(r * 0.06, -r * 0.38, r * 0.34, r * 0.3, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#f2ead8';
  for (const fx of [-0.12, 0.22]) {
    ctx.beginPath();
    ctx.moveTo(r * fx, -r * 0.2); ctx.lineTo(r * (fx + 0.07), r * 0.02); ctx.lineTo(r * (fx + 0.15), -r * 0.2);
    ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = '#ff5a4d';
  for (const side of [-1, 1]) {
    ctx.beginPath(); ctx.arc(side * r * 0.2 + r * 0.05, -r * 0.56, Math.max(1.6, r * 0.11), 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

/* Boss : ogre cornu, couronne d'os, cœur incandescent, souffle. */
function drawBossOgre(r, flip, walk, t) {
  const breathe = 1 + Math.sin(t * 2.2) * 0.025;
  const step = Math.sin(walk * 0.8);
  ctx.save(); ctx.scale(flip * breathe, breathe);
  // Aura sombre
  ctx.fillStyle = 'rgba(120,30,20,0.16)';
  ctx.beginPath(); ctx.ellipse(0, -r * 0.1, r * 1.3, r * 1.2, 0, 0, Math.PI * 2); ctx.fill();
  // Jambes massives
  ctx.fillStyle = '#4a3226'; ctx.strokeStyle = 'rgba(8,14,10,0.94)'; ctx.lineWidth = Math.max(2, r * 0.1);
  for (const side of [-1, 1]) {
    const lift = Math.max(0, Math.sin(walk * 0.8 + (side > 0 ? 0 : Math.PI))) * r * 0.1;
    ctx.beginPath();
    ctx.moveTo(side * r * 0.36 - r * 0.24, r * 0.5);
    ctx.lineTo(side * r * 0.36 + r * 0.24, r * 0.5);
    ctx.lineTo(side * r * 0.42 + r * 0.3, r * 1.12 - lift);
    ctx.lineTo(side * r * 0.42 - r * 0.34, r * 1.12 - lift);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    // Griffes de pied
    ctx.fillStyle = '#d8cfc0';
    for (let i = 0; i < 3; i++) {
      const cx = side * r * 0.42 + (i - 1) * r * 0.2;
      ctx.beginPath();
      ctx.moveTo(cx - r * 0.07, r * 1.1 - lift); ctx.lineTo(cx + r * 0.1, r * 1.24 - lift);
      ctx.lineTo(cx + r * 0.09, r * 1.08 - lift); ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = '#4a3226';
  }
  // Bras énormes, poings au sol
  for (const side of [-1, 1]) {
    const swing = Math.sin(walk * 0.8 + (side > 0 ? Math.PI : 0)) * r * 0.12;
    const grad = ctx.createLinearGradient(side * r * 0.7, -r * 0.6, side * r * 1.2, r * 0.8);
    grad.addColorStop(0, '#8a4a34'); grad.addColorStop(1, '#5d2f20');
    ctx.fillStyle = grad; ctx.strokeStyle = 'rgba(8,14,10,0.94)'; ctx.lineWidth = Math.max(2, r * 0.1);
    ctx.beginPath();
    ctx.ellipse(side * r * 1.02, r * 0.12 + swing * 0.4, r * 0.34, r * 0.62, side * 0.3, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#6e3a28';
    ctx.beginPath(); ctx.arc(side * r * 1.14, r * 0.72 + swing, r * 0.3, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#d8cfc0';
    for (let i = 0; i < 3; i++) {
      const cx = side * r * 1.14 + (i - 1) * r * 0.17;
      ctx.beginPath();
      ctx.moveTo(cx - r * 0.06, r * 0.94 + swing); ctx.lineTo(cx + r * 0.04, r * 1.14 + swing);
      ctx.lineTo(cx + r * 0.09, r * 0.92 + swing); ctx.closePath(); ctx.fill();
    }
  }
  // Torse : peau craquelée, plaques ventrales
  const grad = ctx.createRadialGradient(-r * 0.25, -r * 0.5, r * 0.25, 0, 0, r * 1.35);
  grad.addColorStop(0, '#a85a3c'); grad.addColorStop(0.55, '#7e3f28'); grad.addColorStop(1, '#552818');
  ctx.fillStyle = grad; ctx.strokeStyle = 'rgba(8,14,10,0.94)'; ctx.lineWidth = Math.max(2.2, r * 0.11);
  ctx.beginPath();
  ctx.moveTo(-r * 0.85, -r * 0.6);
  ctx.quadraticCurveTo(0, -r * 0.95, r * 0.85, -r * 0.6);
  ctx.quadraticCurveTo(r * 0.95, r * 0.3, r * 0.62, r * 0.72);
  ctx.quadraticCurveTo(0, r * 0.92, -r * 0.62, r * 0.72);
  ctx.quadraticCurveTo(-r * 0.95, r * 0.3, -r * 0.85, -r * 0.6);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = 'rgba(46,20,12,0.65)'; ctx.lineWidth = Math.max(1.4, r * 0.07);
  for (let i = 0; i < 3; i++) {
    const py = r * (0.08 + i * 0.24);
    ctx.beginPath(); ctx.moveTo(-r * (0.55 - i * 0.06), py);
    ctx.quadraticCurveTo(0, py + r * 0.14, r * (0.55 - i * 0.06), py); ctx.stroke();
  }
  // Cœur incandescent
  const pulse = 0.75 + Math.sin(t * 4.5) * 0.25;
  ctx.fillStyle = `rgba(255,120,40,${0.35 * pulse})`;
  ctx.beginPath(); ctx.arc(0, -r * 0.28, r * 0.34 * pulse + r * 0.12, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffb347';
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.52); ctx.lineTo(r * 0.17, -r * 0.28); ctx.lineTo(0, -r * 0.04); ctx.lineTo(-r * 0.17, -r * 0.28);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(90,30,10,0.9)'; ctx.lineWidth = Math.max(1.4, r * 0.07); ctx.stroke();
  // Épaules épineuses
  ctx.fillStyle = '#d8cfc0'; ctx.strokeStyle = 'rgba(8,14,10,0.9)'; ctx.lineWidth = Math.max(1.5, r * 0.08);
  for (const side of [-1, 1]) for (let i = 0; i < 3; i++) {
    const bx = side * (r * 0.72 + i * r * 0.13), by = -r * (0.72 - i * 0.16);
    ctx.beginPath();
    ctx.moveTo(bx - r * 0.09, by); ctx.lineTo(bx + side * r * 0.05, by - r * 0.3); ctx.lineTo(bx + r * 0.11, by);
    ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  // Tête : mâchoire, défenses, cornes, couronne d'os
  ctx.fillStyle = '#8a4a34'; ctx.strokeStyle = 'rgba(8,14,10,0.94)'; ctx.lineWidth = Math.max(2, r * 0.1);
  ctx.beginPath();
  ctx.moveTo(-r * 0.48, -r * 0.78);
  ctx.quadraticCurveTo(-r * 0.5, -r * 1.42, 0, -r * 1.48);
  ctx.quadraticCurveTo(r * 0.5, -r * 1.42, r * 0.48, -r * 0.78);
  ctx.quadraticCurveTo(r * 0.3, -r * 0.58, 0, -r * 0.6);
  ctx.quadraticCurveTo(-r * 0.3, -r * 0.58, -r * 0.48, -r * 0.78);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  // Cornes recourbées
  ctx.fillStyle = '#e2d8c4';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * r * 0.42, -r * 1.3);
    ctx.quadraticCurveTo(side * r * 0.95, -r * 1.5, side * r * 1.02, -r * 1.02);
    ctx.quadraticCurveTo(side * r * 0.72, -r * 1.18, side * r * 0.46, -r * 1.05);
    ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  // Couronne d'os
  ctx.beginPath();
  ctx.moveTo(-r * 0.34, -r * 1.44);
  ctx.lineTo(-r * 0.3, -r * 1.72); ctx.lineTo(-r * 0.14, -r * 1.5);
  ctx.lineTo(0, -r * 1.8); ctx.lineTo(r * 0.14, -r * 1.5);
  ctx.lineTo(r * 0.3, -r * 1.72); ctx.lineTo(r * 0.34, -r * 1.44);
  ctx.quadraticCurveTo(0, -r * 1.34, -r * 0.34, -r * 1.44);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  // Sourcils froncés, yeux de braise
  ctx.strokeStyle = '#3a1e12'; ctx.lineWidth = Math.max(2.4, r * 0.12);
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * r * 0.38, -r * 1.22); ctx.lineTo(side * r * 0.1, -r * 1.1); ctx.stroke();
  }
  ctx.fillStyle = '#ffb347';
  for (const side of [-1, 1]) {
    ctx.beginPath(); ctx.arc(side * r * 0.22, -r * 1.04, Math.max(2, r * 0.09), 0, Math.PI * 2); ctx.fill();
  }
  // Gueule et défenses
  ctx.fillStyle = '#40160e';
  ctx.beginPath(); ctx.ellipse(0, -r * 0.74, r * 0.3, r * 0.15, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f2ead8';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * r * 0.26, -r * 0.66); ctx.lineTo(side * r * 0.34, -r * 0.92); ctx.lineTo(side * r * 0.14, -r * 0.7);
    ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(side * r * 0.1, -r * 0.86); ctx.lineTo(side * r * 0.14, -r * 0.68); ctx.lineTo(side * r * 0.2, -r * 0.86);
    ctx.closePath(); ctx.fill();
  }
  void step;
  ctx.restore();
}

/* Soigneur : papillon-lanterne, ailes pâles, lanterne verte. */
function drawHealerMoth(r, flip, t, age) {
  const flap = Math.sin(t*10 + age*5);
  ctx.save(); ctx.scale(flip,1);
  for (const side of [-1,1]) {
    ctx.fillStyle='rgba(205,235,205,0.9)'; ctx.strokeStyle='rgba(8,14,10,0.9)'; ctx.lineWidth=Math.max(1.4,r*0.1);
    ctx.beginPath();
    ctx.ellipse(side*r*0.85, -r*0.45-flap*r*0.18, r*0.75, r*0.42, side*-0.5, 0, Math.PI*2);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle='rgba(140,210,160,0.85)';
    ctx.beginPath(); ctx.ellipse(side*r*0.7, r*0.15-flap*r*0.1, r*0.55, r*0.32, side*0.45, 0, Math.PI*2);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle='#5fae7a';
    ctx.beginPath(); ctx.arc(side*r*1.05,-r*0.55-flap*r*0.18,r*0.13,0,Math.PI*2); ctx.fill();
  }
  const grad=ctx.createLinearGradient(0,-r,0,r);
  grad.addColorStop(0,'#e8f2dc'); grad.addColorStop(1,'#9ab88a');
  ctx.fillStyle=grad; ctx.strokeStyle='rgba(8,14,10,0.92)'; ctx.lineWidth=Math.max(1.5,r*0.11);
  ctx.beginPath(); ctx.ellipse(0,-r*0.05,r*0.42,r*0.72,0,0,Math.PI*2); ctx.fill(); ctx.stroke();
  ctx.strokeStyle='rgba(90,120,80,0.7)'; ctx.lineWidth=Math.max(1.1,r*0.08);
  for(let i=0;i<3;i++){ctx.beginPath();ctx.moveTo(-r*0.36,r*(0.05+i*0.24));ctx.quadraticCurveTo(0,r*(0.16+i*0.24),r*0.36,r*(0.05+i*0.24));ctx.stroke();}
  // Antennes plumeuses
  ctx.strokeStyle='#4a6a4a'; ctx.lineWidth=Math.max(1.4,r*0.1);
  for(const side of [-1,1]){
    ctx.beginPath(); ctx.moveTo(side*r*0.14,-r*0.72);
    ctx.quadraticCurveTo(side*r*0.55,-r*1.2,side*r*0.8,-r*1.05+Math.sin(t*4+side)*r*0.06); ctx.stroke();
    ctx.fillStyle='#8fe8a8'; ctx.beginPath(); ctx.arc(side*r*0.8,-r*1.05,r*0.11,0,Math.PI*2); ctx.fill();
  }
  ctx.fillStyle='#2e4a34';
  for(const side of [-1,1]){ctx.beginPath();ctx.arc(side*r*0.18,-r*0.5,Math.max(1.6,r*0.11),0,Math.PI*2);ctx.fill();}
  // Lanterne de soin
  const glow=0.6+Math.sin(t*4)*0.4;
  ctx.fillStyle=`rgba(140,255,170,${0.35*glow})`; ctx.beginPath();ctx.arc(r*0.55,r*0.45,r*0.42,0,Math.PI*2);ctx.fill();
  ctx.fillStyle='#baffc8'; ctx.strokeStyle='rgba(8,14,10,0.9)'; ctx.lineWidth=1.4;
  ctx.beginPath();ctx.arc(r*0.55,r*0.45,r*0.2,0,Math.PI*2);ctx.fill();ctx.stroke();
  ctx.fillStyle='#2e7a44';
  ctx.fillRect(r*0.5,r*0.32,r*0.1,r*0.26); ctx.fillRect(r*0.42,r*0.4,r*0.26,r*0.1);
  ctx.restore();
}
/* Éclateur : champignon violet qui palpite, prêt à éclater. */
function drawSplitterShroom(r, flip, walk, t) {
  const squash = 1 + Math.sin(walk*1.4)*0.08;
  ctx.save(); ctx.scale(flip*squash, 2-squash > 1.12 ? 1.12 : 1/Math.max(0.9,squash));
  ctx.fillStyle='#e4d4c0'; ctx.strokeStyle='rgba(8,14,10,0.92)'; ctx.lineWidth=Math.max(1.6,r*0.11);
  ctx.beginPath();
  ctx.moveTo(-r*0.45,r*0.95); ctx.quadraticCurveTo(-r*0.5,r*0.1,-r*0.3,-r*0.25);
  ctx.lineTo(r*0.3,-r*0.25); ctx.quadraticCurveTo(r*0.5,r*0.1,r*0.45,r*0.95);
  ctx.quadraticCurveTo(0,r*1.1,-r*0.45,r*0.95); ctx.closePath(); ctx.fill(); ctx.stroke();
  // Pieds
  ctx.fillStyle='#8a6a9e';
  for(const side of [-1,1]){ctx.beginPath();ctx.ellipse(side*r*0.42,r*1.0,r*0.3,r*0.14,0,0,Math.PI*2);ctx.fill();ctx.stroke();}
  // Chapeau
  const grad=ctx.createRadialGradient(-r*0.3,-r*0.9,r*0.2,0,-r*0.3,r*1.4);
  grad.addColorStop(0,'#b894d8'); grad.addColorStop(0.6,'#8a6ab8'); grad.addColorStop(1,'#5d4480');
  ctx.fillStyle=grad;
  ctx.beginPath();
  ctx.moveTo(-r*1.15,-r*0.18);
  ctx.quadraticCurveTo(-r*1.05,-r*1.15,0,-r*1.28);
  ctx.quadraticCurveTo(r*1.05,-r*1.15,r*1.15,-r*0.18);
  ctx.quadraticCurveTo(0,r*0.08,-r*1.15,-r*0.18); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle='rgba(240,230,255,0.9)';
  for(const [sx,sy,sr] of [[-0.55,-0.75,0.17],[0.1,-1.0,0.21],[0.62,-0.65,0.15],[-0.1,-0.55,0.12],[0.42,-0.95,0.1]]){
    ctx.beginPath();ctx.arc(r*sx,r*sy,r*sr,0,Math.PI*2);ctx.fill();
  }
  // Fissures lumineuses (il va éclater)
  ctx.strokeStyle=`rgba(230,200,255,${0.5+Math.sin(t*6)*0.4})`; ctx.lineWidth=Math.max(1.4,r*0.09);
  ctx.beginPath();ctx.moveTo(-r*0.2,-r*1.2);ctx.lineTo(-r*0.05,-r*0.85);ctx.lineTo(-r*0.25,-r*0.55);
  ctx.moveTo(r*0.45,-r*1.05);ctx.lineTo(r*0.35,-r*0.7);ctx.lineTo(r*0.55,-r*0.45);ctx.stroke();
  // Yeux malicieux + bouche
  ctx.fillStyle='#241832';
  for(const side of [-1,1]){ctx.beginPath();ctx.arc(side*r*0.2,-r*0.02,Math.max(1.8,r*0.12),0,Math.PI*2);ctx.fill();}
  ctx.strokeStyle='#241832'; ctx.lineWidth=Math.max(1.6,r*0.1);
  ctx.beginPath();ctx.arc(0,r*0.22,r*0.22,0.15*Math.PI,0.85*Math.PI);ctx.stroke();
  ctx.restore();
}
function drawMiniSlime(r, flip, walk) {
  const squash=1+Math.abs(Math.sin(walk))*0.18;
  ctx.save(); ctx.scale(flip*squash,1/squash);
  const grad=ctx.createRadialGradient(-r*0.3,-r*0.5,r*0.15,0,0,r*1.2);
  grad.addColorStop(0,'#d0b4ec'); grad.addColorStop(1,'#8a6ab8');
  ctx.fillStyle=grad; ctx.strokeStyle='rgba(8,14,10,0.92)'; ctx.lineWidth=Math.max(1.4,r*0.13);
  ctx.beginPath();
  ctx.moveTo(-r*0.95,r*0.75);
  ctx.quadraticCurveTo(-r*0.95,-r*0.55,0,-r*0.85);
  ctx.quadraticCurveTo(r*0.95,-r*0.55,r*0.95,r*0.75);
  ctx.quadraticCurveTo(0,r*1.0,-r*0.95,r*0.75); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle='rgba(255,255,255,0.75)';
  ctx.beginPath();ctx.arc(-r*0.35,-r*0.45,r*0.16,0,Math.PI*2);ctx.fill();
  ctx.fillStyle='#241832';
  for(const side of [-1,1]){ctx.beginPath();ctx.arc(side*r*0.3,-r*0.05,Math.max(1.5,r*0.13),0,Math.PI*2);ctx.fill();}
  ctx.strokeStyle='#241832';ctx.lineWidth=Math.max(1.3,r*0.1);
  ctx.beginPath();ctx.arc(0,r*0.25,r*0.28,0.1*Math.PI,0.9*Math.PI);ctx.stroke();
  ctx.restore();
}
/* Porte-bouclier : tortue-gardienne à carapace runique. */
function drawShieldTurtle(r, flip, walk) {
  const step=Math.sin(walk);
  ctx.save(); ctx.scale(flip,1);
  ctx.fillStyle='#3f5a4a'; ctx.strokeStyle='rgba(8,14,10,0.92)'; ctx.lineWidth=Math.max(1.6,r*0.11);
  for(const side of [-1,1]){
    const lift=Math.max(0,Math.sin(walk+(side>0?0:Math.PI)))*r*0.12;
    ctx.beginPath();ctx.ellipse(side*r*0.55,r*0.82-lift,r*0.3,r*0.2,0,0,Math.PI*2);ctx.fill();ctx.stroke();
    ctx.fillStyle='#d8cfc0';
    for(let i=0;i<3;i++){ctx.beginPath();ctx.moveTo(side*r*0.55+(i-1)*r*0.16-r*0.05,r*0.95-lift);
      ctx.lineTo(side*r*0.55+(i-1)*r*0.16+r*0.04,r*1.1-lift);ctx.lineTo(side*r*0.55+(i-1)*r*0.16+r*0.09,r*0.93-lift);
      ctx.closePath();ctx.fill();}
    ctx.fillStyle='#3f5a4a';
  }
  // Carapace
  const grad=ctx.createRadialGradient(-r*0.3,-r*0.7,r*0.2,0,0,r*1.4);
  grad.addColorStop(0,'#7aa8c0'); grad.addColorStop(0.55,'#4a7a9e'); grad.addColorStop(1,'#2e4e66');
  ctx.fillStyle=grad;
  ctx.beginPath();
  ctx.moveTo(-r*0.95,r*0.7);
  ctx.quadraticCurveTo(-r*1.0,-r*0.55,0,-r*0.95);
  ctx.quadraticCurveTo(r*1.0,-r*0.55,r*0.95,r*0.7);
  ctx.quadraticCurveTo(0,r*0.92,-r*0.95,r*0.7);ctx.closePath();ctx.fill();ctx.stroke();
  ctx.strokeStyle='rgba(20,40,56,0.85)';ctx.lineWidth=Math.max(1.4,r*0.09);
  ctx.beginPath();ctx.ellipse(0,-r*0.12,r*0.52,r*0.62,0,0,Math.PI*2);ctx.stroke();
  for(let i=0;i<6;i++){const a=i/6*Math.PI*2;
    ctx.beginPath();ctx.moveTo(Math.cos(a)*r*0.52,-r*0.12+Math.sin(a)*r*0.62);
    ctx.lineTo(Math.cos(a)*r*0.92,-r*0.05+Math.sin(a)*r*0.78);ctx.stroke();}
  // Rune centrale lumineuse
  const glow=0.6+Math.sin(state.realTime*3.5)*0.4;
  ctx.fillStyle=`rgba(160,225,255,${glow})`;
  ctx.beginPath();ctx.moveTo(0,-r*0.5);ctx.lineTo(r*0.2,-r*0.12);ctx.lineTo(0,r*0.26);ctx.lineTo(-r*0.2,-r*0.12);
  ctx.closePath();ctx.fill();
  // Tête
  ctx.fillStyle='#5d7a5e';ctx.strokeStyle='rgba(8,14,10,0.92)';ctx.lineWidth=Math.max(1.5,r*0.1);
  ctx.beginPath();ctx.ellipse(r*0.95,-r*0.42+step*r*0.04,r*0.34,r*0.28,0,0,Math.PI*2);ctx.fill();ctx.stroke();
  ctx.fillStyle='#ffd76a';ctx.beginPath();ctx.arc(r*1.05,-r*0.5,Math.max(1.6,r*0.1),0,Math.PI*2);ctx.fill();
  ctx.strokeStyle='#2e3a2e';ctx.lineWidth=Math.max(1.4,r*0.09);
  ctx.beginPath();ctx.moveTo(r*1.12,-r*0.28);ctx.lineTo(r*1.28,-r*0.3);ctx.stroke();
  // Bouclier porté
  ctx.fillStyle='#8a9aa8';ctx.strokeStyle='rgba(8,14,10,0.92)';ctx.lineWidth=Math.max(1.6,r*0.11);
  ctx.beginPath();
  ctx.moveTo(-r*1.15,-r*0.55);ctx.lineTo(-r*0.72,-r*0.68);ctx.lineTo(-r*0.72,r*0.25);
  ctx.quadraticCurveTo(-r*0.72,r*0.62,-r*0.94,r*0.78);
  ctx.quadraticCurveTo(-r*1.15,r*0.62,-r*1.15,r*0.25);ctx.closePath();ctx.fill();ctx.stroke();
  ctx.fillStyle='#c8d8e4';ctx.beginPath();ctx.arc(-r*0.94,-r*0.1,r*0.14,0,Math.PI*2);ctx.fill();
  ctx.restore();
}

