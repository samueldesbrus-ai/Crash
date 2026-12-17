// umano (décision 33) : personnage de bibliothèque d'assets gratuit (28),
// personnalisé aux signes de Samuel — bandeau rouge, cheveux mi-longs,
// machette en bandoulière dans le dos, sacoche cuir à la hanche.
// Priorité : assets/personnage.glb (futur modèle) > personnage-bibliotheque.glb
// > explorateur procédural (repli, toujours fonctionnel).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { creerExplorateur } from './player.js';

const HAUTEUR_CIBLE = 1.8;

function accessoires() {
  const rouge = new THREE.MeshStandardMaterial({ color: 0xc22e2e, roughness: 0.75 });
  const cheveux = new THREE.MeshStandardMaterial({ color: 0x3a2a1c, roughness: 0.95 });
  const cuir = new THREE.MeshStandardMaterial({ color: 0x7c4f28, roughness: 0.82 });
  const cuirFonce = new THREE.MeshStandardMaterial({ color: 0x54371c, roughness: 0.85 });
  const metal = new THREE.MeshStandardMaterial({ color: 0xb9c2c6, roughness: 0.32, metalness: 0.78 });
  const boite = (parent, mat, sx, sy, sz, x, y, z) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
    m.position.set(x, y, z); m.castShadow = true; parent.add(m); return m;
  };
  // Tête : bandeau rouge + nœud + cheveux mi-longs
  const tete = new THREE.Group();
  const bandeau = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.15, 0.075, 18, 1, true), rouge);
  bandeau.position.y = 0.055; tete.add(bandeau);
  boite(tete, rouge, 0.07, 0.06, 0.05, 0.07, 0.05, -0.145);
  for (const s of [-1, 1]) {
    const pan = boite(tete, rouge, 0.05, 0.24, 0.02, 0.07 + s * 0.04, -0.1, -0.16);
    pan.rotation.x = 0.18;
    const meche = boite(tete, cheveux, 0.07, 0.4, 0.13, s * 0.135, -0.13, -0.03);
    meche.rotation.z = s * 0.05;
  }
  const masse = boite(tete, cheveux, 0.27, 0.46, 0.1, 0, -0.16, -0.125);
  masse.rotation.x = 0.08;
  // Dos : machette en bandoulière + sangle
  const dos = new THREE.Group();
  const sangle = boite(dos, cuir, 0.09, 0.78, 0.03, 0, 0, -0.02); sangle.rotation.z = 0.62;
  const machette = new THREE.Group();
  machette.position.set(0.01, 0.02, -0.09); machette.rotation.z = 0.62; machette.scale.setScalar(0.78); dos.add(machette);
  const manche = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.033, 0.26, 8), cuirFonce);
  manche.position.y = 0.46; machette.add(manche);
  boite(machette, metal, 0.08, 0.06, 0.045, 0, 0.31, 0);
  const forme = new THREE.Shape();
  forme.moveTo(-0.05, 0.28); forme.lineTo(0.05, 0.28); forme.lineTo(0.068, -0.3);
  forme.quadraticCurveTo(0.06, -0.46, -0.018, -0.52); forme.lineTo(-0.05, -0.36); forme.closePath();
  const lame = new THREE.Mesh(new THREE.ExtrudeGeometry(forme, { depth: 0.022, bevelEnabled: false }), metal);
  lame.position.z = -0.011; lame.castShadow = true; machette.add(lame);
  // Hanche : sacoche cuir
  const sacoche = new THREE.Group();
  boite(sacoche, cuir, 0.12, 0.32, 0.28, 0, -0.12, 0);
  boite(sacoche, cuirFonce, 0.14, 0.15, 0.3, 0, 0.0, 0);
  boite(sacoche, metal, 0.15, 0.06, 0.08, 0, -0.1, 0);
  // Brassard au bras gauche : couleur du camp (49), rouge en solo
  const brassard = new THREE.Group();
  const anneau = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.15, 14, 1, true), rouge);
  anneau.castShadow = true; brassard.add(anneau);
  return { tete, dos, sacoche, machette, brassard };
}

