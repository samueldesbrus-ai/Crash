// Pièces de campement — construction libre sans récolte (décision 7).
// Modèles de la bibliothèque quand ils existent, sinon procédural texturé PBR.
// Feu allumé en permanence, juste regarder les flammes (27).
import * as THREE from 'three';
import { materiaux } from './world/materiaux.js';
import { placerModele } from './assets.js';

export const PIECES = [
  { type: 'feu', nom: 'Feu de camp' },
  { type: 'tente', nom: 'Tente' },
  { type: 'abri', nom: 'Abri en bois' },
  { type: 'palissade', nom: 'Palissade' },
  { type: 'table', nom: 'Table' },
  { type: 'chaise', nom: 'Chaise' },
  { type: 'banquette', nom: 'Banc' },
  { type: 'hamac', nom: 'Hamac' },
  { type: 'caisse', nom: 'Caisse' },
  { type: 'lanterne', nom: 'Lanterne' },
  { type: 'plante', nom: 'Jardinière' },
  { type: 'bibliotheque', nom: 'Bibliothèque' },
];

function boite(parent, mat, sx, sy, sz, x, y, z) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true;
  parent.add(m); return m;
}

export function creerPiece(type, modeles) {
  const M = materiaux();
  const g = new THREE.Group();
  g.userData.type = type;
  const modele = (nom, hauteur) => {
    if (!modeles[nom]) return false;
    g.add(placerModele(modeles[nom], hauteur)); return true;
  };
  switch (type) {
    case 'feu': {
      modele('stone_fire_pit', 0.55);
      for (let i = 0; i < 5; i++) { // bûches
        const buche = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 0.85, 7), M.boisFonce);
        const a = i / 5 * Math.PI * 2;
        buche.position.set(Math.cos(a) * 0.22, 0.34, Math.sin(a) * 0.22);
        buche.rotation.set(Math.sin(a) * 0.7, 0, Math.cos(a) * 0.7);
        buche.castShadow = true; g.add(buche);
      }
      const flammes = new THREE.Group(); flammes.name = 'flammes'; g.add(flammes);
      const matFlamme = new THREE.MeshBasicMaterial({
        color: 0xff9a3c, transparent: true, opacity: 0.82, blending: THREE.AdditiveBlending, depthWrite: false });
      const matCoeur = new THREE.MeshBasicMaterial({
        color: 0xffd98a, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
      for (let i = 0; i < 7; i++) {
        const f = new THREE.Mesh(new THREE.ConeGeometry(0.16 - i * 0.012, 0.85, 7), i < 3 ? matCoeur : matFlamme);
        f.position.set((Math.random() - 0.5) * 0.3, 0.72, (Math.random() - 0.5) * 0.3);
        f.userData.phase = Math.random() * 6.28;
        flammes.add(f);
      }
      const braises = new THREE.PointLight(0xff8a3c, 14, 9, 1.8);
      braises.position.y = 0.85; braises.name = 'lueur'; g.add(braises);
      const fumee = new THREE.Group(); fumee.name = 'fumee'; g.add(fumee);
      const matFumee = new THREE.MeshBasicMaterial({ color: 0xd8dde0, transparent: true, opacity: 0.16, depthWrite: false });
      for (let i = 0; i < 6; i++) {
        const s = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), matFumee);
        s.userData.phase = i / 6; fumee.add(s);
      }
      g.userData.rayon = 0.95;
      break;
    }
    case 'tente': {
      const toile = M.toile;
      for (const s of [-1, 1]) {
        const pan = boite(g, toile, 2.5, 0.06, 1.85, 0, 0.82, s * 0.62);
        pan.rotation.x = s * 0.72;
      }
      const fond = new THREE.Mesh(new THREE.CircleGeometry(1.05, 3), toile);
      fond.position.set(-1.24, 0.72, 0); fond.rotation.y = -Math.PI / 2; fond.rotation.z = Math.PI;
      g.add(fond);
      for (const s of [-1, 1]) {
        const mat = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.75, 7), M.bois);
        mat.position.set(s * 1.28, 0.85, 0); mat.castShadow = true; g.add(mat);
      }
      boite(g, M.feuillesSol, 2.3, 0.05, 1.9, 0, 0.05, 0);
      g.userData.rayon = 1.45;
      break;
    }
    case 'abri': {
      for (const [x, z] of [[-1.5, -1.1], [1.5, -1.1], [-1.5, 1.1], [1.5, 1.1]]) {
        const poteau = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 2.5, 8), M.ecorce);
        poteau.position.set(x, 1.25, z); poteau.castShadow = true; g.add(poteau);
      }
      const toit = boite(g, M.planches, 3.7, 0.1, 3.0, 0, 2.62, 0);
      toit.rotation.z = 0.09;
      boite(g, M.planches, 3.3, 1.5, 0.09, 0, 0.95, -1.14);
      g.userData.rayon = 1.9;
      break;
    }
    case 'palissade': {
      for (let i = 0; i < 9; i++) {
        const h = 1.35 + ((i * 37) % 10) / 28;
        const planche = boite(g, M.planches, 0.3, h, 0.07, -1.28 + i * 0.32, h / 2, (i % 2) * 0.03);
        planche.rotation.z = ((i * 53) % 10 - 5) / 160;
      }
      boite(g, M.bois, 2.9, 0.12, 0.06, 0, 0.55, -0.08);
      boite(g, M.bois, 2.9, 0.12, 0.06, 0, 1.12, -0.08);
      g.userData.rayon = 1.5;
      break;
    }
    case 'hamac': {
      for (const s of [-1, 1]) {
        const poteau = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 1.7, 8), M.ecorce);
        poteau.position.set(s * 1.55, 0.85, 0); poteau.rotation.z = -s * 0.16;
        poteau.castShadow = true; g.add(poteau);
      }
      const geo = new THREE.PlaneGeometry(2.7, 1.15, 16, 6);
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), y = pos.getY(i);
        pos.setZ(i, -Math.cos(x / 2.7 * Math.PI) * 0.34 - Math.cos(y / 1.15 * Math.PI) * 0.13);
      }
      geo.computeVertexNormals();
      const tissu = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
        map: M.toile.map, color: 0xc4b294, roughness: 0.95, side: THREE.DoubleSide }));
      tissu.rotation.x = -Math.PI / 2; tissu.position.y = 1.08;
      tissu.castShadow = true; tissu.name = 'tissu'; g.add(tissu);
      g.userData.rayon = 1.7;
      break;
    }
    case 'table': modele('painted_wooden_table', 0.78); g.userData.rayon = 0.85; break;
    case 'chaise': modele('painted_wooden_chair_01', 0.92); g.userData.rayon = 0.45; break;
    case 'banquette': modele('painted_wooden_bench', 0.95); g.userData.rayon = 0.95; break;
    case 'caisse': modele('wooden_crate_01', 0.85); g.userData.rayon = 0.55; break;
    case 'lanterne': {
      modele('wooden_lantern_01', 0.55);
      const lueur = new THREE.PointLight(0xffc98a, 3.2, 5, 1.9);
      lueur.position.y = 0.4; lueur.name = 'lueur'; g.add(lueur);
      g.userData.rayon = 0.3;
      break;
    }
    case 'plante': modele('planter_box_01', 0.78); g.userData.rayon = 0.6; break;
    case 'bibliotheque': {
      boite(g, M.boisFonce, 1.78, 2.06, 0.42, 0, 1.03, 0);
      const livres = boite(g, M.planches, 1.66, 1.9, 0.06, 0, 1.0, 0.2);
      livres.material = M.planches;
      g.userData.rayon = 0.95;
      break;
    }
    default: boite(g, M.planches, 0.8, 0.8, 0.8, 0, 0.4, 0); g.userData.rayon = 0.55;
  }
  return g;
}

