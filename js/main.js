// PlastrÜk — point d'entrée. umano explore une ville abandonnée sans fin,
// jour fixe, aucun danger (décisions 1-41, voir README).
import * as THREE from 'three';
import { CONFIG, AMBIANCE } from './config.js';
import { creerVille } from './world/city.js';
import { creerJoueur } from './playerModel.js';
import { creerEtat, sauvegarder, sauvegarderMaintenant } from './state.js';
import { creerEntrees } from './input.js';
import { creerCameraRig } from './camera.js';
import { vecteurDeplacement, deplacerAvecCollisions, hauteurSol } from './movement.js';
import { chargerCiel } from './assets.js';
import { creerAmbiance } from './sound.js';
import { PIECES, creerPiece, animerPiece, creerDrapeau, animerDrapeau } from './pieces.js';
import { creerChats } from './cats.js';

const canvas = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
const MODE_TEST = new URLSearchParams(location.search).has('test');
renderer.setPixelRatio(MODE_TEST ? 1 : Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;

const scene = new THREE.Scene();
scene.background = new THREE.Color(AMBIANCE.ciel);
scene.fog = new THREE.Fog(AMBIANCE.ciel, AMBIANCE.brouillard[0], AMBIANCE.brouillard[1]);
const soleil = new THREE.DirectionalLight(AMBIANCE.soleil, AMBIANCE.soleilIntensite);
soleil.castShadow = !MODE_TEST; // SwiftShader du harness
soleil.shadow.mapSize.set(MODE_TEST ? 1024 : 2048, MODE_TEST ? 1024 : 2048);
soleil.shadow.camera.left = -58; soleil.shadow.camera.right = 58;
soleil.shadow.camera.top = 58; soleil.shadow.camera.bottom = -58;
soleil.shadow.camera.far = 220; soleil.shadow.bias = -0.0006;
scene.add(soleil, soleil.target);
scene.add(new THREE.HemisphereLight(AMBIANCE.hemiCiel, AMBIANCE.hemiSol, AMBIANCE.hemiIntensite));
chargerCiel(scene, renderer);

const etat = creerEtat();
const pos = etat.joueur;                 // {x,y,z,orientation} — monde sans fin (18)
pos.y = pos.y ?? 0;
const ambianceSon = creerAmbiance();
ambianceSon.setMuet(etat.muet);

let ville = null, chats = null;
const joueur = creerJoueur();
scene.add(joueur.groupe);
const camera = new THREE.PerspectiveCamera(58, 1, 0.1, 460);
const rig = creerCameraRig(camera);
const entrees = creerEntrees(canvas);

// ---- Constructions du campement (7) + meubles emportés (29, 30) ----
const groupeConstructions = new THREE.Group(); scene.add(groupeConstructions);
// Drapeau d'umano (46, 47) : fixe au centre de la clairière, point de départ.
const drapeau = creerDrapeau();
drapeau.position.set(0, 0.16, 0);
scene.add(drapeau);
const piecesPosees = new Map();          // id -> {groupe, donnees}
let fantome = null, pieceChoisie = 'feu', fantomeRot = 0, fantomeValide = false;
let porteObjet = null;                   // meuble porté au-dessus de la tête

function ajouterPiece(donnees) {
  const groupe = creerPiece(donnees.type, ville.modeles);
  groupe.position.set(donnees.x, donnees.y, donnees.z);
  groupe.rotation.y = donnees.rot;
  groupeConstructions.add(groupe);
  piecesPosees.set(donnees.id, { groupe, donnees });
  return groupe;
}
function majPorte() {
  if (porteObjet) { joueur.groupe.remove(porteObjet); porteObjet = null; }
  if (etat.porte && ville) {
    porteObjet = creerPiece(etat.porte, ville.modeles);
    porteObjet.position.set(0, 2.06, 0);
    porteObjet.rotation.y = 0.25;
    joueur.groupe.add(porteObjet);
  }
}

// ---- Interface ----
const $ = id => document.getElementById(id);
const palette = $('palette'), btnAction = $('btn-action');
for (const piece of PIECES) {
  const bouton = document.createElement('button');
  bouton.className = 'piece' + (piece.type === pieceChoisie ? ' choisie' : '');
  bouton.textContent = piece.nom;
  bouton.onclick = () => {
    pieceChoisie = piece.type;
    document.querySelectorAll('.piece').forEach(b => b.classList.toggle('choisie', b === bouton));
    majFantome(true);
  };
  $('palette-pieces').appendChild(bouton);
}
function ouvrirPalette(ouvrir) {
  palette.hidden = !ouvrir;
  if (ouvrir) majFantome(true);
  else if (fantome) { scene.remove(fantome); fantome = null; }
}
$('btn-construire').onclick = () => ouvrirPalette(palette.hidden);
$('btn-fermer-palette').onclick = () => ouvrirPalette(false);
$('btn-pivoter').onclick = () => { fantomeRot += Math.PI / 8; };
$('btn-poser').onclick = () => poserPiece();
$('btn-retirer').onclick = () => retirerPieceProche();
$('btn-saut').onclick = () => entrees.declencher('saut');
btnAction.onclick = () => entrees.declencher('action');
$('btn-son').textContent = etat.muet ? '🔇' : '🔊';
$('btn-son').onclick = () => {
  etat.muet = !etat.muet;
  ambianceSon.setMuet(etat.muet);
  $('btn-son').textContent = etat.muet ? '🔇' : '🔊';
  sauvegarder(etat);
};
// Écran d'accueil (34) : le toucher débloque l'audio nature (11)
let entre = false;
$('accueil').addEventListener('pointerdown', () => {
  if (entre) return; entre = true;
  ambianceSon.demarrer();
  $('accueil').classList.add('parti');
  setTimeout(() => $('accueil').remove(), 800);
}, { once: false });

function positionFantome() {
  const devant = 2.6;
  return {
    x: Math.round((pos.x + Math.sin(pos.orientation) * devant) * 2) / 2,
    z: Math.round((pos.z + Math.cos(pos.orientation) * devant) * 2) / 2,
    y: pos.y,
  };
}
function majFantome(recreer = false) {
  if (!ville || palette.hidden) return;
  if (recreer && fantome) { scene.remove(fantome); fantome = null; }
  if (!fantome) {
    fantome = creerPiece(pieceChoisie, ville.modeles);
    fantome.traverse(o => {
      if (o.isMesh) {
        o.material = o.material.clone();
        o.material.transparent = true; o.material.opacity = 0.55; o.castShadow = false;
      }
      if (o.isPointLight) o.intensity = 0;
    });
    scene.add(fantome);
  }
  const p = positionFantome();
  fantome.position.set(p.x, p.y, p.z);
  fantome.rotation.y = fantomeRot;
  fantomeValide = emplacementValide(p.x, p.z, p.y, fantome.userData.rayon ?? 0.8);
  fantome.traverse(o => {
    if (o.isMesh && o.material.emissive) o.material.emissive.setHex(fantomeValide ? 0x1d3a12 : 0x5a1408);
  });
  $('btn-poser').disabled = !fantomeValide;
}
function emplacementValide(x, z, y, rayon) {
  if (!ville) return false;
  // Pas dans un mur / une voiture / un arbre (toit et clairière bienvenus, 13)
  for (const c of ville.colliders) {
    if (y + 0.3 < (c.y0 ?? -1) || y + 0.3 > (c.y1 ?? 1e9)) continue;
    if (x + rayon * 0.7 > c.minX && x - rayon * 0.7 < c.maxX &&
        z + rayon * 0.7 > c.minZ && z - rayon * 0.7 < c.maxZ) return false;
  }
  for (const { donnees } of piecesPosees.values()) {
    if (Math.abs(donnees.y - y) < 1.6 &&
        Math.hypot(donnees.x - x, donnees.z - z) < rayon + 0.55) return false;
  }
  return true;
}
function poserPiece() {
  if (!fantome || !fantomeValide) return;
  const p = positionFantome();
  const donnees = { id: `c${Date.now()}-${Math.floor(Math.random() * 1e6)}`,
    type: pieceChoisie, x: p.x, y: p.y, z: p.z, rot: fantomeRot };
  etat.constructions.push(donnees);
  ajouterPiece(donnees);
  sauvegarder(etat);
}
function retirerPieceProche() {
  let meilleur = null, distMin = 4.2;
  for (const [id, { donnees }] of piecesPosees) {
    const d = Math.hypot(donnees.x - pos.x, donnees.z - pos.z);
    if (d < distMin && Math.abs(donnees.y - pos.y) < 2) { distMin = d; meilleur = id; }
  }
  if (!meilleur) return;
  groupeConstructions.remove(piecesPosees.get(meilleur).groupe);
  piecesPosees.delete(meilleur);
  etat.constructions = etat.constructions.filter(c => c.id !== meilleur);
  sauvegarder(etat);
}

// ---- Actions contextuelles ----
let actionCourante = null;   // {libelle, executer}
let pose = null;             // assis/allongé/caresse/coupe (26, 23, 21)
let coupe = null;            // {blocage, t}
let repos = null;            // {x,y,z,rot,type}
let caresseJusqua = 0;
let vy = 0, auSol = true, chuteMax = 0;
const particules = [];

function eclabousser(x, y, z, nombre = 14, couleur = 0xcfe4ec) {
  const geo = new THREE.BufferGeometry();
  const positions = new Float32Array(nombre * 3), vitesses = [];
  for (let i = 0; i < nombre; i++) {
    positions.set([x, y + 0.06, z], i * 3);
    vitesses.push([(Math.random() - 0.5) * 1.7, 1.1 + Math.random() * 1.5, (Math.random() - 0.5) * 1.7]);
  }
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const points = new THREE.Points(geo, new THREE.PointsMaterial({
    color: couleur, size: 0.075, transparent: true, opacity: 0.9 }));
  scene.add(points);
  particules.push({ points, vitesses, age: 0 });
}

function determinerAction(temps) {
  if (!ville) return null;
  if (repos) return { libelle: 'Se lever', executer: () => { repos = null; pose = null; } };
  if (etat.porte) return { libelle: 'Déposer', executer: deposerMeuble };
  for (const b of ville.blocages) {
    if (Math.hypot(b.x - pos.x, b.z - pos.z) < 2.5 && Math.abs(b.y - pos.y) < 2)
      return { libelle: 'Couper', executer: () => {
        coupe = { blocage: b, t: 0 };
        ambianceSon.coupMachette();
        pos.orientation = Math.atan2(b.x - pos.x, b.z - pos.z);
      } };
  }
  const chat = chats?.plusProche(pos);
  if (chat) return { libelle: 'Caresser', executer: () => {
    caresseJusqua = temps + 3.4;
    chat.caresseJusqua = temps + 3.4;
    pos.orientation = Math.atan2(chat.x - pos.x, chat.z - pos.z);
    ambianceSon.ronronner();
  } };
  for (const m of ville.meubles) {
    if (Math.hypot(m.x - pos.x, m.z - pos.z) < 2.1 && Math.abs(m.y - pos.y) < 1.8)
      return { libelle: 'Emporter', executer: () => prendreMeuble(m) };
  }
  // S'asseoir : bancs, rebords, autour du feu ; se coucher : hamac (26, 27)
  for (const { donnees } of piecesPosees.values()) {
    const d = Math.hypot(donnees.x - pos.x, donnees.z - pos.z);
    if (donnees.type === 'hamac' && d < 2.3 && Math.abs(donnees.y - pos.y) < 1.8)
      return { libelle: 'Se coucher', executer: () => {
        repos = { x: donnees.x, y: donnees.y + 0.78, z: donnees.z, rot: donnees.rot, type: 'allonge' };
      } };
    if (donnees.type === 'feu' && d < 2.6 && Math.abs(donnees.y - pos.y) < 1.8)
      return { libelle: "S'asseoir", executer: () => {
        const a = Math.atan2(pos.x - donnees.x, pos.z - donnees.z);
        repos = { x: donnees.x + Math.sin(a) * 1.55, y: donnees.y + 0.42, z: donnees.z + Math.cos(a) * 1.55,
          rot: a + Math.PI, type: 'assis' };
      } };
  }
  for (const s of ville.sieges) {
    if (Math.hypot(s.x - pos.x, s.z - pos.z) < 2.0 && Math.abs(s.y - pos.y) < 1.9)
      return { libelle: "S'asseoir", executer: () => {
        repos = { x: s.x, y: s.y, z: s.z, rot: s.rot, type: 'assis' };
      } };
  }
  return null;
}
function prendreMeuble(m) {
  etat.meublesPris.push(m.id);
  etat.porte = m.type;
  if (m.groupe.parent) m.groupe.parent.remove(m.groupe);
  for (const b of ville.batiments) { const i = b.meubles.indexOf(m); if (i >= 0) b.meubles.splice(i, 1); }
  majPorte();
  sauvegarder(etat);
}
function deposerMeuble() {
  const p = positionFantome();
  const donnees = { id: `c${Date.now()}-meuble`, type: etat.porte, x: p.x, y: p.y, z: p.z, rot: pos.orientation };
  etat.constructions.push(donnees);
  ajouterPiece(donnees);
  etat.porte = null;
  majPorte();
  sauvegarder(etat);
}

// ---- Démarrage du monde ----
(async () => {
  ville = await creerVille(scene, etat);
  for (const donnees of etat.constructions) ajouterPiece(donnees);
  majPorte();
  chats = await creerChats(scene, 5);
  ville.maj(pos, camera.position, 0);
  document.body.dataset.pret = '1';
})();

function redimensionner() {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
addEventListener('resize', redimensionner);
redimensionner();
addEventListener('beforeunload', () => sauvegarderMaintenant(etat));

const horloge = new THREE.Clock();
let temps = 0, vitesseLisse = 0, pasAccumule = 0, sauvegardeAccumulee = 0;

function boucle() {
  requestAnimationFrame(boucle);
  const dt = Math.min(horloge.getDelta(), MODE_TEST ? 0.5 : 0.05);
  temps += dt;
  const input = entrees.lire();
  const yaw = rig.maj(dt, pos, input.deltaYaw, input.deltaPitch, ville?.colliders ?? []);
  const dep = vecteurDeplacement(input, yaw);

  // Action contextuelle
  actionCourante = determinerAction(temps);
  btnAction.hidden = !actionCourante;
  if (actionCourante) btnAction.textContent = actionCourante.libelle;
  if (input.action && actionCourante) actionCourante.executer();
  if (input.construire) ouvrirPalette(palette.hidden);
  if (input.pivoter) fantomeRot += Math.PI / 8;
  if (input.supprimer) retirerPieceProche();

  // Coupe de machette (21)
  if (coupe) {
    coupe.t += dt / 0.55;
    pose = { type: 'coupe', t: Math.min(1, coupe.t) };
    if (coupe.t >= 0.55 && !coupe.tombe) {
      coupe.tombe = true;
      const b = coupe.blocage;
      b.groupe.rotation.x = 1.25;               // la végétation tombe
      b.groupe.position.y -= 0.5;
      const idx = b.chunk.colliders.indexOf(b.collider);
      if (idx >= 0) b.chunk.colliders.splice(idx, 1);
      etat.coupes.push(b.id);
      sauvegarder(etat);
      setTimeout(() => { b.groupe.visible = false; }, 1600);
      const i2 = b.chunk.blocages.indexOf(b);
      if (i2 >= 0) b.chunk.blocages.splice(i2, 1);
    }
    if (coupe.t >= 1) { coupe = null; pose = null; }
  } else if (repos) {
    pose = { type: repos.type };
    pos.x += (repos.x - pos.x) * Math.min(1, dt * 7);
    pos.z += (repos.z - pos.z) * Math.min(1, dt * 7);
    pos.y += (repos.y - pos.y) * Math.min(1, dt * 7);
    pos.orientation = repos.rot;
    if (dep.magnitude > 0.55) { repos = null; pose = null; }  // se relever d'un geste
  } else if (temps < caresseJusqua) {
    pose = { type: 'caresse' };
  } else if (etat.porte) {
    pose = { type: 'porte', bouge: dep.magnitude > 0.08 };
  } else pose = null;

  // Déplacement (marche / course 25 / portage précautionneux 30)
  const immobile = repos || coupe || temps < caresseJusqua;
  const vitesseCible = immobile ? 0
    : etat.porte ? CONFIG.vitessePortage
    : input.course ? CONFIG.vitesseCourse : CONFIG.vitesseMarche;
  const avant = { ...pos };
  if (ville && !immobile) {
    const pas = { x: dep.x * vitesseCible * dt, z: dep.z * vitesseCible * dt };
    const apres = deplacerAvecCollisions(pos, pas, CONFIG.rayonJoueur, ville.colliders);
    pos.x = apres.x; pos.z = apres.z;
  }
  // Gravité, saut, chute sans mourir (14)
  if (ville) {
    const sol = hauteurSol(pos.x, pos.z, pos.y, ville.supports);
    if (input.saut && auSol && !immobile) { vy = CONFIG.impulsionSaut; auSol = false; }
    if (!auSol || pos.y > sol + 0.02) {
      vy -= CONFIG.gravite * dt;
      pos.y += vy * dt;
      chuteMax = Math.max(chuteMax, -vy);
      if (pos.y <= sol) {
        pos.y = sol;
        if (chuteMax > 7) { // atterrissage souple, nuage de poussière
          eclabousser(pos.x, pos.y + 0.05, pos.z, 18, 0xd8cdb4);
          ambianceSon.pas(true);
        }
        vy = 0; auSol = true; chuteMax = 0;
      }
    } else { pos.y = sol; vy = 0; auSol = true; }
  }
  const vitesseReelle = dt > 0 ? Math.hypot(pos.x - avant.x, pos.z - avant.z) / dt : 0;
  vitesseLisse += (Math.min(1, vitesseReelle / CONFIG.vitesseCourse) - vitesseLisse) * Math.min(1, dt * 9);
  if (dep.magnitude > 0.05 && !immobile) {
    const cible = Math.atan2(dep.x, dep.z);
    let diff = cible - pos.orientation;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    pos.orientation += diff * Math.min(1, dt * 11);
  }
  joueur.groupe.position.set(pos.x, pos.y, pos.z);
  joueur.groupe.rotation.y = pos.orientation;
  joueur.animer(dt, vitesseLisse, temps, pose, !auSol);

  // Eau : éclaboussures + clapotis quand on marche dedans (31)
  if (ville && vitesseReelle > 0.6 && auSol) {
    pasAccumule += vitesseReelle * dt;
    if (pasAccumule > 1.7) {
      pasAccumule = 0;
      const zone = ville.zonesEau.find(z => Math.hypot(z.x - pos.x, z.z - pos.z) < z.r && Math.abs(z.y - pos.y) < 0.7);
      if (zone) eclabousser(pos.x, Math.max(pos.y, zone.y), pos.z, 12);
      ambianceSon.pas(input.course);
    }
  }
  // Feu le plus proche : crépitement (27)
  let distFeu = 99;
  for (const { donnees, groupe } of piecesPosees.values()) {
    animerPiece(groupe, temps);
    if (donnees.type === 'feu')
      distFeu = Math.min(distFeu, Math.hypot(donnees.x - pos.x, donnees.z - pos.z));
  }
  ambianceSon.majFeu(distFeu);
  animerDrapeau(drapeau, temps);

  // Particules
  for (let i = particules.length - 1; i >= 0; i--) {
    const p = particules[i]; p.age += dt;
    const positions = p.points.geometry.attributes.position;
    p.vitesses.forEach((vel, j) => {
      vel[1] -= 6.5 * dt;
      positions.setXYZ(j,
        positions.getX(j) + vel[0] * dt,
        Math.max(0.03, positions.getY(j) + vel[1] * dt),
        positions.getZ(j) + vel[2] * dt);
    });
    positions.needsUpdate = true;
    p.points.material.opacity = Math.max(0, 0.9 - p.age * 1.5);
    if (p.age > 0.65) { scene.remove(p.points); particules.splice(i, 1); }
  }

  ville?.maj(pos, camera.position, dt);
  chats?.maj(dt, temps, pos);
  majFantome();
  soleil.position.set(pos.x + AMBIANCE.soleilPos[0], AMBIANCE.soleilPos[1], pos.z + AMBIANCE.soleilPos[2]);
  soleil.target.position.set(pos.x, 0, pos.z);

  sauvegardeAccumulee += dt;
  if (sauvegardeAccumulee > 4) { sauvegardeAccumulee = 0; sauvegarder(etat); }

  renderer.render(scene, camera);
}
boucle();

// Crochet de test (harness) — sans effet en jeu normal.
window.__jeu = {
  pret: () => !!ville,
  pos: () => ({ x: pos.x, y: pos.y, z: pos.z }),
  etat: () => JSON.parse(JSON.stringify(etat)),
  sourcePersonnage: () => joueur.source,
  clipsPersonnage: () => joueur.clips,
  orientation: () => pos.orientation,
  teleporter: (x, z, rot, y = 0) => { pos.x = x; pos.z = z; pos.y = y; vy = 0; if (rot !== undefined) pos.orientation = rot; },
  camera: (yaw, pitch, dist) => rig.definir(yaw, pitch, dist),
  stats: () => ville?.stats(),
  triangles: () => renderer.info.render.triangles,
  appels: () => renderer.info.render.calls,
  action: () => actionCourante?.libelle ?? null,
  executerAction: () => actionCourante?.executer(),
  ouvrirPalette, poserPiece,
  choisirPiece: (type) => { pieceChoisie = type; majFantome(true); },
  pieces: () => [...piecesPosees.values()].map(p => p.donnees),
  chats: () => chats?.chats.map(c => ({ x: c.x, z: c.z, etat: c.etat })) ?? [],
  batiments: () => ville?.batiments.map(b => ({ bx: b.params.bx, bz: b.params.bz,
    type: b.params.type, repere: b.params.repere ?? null, hauteur: b.hauteur,
    etages: b.etages, porte: b.porte })) ?? [],
  blocages: () => ville?.blocages.map(b => ({ id: b.id, x: b.x, z: b.z })) ?? [],
  meubles: () => ville?.meubles.map(m => ({ id: m.id, type: m.type, x: m.x, y: m.y, z: m.z })) ?? [],
  entrer: () => $('accueil')?.dispatchEvent(new PointerEvent('pointerdown')),
};
