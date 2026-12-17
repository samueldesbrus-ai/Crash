// Caméra troisième personne (décision 9) : on voit umano, suivi doux,
// rotation au glisser, collision analytique avec les bâtiments/feuillage
// (la caméra se rapproche au lieu de traverser les murs).
import * as THREE from 'three';

export function creerCameraRig(camera) {
  let yaw = 0.28, pitch = 0.34, distance = 8.5, distanceReelle = 8.5;
  const cibleLisse = new THREE.Vector3(0, 1.6, 0);

  function maj(dt, posJoueur, deltaYaw, deltaPitch, colliders = []) {
    yaw += deltaYaw;
    pitch = Math.max(-0.12, Math.min(1.25, pitch + deltaPitch));
    const cible = new THREE.Vector3(posJoueur.x, posJoueur.y + 1.62, posJoueur.z);
    cibleLisse.lerp(cible, 1 - Math.pow(0.0001, dt));
    if (cibleLisse.distanceTo(cible) > 14) cibleLisse.copy(cible); // téléportation de test
    const dir = new THREE.Vector3(
      Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    // Collision segment cible -> caméra contre les AABB (murs, arbres, voitures)
    let distMax = distance;
    for (const c of colliders) {
      const y0 = c.y0 ?? -1, y1 = c.y1 ?? 1e9;
      let tmin = 0.12, tmax = distMax, ok = true;
      const axes = [
        [cibleLisse.x, dir.x, c.minX - 0.25, c.maxX + 0.25],
        [cibleLisse.y, dir.y, y0 - 0.2, y1 + 0.2],
        [cibleLisse.z, dir.z, c.minZ - 0.25, c.maxZ + 0.25],
      ];
      for (const [origine, d, mn, mx] of axes) {
        if (Math.abs(d) < 1e-6) { if (origine < mn || origine > mx) { ok = false; break; } }
        else {
          let t1 = (mn - origine) / d, t2 = (mx - origine) / d;
          if (t1 > t2) [t1, t2] = [t2, t1];
          tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
          if (tmin > tmax) { ok = false; break; }
        }
      }
      if (ok && tmin < distMax) distMax = Math.max(1.15, tmin);
    }
    // Rapprochement rapide, éloignement doux
    distanceReelle = distMax < distanceReelle
      ? distMax
      : Math.min(distMax, distanceReelle + dt * 7);
    camera.position.copy(cibleLisse).addScaledVector(dir, distanceReelle);
    if (camera.position.y < 0.45) camera.position.y = 0.45;
    camera.lookAt(cibleLisse);
    return yaw;
  }
  return {
    maj,
    get yaw() { return yaw; },
    definir(nouveauYaw, nouveauPitch, nouvelleDistance) {
      yaw = nouveauYaw;
      if (nouveauPitch !== undefined) pitch = nouveauPitch;
      if (nouvelleDistance !== undefined) { distance = nouvelleDistance; distanceReelle = nouvelleDistance; }
    },
  };
}
