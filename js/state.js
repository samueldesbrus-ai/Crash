// État du jeu, SÉPARÉ du rendu et du DOM (décision 5, multijoueur futur).
// Persisté en localStorage : position du joueur (décision 19 : on reprend où on
// était, sans carte ni marqueur), constructions du campement (7), végétation
// coupée à la machette (21), meubles emportés des appartements (29).
const CLE = 'plastruk-v1';

export function creerEtat() {
  const defaut = {
    joueur: { x: 0, y: 0, z: 4.6, orientation: Math.PI }, // départ à son drapeau (47)
    constructions: [],   // {id, type, x, y, z, rot} — pièces posées librement
    coupes: [],          // ids de végétation coupée (coordonnées monde)
    meublesPris: [],     // ids de meubles d'appartement emportés
    porte: null,         // type de meuble porté au-dessus de la tête (30), ou null
    drapeau: { x: 0, y: 0.16, z: 0, etat: 'fixe' }, // solo (46) ; multi : fixe/volé/tombé (35-37)
    muet: false,
  };
  try {
    const brut = localStorage.getItem(CLE);
    if (brut) return { ...defaut, ...JSON.parse(brut) };
  } catch { /* stockage indisponible : session éphémère */ }
  return defaut;
}

let minuteur = null;
export function sauvegarder(etat) {
  clearTimeout(minuteur);
  minuteur = setTimeout(() => {
    try { localStorage.setItem(CLE, JSON.stringify(etat)); } catch { /* plein/indisponible */ }
  }, 250);
}
export function sauvegarderMaintenant(etat) {
  try { localStorage.setItem(CLE, JSON.stringify(etat)); } catch { /* idem */ }
}
