import assert from 'node:assert';
import { vecteurDeplacement, deplacerAvecCollisions, hauteurSol } from '../js/movement.js';

// Caméra yaw=0 : avancer (z=-1) doit aller vers -Z monde
let d = vecteurDeplacement({ x: 0, z: -1 }, 0);
assert.ok(Math.abs(d.x) < 1e-9 && Math.abs(d.z + 1) < 1e-9, 'avant yaw0');
d = vecteurDeplacement({ x: 1, z: 0 }, 0);
assert.ok(Math.abs(d.x - 1) < 1e-9 && Math.abs(d.z) < 1e-9, 'droite yaw0');
d = vecteurDeplacement({ x: 1, z: -1 }, 0);
assert.ok(Math.abs(Math.hypot(d.x, d.z) - 1) < 1e-9, 'diagonale normalisée');
d = vecteurDeplacement({ x: 0, z: -1 }, Math.PI / 2);
assert.ok(Math.abs(d.x + 1) < 1e-9 && Math.abs(d.z) < 1e-9, 'avant yaw90');

// Collision mur + glissement
const mur = [{ minX: -5, maxX: 5, minZ: -6, maxZ: -5, y0: 0, y1: 10 }];
let p = deplacerAvecCollisions({ x: 0, y: 0, z: -4 }, { x: 0, z: -1 }, 0.45, mur);
assert.strictEqual(p.z, -4, 'bloqué par le mur');
p = deplacerAvecCollisions({ x: 0, y: 0, z: -4.4 }, { x: 1, z: -1 }, 0.45, mur);
assert.strictEqual(p.x, 1, 'glisse le long du mur (x libre)');
assert.strictEqual(p.z, -4.4, 'glisse le long du mur (z bloqué)');
// Au-dessus du mur (toit), plus de collision
p = deplacerAvecCollisions({ x: 0, y: 10.2, z: -4 }, { x: 0, z: -1 }, 0.45, mur);
assert.strictEqual(p.z, -5, 'sur le toit on passe');
// Porte : trou dans le mur
const mursPorte = [
  { minX: -5, maxX: -0.7, minZ: -6, maxZ: -5.6, y0: 0, y1: 10 },
  { minX: 0.7, maxX: 5, minZ: -6, maxZ: -5.6, y0: 0, y1: 10 },
];
p = deplacerAvecCollisions({ x: 0, y: 0, z: -5 }, { x: 0, z: -1 }, 0.42, mursPorte);
assert.strictEqual(p.z, -6, 'on passe la porte');

// Hauteur du sol : dalle d'étage, rampe d'escalier, pas de téléportation sur toit
const supports = [
  { minX: -6, maxX: 4, minZ: -6, maxZ: 6, top: 3.1 },
  { rampe: true, axe: 'z', sens: -1, minX: 4, maxX: 5.7, minZ: -4, maxZ: 4, yBas: 0, yHaut: 3.1 },
  { minX: -6, maxX: 6, minZ: -6, maxZ: 6, top: 12.4 },
];
assert.strictEqual(hauteurSol(0, 0, 3.1, supports), 3.1, 'dalle étage 1');
assert.strictEqual(hauteurSol(0, 0, 0, supports), 0, 'pas de montée magique depuis la rue');
assert.ok(Math.abs(hauteurSol(4.8, 0, 1.55, supports) - 1.55) < 0.01, 'milieu de rampe');
assert.ok(Math.abs(hauteurSol(4.8, -3.9, 3.0, supports) - 3.06) < 0.05, 'haut de rampe');
assert.strictEqual(hauteurSol(20, 20, 0, supports), 0, 'rue');

console.log('movement.test.mjs : 13/13 OK');
