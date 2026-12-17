// Ville immense générée sans fin (décision 18) : chunks déterministes de
// 2×2 blocs autour du joueur, déchargés au loin. Rues ébréchées avec eau
// (31), fontaines qui débordent, parcs inondés, végétation réelle (cartes de
// feuillage alpha + modèles de la bibliothèque), props de rue, repères (32).
import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { materiaux, texturesFenetres } from './materiaux.js';
import { parametresBloc, rngBloc, graine } from './gen.js';
import { construireBatiment } from './building.js';
import { uvEchelle, placerModele, chargerModele } from '../assets.js';

const PAS = CONFIG.pasRue, RUE = CONFIG.largeurRue, BLOC = PAS - RUE;
const MODELES = ['covered_car', 'street_lamp_01', 'painted_wooden_bench', 'metal_trash_can',
  'concrete_road_barrier', 'wooden_crate_01', 'barrel_03', 'planter_box_01', 'trashbag',
  'fern_02', 'grass_medium_01', 'nettle_plant', 'tree_stump_01', 'fire_hydrant',
  'painted_wooden_table', 'painted_wooden_chair_01', 'wooden_lantern_01', 'stone_fire_pit'];

export async function creerVille(scene, etat) {
  const M = materiaux();
  const modeles = {};
  await Promise.all(MODELES.map(async nom => { modeles[nom] = await chargerModele(nom); }));
  const ctx = { modeles, fenetres: texturesFenetres(), etat, zonesEau: [] };
  const chunks = new Map(); // "cx,cz" -> chunk
  let temps = 0;

  // Oiseaux + papillons d'ambiance (22)
  const vie = new THREE.Group(); scene.add(vie);
  const oiseaux = [], papillons = [];
  {
    const matOiseau = new THREE.MeshBasicMaterial({ color: 0x2c3e46, side: THREE.DoubleSide });
    for (let i = 0; i < 9; i++) {
      const o = new THREE.Group();
      const aileGeo = new THREE.PlaneGeometry(0.9, 0.28); aileGeo.translate(0.45, 0, 0);
      const g = new THREE.Mesh(aileGeo, matOiseau);
      const d = new THREE.Mesh(aileGeo, matOiseau); d.rotation.y = Math.PI;
      o.add(g, d); vie.add(o);
      oiseaux.push({ groupe: o, g, d, rayon: 24 + Math.random() * 42, hauteur: 22 + Math.random() * 16,
        vitesse: 0.045 + Math.random() * 0.04, phase: Math.random() * 6.28 });
    }
    const couleurs = [0xf2e6c9, 0xe8a34c, 0xb9c9e8, 0xe8c9d4];
    for (let i = 0; i < 14; i++) {
      const p = new THREE.Group();
      const aileGeo = new THREE.PlaneGeometry(0.17, 0.13); aileGeo.translate(0.085, 0, 0);
      const mat = new THREE.MeshBasicMaterial({ color: couleurs[i % 4], side: THREE.DoubleSide });
      const g = new THREE.Mesh(aileGeo, mat);
      const d = new THREE.Mesh(aileGeo, mat); d.rotation.y = Math.PI;
      p.add(g, d); vie.add(p);
      papillons.push({ groupe: p, g, d, phase: Math.random() * 6.28, rayon: 3 + Math.random() * 9 });
    }
  }

  function instancierModeles(groupe, nom, placements) {
    // placements: {x,y,z,rot,hauteur}
    const gltf = modeles[nom];
    if (!gltf || !placements.length) return;
    const boite = new THREE.Box3().setFromObject(gltf.scene);
    const h = boite.max.y - boite.min.y || 1;
    const sous = [];
    gltf.scene.updateMatrixWorld(true);
    gltf.scene.traverse(o => {
      if (o.isMesh) sous.push({ geo: o.geometry, mat: o.material, matrice: o.matrixWorld.clone() });
    });
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    for (const s of sous) {
      const inst = new THREE.InstancedMesh(s.geo, s.mat, placements.length);
      placements.forEach((pl, i) => {
        const echelle = pl.hauteur / h;
        e.set(0, pl.rot, 0); q.setFromEuler(e);
        const base = new THREE.Matrix4().compose(
          new THREE.Vector3(pl.x - (boite.min.x + boite.max.x) / 2 * echelle,
            pl.y - boite.min.y * echelle,
            pl.z - (boite.min.z + boite.max.z) / 2 * echelle),
          q, new THREE.Vector3(echelle, echelle, echelle));
        // rotation autour du centre du modèle : on corrige l'offset
        const centre = new THREE.Vector3((boite.min.x + boite.max.x) / 2, 0, (boite.min.z + boite.max.z) / 2);
        const rotCentre = new THREE.Matrix4().makeRotationY(pl.rot);
        const decal = centre.clone().multiplyScalar(echelle).applyMatrix4(rotCentre);
        base.setPosition(pl.x - decal.x, pl.y - boite.min.y * echelle, pl.z - decal.z);
        m4.multiplyMatrices(base, s.matrice);
        inst.setMatrixAt(i, m4);
      });
      inst.castShadow = true; inst.receiveShadow = true;
      groupe.add(inst);
    }
  }

  function construireChunk(ccx, ccz) {
    const groupe = new THREE.Group(); scene.add(groupe);
    const chunk = { groupe, colliders: [], supports: [], sieges: [], blocages: [],
      meubles: [], batiments: [], zonesEau: [], cx: ccx, cz: ccz };
    const rand = rngBloc(ccx, ccz, 21);
    const taille = CONFIG.chunkBlocs * PAS;
    const ox = ccx * taille, oz = ccz * taille; // coin min du chunk (blocs centrés à +PAS/2)
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3();

    // Sol de base herbeux + rues en croix autour des blocs
    const sol = new THREE.Mesh(uvEchelle(new THREE.PlaneGeometry(taille, taille), taille, taille, 9), M.herbeSol);
    sol.rotation.x = -Math.PI / 2;
    sol.position.set(ox + taille / 2 - PAS / 2, -0.02, oz + taille / 2 - PAS / 2);
    sol.receiveShadow = true; groupe.add(sol);
    for (let i = 0; i <= CONFIG.chunkBlocs; i++) {
      for (const horiz of [false, true]) {
        const rue = new THREE.Mesh(uvEchelle(new THREE.PlaneGeometry(RUE, taille), RUE, taille, 7), M.asphalte);
        rue.rotation.x = -Math.PI / 2; rue.rotation.z = horiz ? Math.PI / 2 : 0;
        const axe = ox - PAS / 2 + i * PAS + PAS / 2 - RUE / 2 - (BLOC / 2) + BLOC / 2;
        // axe de rue : entre deux blocs
        const coord = (ccx * CONFIG.chunkBlocs + i) * PAS - PAS / 2;
        rue.position.set(horiz ? ox + taille / 2 - PAS / 2 : coord,
          0.015, horiz ? (ccz * CONFIG.chunkBlocs + i) * PAS - PAS / 2 : oz + taille / 2 - PAS / 2);
        rue.receiveShadow = true; groupe.add(rue);
      }
    }

    const arbres = [], buissons = [], herbes = [], fougeres = [], orties = [];
    const lampadaires = [], bancs = [], poubelles = [], barrieres = [], caisses = [],
      tonneaux = [], jardinieres = [], sacs = [], souches = [], hydrants = [];
    const flaques = [];

    for (let ix = 0; ix < CONFIG.chunkBlocs; ix++) for (let iz = 0; iz < CONFIG.chunkBlocs; iz++) {
      const bx = ccx * CONFIG.chunkBlocs + ix, bz = ccz * CONFIG.chunkBlocs + iz;
      const p = parametresBloc(bx, bz);
      const randB = rngBloc(bx, bz, 31);
      // Trottoir du bloc
      const trottoir = new THREE.Mesh(uvEchelle(new THREE.BoxGeometry(BLOC + 2.6, 0.16, BLOC + 2.6), BLOC, BLOC, 4), M.trottoir);
      trottoir.position.set(p.cx, 0.08, p.cz); trottoir.receiveShadow = true; groupe.add(trottoir);

      if (p.type === 'batiment' || p.type === 'repere') {
        const bat = construireBatiment(p, { ...ctx, zonesEau: chunk.zonesEau });
        groupe.add(bat.groupe);
        chunk.batiments.push(bat);
        chunk.colliders.push(...bat.colliders);
        chunk.supports.push(...bat.supports);
        chunk.blocages.push(...bat.blocages);
        // sièges/meubles d'intérieur : lus en direct depuis bat (construits paresseusement)
      } else if (p.type === 'clairiere') {
        const terre = new THREE.Mesh(new THREE.CircleGeometry(7.4, 36), M.terre);
        terre.rotation.x = -Math.PI / 2; terre.position.set(0, 0.17, 0);
        terre.receiveShadow = true; groupe.add(terre);
        const anneau = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.3, 0), M.pierre, 44);
        for (let i = 0; i < 44; i++) {
          const a = i / 44 * Math.PI * 2, s = 0.7 + randB() * 0.9;
          e.set(randB() * 3, randB() * 3, 0); q.setFromEuler(e);
          m4.compose(v.set(Math.cos(a) * 7.4, 0.26, Math.sin(a) * 7.4), q, new THREE.Vector3(s, s * 0.75, s));
          anneau.setMatrixAt(i, m4);
        }
        anneau.castShadow = true; groupe.add(anneau);
        souches.push({ x: 3.4, y: 0.16, z: 2.6, rot: 1, hauteur: 0.55 });
        souches.push({ x: -3.8, y: 0.16, z: -1.8, rot: 2.4, hauteur: 0.48 });
        chunk.sieges.push({ x: 3.4, y: 0.72, z: 2.6, rot: -0.8, type: 'assis' });
      } else if (p.type === 'place-fontaine') {
        construireFontaine(groupe, chunk, p, randB);
      } else if (p.type === 'parc-inonde') {
        const eau = new THREE.Mesh(new THREE.CircleGeometry(8.6, 30), M.eau);
        eau.rotation.x = -Math.PI / 2; eau.position.set(p.cx, 0.14, p.cz);
        groupe.add(eau);
        chunk.zonesEau.push({ x: p.cx, z: p.cz, r: 8.4, y: 0.14 });
        for (let i = 0; i < 7; i++) { // nénuphars
          const nenuphar = new THREE.Mesh(new THREE.CircleGeometry(0.32 + randB() * 0.3, 10),
            new THREE.MeshStandardMaterial({ color: 0x4d7a3a, roughness: 0.7 }));
          nenuphar.rotation.x = -Math.PI / 2;
          const a = randB() * 6.28, r = randB() * 6.4;
          nenuphar.position.set(p.cx + Math.cos(a) * r, 0.17, p.cz + Math.sin(a) * r);
          groupe.add(nenuphar);
        }
        for (let i = 0; i < 26; i++) { // roseaux
          const a = randB() * 6.28, r = 5.5 + randB() * 3;
          buissons.push({ x: p.cx + Math.cos(a) * r, z: p.cz + Math.sin(a) * r, s: 0.5 + randB() * 0.5, roseau: true });
        }
        for (let i = 0; i < 3; i++)
          arbres.push({ x: p.cx + (randB() - 0.5) * 11, z: p.cz + (randB() - 0.5) * 11, s: 0.9 + randB() * 0.7 });
        bancs.push({ x: p.cx + 6.8, y: 0.16, z: p.cz + 3, rot: -Math.PI / 2, hauteur: 0.95 });
        chunk.sieges.push({ x: p.cx + 6.8, y: 0.66, z: p.cz + 3, rot: -Math.PI / 2, type: 'assis' });
      } else { // terrain vague végétal
        const solVague = new THREE.Mesh(uvEchelle(new THREE.PlaneGeometry(BLOC + 2, BLOC + 2), BLOC, BLOC, 6), M.herbeDetail);
        solVague.rotation.x = -Math.PI / 2; solVague.position.set(p.cx, 0.17, p.cz);
        solVague.receiveShadow = true; groupe.add(solVague);
        for (let i = 0; i < 6; i++)
          arbres.push({ x: p.cx + (randB() - 0.5) * 12, z: p.cz + (randB() - 0.5) * 12, s: 0.85 + randB() * 0.9 });
        if (randB() < 0.6) souches.push({ x: p.cx + (randB() - 0.5) * 8, y: 0.16, z: p.cz + (randB() - 0.5) * 8, rot: randB() * 3, hauteur: 0.6 });
        if (randB() < 0.5) caisses.push({ x: p.cx + (randB() - 0.5) * 9, y: 0.16, z: p.cz + (randB() - 0.5) * 9, rot: randB() * 3, hauteur: 0.85 });
      }
      // Végétation de bloc commune
      for (let i = 0; i < 13; i++) {
        const x = p.cx + (randB() - 0.5) * (BLOC + 7), z = p.cz + (randB() - 0.5) * (BLOC + 7);
        if (bx === 0 && bz === 0 && Math.hypot(x, z) < 8) continue;
        herbes.push({ x, y: 0.05, z, rot: randB() * 6.28, hauteur: 0.4 + randB() * 0.45 });
      }
      for (let i = 0; i < 5; i++)
        fougeres.push({ x: p.cx + (randB() - 0.5) * (BLOC + 4), y: 0.1, z: p.cz + (randB() - 0.5) * (BLOC + 4), rot: randB() * 6.28, hauteur: 0.55 + randB() * 0.4 });
      for (let i = 0; i < 3; i++)
        orties.push({ x: p.cx + (randB() - 0.5) * (BLOC + 5), y: 0.05, z: p.cz + (randB() - 0.5) * (BLOC + 5), rot: randB() * 6.28, hauteur: 0.6 + randB() * 0.5 });
      for (let i = 0; i < 4; i++)
        buissons.push({ x: p.cx + (randB() - 0.5) * (BLOC + 3), z: p.cz + (randB() - 0.5) * (BLOC + 3), s: 0.7 + randB() * 0.9 });
    }

    // Rues du chunk : arbres, voitures, lampadaires, props, flaques (31)
    const voitures = [];
    for (let i = 0; i < 14; i++) {
      const horiz = rand() < 0.5;
      const axeBloc = Math.floor(rand() * CONFIG.chunkBlocs);
      const coordAxe = ((horiz ? ccz : ccx) * CONFIG.chunkBlocs + axeBloc) * PAS - PAS / 2;
      const along = (horiz ? ox : oz) - PAS / 2 + rand() * taille;
      const decal = (rand() - 0.5) * (RUE - 3);
      const x = horiz ? along : coordAxe + decal;
      const z = horiz ? coordAxe + decal : along;
      const choix = rand();
      if (choix < 0.3) arbres.push({ x, z, s: 0.75 + rand() * 0.8 });
      else if (choix < 0.48) voitures.push({ x, z, rot: (horiz ? Math.PI / 2 : 0) + (rand() - 0.5) * 0.45, couverte: rand() < 0.45 });
      else if (choix < 0.6) lampadaires.push({ x, y: 0, z, rot: rand() * 6.28, hauteur: 5.6, penche: (rand() - 0.5) * 0.14 });
      else if (choix < 0.68) poubelles.push({ x, y: 0, z, rot: rand() * 6.28, hauteur: 0.95 });
      else if (choix < 0.74) barrieres.push({ x, y: 0, z, rot: rand() * 6.28, hauteur: 0.85 });
      else if (choix < 0.8) sacs.push({ x, y: 0, z, rot: rand() * 6.28, hauteur: 0.62 });
      else if (choix < 0.86) tonneaux.push({ x, y: 0, z, rot: rand() * 6.28, hauteur: 0.92 });
      else if (choix < 0.92) jardinieres.push({ x, y: 0, z, rot: rand() * 6.28, hauteur: 0.8 });
      else hydrants.push({ x, y: 0, z, rot: rand() * 6.28, hauteur: 0.72 });
      if (rand() < 0.55) flaques.push({ x: x + (rand() - 0.5) * 4, z: z + (rand() - 0.5) * 4, r: 1.1 + rand() * 2.4 });
    }
    // Flaques dans l'asphalte ébréché (31) : reflets du ciel via envmap
    for (const f of flaques) {
      const flaque = new THREE.Mesh(new THREE.CircleGeometry(f.r, 22), M.eau);
      flaque.rotation.x = -Math.PI / 2;
      flaque.scale.set(1, 0.62 + rand() * 0.5, 1);
      flaque.rotation.z = rand() * 3;
      flaque.position.set(f.x, 0.035, f.z);
      groupe.add(flaque);
      chunk.zonesEau.push({ x: f.x, z: f.z, r: f.r * 0.85, y: 0.04 });
    }
    // Marquage routier effacé
    const lignes = [];
    for (let i = 0; i < 26; i++) {
      const horiz = rand() < 0.5;
      const axeBloc = Math.floor(rand() * CONFIG.chunkBlocs);
      const coordAxe = ((horiz ? ccz : ccx) * CONFIG.chunkBlocs + axeBloc) * PAS - PAS / 2;
      const along = (horiz ? ox : oz) - PAS / 2 + rand() * taille;
      lignes.push({ x: horiz ? along : coordAxe, z: horiz ? coordAxe : along, rot: horiz ? Math.PI / 2 : 0 });
    }
    const instLignes = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.22, 2.1),
      new THREE.MeshStandardMaterial({ color: 0xd8d2b8, roughness: 0.9, transparent: true, opacity: 0.55 }), lignes.length);
    lignes.forEach((l, i) => {
      e.set(-Math.PI / 2, 0, l.rot); q.setFromEuler(e);
      m4.compose(v.set(l.x, 0.03, l.z), q, new THREE.Vector3(1, 1, 1));
      instLignes.setMatrixAt(i, m4);
    });
    groupe.add(instLignes);

    // Arbres : troncs écorce + branches + cartes de feuillage alpha
    const troncs = new THREE.InstancedMesh(
      uvEchelle(new THREE.CylinderGeometry(0.17, 0.34, 3.4, 8), 1.4, 3.4, 1.6), M.ecorce, Math.max(1, arbres.length));
    const cartes = [];
    arbres.forEach((a, i) => {
      e.set((rand() - 0.5) * 0.07, rand() * 6.28, (rand() - 0.5) * 0.07); q.setFromEuler(e);
      m4.compose(v.set(a.x, 1.7 * a.s, a.z), q, new THREE.Vector3(a.s, a.s, a.s));
      troncs.setMatrixAt(i, m4);
      chunk.colliders.push({ minX: a.x - 0.34, maxX: a.x + 0.34, minZ: a.z - 0.34, maxZ: a.z + 0.34, y0: 0, y1: 3.4 * a.s });
      // Canopée : la caméra se rapproche au lieu de traverser les feuilles (9)
      chunk.colliders.push({ minX: a.x - 1.8 * a.s, maxX: a.x + 1.8 * a.s, minZ: a.z - 1.8 * a.s, maxZ: a.z + 1.8 * a.s, y0: 2.5 * a.s, y1: 6.6 * a.s });
      const nbCartes = 22;
      for (let k = 0; k < nbCartes; k++) {
        const ang = rand() * 6.28, rr = rand() * 1.9 * a.s;
        cartes.push({
          x: a.x + Math.cos(ang) * rr, y: (3.6 + rand() * 2.6) * a.s, z: a.z + Math.sin(ang) * rr,
          rotY: rand() * 6.28, inclin: (rand() - 0.5) * 0.9, s: (1.25 + rand() * 0.95) * a.s,
        });
      }
    });
    troncs.count = arbres.length; troncs.castShadow = true; groupe.add(troncs);
    for (const b of buissons) {
      const nb = b.roseau ? 3 : 6;
      for (let k = 0; k < nb; k++)
        cartes.push({ x: b.x + (rand() - 0.5) * 0.9, y: 0.55 * b.s + rand() * 0.5,
          z: b.z + (rand() - 0.5) * 0.9, rotY: rand() * 6.28, inclin: (rand() - 0.5) * 0.7, s: 1.15 * b.s });
    }
    const geoCarte = new THREE.PlaneGeometry(1.7, 1.7); uvEchelle(geoCarte, 1.6, 1.6, 1.7);
    const instCartes = new THREE.InstancedMesh(geoCarte, M.feuillage, Math.max(1, cartes.length));
    cartes.forEach((c, i) => {
      e.set(c.inclin, c.rotY, 0); q.setFromEuler(e);
      m4.compose(v.set(c.x, c.y, c.z), q, new THREE.Vector3(c.s, c.s, 1));
      instCartes.setMatrixAt(i, m4);
    });
    instCartes.count = cartes.length; instCartes.castShadow = true; groupe.add(instCartes);

    // Voitures : modèle bâché de la bibliothèque + voitures procédurales rouillées
    const couvertes = voitures.filter(vo => vo.couverte);
    instancierModeles(groupe, 'covered_car', couvertes.map(vo => ({ ...vo, y: 0, hauteur: 1.5 })));
    for (const vo of voitures) {
      chunk.colliders.push({ minX: vo.x - 1.15, maxX: vo.x + 1.15, minZ: vo.z - 2.15, maxZ: vo.z + 2.15, y0: 0, y1: 1.6 });
      if (!vo.couverte) groupe.add(voitureProcedurale(vo, rand));
    }
    instancierModeles(groupe, 'street_lamp_01', lampadaires);
    instancierModeles(groupe, 'painted_wooden_bench', bancs);
    instancierModeles(groupe, 'metal_trash_can', poubelles);
    instancierModeles(groupe, 'concrete_road_barrier', barrieres);
    instancierModeles(groupe, 'wooden_crate_01', caisses);
    instancierModeles(groupe, 'barrel_03', tonneaux);
    instancierModeles(groupe, 'planter_box_01', jardinieres);
    instancierModeles(groupe, 'trashbag', sacs);
    instancierModeles(groupe, 'tree_stump_01', souches);
    instancierModeles(groupe, 'fire_hydrant', hydrants);
    instancierModeles(groupe, 'grass_medium_01', herbes);
    instancierModeles(groupe, 'fern_02', fougeres);
    instancierModeles(groupe, 'nettle_plant', orties);
    for (const b of bancs) chunk.sieges.push({ x: b.x, y: 0.66, z: b.z, rot: b.rot, type: 'assis' });

    // Débris de rue
    const debris = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.3, 0), M.pierre, 90);
    for (let i = 0; i < 90; i++) {
      const x = ox - PAS / 2 + rand() * taille, z = oz - PAS / 2 + rand() * taille;
      const s = 0.35 + rand() * 1.25;
      e.set(rand() * 3, rand() * 3, 0); q.setFromEuler(e);
      m4.compose(v.set(x, 0.14 * s, z), q, new THREE.Vector3(s, s * 0.7, s));
      debris.setMatrixAt(i, m4);
    }
    debris.castShadow = true; groupe.add(debris);
    for (const b of chunk.blocages) b.chunk = chunk;
    for (const m of chunk.meubles) m.chunk = chunk;
    return chunk;
  }

  function voitureProcedurale(vo, rand) {
    const M2 = materiaux();
    const couleurs = [0x8a4a3c, 0x4a6076, 0xa39a86, 0x5d7263, 0xb08d4a, 0x646c72];
    const peinture = new THREE.MeshStandardMaterial({
      color: couleurs[Math.floor(rand() * couleurs.length)], roughness: 0.55, metalness: 0.35,
      map: M2.rouille.map, normalMap: M2.rouille.normalMap, envMapIntensity: 0.8,
    });
    const g = new THREE.Group();
    const forme = new THREE.Shape(); // profil de carrosserie
    forme.moveTo(-2.05, 0.32); forme.lineTo(-2.1, 0.72); forme.quadraticCurveTo(-2.05, 0.92, -1.55, 0.95);
    forme.lineTo(-0.75, 1.0); forme.quadraticCurveTo(-0.35, 1.42, 0.25, 1.45);
    forme.lineTo(0.95, 1.42); forme.quadraticCurveTo(1.45, 1.05, 1.95, 0.98);
    forme.quadraticCurveTo(2.12, 0.9, 2.1, 0.66); forme.lineTo(2.05, 0.32);
    forme.lineTo(1.55, 0.32); forme.absarc(1.25, 0.32, 0.32, 0, Math.PI, false);
    forme.lineTo(-0.85, 0.32); forme.absarc(-1.15, 0.32, 0.32, 0, Math.PI, false);
    forme.closePath();
    const carrosserie = new THREE.Mesh(
      new THREE.ExtrudeGeometry(forme, { depth: 1.62, bevelEnabled: true, bevelThickness: 0.07, bevelSize: 0.07, bevelSegments: 2 }),
      peinture);
    carrosserie.position.z = -0.81; carrosserie.castShadow = true; g.add(carrosserie);
    const vitres = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.42, 1.5), M2.vitre);
    vitres.position.set(0.12, 1.22, 0); g.add(vitres);
    const geoRoue = new THREE.CylinderGeometry(0.33, 0.33, 0.24, 14);
    const matPneu = new THREE.MeshStandardMaterial({ color: 0x1e2124, roughness: 0.95 });
    const matJante = new THREE.MeshStandardMaterial({ color: 0x8b9094, roughness: 0.4, metalness: 0.8 });
    for (const [rx, rz] of [[1.25, 0.82], [1.25, -0.82], [-1.15, 0.82], [-1.15, -0.82]]) {
      if (rand() < 0.14) continue;
      const roue = new THREE.Mesh(geoRoue, matPneu);
      roue.rotation.x = Math.PI / 2; roue.position.set(rx, 0.33, rz);
      roue.castShadow = true; g.add(roue);
      const jante = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.26, 10), matJante);
      jante.rotation.x = Math.PI / 2; jante.position.copy(roue.position); g.add(jante);
    }
    if (rand() < 0.65) { // feuillage sur le toit
      const cartes = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.4, 1.4), M2.feuillage, 7);
      const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
      for (let i = 0; i < 7; i++) {
        e.set(-Math.PI / 2 + (rand() - 0.5), rand() * 6.28, 0); q.setFromEuler(e);
        m4.compose(new THREE.Vector3((rand() - 0.5) * 2.6, 1.5 + rand() * 0.25, (rand() - 0.5) * 1.1),
          q, new THREE.Vector3(1, 1, 1));
        cartes.setMatrixAt(i, m4);
      }
      g.add(cartes);
    }
    g.position.set(vo.x, rand() < 0.2 ? -0.07 : 0, vo.z);
    g.rotation.y = vo.rot + Math.PI / 2;
    g.rotation.z = (rand() - 0.5) * 0.045;
    return g;
  }

  function construireFontaine(groupe, chunk, p, randB) {
    const M2 = materiaux();
    const bassin = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.7, 0.95, 22, 1, true), M2.trottoir);
    bassin.position.set(p.cx, 0.62, p.cz); bassin.castShadow = true; groupe.add(bassin);
    const rebord = new THREE.Mesh(new THREE.TorusGeometry(3.42, 0.17, 10, 26), M2.beton);
    rebord.rotation.x = Math.PI / 2; rebord.position.set(p.cx, 1.1, p.cz); groupe.add(rebord);
    const eau = new THREE.Mesh(new THREE.CircleGeometry(3.35, 26), M2.eau);
    eau.rotation.x = -Math.PI / 2; eau.position.set(p.cx, 1.04, p.cz); groupe.add(eau);
    const pilier = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.55, 2.5, 12), M2.beton);
    pilier.position.set(p.cx, 1.9, p.cz); pilier.castShadow = true; groupe.add(pilier);
    const vasque = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 0.5, 0.5, 16, 1, true), M2.beton);
    vasque.position.set(p.cx, 3.25, p.cz); groupe.add(vasque);
    const eauVasque = new THREE.Mesh(new THREE.CircleGeometry(1.18, 18), M2.eau);
    eauVasque.rotation.x = -Math.PI / 2; eauVasque.position.set(p.cx, 3.46, p.cz); groupe.add(eauVasque);
    // Filets d'eau qui débordent + ruisseau sur les pavés (31)
    const matFilet = new THREE.MeshStandardMaterial({ color: 0xbfe0ea, transparent: true, opacity: 0.55, roughness: 0.1 });
    for (let i = 0; i < 7; i++) {
      const a = i / 7 * Math.PI * 2 + randB();
      const filet = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.06, 2.35, 6), matFilet);
      filet.position.set(p.cx + Math.cos(a) * 1.22, 2.28, p.cz + Math.sin(a) * 1.22);
      filet.rotation.z = Math.cos(a) * 0.16; filet.rotation.x = -Math.sin(a) * 0.16;
      groupe.add(filet);
    }
    const ruisseau = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 9.5), M2.eau);
    ruisseau.rotation.x = -Math.PI / 2; ruisseau.rotation.z = randB() * 6.28;
    ruisseau.position.set(p.cx + 4.6, 0.19, p.cz + 2.2); groupe.add(ruisseau);
    const mare = new THREE.Mesh(new THREE.CircleGeometry(3.1, 22), M2.eau);
    mare.rotation.x = -Math.PI / 2; mare.position.set(p.cx + 7.6, 0.06, p.cz + 4.4); groupe.add(mare);
    chunk.zonesEau.push({ x: p.cx + 7.6, z: p.cz + 4.4, r: 3, y: 0.06 },
      { x: p.cx + 4.6, z: p.cz + 2.2, r: 2.6, y: 0.19 });
    chunk.colliders.push({ minX: p.cx - 3.55, maxX: p.cx + 3.55, minZ: p.cz - 3.55, maxZ: p.cz + 3.55, y0: 0, y1: 1.15 });
    chunk.sieges.push({ x: p.cx + 3.42, y: 1.28, z: p.cz, rot: -Math.PI / 2, type: 'assis' });
    for (let i = 0; i < 4; i++) {
      const a = i / 4 * Math.PI * 2 + 0.4;
      const banc = placerModele(modeles.painted_wooden_bench, 0.95);
      if (banc) {
        banc.position.set(p.cx + Math.cos(a) * 5.6, 0.16, p.cz + Math.sin(a) * 5.6);
        banc.rotation.y = -a + Math.PI / 2; groupe.add(banc);
        chunk.sieges.push({ x: p.cx + Math.cos(a) * 5.6, y: 0.66, z: p.cz + Math.sin(a) * 5.6, rot: -a - Math.PI / 2, type: 'assis' });
      }
    }
  }

  function cleChunk(x, z) {
    const taille = CONFIG.chunkBlocs * PAS;
    return [Math.floor((x + PAS / 2) / taille), Math.floor((z + PAS / 2) / taille)];
  }

  function maj(pos, cameraPos, dt) {
    temps += dt;
    const [ccx, ccz] = cleChunk(pos.x, pos.z);
    const R = CONFIG.rayonChunks;
    for (let dx = -R; dx <= R; dx++) for (let dz = -R; dz <= R; dz++) {
      const cle = `${ccx + dx},${ccz + dz}`;
      if (!chunks.has(cle)) chunks.set(cle, construireChunk(ccx + dx, ccz + dz));
    }
    for (const [cle, chunk] of chunks) {
      if (Math.abs(chunk.cx - ccx) > R || Math.abs(chunk.cz - ccz) > R) {
        scene.remove(chunk.groupe);
        chunk.groupe.traverse(o => { if (o.isInstancedMesh) o.dispose(); });
        chunks.delete(cle);
      }
    }
    for (const chunk of chunks.values())
      for (const bat of chunk.batiments) bat.maj(pos, cameraPos);
    // Vie ambiante autour du joueur
    for (const o of oiseaux) {
      const a = o.phase + temps * o.vitesse * 6.28;
      o.groupe.position.set(pos.x + Math.cos(a) * o.rayon, o.hauteur + Math.sin(temps * 0.6 + o.phase) * 1.6,
        pos.z + Math.sin(a) * o.rayon);
      o.groupe.rotation.y = -a;
      const battement = Math.sin(temps * 8.5 + o.phase * 7) * 0.62;
      o.g.rotation.z = battement; o.d.rotation.z = -battement;
    }
    for (const p of papillons) {
      const a = p.phase + temps * 0.32;
      p.groupe.position.set(pos.x + Math.cos(a * 1.7) * p.rayon,
        1.1 + Math.sin(temps * 1.9 + p.phase) * 0.55, pos.z + Math.sin(a * 2.3) * p.rayon);
      p.groupe.rotation.y = -a * 2;
      const battement = Math.sin(temps * 17 + p.phase * 9) * 0.95;
      p.g.rotation.z = battement; p.d.rotation.z = -battement;
    }
    // Eau : normales animées douces (reflets vivants sans réflexion temps réel)
    if (M.eau.normalMap) { M.eau.normalMap.offset.set(temps * 0.008, temps * 0.005); }
  }

  const agregat = (champ) => [...chunks.values()].flatMap(c => c[champ]);
  return {
    maj, modeles,
    get colliders() { return agregat('colliders'); },
    get supports() { return agregat('supports'); },
    get sieges() { return [...agregat('sieges'), ...agregat('batiments').flatMap(b => b.sieges)]; },
    get blocages() { return agregat('blocages'); },
    get meubles() { return agregat('batiments').flatMap(b => b.meubles); },
    get zonesEau() { return agregat('zonesEau'); },
    get batiments() { return agregat('batiments'); },
    stats: () => ({ chunks: chunks.size,
      batiments: agregat('batiments').length,
      colliders: agregat('colliders').length }),
  };
}
