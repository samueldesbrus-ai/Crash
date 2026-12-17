// Entrées : clavier ZQSD/WASD + flèches, Maj = courir (25), Espace = sauter (14),
// E = action contextuelle, B = construire, R = pivoter, joystick tactile
// flottant (poussé à fond = course), glisser = caméra.
export function creerEntrees(canvas) {
  const touches = new Set();
  const etat = { x: 0, z: 0, deltaYaw: 0, deltaPitch: 0, course: false };
  const evenements = { saut: false, action: false, construire: false, pivoter: false, supprimer: false };
  addEventListener('keydown', (ev) => {
    if (ev.repeat) return;
    touches.add(ev.code);
    if (ev.code.startsWith('Arrow') || ev.code === 'Space') ev.preventDefault();
    if (ev.code === 'Space') evenements.saut = true;
    if (ev.code === 'KeyE' || ev.code === 'KeyF') evenements.action = true;
    if (ev.code === 'KeyB') evenements.construire = true;
    if (ev.code === 'KeyR') evenements.pivoter = true;
    if (ev.code === 'Delete' || ev.code === 'Backspace') evenements.supprimer = true;
  });
  addEventListener('keyup', (ev) => touches.delete(ev.code));
  addEventListener('blur', () => touches.clear());

  const joystickEl = document.getElementById('joystick');
  const knobEl = document.getElementById('joystick-knob');
  let joyId = null, joyOrigine = null, joyVec = { x: 0, z: 0, magnitude: 0 };
  let camId = null, camDernier = null;
  canvas.addEventListener('pointerdown', (ev) => {
    canvas.setPointerCapture(ev.pointerId);
    if (ev.pointerType === 'touch' && ev.clientX < innerWidth * 0.45 && joyId === null) {
      joyId = ev.pointerId; joyOrigine = { x: ev.clientX, y: ev.clientY };
      joystickEl.style.display = 'block';
      joystickEl.style.left = ev.clientX + 'px'; joystickEl.style.top = ev.clientY + 'px';
      knobEl.style.transform = 'translate(-50%,-50%)';
    } else if (camId === null) {
      camId = ev.pointerId; camDernier = { x: ev.clientX, y: ev.clientY };
    }
  });
  canvas.addEventListener('pointermove', (ev) => {
    if (ev.pointerId === joyId) {
      let dx = ev.clientX - joyOrigine.x, dy = ev.clientY - joyOrigine.y;
      const len = Math.hypot(dx, dy), max = 52;
      const magnitude = Math.min(1.35, len / max); // >1 : poussé à fond = course
      if (len > max) { dx = dx / len * max; dy = dy / len * max; }
      joyVec = { x: dx / max, z: dy / max, magnitude };
      knobEl.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
    } else if (ev.pointerId === camId) {
      etat.deltaYaw -= (ev.clientX - camDernier.x) * 0.0052;
      etat.deltaPitch += (ev.clientY - camDernier.y) * 0.004;
      camDernier = { x: ev.clientX, y: ev.clientY };
    }
  });
  const relacher = (ev) => {
    if (ev.pointerId === joyId) { joyId = null; joyVec = { x: 0, z: 0, magnitude: 0 }; joystickEl.style.display = 'none'; }
    if (ev.pointerId === camId) camId = null;
  };
  canvas.addEventListener('pointerup', relacher);
  canvas.addEventListener('pointercancel', relacher);

  function lire() {
    let x = 0, z = 0;
    if (touches.has('KeyA') || touches.has('KeyQ') || touches.has('ArrowLeft')) x -= 1;
    if (touches.has('KeyD') || touches.has('ArrowRight')) x += 1;
    if (touches.has('KeyW') || touches.has('KeyZ') || touches.has('ArrowUp')) z -= 1;
    if (touches.has('KeyS') || touches.has('ArrowDown')) z += 1;
    let course = touches.has('ShiftLeft') || touches.has('ShiftRight');
    if (joyId !== null && joyVec.magnitude > 0.14) {
      x = joyVec.x; z = joyVec.z;
      if (joyVec.magnitude > 1.02) course = true;   // joystick à fond (25)
      const m = Math.min(1, joyVec.magnitude);
      const len = Math.hypot(x, z) || 1;
      x = x / len * m; z = z / len * m;
    }
    etat.x = x; etat.z = z; etat.course = course;
    const sortie = { ...etat, ...evenements };
    etat.deltaYaw = 0; etat.deltaPitch = 0;
    for (const k in evenements) evenements[k] = false;
    return sortie;
  }
  return { lire, declencher(nom) { evenements[nom] = true; } };
}