// Animation des flammes/fumée/hamac (27, 26).
export function animerPiece(piece, temps) {
  piece.traverse(o => {
    if (o.name === 'flammes') {
      o.children.forEach((f, i) => {
        const p = f.userData.phase;
        f.scale.set(1 + Math.sin(temps * 11 + p) * 0.22, 1 + Math.sin(temps * 13 + p * 2) * 0.3, 1);
        f.rotation.y = temps * (1.4 + i * 0.2) + p;
        f.position.x = Math.sin(temps * 3.1 + p) * 0.07;
      });
    }
    if (o.name === 'lueur' && piece.userData.type === 'feu')
      o.intensity = 13 + Math.sin(temps * 12) * 2.4 + Math.sin(temps * 29) * 1.4;
    if (o.name === 'fumee') {
      o.children.forEach(s => {
        const t = (temps * 0.14 + s.userData.phase) % 1;
        s.position.set(Math.sin(t * 9) * 0.24 * t + t * 0.7, 1.25 + t * 2.6, Math.cos(t * 7) * 0.18 * t);
        const sc = 0.55 + t * 1.7; s.scale.set(sc, sc * 0.8, sc);
        s.material.opacity = 0.15 * (1 - t);
      });
    }
    if (o.name === 'tissu') o.rotation.z = Math.sin(temps * 0.9) * 0.035;
  });
}

