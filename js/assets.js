// Bibliothèque d'assets gratuits (voir ASSETS.md) : textures PBR + modèles GLB
// optimisés en local (assets/), repli automatique sur les URL officielles
// Poly Haven (CC0) si les fichiers binaires ne sont pas dans le dépôt
// (cas de la branche GitHub, où le connecteur ne pousse que du texte).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';

const CDN = 'https://dl.polyhaven.org/file/ph-assets';
let localDispo = null; // décidé par une sonde unique

async function sonderLocal() {
  if (localDispo !== null) return localDispo;
  try {
    const r = await fetch('assets/textures/worn_brick_wall_diff.webp', { method: 'HEAD' });
    localDispo = r.ok;
  } catch { localDispo = false; }
  return localDispo;
}

const texLoader = new THREE.TextureLoader();
const cacheTex = new Map();
function chargerTexture(url, srgb) {
  if (cacheTex.has(url)) return cacheTex.get(url);
  const t = texLoader.load(url);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  cacheTex.set(url, t);
  return t;
}

// Matériau PBR depuis un jeu de textures Poly Haven/ambientCG (diff/nor/rough).
// `echelle` = taille en mètres couverte par une répétition de la texture.
export function materiauPBR(nom, { echelle = 4, teinte = 0xffffff, roughness = 1 } = {}) {
  const mat = new THREE.MeshStandardMaterial({ color: teinte, roughness });
  sonderLocal().then(local => {
    const urls = local
      ? { diff: `assets/textures/${nom}_diff.webp`, nor: `assets/textures/${nom}_nor.webp`, rough: `assets/textures/${nom}_rough.webp` }
      : { diff: `${CDN}/Textures/jpg/1k/${nom}/${nom}_diff_1k.jpg`,
          nor: `${CDN}/Textures/jpg/1k/${nom}/${nom}_nor_gl_1k.jpg`,
          rough: `${CDN}/Textures/jpg/1k/${nom}/${nom}_rough_1k.jpg` };
    // ambientCG (ground037, fabric060) n'a pas d'équivalent CDN direct : local seulement.
    if (!local && (nom === 'ground037' || nom === 'fabric060')) return;
    mat.map = chargerTexture(urls.diff, true);
    mat.normalMap = chargerTexture(urls.nor, false);
    mat.roughnessMap = chargerTexture(urls.rough, false);
    mat.userData.echelle = echelle;
    mat.needsUpdate = true;
  });
  mat.userData.echelle = echelle;
  return mat;
}

// Applique l'échelle monde d'une texture à une géométrie plane/box via les UV.
export function uvEchelle(geo, largeur, hauteur, echelle = 4) {
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, uv.getX(i) * largeur / echelle, uv.getY(i) * hauteur / echelle);
  }
  return geo;
}

export function textureFeuillage() {
  const mat = new THREE.MeshStandardMaterial({
    alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.95, color: 0x7fa05c,
  });
  sonderLocal().then(local => {
    mat.map = chargerTexture(local
      ? 'assets/textures/feuillage_alpha.webp'
      : `${CDN}/Models/png/1k/island_tree_01/island_tree_01_leaves_diff_1k.png`, true);
    // Feuilles fines partout (arbres, lianes, buissons) : répétition 3x3
    mat.map.wrapS = mat.map.wrapT = THREE.RepeatWrapping;
    mat.map.repeat.set(3, 3);
    mat.needsUpdate = true;
  });
  return mat;
}

// Modèles GLB de la bibliothèque, chargés une fois, clonés/instanciés ensuite.
const gltfLoader = new GLTFLoader();
const cacheModeles = new Map();
export async function chargerModele(nom) {
  if (cacheModeles.has(nom)) return cacheModeles.get(nom);
  const local = await sonderLocal();
  const url = local ? `assets/models/${nom}.glb`
    : `${CDN}/Models/gltf/1k/${nom}/${nom}_1k.gltf`;
  const promesse = gltfLoader.loadAsync(url).then(gltf => {
    gltf.scene.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    return gltf;
  }).catch(err => { console.warn('Modèle indisponible :', nom, err); return null; });
  cacheModeles.set(nom, promesse);
  return promesse;
}

// Clone un modèle, normalisé à la hauteur demandée, pivot au sol centré.
export function placerModele(gltf, hauteur) {
  const obj = gltf.scene.clone(true);
  const boite = new THREE.Box3().setFromObject(obj);
  const h = boite.max.y - boite.min.y || 1;
  const s = hauteur / h;
  obj.scale.setScalar(s);
  obj.position.set(
    -(boite.min.x + boite.max.x) / 2 * s,
    -boite.min.y * s,
    -(boite.min.z + boite.max.z) / 2 * s);
  const groupe = new THREE.Group();
  groupe.add(obj);
  groupe.userData.taille = new THREE.Vector3(
    (boite.max.x - boite.min.x) * s, hauteur, (boite.max.z - boite.min.z) * s);
  return groupe;
}

// Ciel HDRI de jour fixe (décision 17) : fond + éclairage d'ambiance.
export async function chargerCiel(scene, renderer) {
  const local = await sonderLocal();
  const url = local ? 'assets/ciel.hdr'
    : `${CDN}/HDRIs/hdr/1k/kloofendal_43d_clear_puresky_1k.hdr`;
  try {
    const tex = await new RGBELoader().loadAsync(url);
    tex.mapping = THREE.EquirectangularReflectionMapping;
    scene.background = tex;
    scene.backgroundIntensity = 0.85;
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromEquirectangular(tex).texture;
    scene.environmentIntensity = 0.55;
  } catch (err) { console.warn('HDRI indisponible, ciel uni conservé', err); }
}
