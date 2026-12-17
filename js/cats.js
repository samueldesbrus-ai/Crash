// Chats errants (décision 22) qu'on peut caresser (23).
// Modèle « Orange Tabby » de vinish.dev, CC BY 4.0 (voir ASSETS.md),
// décimé à ~8 000 triangles ; robes variées par teinte du matériau.
import * as THREE from 'three';
import { chargerModele } from './assets.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

const ROBES = [0xffffff, 0x8a8f96, 0x3c3a38, 0xd8c9ae, 0x6b5a4a, 0xb9b3a8];

export async function creerChats(scene, nombre = 5) {
  const gltf = await chargerModele('chat');
  const chats = [];
  if (!gltf) return { chats, maj() {}, plusProche: () => null };
  for (let i = 0; i < nombre; i++) {
    const modele = SkeletonUtils.clone(gltf.scene);
    modele.traverse(o => {
      if (o.isMesh) {
        o.castShadow = true;
        o.material = o.material.clone();
        if (/fur/i.test(o.material.name)) o.material.color = new THREE.Color(ROBES[i % ROBES.length]);
      }
    });
    const groupe = new THREE.Group(); groupe.add(modele); scene.add(groupe);
    const mixer = new THREE.AnimationMixer(modele);
    const clips = {};
    for (const clip of gltf.animations) clips[clip.name.toLowerCase()] = mixer.clipAction(clip);
    const chat = {
      groupe, mixer, clips, action: null,
      x: (Math.random() - 0.5) * 40, z: (Math.random() - 0.5) * 40, y: 0,
      orientation: Math.random() * 6.28, etat: 'assis', minuteur: 2 + Math.random() * 6,
      cible: null, caresseJusqua: 0,
    };
    groupe.position.set(chat.x, 0, chat.z);
    jouer(chat, 'sit');
    chats.push(chat);
  }
  function jouer(chat, nom) {
    const action = chat.clips[nom] || chat.clips.idle;
    if (!action || chat.action === action) return;
    action.reset().fadeIn(0.35).play();
    if (chat.action) chat.action.fadeOut(0.35);
    chat.action = action;
  }
  function maj(dt, temps, posJoueur) {
    for (const chat of chats) {
      chat.mixer.update(dt);
      const distJoueur = Math.hypot(chat.x - posJoueur.x, chat.z - posJoueur.z);
      if (distJoueur > 95) { // réapparaît dans un quartier proche, hors de vue
        const a = Math.random() * 6.28;
        chat.x = posJoueur.x + Math.cos(a) * 55; chat.z = posJoueur.z + Math.sin(a) * 55;
        chat.etat = 'assis'; chat.minuteur = 3;
      }
      if (temps < chat.caresseJusqua) { // se frotte contre umano (23)
        const cible = Math.atan2(posJoueur.x - chat.x, posJoueur.z - chat.z);
        chat.orientation += Math.sin(temps * 5.2) * dt * 1.4;
        if (distJoueur > 0.62) {
          chat.x += Math.sin(cible) * dt * 0.55;
          chat.z += Math.cos(cible) * dt * 0.55;
          jouer(chat, 'walk');
        } else jouer(chat, 'idle');
      } else {
        chat.minuteur -= dt;
        if (chat.etat === 'marche' && chat.cible) {
          const dx = chat.cible.x - chat.x, dz = chat.cible.z - chat.z;
          const dist = Math.hypot(dx, dz);
          if (dist < 0.4 || chat.minuteur <= 0) {
            chat.etat = Math.random() < 0.55 ? 'assis' : 'repos';
            chat.minuteur = 4 + Math.random() * 9;
            jouer(chat, chat.etat === 'assis' ? 'sit' : 'idle');
          } else {
            const cible = Math.atan2(dx, dz);
            let diff = cible - chat.orientation;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            chat.orientation += diff * Math.min(1, dt * 3.2);
            const vitesse = distJoueur < 2.2 ? 1.7 : 0.85; // s'écarte si on fonce dessus
            chat.x += Math.sin(chat.orientation) * dt * vitesse;
            chat.z += Math.cos(chat.orientation) * dt * vitesse;
            jouer(chat, vitesse > 1.2 ? 'trot' : 'walk');
          }
        } else if (chat.minuteur <= 0) {
          chat.etat = 'marche';
          const a = Math.random() * 6.28, r = 6 + Math.random() * 22;
          chat.cible = { x: chat.x + Math.cos(a) * r, z: chat.z + Math.sin(a) * r };
          chat.minuteur = 26;
        }
      }
      chat.groupe.position.set(chat.x, chat.y, chat.z);
      chat.groupe.rotation.y = chat.orientation;
    }
  }
  function plusProche(pos, rayon = 2.1) {
    let meilleur = null, distMin = rayon;
    for (const chat of chats) {
      const d = Math.hypot(chat.x - pos.x, chat.z - pos.z);
      if (d < distMin && Math.abs(chat.y - pos.y) < 1.6) { distMin = d; meilleur = chat; }
    }
    return meilleur;
  }
  return { chats, maj, plusProche };
}