// Drapeau d'umano en solo (décisions 46, 47) : point de départ, fixe,
// le campement se construit autour. Personne ne vient le voler, pas d'enjeu.
export function creerDrapeau() {
  const M = materiaux();
  const g = new THREE.Group();
  const socle = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.75, 0.5, 10), M.pierre);
  socle.position.y = 0.25; socle.castShadow = true; g.add(socle);
  const mat = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 4.6, 9), M.boisFonce);
  mat.position.y = 2.55; mat.castShadow = true; g.add(mat);
  const pommeau = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8),
    new THREE.MeshStandardMaterial({ color: 0xc9a24a, roughness: 0.35, metalness: 0.8 }));
  pommeau.position.y = 4.9; g.add(pommeau);
  const canvas = document.createElement('canvas'); canvas.width = 256; canvas.height = 160;
  const ctx2d = canvas.getContext('2d');
  ctx2d.fillStyle = '#a83226'; ctx2d.fillRect(0, 0, 256, 160);
  ctx2d.fillStyle = '#f0e4c4';
  ctx2d.beginPath(); ctx2d.arc(128, 80, 42, 0, 7); ctx2d.fill();
  ctx2d.fillStyle = '#a83226';
  ctx2d.beginPath(); ctx2d.arc(128, 80, 30, 0, 7); ctx2d.fill();
  ctx2d.fillStyle = '#f0e4c4';
  ctx2d.font = '600 44px Georgia, serif'; ctx2d.textAlign = 'center'; ctx2d.textBaseline = 'middle';
  ctx2d.fillText('Ü', 128, 84);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const geo = new THREE.PlaneGeometry(1.85, 1.12, 18, 8);
  geo.translate(0.93, 0, 0);
  const toile = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
    map: texture, side: THREE.DoubleSide, roughness: 0.9 }));
  toile.position.y = 4.18; toile.castShadow = true; toile.name = 'toile-drapeau';
  g.add(toile);
  g.userData.toile = toile;
  return g;
}

export function animerDrapeau(drapeau, temps) {
  const toile = drapeau.userData.toile;
  if (!toile) return;
  const pos = toile.geometry.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    pos.setZ(i, Math.sin(x * 3.4 - temps * 4.6) * 0.09 * (x / 1.85)
      + Math.sin(x * 6.5 - temps * 7.2) * 0.035 * (x / 1.85));
  }
  pos.needsUpdate = true;
  toile.geometry.computeVertexNormals();
  drapeau.rotation.y = 0.5 + Math.sin(temps * 0.23) * 0.35; // vent qui tourne doucement
}
