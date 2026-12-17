// PlastrÜk — décisions verrouillées par Samuel, pas à pas :
// 1 exploration/aventure 3D · 2 ville abandonnée · 3 jour, nature qui reprend la ville
// 4 explorateur adulte (machette en bandoulière, bandeau rouge, cheveux mi-longs, sacoche cuir)
// 5 construire un abri/campement · multi plus tard · 7 construction libre sans récolte
// 8 aucun danger, contemplatif · 9 caméra 3e personne · 10 titre « PlastrÜk »
// 11 sons de la nature, pas de musique · 12 entrer partout · 13 jusqu'aux toits
// 14 sauter/tomber sans mourir · 15 branche plastruk du dépôt Crash
// 17 jour fixe toujours lumineux · 18 ville immense générée sans fin (chunks)
// 19 rien pour retrouver le camp (ni carte, ni boussole, ni marqueur, ni téléportation)
// 20 aucune trace à laisser · 21 la machette coupe la végétation · 22 chats errants
// 23 caresser les chats · 24 rien pour garder trace · 25 courir · 26 s'asseoir/se coucher
// 27 feu de camp : juste regarder les flammes · 28 personnage gratuit de bibliothèque
// 29 emporter des meubles pour le camp · 30 meubles portés à bout de bras au-dessus de la tête
export const CONFIG = {
  titre: 'PlastrÜk',
  vitesseMarche: 4.6,
  vitesseCourse: 8.2,          // joystick à fond / Maj, sans endurance (25)
  vitessePortage: 3.1,         // démarche précautionneuse (30)
  rayonJoueur: 0.42,
  gravite: 22,
  impulsionSaut: 7.6,
  pasRue: 26,                  // un bloc par case de 26 m
  largeurRue: 11,
  chunkBlocs: 2,               // un chunk = 2×2 blocs (52 m)
  rayonChunks: 1,              // 3×3 chunks autour du joueur
  distanceInterieur: 48,
};
export const AMBIANCE = {
  soleil: 0xfff1d6, soleilIntensite: 3.1, soleilPos: [46, 72, 30],
  hemiCiel: 0xcfe6ff, hemiSol: 0x6f7f56, hemiIntensite: 0.5,
  brouillard: [85, 235], ciel: 0xa8d4ec,
};
