// Logique pure (testable sous Node) : déplacement relatif caméra + collisions AABB 3D.
// Un collider : {minX,maxX,minZ,maxZ, y0, y1} — bloque seulement si le joueur (pieds à y)
// est dans la tranche verticale [y0, y1). Un support : {minX,maxX,minZ,maxZ, top} ou
// rampe d'escalier {rampe:true, minX,maxX,minZ,maxZ, axe:'z', yBas, yHaut, sens}.
export function vecteurDeplacement(input, yawCamera) {
  const avant = -input.z, droite = input.x;
  const sin = Math.sin(yawCamera), cos = Math.cos(yawCamera);
  let x = -sin * avant + cos * droite;
  let z = -cos * avant - sin * droite;
  const len = Math.hypot(x, z);
  if (len > 1) { x /= len; z /= len; }
  return { x, z, magnitude: Math.min(1, len) };
}

export function deplacerAvecCollisions(pos, delta, rayon, colliders) {
  const out = { x: pos.x, z: pos.z };
  const y = pos.y ?? 0;
  const bloque = (x, z) => colliders.some(c =>
    y + 0.25 >= (c.y0 ?? -1) && y + 1.4 < (c.y1 ?? 1e9) &&
    x + rayon > c.minX && x - rayon < c.maxX && z + rayon > c.minZ && z - rayon < c.maxZ);
  if (!bloque(out.x + delta.x, out.z)) out.x += delta.x;
  if (!bloque(out.x, out.z + delta.z)) out.z += delta.z;
  return out;
}

// Hauteur du sol sous (x,z) pour un joueur dont les pieds sont à y (on peut monter
// une marche de 0,55 m, on ne se téléporte pas sur un toit depuis la rue).
export function hauteurSol(x, z, y, supports) {
  let sol = 0;
  for (const s of supports) {
    if (x < s.minX || x > s.maxX || z < s.minZ || z > s.maxZ) continue;
    let top;
    if (s.rampe) {
      const t = s.axe === 'z'
        ? (z - s.minZ) / Math.max(0.001, s.maxZ - s.minZ)
        : (x - s.minX) / Math.max(0.001, s.maxX - s.minX);
      const tt = s.sens > 0 ? t : 1 - t;
      top = s.yBas + (s.yHaut - s.yBas) * Math.max(0, Math.min(1, tt));
    } else top = s.top;
    if (top <= y + 0.55 && top > sol) sol = top;
  }
  return sol;
}
