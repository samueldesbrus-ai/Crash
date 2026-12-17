// Matériaux partagés du monde : PBR de la bibliothèque (assets.js) + textures
// dessinées en canvas (fenêtres, enseignes, fresque, horloge, livres).
import * as THREE from 'three';
import { materiauPBR, textureFeuillage } from '../assets.js';

export const FACADES = ['worn_brick_wall', 'brick_wall_02', 'damaged_plaster',
  'cracked_concrete_wall', 'worn_mossy_plasterwall', 'blue_plaster_weathered'];
const TEINTES = [0xffffff, 0xf3e6d4, 0xe8d8c8, 0xdfe6da, 0xf0e2cc, 0xd8e2e4];

let M = null;
export function materiaux() {
  if (M) return M;
  M = {
    facades: FACADES.map((f, i) => materiauPBR(f, { echelle: 5, teinte: TEINTES[i] })),
    asphalte: materiauPBR('asphalt_02', { echelle: 7 }),
    trottoir: materiauPBR('concrete_pavement_02', { echelle: 4 }),
    herbeSol: materiauPBR('leafy_grass', { echelle: 9 }),
    herbeDetail: materiauPBR('ground037', { echelle: 6 }),
    terre: materiauPBR('brown_mud_dry', { echelle: 5 }),
    feuillesSol: materiauPBR('forest_leaves_02', { echelle: 6 }),
    toit: materiauPBR('grey_roof_tiles', { echelle: 4, teinte: 0x8f9296 }),
    rouille: materiauPBR('rusty_metal', { echelle: 2.2 }),
    planches: materiauPBR('wood_planks_grey', { echelle: 2.4 }),
    ecorce: materiauPBR('bark_brown_01', { echelle: 1.6 }),
    toile: materiauPBR('fabric060', { echelle: 1.4, teinte: 0x9c8c66 }),
    interieur: materiauPBR('damaged_plaster', { echelle: 4, teinte: 0xe9e0cd }),
    interieur2: materiauPBR('blue_plaster_weathered', { echelle: 4, teinte: 0xd8ddd2 }),
    solInterieur: materiauPBR('wood_planks_grey', { echelle: 3, teinte: 0xa88a68 }),
    feuillage: textureFeuillage(),
    beton: new THREE.MeshStandardMaterial({ color: 0x9a968c, roughness: 0.95 }),
    betonFonce: new THREE.MeshStandardMaterial({ color: 0x6e6a62, roughness: 0.97 }),
    metal: new THREE.MeshStandardMaterial({ color: 0x596066, roughness: 0.45, metalness: 0.8 }),
    bois: new THREE.MeshStandardMaterial({ color: 0x7a5a3c, roughness: 0.9 }),
    boisFonce: new THREE.MeshStandardMaterial({ color: 0x543d28, roughness: 0.92 }),
    pierre: new THREE.MeshStandardMaterial({ color: 0x8d8778, roughness: 1, flatShading: true }),
    eau: new THREE.MeshStandardMaterial({
      color: 0x3d6e84, roughness: 0.08, metalness: 0.05, transparent: true, opacity: 0.84, envMapIntensity: 0.55,
      envMapIntensity: 1.6,
    }),
    vitre: new THREE.MeshStandardMaterial({ color: 0x2c3e46, roughness: 0.12, metalness: 0.35, envMapIntensity: 1.3 }),
  };
  return M;
}

