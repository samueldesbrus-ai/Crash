// Génération déterministe de la ville sans fin (décision 18) : chaque bloc
// (bx, bz) a ses paramètres tirés d'une graine — même ville à chaque visite,
// repères mémorisables (19, 31, 32), aucun état à stocker pour le monde.
export function graine(bx, bz, sel = 0) {
  let h = (bx * 374761393 + bz * 668265263 + sel * 2246822519) >>> 0;
  h = (h ^ (h >> 13)) * 1274126177 >>> 0;
  return ((h ^ (h >> 16)) >>> 0) / 4294967296;
}
export function rngBloc(bx, bz, sel = 0) {
  let s = Math.floor(graine(bx, bz, sel) * 4294967296) >>> 0 || 1;
  return () => {
    s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

const REPERES = ['gare', 'bibliotheque', 'piscine', 'ecole', 'halles'];

// Type et paramètres d'un bloc. (0,0) = clairière du campement de départ.
export function parametresBloc(bx, bz) {
  const rand = rngBloc(bx, bz, 1);
  const base = { bx, bz, cx: bx * 26, cz: bz * 26 };
  if (bx === 0 && bz === 0) return { ...base, type: 'clairiere' };
  // Lieux repères rares (32) : motif espacé, jamais collés au départ
  const motif = ((bx * 7 + bz * 11) % 31 + 31) % 31;
  if (motif === 0 && Math.abs(bx) + Math.abs(bz) > 3) {
    const type = REPERES[Math.floor(graine(bx, bz, 9) * REPERES.length)];
    return { ...base, type: 'repere', repere: type, graine: graine(bx, bz, 3) };
  }
  const r = rand();
  if (r < 0.10) return { ...base, type: 'parc-inonde' };        // 31 : parc inondé
  if (r < 0.20) return { ...base, type: 'place-fontaine' };     // 31 : fontaine qui déborde
  if (r < 0.34) return { ...base, type: 'terrain-vague' };
  // Bâtiment visitable (12, 13)
  const etages = 2 + Math.floor(Math.pow(rand(), 1.5) * 7);    // 2..8
  return {
    ...base, type: 'batiment',
    largeur: 10.5 + rand() * 3.4,
    profondeur: 10.5 + rand() * 3.4,
    etages,
    facade: Math.floor(rand() * 6),
    porteX: (rand() - 0.5) * 5,
    porteBloquee: rand() < 0.3,                                  // 21 : lianes à couper
    fresque: rand() < 0.16,
    horloge: rand() < 0.08,
    toitJardin: rand() < 0.55,
    graine: graine(bx, bz, 5),
  };
}
