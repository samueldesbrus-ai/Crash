// Bâtiments visitables partout, tous étages, jusqu'au toit (décisions 12, 13).
// Extérieur texturé PBR + fenêtres ; intérieur généré à proximité seulement
// (pièces, escalier, meubles dont certains prenables — 29), toit végétalisé.
// Vue "maison de poupée" quand umano est dedans : dalles au-dessus et mur
// côté caméra masqués pour la caméra 3e personne (9).
import * as THREE from 'three';
import { materiaux, textureEnseigne, textureHorloge, textureFresque, textureLivres } from './materiaux.js';
import { uvEchelle, placerModele } from '../assets.js';
import { rngBloc } from './gen.js';

export const HAUTEUR_ETAGE = 3.1;
const boiteGeo = new THREE.BoxGeometry(1, 1, 1);

function boite(parent, mat, sx, sy, sz, x, y, z, uv = 0) {
  let geo = boiteGeo;
  if (uv) { geo = uvEchelle(new THREE.BoxGeometry(1, 1, 1), Math.max(sx, sz), sy, uv); }
  const m = new THREE.Mesh(geo, mat);
  m.scale.set(sx, sy, sz); m.position.set(x, y, z);
  m.castShadow = true; m.receiveShadow = true;
  parent.add(m); return m;
}

const REPERES = {
  gare: { nom: 'GARE', largeur: 21, profondeur: 12.5, etages: 2, facade: 1 },
  bibliotheque: { nom: 'BIBLIOTHÈQUE', largeur: 17, profondeur: 13, etages: 4, facade: 0 },
  piscine: { nom: 'PISCINE', largeur: 19, profondeur: 13.5, etages: 2, facade: 5 },
  ecole: { nom: 'ÉCOLE', largeur: 18, profondeur: 12, etages: 3, facade: 2 },
  halles: { nom: 'LES HALLES', largeur: 19, profondeur: 13, etages: 2, facade: 3 },
};

