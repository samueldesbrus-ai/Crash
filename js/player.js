// Personnage principal (décision 4, description exacte de Samuel) :
// « Un explorateur adulte avec une machette en bandoulière dans le dos et un
//   bandeau rouge autour de la tête et des cheveux mi-long et une sacoche en cuir »
// Low-poly procédural, marche procédurale (bras/jambes en opposition).
import * as THREE from 'three';

const mat = (c, rough = 0.9) => new THREE.MeshStandardMaterial({ color: c, roughness: rough, flatShading: true });

function boite(parent, m, sx, sy, sz, x, y, z) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), m);
  mesh.position.set(x, y, z); mesh.castShadow = true; parent.add(mesh); return mesh;
}
function capsule(parent, m, r, len, x, y, z) {
  const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 4, 10), m);
  mesh.position.set(x, y, z); mesh.castShadow = true; parent.add(mesh); return mesh;
}

export function creerExplorateur() {
  const peau = mat(0xd9a077), chemise = mat(0x7a8b5a), pantalon = mat(0x5c4a36),
    cheveux = mat(0x3a2a1c), rouge = mat(0xc22e2e, 0.75), cuir = mat(0x7c4f28, 0.8),
    cuirFonce = mat(0x5d3a1e, 0.8), metal = new THREE.MeshStandardMaterial({ color: 0xb9c2c6, roughness: 0.35, metalness: 0.75, flatShading: true }),
    botte = mat(0x4a3524, 0.85);

  const racine = new THREE.Group();          // position au sol, orientation
  const corps = new THREE.Group();           // rebond de marche
  racine.add(corps);

  // Torse (chemise d'explorateur) + ceinture
  const torse = boite(corps, chemise, 0.52, 0.68, 0.3, 0, 1.18, 0);
  torse.geometry.translate(0, 0, 0);
  boite(corps, cuirFonce, 0.54, 0.1, 0.32, 0, 0.86, 0);           // ceinture
  boite(corps, chemise, 0.46, 0.14, 0.28, 0, 1.56, 0);            // épaules

  // Sangle de bandoulière diagonale (devant et derrière), épaule droite -> hanche gauche
  for (const zSigne of [1, -1]) {
    const sangle = boite(corps, cuir, 0.11, 0.95, 0.035, 0, 1.2, zSigne * 0.17);
    sangle.rotation.z = 0.62;
  }

  // Machette dans le dos, en diagonale : manche en haut à droite, lame vers hanche gauche
  const machette = new THREE.Group();
  machette.position.set(0.02, 1.22, -0.24);
  machette.rotation.z = 0.62;
  corps.add(machette);
  const manche = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.3, 8), cuirFonce);
  manche.position.y = 0.52; manche.castShadow = true; machette.add(manche);
  boite(machette, metal, 0.09, 0.07, 0.05, 0, 0.35, 0);            // garde
  const formeLame = new THREE.Shape();
  formeLame.moveTo(-0.055, 0.32); formeLame.lineTo(0.055, 0.32);
  formeLame.lineTo(0.075, -0.34); formeLame.quadraticCurveTo(0.07, -0.52, -0.02, -0.58);
  formeLame.lineTo(-0.055, -0.4); formeLame.closePath();
  const lame = new THREE.Mesh(new THREE.ExtrudeGeometry(formeLame, { depth: 0.025, bevelEnabled: false }), metal);
  lame.position.z = -0.012; lame.castShadow = true; machette.add(lame);

  // Sacoche en cuir sur la hanche gauche, avec rabat et fermoir
  const sacoche = new THREE.Group();
  sacoche.position.set(-0.36, 0.82, 0.02);
  corps.add(sacoche);
  boite(sacoche, cuir, 0.13, 0.34, 0.3, 0, -0.1, 0);
  boite(sacoche, cuirFonce, 0.15, 0.16, 0.32, 0, 0.02, 0);         // rabat
  boite(sacoche, metal, 0.16, 0.07, 0.09, 0, -0.08, 0);            // fermoir

  // Tête, cheveux mi-longs, bandeau rouge
  const tete = new THREE.Group(); tete.position.y = 1.78; corps.add(tete);
  const crane = new THREE.Mesh(new THREE.SphereGeometry(0.21, 18, 14), peau);
  crane.scale.set(0.92, 1.05, 0.98); crane.castShadow = true; tete.add(crane);
  capsule(tete, peau, 0.07, 0.08, 0, -0.24, 0);                    // cou
  // Cheveux : calotte + masse arrière qui descend aux épaules + mèches latérales
  const calotte = new THREE.Mesh(new THREE.SphereGeometry(0.225, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.62), cheveux);
  calotte.scale.set(0.95, 1.02, 1); calotte.position.set(0, 0.035, -0.015); calotte.castShadow = true; tete.add(calotte);
  const masseArriere = boite(tete, cheveux, 0.36, 0.52, 0.13, 0, -0.2, -0.16);
  masseArriere.rotation.x = 0.1;
  for (const s of [-1, 1]) {
    const meche = boite(tete, cheveux, 0.09, 0.44, 0.16, s * 0.19, -0.16, -0.03);
    meche.rotation.z = s * 0.06;
  }
  // Bandeau rouge autour de la tête + nœud à l'arrière avec pans
  const bandeau = new THREE.Mesh(new THREE.CylinderGeometry(0.228, 0.232, 0.11, 20, 1, true), rouge);
  bandeau.scale.set(0.95, 1, 1); bandeau.position.y = 0.1; bandeau.castShadow = true; tete.add(bandeau);
  const noeud = boite(tete, rouge, 0.1, 0.09, 0.07, 0.1, 0.1, -0.22);
  const pans = [];
  for (const s of [-1, 1]) {
    const pan = boite(tete, rouge, 0.07, 0.3, 0.025, 0.1 + s * 0.05, -0.06, -0.24);
    pan.geometry.translate(0, -0.12, 0); pan.position.y = 0.06;
    pans.push(pan);
  }
  // Visage minimal : yeux
  for (const s of [-1, 1]) boite(tete, mat(0x2a2019), 0.035, 0.045, 0.02, s * 0.075, 0.01, 0.2);

  // Bras : épaule -> haut du bras (manche) -> avant-bras (peau) -> main
  function bras(cote) {
    const epaule = new THREE.Group(); epaule.position.set(cote * 0.32, 1.5, 0); corps.add(epaule);
    capsule(epaule, chemise, 0.095, 0.2, 0, -0.16, 0);
    const coude = new THREE.Group(); coude.position.y = -0.34; epaule.add(coude);
    capsule(coude, peau, 0.075, 0.18, 0, -0.14, 0);
    const main = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), peau);
    main.position.y = -0.34; main.castShadow = true; coude.add(main);
    epaule.rotation.z = cote * 0.1;
    return { epaule, coude };
  }
  // Jambes : hanche -> cuisse -> tibia -> botte
  function jambe(cote) {
    const hanche = new THREE.Group(); hanche.position.set(cote * 0.14, 0.86, 0); corps.add(hanche);
    capsule(hanche, pantalon, 0.115, 0.26, 0, -0.2, 0);
    const genou = new THREE.Group(); genou.position.y = -0.42; hanche.add(genou);
    capsule(genou, pantalon, 0.09, 0.22, 0, -0.18, 0);
    boite(genou, botte, 0.15, 0.11, 0.3, 0, -0.4, 0.05);
    return { hanche, genou };
  }
  const brasG = bras(-1), brasD = bras(1), jambeG = jambe(-1), jambeD = jambe(1);
  // Brassard au bras gauche : couleur du camp (49), rouge en solo.
  const brassard = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.17, 14, 1, true), rouge);
  brassard.position.y = -0.14; brassard.castShadow = true; brasG.epaule.add(brassard);

  let phase = 0;
  // vitesse: 0..1. pose: null | {type:'assis'|'allonge'|'caresse'|'coupe'|'porte', t}
  function animer(dt, vitesse, temps, pose = null) {
    dtPose = dt;
    if (pose) { poser(pose, temps); return; }
    corps.position.y = 0; corps.rotation.x = 0;
    phase += dt * (2.2 + vitesse * 7.5) * (vitesse > 0.02 ? 1 : 0);
    const amp = Math.min(1, vitesse * 1.6);
    const s = Math.sin(phase), c = Math.cos(phase);
    jambeG.hanche.rotation.x = s * 0.62 * amp;
    jambeD.hanche.rotation.x = -s * 0.62 * amp;
    jambeG.genou.rotation.x = Math.max(0, -c) * 0.85 * amp + 0.04;
    jambeD.genou.rotation.x = Math.max(0, c) * 0.85 * amp + 0.04;
    brasG.epaule.rotation.x = -s * 0.55 * amp;
    brasD.epaule.rotation.x = s * 0.55 * amp;
    brasG.coude.rotation.x = -0.25 - Math.max(0, s) * 0.4 * amp;
    brasD.coude.rotation.x = -0.25 - Math.max(0, -s) * 0.4 * amp;
    corps.position.y = Math.abs(Math.cos(phase)) * 0.055 * amp + Math.sin(temps * 1.8) * 0.008 * (1 - amp);
    corps.rotation.y = s * 0.07 * amp;
    corps.rotation.z = c * 0.025 * amp;
    tete.rotation.x = 0.05 * amp + Math.sin(temps * 0.9) * 0.02 * (1 - amp);
    masseArriere.rotation.x = 0.1 + Math.abs(s) * 0.08 * amp;
    pans.forEach((p, i) => { p.rotation.x = 0.25 + Math.sin(phase * 1 + i * 1.7) * 0.3 * amp + Math.sin(temps * 2.2 + i) * 0.06; });
    sacoche.rotation.x = Math.sin(phase) * 0.14 * amp;
    machette.rotation.x = Math.sin(phase) * 0.03 * amp;
    brasG.epaule.rotation.z = -0.1; brasD.epaule.rotation.z = 0.1;
  }
  function poser(pose, temps) {
    const respiration = Math.sin(temps * 1.7) * 0.012;
    corps.rotation.y = 0; corps.rotation.z = 0;
    if (pose.type === 'assis') {           // banc, rebord, autour du feu (26, 27)
      corps.position.y = -0.42 + respiration; corps.rotation.x = 0.06;
      jambeG.hanche.rotation.x = jambeD.hanche.rotation.x = -1.45;
      jambeG.genou.rotation.x = 1.35 + Math.sin(temps * 1.3) * 0.07;   // jambes pendantes
      jambeD.genou.rotation.x = 1.35 + Math.cos(temps * 1.1) * 0.07;
      brasG.epaule.rotation.x = brasD.epaule.rotation.x = -0.32;
      brasG.coude.rotation.x = brasD.coude.rotation.x = -0.55;
    } else if (pose.type === 'allonge') {  // hamac (26)
      corps.position.y = 0.32; corps.rotation.x = -Math.PI / 2 + 0.16;
      corps.rotation.z = Math.sin(temps * 0.9) * 0.045;                  // balancement doux
      jambeG.hanche.rotation.x = jambeD.hanche.rotation.x = 0.06;
      jambeG.genou.rotation.x = jambeD.genou.rotation.x = 0.12;
      brasG.epaule.rotation.x = brasD.epaule.rotation.x = -0.5;
      brasG.coude.rotation.x = brasD.coude.rotation.x = -1.9;            // mains derrière la tête
      brasG.epaule.rotation.z = -0.85; brasD.epaule.rotation.z = 0.85;
    } else if (pose.type === 'caresse') {  // accroupi, main tendue (23)
      corps.position.y = -0.52 + respiration; corps.rotation.x = 0.34;
      jambeG.hanche.rotation.x = jambeD.hanche.rotation.x = -2.0;
      jambeG.genou.rotation.x = jambeD.genou.rotation.x = 2.15;
      brasD.epaule.rotation.x = -0.95 + Math.sin(temps * 3.4) * 0.13;    // caresse
      brasD.coude.rotation.x = -0.35;
      brasG.epaule.rotation.x = -0.25; brasG.coude.rotation.x = -0.8;
      tete.rotation.x = 0.32;
    } else if (pose.type === 'coupe') {    // coup de machette (21), t: 0..1
      const t = pose.t ?? 0;
      const balan = Math.sin(t * Math.PI);
      corps.position.y = -0.08 * balan; corps.rotation.x = 0.22 * balan;
      corps.rotation.y = -0.5 + t * 1.15;
      brasD.epaule.rotation.x = -2.5 + t * 2.1;
      brasD.epaule.rotation.z = 0.55 - t * 0.8;
      brasD.coude.rotation.x = -0.4 + balan * 0.3;
      brasG.epaule.rotation.x = 0.45 * balan; brasG.coude.rotation.x = -0.7;
      jambeG.hanche.rotation.x = -0.3 * balan; jambeD.hanche.rotation.x = 0.25 * balan;
      machette.visible = false; // elle est en main pendant le coup (voir main.js)
    } else if (pose.type === 'porte') {    // meuble à bout de bras au-dessus de la tête (30)
      machette.visible = true;
      phase += dtPose * 6.4;
      const s = Math.sin(phase), amp = pose.bouge ? 0.42 : 0;
      corps.position.y = Math.abs(Math.cos(phase)) * 0.035 * (pose.bouge ? 1 : 0) + respiration;
      corps.rotation.x = -0.05; corps.rotation.z = Math.cos(phase) * 0.03 * (pose.bouge ? 1 : 0);
      brasG.epaule.rotation.x = brasD.epaule.rotation.x = -3.05;         // bras levés
      brasG.epaule.rotation.z = -0.34; brasD.epaule.rotation.z = 0.34;
      brasG.coude.rotation.x = brasD.coude.rotation.x = -0.18;
      jambeG.hanche.rotation.x = s * amp; jambeD.hanche.rotation.x = -s * amp;
      jambeG.genou.rotation.x = Math.max(0, -Math.cos(phase)) * 0.5 * (pose.bouge ? 1 : 0) + 0.05;
      jambeD.genou.rotation.x = Math.max(0, Math.cos(phase)) * 0.5 * (pose.bouge ? 1 : 0) + 0.05;
      tete.rotation.x = -0.14;
    }
    if (pose.type !== 'coupe') machette.visible = true;
    if (pose.type !== 'porte' && pose.type !== 'allonge') {
      brasG.epaule.rotation.z = -0.1; brasD.epaule.rotation.z = 0.1;
    }
  }
  let dtPose = 0.016;
  return { groupe: racine, animer };
}

// Placeholder étape 1 (remplacé par l'explorateur à l'étape 4).
export function creerCapsulePlaceholder() {
  const groupe = new THREE.Group();
  const corps = new THREE.Mesh(new THREE.CapsuleGeometry(0.34, 0.9, 4, 12), mat(0x8a94a0));
  corps.position.y = 0.95; corps.castShadow = true; groupe.add(corps);
  const nez = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.4, 10), mat(0xc22e2e));
  nez.rotation.x = Math.PI / 2; nez.position.set(0, 1.45, 0.42); groupe.add(nez);
  return { groupe, animer() {} };
}
