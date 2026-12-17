// Décime les GLB instanciés (végétation/props) pour le budget mobile.
// MESHOPT=$HOME/.cache/plastruk-tools/node_modules/meshoptimizer/index.js node tools/decimate-glb.mjs
import { readFile, writeFile } from 'node:fs/promises';
const { MeshoptSimplifier } = await import(process.env.MESHOPT);
await MeshoptSimplifier.ready;

const CIBLES = { // triangles max par modèle (instanciés des centaines de fois)
  grass_medium_01: 650, fern_02: 850, nettle_plant: 750, planter_box_01: 1300,
  wooden_crate_01: 700, trashbag: 650, tree_stump_01: 1100, street_lamp_01: 1500,
  metal_trash_can: 1100, concrete_road_barrier: 1500, fire_hydrant: 1400,
  wooden_lantern_01: 1100, stone_fire_pit: 1400, covered_car: 4200, barrel_03: 900,
};

for (const [nom, cible] of Object.entries(CIBLES)) {
  const chemin = new URL(`../assets/models/${nom}.glb`, import.meta.url);
  const data = await readFile(chemin);
  const jsonLen = data.readUInt32LE(12);
  const gltf = JSON.parse(data.subarray(20, 20 + jsonLen).toString());
  const binOff = 20 + jsonLen + 8;
  const bin = data.subarray(binOff);
  const vues = gltf.bufferViews.map(v => bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength));
  let avant = 0, apres = 0;
  for (const mesh of gltf.meshes ?? []) for (const prim of mesh.primitives) {
    if (prim.indices === undefined) continue;
    const accI = gltf.accessors[prim.indices];
    const accP = gltf.accessors[prim.attributes.POSITION];
    avant += accI.count / 3;
    const part = cible / Math.max(1, gltf.meshes.reduce((n, m) => n + m.primitives.length, 0));
    if (accI.count / 3 <= part) { apres += accI.count / 3; continue; }
    const posView = vues[accP.bufferView];
    const posOff = accP.byteOffset ?? 0;
    const positions = new Float32Array(posView.buffer, posView.byteOffset + posOff, accP.count * 3);
    const idxView = vues[accI.bufferView];
    const idxOff = accI.byteOffset ?? 0;
    const TypeIdx = accI.componentType === 5125 ? Uint32Array : Uint16Array;
    const indices = new TypeIdx(idxView.buffer, idxView.byteOffset + idxOff, accI.count);
    const [simplifies] = MeshoptSimplifier.simplify(
      new Uint32Array(indices), positions, 3, Math.max(30, Math.floor(part) * 3), 0.02);
    const nouveau = accP.count > 65535 ? new Uint32Array(simplifies) : new Uint16Array(simplifies);
    vues[accI.bufferView] = Buffer.from(nouveau.buffer, nouveau.byteOffset, nouveau.byteLength);
    accI.count = nouveau.length; accI.byteOffset = 0;
    accI.componentType = accP.count > 65535 ? 5125 : 5123;
    apres += nouveau.length / 3;
  }
  // Reconstruction du blob
  const blob = []; let offset = 0;
  gltf.bufferViews.forEach((v, i) => {
    while (offset % 4) { blob.push(Buffer.from([0])); offset++; }
    v.byteOffset = offset; v.byteLength = vues[i].length;
    blob.push(Buffer.from(vues[i])); offset += vues[i].length;
  });
  gltf.buffers = [{ byteLength: offset }];
  let js = Buffer.from(JSON.stringify(gltf));
  while (js.length % 4) js = Buffer.concat([js, Buffer.from(' ')]);
  let corps = Buffer.concat(blob);
  while (corps.length % 4) corps = Buffer.concat([corps, Buffer.from([0])]);
  const entete = Buffer.alloc(12);
  entete.writeUInt32LE(0x46546c67, 0); entete.writeUInt32LE(2, 4);
  entete.writeUInt32LE(12 + 8 + js.length + 8 + corps.length, 8);
  const chJson = Buffer.alloc(8); chJson.writeUInt32LE(js.length, 0); chJson.writeUInt32LE(0x4e4f534a, 4);
  const chBin = Buffer.alloc(8); chBin.writeUInt32LE(corps.length, 0); chBin.writeUInt32LE(0x004e4942, 4);
  await writeFile(chemin, Buffer.concat([entete, chJson, js, chBin, corps]));
  console.log(nom, Math.round(avant), '->', Math.round(apres), 'tris');
}