export function construireBatiment(p, ctx) {
  const M = materiaux();
  const rand = rngBloc(p.bx, p.bz, 7);
  const repere = p.type === 'repere' ? REPERES[p.repere] : null;
  const w = repere?.largeur ?? p.largeur ?? 12;
  const d = repere?.profondeur ?? p.profondeur ?? 12;
  const etages = repere?.etages ?? p.etages ?? 3;
  const facade = M.facades[repere?.facade ?? p.facade ?? 0];
  const h = etages * HAUTEUR_ETAGE;
  const porteX = repere ? 0 : (p.porteX ?? 0);
  const groupe = new THREE.Group();
  groupe.position.set(p.cx, 0, p.cz);
  const colliders = [], supports = [], sieges = [], blocages = [], meubles = [];
  const coll = (minX, maxX, minZ, maxZ, y0, y1) =>
    colliders.push({ minX: p.cx + minX, maxX: p.cx + maxX, minZ: p.cz + minZ, maxZ: p.cz + maxZ, y0, y1 });
  const supp = (minX, maxX, minZ, maxZ, top) =>
    supports.push({ minX: p.cx + minX, maxX: p.cx + maxX, minZ: p.cz + minZ, maxZ: p.cz + maxZ, top });

  // Escalier : volée le long du mur est, du sud (bas) vers le nord (haut), palier au nord.
  const escX0 = w / 2 - 2.05, escX1 = w / 2 - 0.35;
  const escZBas = d / 2 - 2.0, escZHaut = -d / 2 + 2.0;
  for (let f = 0; f < etages; f++) {
    supports.push({
      rampe: true, axe: 'z', sens: -1,
      minX: p.cx + escX0, maxX: p.cx + escX1,
      minZ: p.cz + escZHaut, maxZ: p.cz + escZBas,
      yBas: f * HAUTEUR_ETAGE, yHaut: (f + 1) * HAUTEUR_ETAGE,
    });
    // garde-corps le long de la trémie (sauf entrée sud)
    coll(escX0 - 0.09, escX0 + 0.09, escZHaut, escZBas - 1.7, f * HAUTEUR_ETAGE, f * HAUTEUR_ETAGE + 1.05);
  }
  // Dalles d'étage + toit (supports) : zone principale + palier nord
  for (let f = 1; f <= etages; f++) {
    supp(-w / 2, escX0, -d / 2, d / 2, f * HAUTEUR_ETAGE);
    supp(escX0, w / 2, -d / 2, escZHaut, f * HAUTEUR_ETAGE);
  }

  // ---- Murs extérieurs (porte au sud) ----
  const murs = []; // {mesh, normale} pour la vue maison de poupée
  const ep = 0.34;
  const mur = (sx, sz, x, z, normale) => {
    const m = boite(groupe, facade, sx, h, sz, x, h / 2, z, 5);
    murs.push({ mesh: m, normale });
    return m;
  };
  mur(w, ep, 0, -d / 2, [0, -1]);                                   // nord
  mur(ep, d, -w / 2, 0, [-1, 0]);                                   // ouest
  mur(ep, d, w / 2, 0, [1, 0]);                                     // est
  const porteL = repere ? 2.6 : 1.35, porteH = 2.45;
  const segG = (porteX - porteL / 2) + w / 2, segD = w / 2 - (porteX + porteL / 2);
  const murSudG = boite(groupe, facade, segG, h, ep, -w / 2 + segG / 2, h / 2, d / 2, 5);
  const murSudD = boite(groupe, facade, segD, h, ep, w / 2 - segD / 2, h / 2, d / 2, 5);
  const linteau = boite(groupe, facade, porteL, h - porteH, ep, porteX, porteH + (h - porteH) / 2, d / 2, 5);
  murs.push({ mesh: murSudG, normale: [0, 1] }, { mesh: murSudD, normale: [0, 1] }, { mesh: linteau, normale: [0, 1] });
  coll(-w / 2, w / 2, -d / 2 - ep / 2, -d / 2 + ep / 2, 0, h);
  coll(-w / 2 - ep / 2, -w / 2 + ep / 2, -d / 2, d / 2, 0, h);
  coll(w / 2 - ep / 2, w / 2 + ep / 2, -d / 2, d / 2, 0, h);
  coll(-w / 2, porteX - porteL / 2, d / 2 - ep / 2, d / 2 + ep / 2, 0, h);
  coll(porteX + porteL / 2, w / 2, d / 2 - ep / 2, d / 2 + ep / 2, 0, h);
  // Porte entrouverte / brisée, battant de bois
  const battant = boite(groupe, M.planches, porteL * 0.92, porteH - 0.06, 0.07,
    porteX - porteL / 2 + 0.06, porteH / 2, d / 2 - 0.42, 1.6);
  battant.rotation.y = 0.85;
  boite(groupe, M.beton, porteL + 0.7, 0.16, 0.9, porteX, 0.08, d / 2 + 0.55); // seuil

  // Socle + corniche
  boite(groupe, M.betonFonce, w + 0.24, 0.7, d + 0.24, 0, 0.35, 0);
  boite(groupe, M.beton, w + 0.55, 0.42, d + 0.55, 0, h + 0.1, 0);

  // ---- Fenêtres instanciées (6 variantes) + appuis + climatiseurs ----
  const fenetresParVariante = [[], [], [], [], [], []];
  const appuis = [], clims = [];
  const faces = [
    { rotY: 0, fixe: d / 2 + ep / 2 + 0.03, largeur: w, sud: true },
    { rotY: Math.PI, fixe: -d / 2 - ep / 2 - 0.03, largeur: w },
    { rotY: Math.PI / 2, fixe: w / 2 + ep / 2 + 0.03, largeur: d },
    { rotY: -Math.PI / 2, fixe: -w / 2 - ep / 2 - 0.03, largeur: d },
  ];
  for (const f of faces) {
    const cols = Math.max(2, Math.floor(f.largeur / 2.55));
    for (let et = 0; et < etages; et++) for (let c = 0; c < cols; c++) {
      if (rand() < 0.1) continue;
      const t = (c / (cols - 1) - 0.5) * (f.largeur - 2.6);
      if (f.sud && et === 0 && Math.abs(t - porteX) < 1.7) continue;
      const y = et * HAUTEUR_ETAGE + 1.85;
      const pos = (f.rotY === 0 || f.rotY === Math.PI) ? [t, y, f.fixe] : [f.fixe, y, t];
      fenetresParVariante[Math.floor(rand() * 6)].push({ pos, rotY: f.rotY });
      appuis.push({ pos: [pos[0], y - 0.88, pos[2]], rotY: f.rotY });
      if (rand() < 0.16) clims.push({ pos: [pos[0], y - 1.25, pos[2]], rotY: f.rotY });
    }
  }
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3();
  const echelleFen = new THREE.Vector3(1, repere?.nom === 'GARE' ? 1.55 : 1, 1);
  fenetresParVariante.forEach((liste, vi) => {
    if (!liste.length) return;
    const inst = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.18, 1.68), ctx.fenetres[vi], liste.length);
    liste.forEach((f, i) => {
      e.set(0, f.rotY, 0); q.setFromEuler(e);
      m4.compose(v.set(...f.pos), q, echelleFen); inst.setMatrixAt(i, m4);
    });
    groupe.add(inst);
  });
  const instAppuis = new THREE.InstancedMesh(new THREE.BoxGeometry(1.4, 0.11, 0.3), M.beton, Math.max(1, appuis.length));
  appuis.forEach((a, i) => {
    e.set(0, a.rotY, 0); q.setFromEuler(e);
    const decal = new THREE.Vector3(Math.sin(a.rotY), 0, Math.cos(a.rotY)).multiplyScalar(0.1);
    m4.compose(v.set(a.pos[0] + decal.x, a.pos[1], a.pos[2] + decal.z), q, new THREE.Vector3(1, 1, 1));
    instAppuis.setMatrixAt(i, m4);
  });
  instAppuis.count = appuis.length; instAppuis.castShadow = true; groupe.add(instAppuis);
  for (const c of clims) {
    const decal = new THREE.Vector3(Math.sin(c.rotY), 0, Math.cos(c.rotY)).multiplyScalar(0.34);
    const clim = boite(groupe, M.rouille, 0.85, 0.62, 0.55, c.pos[0] + decal.x, c.pos[1], c.pos[2] + decal.z, 1.4);
    clim.rotation.y = c.rotY;
  }

  // Lianes sur les façades (cartes de feuillage)
  const lianes = [];
  for (let i = 0; i < 26; i++) {
    const f = faces[Math.floor(rand() * 4)];
    const t = (rand() - 0.5) * (f.largeur - 1.4);
    const y = 1 + rand() * (h - 1.6);
    const pos = (f.rotY === 0 || f.rotY === Math.PI) ? [t, y, f.fixe + Math.sign(f.fixe) * 0.1] : [f.fixe + Math.sign(f.fixe) * 0.1, y, t];
    lianes.push({ pos, rotY: f.rotY, s: 0.9 + rand() * 1.7 });
  }
  const instLianes = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.5, 2.1), M.feuillage, lianes.length);
  lianes.forEach((l, i) => {
    e.set(0, l.rotY, (rand() - 0.5) * 0.7); q.setFromEuler(e);
    m4.compose(v.set(...l.pos), q, new THREE.Vector3(l.s, l.s, 1)); instLianes.setMatrixAt(i, m4);
  });
  groupe.add(instLianes);

  // Fresque / horloge : repères visuels (19)
  if (p.fresque) {
    const fresque = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(w - 2, 8), h * 0.72),
      textureFresque(Math.floor(p.graine * 10)));
    fresque.position.set(0, h * 0.52, d / 2 + ep / 2 + 0.06); groupe.add(fresque);
  }
  if (p.horloge || repere?.nom === 'GARE') {
    const horloge = new THREE.Mesh(new THREE.CircleGeometry(1.15, 28), textureHorloge());
    horloge.position.set(0, h - 1.5, d / 2 + ep / 2 + 0.07); groupe.add(horloge);
  }
  if (repere) {
    const enseigne = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(w * 0.72, 11), 1.35),
      textureEnseigne(repere.nom));
    enseigne.position.set(0, porteH + 1.15, d / 2 + ep / 2 + 0.08); groupe.add(enseigne);
    if (p.repere === 'bibliotheque' || p.repere === 'halles') {
      for (let i = -2; i <= 2; i++) { // colonnes du portique
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.4, 5.6, 12), M.beton);
        col.position.set(i * 3.4, 2.8, d / 2 + 1.9); col.castShadow = true; groupe.add(col);
        coll(i * 3.4 - 0.4, i * 3.4 + 0.4, d / 2 + 1.5, d / 2 + 2.3, 0, 5.6);
      }
      boite(groupe, M.beton, 16.5, 0.5, 2.9, 0, 5.85, d / 2 + 1.35);
    }
    if (p.repere === 'gare') { // marquise + quai + rails envahis
      const marquise = boite(groupe, M.rouille, w * 0.92, 0.14, 3.4, 0, 4.3, d / 2 + 1.9, 2.4);
      marquise.rotation.x = 0.1;
      boite(groupe, M.trottoir, w + 3, 0.5, 3.2, 0, 0.25, d / 2 + 2.4, 4);
      for (const dz of [4.6, 6.1]) boite(groupe, M.metal, w + 6, 0.14, 0.09, 0, 0.12, d / 2 + dz);
      for (let x = -w / 2 - 2; x < w / 2 + 2; x += 1.1)
        boite(groupe, M.boisFonce, 0.32, 0.09, 2.3, x, 0.05, d / 2 + 5.35);
    }
  }

  // ---- Toit : dalle, parapet, édicule d'escalier, jardin ----
  const toit = new THREE.Group(); groupe.add(toit);
  boite(toit, M.toit, escX0 + w / 2, 0.22, d, (-w / 2 + escX0) / 2, h + 0.11, 0, 4);
  boite(toit, M.toit, w / 2 - escX0, 0.22, escZHaut + d / 2, (escX0 + w / 2) / 2, h + 0.11, (-d / 2 + escZHaut) / 2, 4);
  const parapet = (sx, sz, x, z) => { boite(toit, facade, sx, 1.02, sz, x, h + 0.51, z, 5); };
  parapet(w, 0.3, 0, -d / 2 + 0.15); parapet(w, 0.3, 0, d / 2 - 0.15);
  parapet(0.3, d, -w / 2 + 0.15, 0); parapet(0.3, d, w / 2 - 0.15, 0);
  coll(-w / 2, w / 2, -d / 2, -d / 2 + 0.3, h, h + 1.05);
  coll(-w / 2, w / 2, d / 2 - 0.3, d / 2, h, h + 1.05);
  coll(-w / 2, -w / 2 + 0.3, -d / 2, d / 2, h, h + 1.05);
  coll(w / 2 - 0.3, w / 2, -d / 2, d / 2, h, h + 1.05);
  // Édicule : murs autour de la trémie, sortie à l'ouest au nord
  boite(toit, facade, 0.24, 2.5, escZBas - escZHaut + 1.4, escX0, h + 1.25, (escZHaut + escZBas) / 2 - 0.7, 5);
  boite(toit, facade, escX1 - escX0 + 0.5, 2.5, 0.24, (escX0 + escX1) / 2, h + 1.25, escZBas + 0.35, 5);
  boite(toit, M.toit, escX1 - escX0 + 0.9, 0.18, escZBas - escZHaut + 2.0, (escX0 + escX1) / 2, h + 2.58, (escZHaut + escZBas) / 2 - 0.4, 4);
  coll(escX0 - 0.12, escX0 + 0.12, escZHaut + 1.9, escZBas + 0.4, h, h + 2.5);
  coll(escX0, escX1 + 0.3, escZBas + 0.23, escZBas + 0.47, h, h + 2.5);
  if (p.toitJardin || repere) { // terrasse végétalisée : on peut y camper (13)
    const jardin = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.55, d * 0.6), M.herbeDetail);
    jardin.rotation.x = -Math.PI / 2; jardin.position.set(-w * 0.16, h + 0.24, 0);
    jardin.receiveShadow = true; toit.add(jardin);
    const cartes = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.6, 1.6), M.feuillage, 22);
    for (let i = 0; i < 22; i++) {
      e.set(-Math.PI / 2 + (rand() - 0.5), rand() * 6.28, 0); q.setFromEuler(e);
      m4.compose(v.set(-w * 0.16 + (rand() - 0.5) * w * 0.5, h + 0.55 + rand() * 0.5, (rand() - 0.5) * d * 0.55),
        q, new THREE.Vector3(1, 1, 1));
      cartes.setMatrixAt(i, m4);
    }
    toit.add(cartes);
  }
  boite(toit, M.rouille, 1.5, 1.1, 1.1, -w / 2 + 1.6, h + 0.75, -d / 2 + 1.5, 1.6); // caisson technique

  // ---- Porte bloquée par la végétation (21) ----
  if (p.porteBloquee && !ctx.etat.coupes.includes(`porte:${p.bx},${p.bz}`)) {
    const blocage = new THREE.Group();
    const cartes = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.7, 2.2), M.feuillage, 16);
    for (let i = 0; i < 16; i++) {
      e.set((rand() - 0.5) * 0.6, (rand() - 0.5) * 0.9, (rand() - 0.5) * 0.8); q.setFromEuler(e);
      const s = 0.8 + rand() * 0.7;
      m4.compose(v.set(porteX + (rand() - 0.5) * 1.5, 0.5 + rand() * 2.1, d / 2 + 0.25 + (rand() - 0.5) * 0.5),
        q, new THREE.Vector3(s, s, 1));
      cartes.setMatrixAt(i, m4);
    }
    blocage.add(cartes); groupe.add(blocage);
    const colBlocage = { minX: p.cx + porteX - 0.85, maxX: p.cx + porteX + 0.85,
      minZ: p.cz + d / 2 - 0.2, maxZ: p.cz + d / 2 + 0.75, y0: 0, y1: 2.6 };
    colliders.push(colBlocage);
    blocages.push({ id: `porte:${p.bx},${p.bz}`, x: p.cx + porteX, y: 0, z: p.cz + d / 2 + 0.4,
      groupe: blocage, collider: colBlocage });
  }

  // ---- Intérieur (construit à proximité) ----
  let interieur = null, dalles = [];
  function construireInterieur() {
    if (interieur) return;
    interieur = new THREE.Group(); groupe.add(interieur);
    const randI = rngBloc(p.bx, p.bz, 11);
    // Doublage intérieur des murs
    const doublage = (sx, sz, x, z, mat) => boite(interieur, mat, sx, h, sz, x, h / 2, z, 4);
    doublage(w - 0.4, 0.08, 0, -d / 2 + 0.24, M.interieur);
    doublage(0.08, d - 0.4, -w / 2 + 0.24, 0, M.interieur2);
    doublage(0.08, d - 0.4, w / 2 - 0.24, 0, M.interieur);
    for (let f = 0; f < etages; f++) {
      const y = f * HAUTEUR_ETAGE;
      // Sol
      const sol = new THREE.Mesh(new THREE.PlaneGeometry(escX0 + w / 2 - 0.3, d - 0.5),
        f === 0 && p.repere === 'piscine' ? M.trottoir : M.solInterieur);
      sol.rotation.x = -Math.PI / 2;
      sol.position.set((-w / 2 + escX0) / 2, y + 0.03, 0);
      sol.receiveShadow = true; interieur.add(sol);
      // Dalle plafond (masquée en vue poupée quand on est dessous)
      if (f < etages - 1 || true) {
        const dalle = boite(interieur, M.beton, escX0 + w / 2 - 0.2, 0.18, d - 0.3,
          (-w / 2 + escX0) / 2, y + HAUTEUR_ETAGE - 0.09, 0);
        dalle.castShadow = false;
        dalles.push({ mesh: dalle, niveau: f });
      }
      // Cloison avec porte intérieure
      const cloisonX = -w * 0.08;
      const porteZ = (randI() - 0.5) * d * 0.4;
      for (const [z0, z1] of [[-d / 2 + 0.3, porteZ - 0.55], [porteZ + 0.55, d / 2 - 0.3]]) {
        if (z1 - z0 < 0.3) continue;
        boite(interieur, f % 2 ? M.interieur2 : M.interieur, 0.14, HAUTEUR_ETAGE, z1 - z0,
          cloisonX, y + HAUTEUR_ETAGE / 2, (z0 + z1) / 2, 4);
        coll(cloisonX - 0.09, cloisonX + 0.09, z0, z1, y, y + HAUTEUR_ETAGE);
      }
      boite(interieur, M.interieur, 0.14, HAUTEUR_ETAGE - 2.15, 1.1, cloisonX, y + 2.15 + (HAUTEUR_ETAGE - 2.15) / 2, porteZ, 4);
      // Marches de l'escalier
      const marches = 14;
      for (let sIdx = 0; sIdx < marches; sIdx++) {
        const t = sIdx / marches;
        boite(interieur, M.beton, escX1 - escX0, 0.14, (escZBas - escZHaut) / marches + 0.06,
          (escX0 + escX1) / 2, y + t * HAUTEUR_ETAGE + 0.07,
          escZBas - t * (escZBas - escZHaut));
      }
      // Meubles + vie abandonnée
      meubler(f, y, randI);
    }
    // Piscine : bassin plein d'eau au rez-de-chaussée
    if (p.repere === 'piscine') {
      const bassin = boite(interieur, M.trottoir, w * 0.62, 0.7, d * 0.55, -w * 0.1, 0.35, 0, 3);
      bassin.material = M.trottoir;
      const eau = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.58, d * 0.5), M.eau);
      eau.rotation.x = -Math.PI / 2; eau.position.set(-w * 0.1, 0.66, 0); interieur.add(eau);
      ctx.zonesEau.push({ x: p.cx - w * 0.1, z: p.cz, r: Math.min(w, d) * 0.3, y: 0.66 });
      boite(interieur, M.planches, 2.6, 0.14, 0.7, w * 0.28, 1.5, 0, 1.6); // plongeoir
    }
  }

  function poserMeuble(type, modele, hauteur, x, y, z, rot, prenable, f) {
    const id = `meuble:${p.bx},${p.bz},${f},${type},${Math.round(x * 10)},${Math.round(z * 10)}`;
    if (prenable && ctx.etat.meublesPris.includes(id)) return null;
    let obj;
    if (modele && ctx.modeles[modele]) obj = placerModele(ctx.modeles[modele], hauteur);
    else if (type === 'bibliotheque') {
      obj = new THREE.Group();
      boite(obj, textureLivres(), 1.7, 2.0, 0.38, 0, 1.0, 0);
      boite(obj, M.boisFonce, 1.8, 0.08, 0.44, 0, 2.04, 0);
    } else if (type === 'lit') {
      obj = new THREE.Group();
      boite(obj, M.planches, 1.5, 0.32, 2.2, 0, 0.28, 0, 1.8);
      boite(obj, M.toile, 1.42, 0.2, 2.1, 0, 0.52, 0, 1.2);
      boite(obj, M.boisFonce, 1.5, 0.85, 0.1, 0, 0.6, -1.12);
    } else { obj = new THREE.Group(); boite(obj, M.planches, 0.8, 0.8, 0.8, 0, 0.4, 0, 1.6); }
    obj.position.set(x, y, z); obj.rotation.y = rot;
    interieur.add(obj);
    const taille = obj.userData.taille ?? new THREE.Vector3(1, hauteur, 1);
    const r = Math.max(taille.x, taille.z) / 2;
    coll(x - r * 0.8, x + r * 0.8, z - r * 0.8, z + r * 0.8, y, y + Math.min(hauteur, 1.1));
    if (prenable) meubles.push({ id, type, x: p.cx + x, y, z: p.cz + z, rot, groupe: obj });
    if (type === 'chaise' || type === 'banquette')
      sieges.push({ x: p.cx + x, y: y + (type === 'chaise' ? 0.48 : 0.5), z: p.cz + z, rot, type: 'assis' });
    return obj;
  }

  function meubler(f, y, randI) {
    const zoneX = [-w / 2 + 1.6, escX0 - 1.4];
    const rx = () => zoneX[0] + randI() * (zoneX[1] - zoneX[0]);
    const rz = () => (randI() - 0.5) * (d - 3.4);
    const rot = () => Math.floor(randI() * 4) * Math.PI / 2 + (randI() - 0.5) * 0.4;
    if (p.repere === 'bibliotheque') {
      for (let i = 0; i < 5; i++)
        poserMeuble('bibliotheque', null, 2.05, -w / 2 + 1.6 + i * 2.15, y, (i % 2 ? 1 : -1) * d * 0.26, i % 2 ? Math.PI : 0, i === 2 && f === 0, f);
      poserMeuble('table', 'painted_wooden_table', 0.78, rx(), y, rz(), rot(), false, f);
      poserMeuble('chaise', 'painted_wooden_chair_01', 0.92, rx(), y, rz(), rot(), true, f);
      return;
    }
    if (p.repere === 'gare' && f === 0) {
      for (let i = 0; i < 3; i++)
        poserMeuble('banquette', 'painted_wooden_bench', 0.95, -w / 2 + 3 + i * 4.6, y, d * 0.18, 0, false, f);
      poserMeuble('caisse', 'wooden_crate_01', 0.85, rx(), y, rz(), rot(), true, f);
      return;
    }
    if (p.repere === 'halles' && f === 0) {
      for (let i = 0; i < 4; i++) {
        poserMeuble('caisse', 'wooden_crate_01', 0.85, -w / 2 + 2.4 + i * 3.6, y, (i % 2 ? 1 : -1) * d * 0.22, rot(), i === 1, f);
        poserMeuble('plante', 'planter_box_01', 0.75, -w / 2 + 3.6 + i * 3.6, y, (i % 2 ? -1 : 1) * d * 0.22, rot(), false, f);
      }
      return;
    }
    // Appartement type : table, chaises, lit ou banquette, plante, caisse, lampe
    poserMeuble('table', 'painted_wooden_table', 0.78, rx(), y, rz(), rot(), randI() < 0.5, f);
    poserMeuble('chaise', 'painted_wooden_chair_01', 0.92, rx(), y, rz(), rot(), true, f);
    if (randI() < 0.75) poserMeuble('chaise', 'painted_wooden_chair_01', 0.92, rx(), y, rz(), rot(), true, f);
    poserMeuble(randI() < 0.55 ? 'lit' : 'banquette', randI() < 0.55 ? null : 'painted_wooden_bench',
      0.95, -w / 2 + 1.9, y, rz(), Math.PI / 2, false, f);
    poserMeuble('plante', 'planter_box_01', 0.75, rx(), y, -d / 2 + 1.1, rot(), randI() < 0.6, f);
    poserMeuble('caisse', 'wooden_crate_01', 0.85, rx(), y, rz(), rot(), randI() < 0.5, f);
    if (randI() < 0.6) poserMeuble('lampe', 'wooden_lantern_01', 0.55, rx(), y, rz(), rot(), true, f);
    if (randI() < 0.5) poserMeuble('bibliotheque', null, 2.05, -w / 2 + 0.75, y, rz(), Math.PI / 2, randI() < 0.4, f);
    // Végétation qui s'infiltre + débris
    if (ctx.modeles.fern_02 && randI() < 0.8) {
      const fougere = placerModele(ctx.modeles.fern_02, 0.65);
      fougere.position.set(rx(), y, d / 2 - 0.9); interieur.add(fougere);
    }
    const tapis = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.9), M.feuillesSol);
    tapis.rotation.x = -Math.PI / 2; tapis.rotation.z = randI() * 3;
    tapis.position.set(rx(), y + 0.045, rz()); tapis.receiveShadow = true; interieur.add(tapis);
  }

  function contient(x, z, y) {
    return Math.abs(x - p.cx) < w / 2 && Math.abs(z - p.cz) < d / 2 && y < h - 0.4;
  }

  // Visibilité intérieur + vue poupée, appelé chaque frame pour les bâtiments proches.
  function maj(pos, cameraPos) {
    const dist = Math.hypot(pos.x - p.cx, pos.z - p.cz);
    if (dist < 48) construireInterieur();
    if (!interieur) return;
    interieur.visible = dist < 62;
    const dedans = contient(pos.x, pos.z, pos.y);
    const niveau = Math.max(0, Math.floor(pos.y / HAUTEUR_ETAGE));
    for (const dalle of dalles) dalle.mesh.visible = !dedans || dalle.niveau > niveau;
    toit.visible = !dedans;
    for (const murInfo of murs) {
      if (!dedans) { murInfo.mesh.visible = true; continue; }
      const versCamera = [cameraPos.x - p.cx, cameraPos.z - p.cz];
      const len = Math.hypot(...versCamera) || 1;
      const dot = (murInfo.normale[0] * versCamera[0] + murInfo.normale[1] * versCamera[1]) / len;
      murInfo.mesh.visible = dot < 0.45;
    }
  }

  return { groupe, colliders, supports, sieges, blocages, meubles, maj, contient,
    params: p, hauteur: h, largeur: w, profondeur: d, etages,
    porte: { x: p.cx + porteX, z: p.cz + d / 2 } };
}