export function creerJoueur() {
  const groupe = new THREE.Group();
  const procedural = creerExplorateur();
  groupe.add(procedural.groupe);
  let mixer = null, clips = {}, actionActuelle = null, modele = null, source = 'procedural';
  let accessoiresAttaches = null;

  async function essayer(chemin, nomSource) {
    const reponse = await fetch(chemin, { method: 'HEAD' }).catch(() => null);
    if (!reponse?.ok) return false;
    const gltf = await new GLTFLoader().loadAsync(chemin);
    modele = gltf.scene;
    modele.updateMatrixWorld(true);
    // Hauteur depuis les os (la bbox d'un mesh skinné ment)
    let minY = Infinity, maxY = -Infinity, aDesOs = false;
    modele.traverse(o => {
      if (!o.isBone) return;
      aDesOs = true;
      const v = new THREE.Vector3(); o.getWorldPosition(v);
      minY = Math.min(minY, v.y); maxY = Math.max(maxY, v.y);
    });
    if (!aDesOs) { const b = new THREE.Box3().setFromObject(modele); minY = b.min.y; maxY = b.max.y; }
    const hauteur = (maxY - minY) * 1.12 || 1; // os tête -> sommet du crâne
    const echelle = HAUTEUR_CIBLE / hauteur;
    modele.scale.setScalar(echelle);
    modele.position.y = -minY * echelle + 0.02;
    modele.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    if (gltf.animations?.length) {
      mixer = new THREE.AnimationMixer(modele);
      for (const clip of gltf.animations) clips[clip.name.toLowerCase()] = mixer.clipAction(clip);
    }
    // Accessoires de Samuel attachés aux os (28)
    const acc = accessoires();
    accessoiresAttaches = acc;
    modele.updateMatrixWorld(true);
    const os = {};
    modele.traverse(o => {
      if (!o.isBone) return;
      const n = o.name.toLowerCase();
      if (/head/.test(n) && !os.tete) os.tete = o;
      if (/(chest|spine2|upperchest)/.test(n) && !os.dos) os.dos = o;
      if (/(hips|pelvis)/.test(n) && !os.hanches) os.hanches = o;
      if (/(upperarm\.l|arm\.l|leftarm)/.test(n) && !os.brasG) os.brasG = o;
    });
    const attacher = (objet, osCible, decalage) => {
      if (!osCible) { groupe.add(objet); objet.position.copy(decalage); return; }
      const echelleMonde = new THREE.Vector3();
      osCible.getWorldScale(echelleMonde);
      objet.scale.setScalar(1 / (echelleMonde.x || 1));
      objet.position.copy(decalage).multiplyScalar(1 / (echelleMonde.x || 1));
      osCible.add(objet);
    };
    attacher(acc.tete, os.tete, new THREE.Vector3(0, 0.02, 0));
    attacher(acc.dos, os.dos, new THREE.Vector3(0, 0.05, -0.17));
    attacher(acc.sacoche, os.hanches, new THREE.Vector3(-0.27, -0.02, 0.02));
    if (os.brasG) attacher(acc.brassard, os.brasG, new THREE.Vector3(0, -0.1, 0));
    groupe.remove(procedural.groupe);
    groupe.add(modele);
    source = nomSource;
    return true;
  }
  (async () => {
    try {
      if (await essayer('assets/personnage.glb', 'glb-personnalise')) return;
      await essayer('assets/models/personnage-bibliotheque.glb', 'bibliotheque');
    } catch (err) { console.warn('Personnage bibliothèque illisible, repli procédural', err); }
  })();

  function jouer(noms, vitesseLecture = 1) {
    let action = null;
    for (const nom of noms) {
      const cle = Object.keys(clips).find(k => k.includes(nom));
      if (cle) { action = clips[cle]; break; }
    }
    if (!action) return;
    if (actionActuelle !== action) {
      action.reset().fadeIn(0.22).play();
      if (actionActuelle) actionActuelle.fadeOut(0.22);
      actionActuelle = action;
    }
    action.timeScale = vitesseLecture;
  }

  // vitesse: 0..1 (1 = course) ; pose comme player.js ; enAir: saut/chute
  function animer(dt, vitesse, temps, pose = null, enAir = false) {
    if (!modele) { procedural.animer(dt, vitesse, temps, pose); return; }
    if (mixer) mixer.update(dt);
    if (pose?.type === 'assis') jouer(['sit', 'sitting', 'idle']);
    else if (pose?.type === 'allonge') jouer(['lie', 'sleep', 'idle']);
    else if (pose) jouer(['idle']);
    else if (enAir) jouer(['jump', 'fall', 'idle'], 0.9);
    else if (vitesse > 0.62) jouer(['run', 'jog', 'walk'], 0.9 + vitesse * 0.5);
    else if (vitesse > 0.04) jouer(['walk', 'run'], 0.55 + vitesse * 1.1);
    else jouer(['idle', 'stand']);
    groupe.position.y = pose?.type === 'assis' ? -0.06 : 0;
  }
  return { groupe, animer, get source() { return source; },
    get clips() { return Object.keys(clips); } };
}