function canvasTex(w, h, dessiner) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  dessiner(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

// Fenêtres crédibles : cadre, meneaux, reflets, variantes (brisée, rideau, plante).
export function texturesFenetres() {
  const variantes = [];
  for (let v = 0; v < 6; v++) {
    variantes.push(canvasTex(192, 288, (g, w, h) => {
      g.fillStyle = '#e6e0d2'; g.fillRect(0, 0, w, h);               // cadre peint écaillé
      g.fillStyle = 'rgba(120,105,85,.55)';
      for (let i = 0; i < 26; i++) g.fillRect(Math.random() * w, Math.random() * h, 3, 7);
      const gx = 16, gy = 16, gw = w - 32, gh = h - 32;
      const grad = g.createLinearGradient(gx, gy, gx + gw, gy + gh);
      if (v === 3) { grad.addColorStop(0, '#171c1a'); grad.addColorStop(1, '#232a26'); }
      else { grad.addColorStop(0, '#9fc4d4'); grad.addColorStop(0.45, '#4d6672'); grad.addColorStop(1, '#2c3e46'); }
      g.fillStyle = grad; g.fillRect(gx, gy, gw, gh);
      if (v === 1) { // rideau jauni
        g.fillStyle = 'rgba(226,214,188,.92)';
        g.beginPath(); g.moveTo(gx, gy); g.lineTo(gx + gw * 0.55, gy);
        g.quadraticCurveTo(gx + gw * 0.3, gy + gh * 0.6, gx + gw * 0.5, gy + gh);
        g.lineTo(gx, gy + gh); g.closePath(); g.fill();
      }
      if (v === 2) { // vitre brisée
        g.strokeStyle = 'rgba(220,235,240,.85)'; g.lineWidth = 2;
        g.beginPath();
        let x = gx + gw * 0.6, y = gy + gh * 0.35;
        g.moveTo(x, y);
        for (let i = 0; i < 7; i++) { x += (Math.random() - 0.5) * 70; y += Math.random() * 46; g.lineTo(x, y); }
        g.stroke();
        g.fillStyle = '#10140f';
        g.beginPath(); g.moveTo(gx + gw * 0.45, gy); g.lineTo(gx + gw, gy); g.lineTo(gx + gw, gy + gh * 0.4);
        g.lineTo(gx + gw * 0.62, gy + gh * 0.3); g.closePath(); g.fill();
      }
      if (v === 4) { // plante derrière la vitre
        g.fillStyle = 'rgba(52,94,44,.9)';
        for (let i = 0; i < 22; i++) {
          g.beginPath();
          g.ellipse(gx + Math.random() * gw, gy + gh * (0.45 + Math.random() * 0.55),
            12 + Math.random() * 22, 7 + Math.random() * 13, Math.random() * 3, 0, 7);
          g.fill();
        }
      }
      if (v === 5) { // volets entrouverts
        g.fillStyle = '#5d7263';
        g.fillRect(gx, gy, gw * 0.34, gh); g.fillRect(gx + gw * 0.8, gy, gw * 0.2, gh);
        g.fillStyle = 'rgba(0,0,0,.25)';
        for (let y = gy + 8; y < gy + gh; y += 14) { g.fillRect(gx, y, gw * 0.34, 3); g.fillRect(gx + gw * 0.8, y, gw * 0.2, 3); }
      }
      g.fillStyle = '#ddd5c4';
      g.fillRect(gx + gw / 2 - 4, gy, 8, gh);                          // meneau vertical
      g.fillRect(gx, gy + gh * 0.42, gw, 7);                           // traverse
      g.fillStyle = 'rgba(255,255,255,.20)';
      g.beginPath(); g.moveTo(gx + 12, gy + gh); g.lineTo(gx + gw * 0.5, gy);
      g.lineTo(gx + gw * 0.72, gy); g.lineTo(gx + gw * 0.3, gy + gh); g.closePath(); g.fill();
    }));
  }
  return variantes.map(t => new THREE.MeshStandardMaterial({ map: t, roughness: 0.4, metalness: 0.08 }));
}

export function textureEnseigne(texte, fond = '#3d4a42', lettre = '#e8e2d0') {
  return new THREE.MeshStandardMaterial({
    map: canvasTex(1024, 160, (g, w, h) => {
      g.fillStyle = fond; g.fillRect(0, 0, w, h);
      g.strokeStyle = lettre; g.lineWidth = 5; g.strokeRect(14, 14, w - 28, h - 28);
      g.fillStyle = lettre; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = `600 ${texte.length > 10 ? 64 : 82}px Georgia, serif`;
      g.fillText(texte, w / 2, h / 2 + 4);
      g.fillStyle = 'rgba(70,90,60,.5)';                              // mousse qui gagne
      for (let i = 0; i < 40; i++) g.fillRect(Math.random() * w, h - Math.random() * 34, 14, 8);
    }), roughness: 0.85,
  });
}

export function textureHorloge() {
  return new THREE.MeshStandardMaterial({
    map: canvasTex(384, 384, (g, w, h) => {
      g.fillStyle = '#e9e2cf'; g.beginPath(); g.arc(192, 192, 182, 0, 7); g.fill();
      g.strokeStyle = '#3a3f3a'; g.lineWidth = 14; g.beginPath(); g.arc(192, 192, 172, 0, 7); g.stroke();
      g.fillStyle = '#3a3f3a';
      for (let i = 0; i < 12; i++) {
        const a = i / 12 * Math.PI * 2;
        g.save(); g.translate(192 + Math.sin(a) * 142, 192 - Math.cos(a) * 142);
        g.rotate(a); g.fillRect(-5, -16, 10, 32); g.restore();
      }
      g.strokeStyle = '#2c2f2c'; g.lineCap = 'round';
      g.lineWidth = 17; g.beginPath(); g.moveTo(192, 192);
      g.lineTo(192 + Math.sin(2.4) * 92, 192 - Math.cos(2.4) * 92); g.stroke();   // figée ~ 4 h 37
      g.lineWidth = 11; g.beginPath(); g.moveTo(192, 192);
      g.lineTo(192 + Math.sin(3.87) * 136, 192 - Math.cos(3.87) * 136); g.stroke();
      g.fillStyle = 'rgba(80,105,64,.55)';
      for (let i = 0; i < 26; i++) g.fillRect(Math.random() * w, h * 0.72 + Math.random() * h * 0.28, 16, 7);
    }), roughness: 0.8,
  });
}

export function textureFresque(graine) {
  const palettes = [['#b8563c', '#d9a05b', '#5d7263', '#e8e2d0'], ['#3d5a6c', '#87a8a4', '#d9c9a3', '#b8563c'],
    ['#6c7a3d', '#c9b458', '#8a5a44', '#e5ddc8']];
  const p = palettes[graine % palettes.length];
  return new THREE.MeshStandardMaterial({
    map: canvasTex(512, 768, (g, w, h) => {
      g.fillStyle = p[3]; g.fillRect(0, 0, w, h);
      g.fillStyle = p[1]; g.beginPath(); g.arc(w * 0.68, h * 0.3, 120, 0, 7); g.fill();  // soleil
      g.fillStyle = p[2];
      g.beginPath(); g.moveTo(0, h); g.quadraticCurveTo(w * 0.4, h * 0.42, w, h * 0.78);
      g.lineTo(w, h); g.closePath(); g.fill();                                          // colline
      g.fillStyle = p[0];
      g.beginPath(); g.moveTo(w * 0.2, h); g.quadraticCurveTo(w * 0.34, h * 0.55, w * 0.46, h);
      g.closePath(); g.fill();                                                          // arbre stylisé
      g.fillStyle = p[2];
      for (let i = 0; i < 5; i++) {                                                     // oiseaux
        const x = 70 + i * 82, y = 110 + (i % 2) * 46;
        g.beginPath(); g.moveTo(x - 22, y); g.quadraticCurveTo(x, y - 16, x + 4, y);
        g.quadraticCurveTo(x + 14, y - 14, x + 30, y - 4); g.lineWidth = 6;
        g.strokeStyle = p[2]; g.stroke();
      }
      g.fillStyle = 'rgba(90,80,70,.35)';
      for (let i = 0; i < 60; i++) g.fillRect(Math.random() * w, Math.random() * h, 4, 12); // usure
    }), roughness: 0.92,
  });
}

export function textureLivres() {
  return new THREE.MeshStandardMaterial({
    map: canvasTex(512, 512, (g, w, h) => {
      g.fillStyle = '#4a3826'; g.fillRect(0, 0, w, h);
      const couleurs = ['#7a3b2e', '#39536b', '#5d6b3a', '#8a6d3b', '#5b3a5e', '#74584a', '#2e5e52', '#96422e'];
      for (let etagere = 0; etagere < 4; etagere++) {
        const y0 = etagere * 128;
        let x = 8;
        while (x < w - 20) {
          const bw = 14 + Math.random() * 22, bh = 84 + Math.random() * 30;
          if (Math.random() < 0.08) { x += 30; continue; }                              // trou
          g.fillStyle = couleurs[Math.floor(Math.random() * couleurs.length)];
          g.fillRect(x, y0 + 118 - bh, bw, bh);
          g.fillStyle = 'rgba(240,230,200,.75)';
          g.fillRect(x + 3, y0 + 118 - bh + 12, bw - 6, 4);
          x += bw + 2;
        }
        g.fillStyle = '#3a2a1c'; g.fillRect(0, y0 + 118, w, 10);
      }
    }), roughness: 0.9,
  });
}
