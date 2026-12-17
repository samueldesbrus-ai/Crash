# PlastrÜk

**umano** explore une ville abandonnée reprise par la nature, en plein jour.
On construit son campement, on entre partout, on monte jusqu'aux toits,
on caresse les chats. Aucun danger, aucune carte : on se perd pour de vrai.

Créé pas à pas avec Samuel : une question, une décision, une étape construite
et vérifiée. Écran d'accueil « PlastrÜk — toucher pour entrer » (le toucher
débloque aussi les sons de la nature).

## Décisions verrouillées
1. **Genre** : exploration / aventure 3D.
2. **Univers** : une ville abandonnée.
3. **Ambiance** : jour, nature qui reprend la ville. Contemplatif, vivant.
4. **Personnage** : explorateur adulte, machette en bandoulière dans le dos,
   bandeau rouge, cheveux mi-longs, sacoche en cuir.
5. **Objectif** : construire un abri / campement. Multijoueur plus tard
   (voir section dédiée), aucun réseau codé pour l'instant.
6. *(réservé)*
7. **Construction libre, sans récolte** : aucun coût, aucun grind. Palette de
   pièces (feu, tente, abri, palissade, table, chaise, banc, hamac, caisse,
   lanterne, jardinière, bibliothèque), aperçu fantôme, rotation, pose libre
   (pas dans un mur), retrait, sauvegarde locale restaurée au rechargement.
8. **Aucun danger, juste contemplatif** : pas d'ennemis, pas de vie/faim,
   pas de timer. Une promenade et un campement qu'on compose.
9. **Caméra troisième personne** : on voit umano. Suivi doux, collision avec
   les bâtiments et le feuillage (la caméra se rapproche au lieu de traverser).
10. **Titre : « PlastrÜk »** (Ü majuscule).
11. **Sons de la nature, pas de musique** : oiseaux, vent, feuilles, synthétisés
    en WebAudio, démarrage au premier geste, bouton muet, volume doux.
12. **On peut entrer partout** : chaque bâtiment est visitable (porte ouverte
    ou brisée, intérieur généré : pièces, fenêtres, meubles, débris,
    végétation qui s'infiltre, variations par bâtiment).
13. **Jusqu'aux toits** : tous les étages avec escaliers, toit végétalisé
    accessible — on peut y poser son campement aussi.
14. **Sauter et tomber, sans mourir** : bouton saut + espace, gravité, chute
    des toits sans dégâts, atterrissage souple avec nuage de poussière.
15. **Destination** : branche `plastruk` du dépôt `samueldesbrus-ai/Crash`.
16. *(réservé)*
17. **Jour fixe, toujours lumineux** : pas de cycle jour/nuit, pas de météo.
18. **Ville immense, générée sans fin** : chunks déterministes (graine par
    bloc) générés autour du joueur et déchargés au loin ; campement et
    position persistent en coordonnées monde.
19. **Rien pour retrouver le camp** : pas de carte, pas de boussole, pas de
    marqueur, pas de téléportation. Des repères visuels distincts (fresques,
    horloges, fontaines, parcs inondés, lieux rares) pour que la mémoire serve.
    Position sauvegardée : on reprend où on était.
20. **Aucune trace à laisser** : pas de cairns, pas de peinture, mémoire
    seulement. (Le campement construit reste visible et persistant.)
21. **La machette coupe la végétation** : certaines portes sont bloquées par
    des lianes denses ; action contextuelle, coup de machette, passage libéré
    durablement (état persisté). Rien à ramasser.
22. **Chats errants** (en plus des oiseaux et papillons) : ils errent dans
    les rues, s'assoient, s'écartent si on fonce dessus.
23. **On peut caresser les chats** : umano s'accroupit et tend la main, le
    chat se frotte, ronronnement doux. Pas de cœurs, pas de score.
24. **Rien pour garder trace** : pas de mode photo, pas de carnet, pas de
    compteur. On vit le moment.
25. **Courir** : joystick poussé à fond ou Maj, aucune jauge d'endurance.
26. **S'asseoir et se coucher, contempler partout** : bancs, rebords, autour
    du feu, hamac du camp (balancement doux), caméra libre, se relever d'un
    geste. Aucun bonus/malus.
27. **Feu de camp : juste regarder les flammes** : allumé en permanence,
    flammes/braises/fumée, crépitement doux quand on est près, s'asseoir
    autour. Pas d'allumer/éteindre, pas de cuisine.
28. **Personnage gratuit de bibliothèque** (Meshy abandonné : téléchargement
    GLB derrière abonnement). Modèle riggé/animé à licence claire,
    personnalisé : bandeau rouge, cheveux mi-longs, machette en bandoulière,
    sacoche cuir. Le slot `assets/personnage.glb` reste pour un futur modèle.
29. **Emporter des meubles pour le camp** : chaise, table, lampe, plante,
    caisse, bibliothèque des appartements sont prenables, un à la fois ;
    l'original disparaît de l'appartement durablement (état persisté).
30. **Meubles portés à bout de bras au-dessus de la tête** : bras levés,
    démarche précautionneuse (pas de course en portant), dépose en douceur.
31. **L'eau reprend ses droits** : « De l'eau dans des routes ébréchées, des
    fontaines qui ont débordé et des parcs inondés » — flaques qui reflètent
    le ciel, fontaines de places qui débordent sur les pavés, parcs inondés
    (arbres les pieds dans l'eau, nénuphars, roseaux), éclaboussures et
    clapotis quand on marche dedans. Aussi des repères visuels (19).
32. **Lieux repères rares** : gare envahie de verdure, bibliothèque immense,
    piscine municipale, école, halles — générés rarement, silhouettes
    distinctes visibles de loin, visitables comme les autres bâtiments.
33. **L'explorateur s'appelle « umano »** (u minuscule, orthographe exacte).
34. **Écran d'accueil** « PlastrÜk — toucher pour entrer », sobre, la ville
    en fond ; le toucher débloque l'audio. Pas de menu compliqué.

## Multijoueur (design futur — aucun réseau codé dans ce cycle)
35. **Vol de drapeau** : chaque joueur a un camp et un drapeau **fixe**,
    impossible à déplacer par son propriétaire. On construit des défenses
    autour (construction libre), on attaque le camp adverse pour voler son
    drapeau. « Le joueur ne peut pas bouger son propre drapeau mais il peut
    se le faire voler et perdre instantanément la partie. »
36. **Ramener pour gagner** : le voleur doit ramener le drapeau dans son
    propre camp. S'il le perd en route (interrompu), le drapeau **reste à
    l'endroit où il est tombé**.
37. **Récupération** : le propriétaire peut ramasser son drapeau tombé et le
    rapporter à son emplacement fixe dans son camp.
38. **Combat non létal** : « On trouve des armes de tir style flashball ou
    nerf, des cailloux, des pièges, des objets en équilibre qui peuvent
    tomber, pas de sang ou de violence extrême. La machette est juste
    utilitaire » — jamais une arme.
39. **Touché = repoussé en arrière** (knockback), pas d'étourdissement,
    pas de mort.
40. **Repoussé en portant le drapeau = on le lâche** (il reste au sol, 36).
41. **Équipes** : 1 à 4 par camp, écart maximal d'1 joueur entre camps,
    **1 contre 2 interdit** (donc 1v1, 2v2, 2v3, 3v3, 3v4, 4v4 ;
    pas de 1v2, 1v3, 2v4).
42. **Début de partie** : « le jeu nous place aléatoirement proche du drapeau
    mais pas à côté. Il faut d'abord le trouver puis ensuite le protéger.
    On est quand même plus proche du drapeau que l'ennemi pour pas que ce
    soit injuste ».
43. **Aucun indice pour trouver son drapeau** : pas de mât géant, pas de son,
    on cherche pour de vrai (cohérent mémoire seulement, 19/20).
44. **Partie tout de suite, chacun son rythme** : pas de phase de
    construction séparée, pas de chronomètre imposé. Chercher, construire,
    attaquer quand on veut.
45. **Constructions destructibles selon matériau et outil** : « Oui
    destructible, tout dépend du matériau et de l'outil utilisé. Il faut
    être rusé avoir des stratégies ». Bois/pierre/métal… et outils trouvés
    dans la ville, chacun efficace contre certains matériaux ; le jeu
    récompense la ruse, pas la force brute. Implication construction libre :
    les pièces ont des matériaux (palissade/abri = bois, feu = pierre,
    lanterne = métal/verre…) qui compteront en multijoueur.
46. **En solo, un drapeau et construire, mais pas d'enjeu** : le drapeau
    fait partie du monde solo dès cette version — umano a son drapeau, il
    construit autour, personne ne vient le voler.
47. **En solo, le drapeau est le point de départ** : umano commence à son
    drapeau (clairière centrale), le campement se construit autour.
    Pas de recherche en solo (contrairement au multijoueur, 42-43).
48. **Chaque camp sa couleur** : « il faut que chaque personnage ait un
    accessoire visible dont la couleur peut prendre celle du drapeau :
    rouge, bleu, vert ». En solo, umano est **rouge** par défaut.
49. **L'accessoire est un brassard au bras** : le bandeau rouge d'umano
    reste son identité ; le brassard prend la couleur du camp
    (rouge/bleu/vert).

L'état du jeu (`js/state.js`) est sérialisable et séparé du rendu pour
pouvoir synchroniser plus tard : positions, constructions, drapeaux/camps.

## Le monde
Refonte visuelle avec de **vrais assets gratuits** (le premier monde
procédural a été rejeté : « monde 3D de gros bébé ») : textures PBR
Poly Haven/ambientCG (CC0), modèles de la bibliothèque (voiture bâchée,
lampadaires, bancs, poubelles, barrières, caisses, tonneaux, fougères,
herbe 3D…), ciel HDRI de jour, feuillage en cartes alpha, fenêtres
détaillées. Détail, sources et licences : **ASSETS.md**.
Poids local ~11 Mo ; si les binaires sont absents du dépôt, repli automatique
sur les URL officielles Poly Haven (CC0).

## Lancer
Servir le dossier en HTTP (modules ES) : `python3 -m http.server 8000`
puis ouvrir `http://localhost:8000`. Three.js r160 vendored, aucun CDN
pour le code.

## Contrôles
- **Marcher** : joystick tactile (moitié gauche) ou ZQSD/WASD/flèches.
  **Courir** : joystick à fond ou Maj. **Caméra** : glisser.
- **Sauter** : bouton Saut ou Espace.
- **Action contextuelle** (bouton orange ou E) : couper, caresser,
  emporter/déposer un meuble, s'asseoir, se coucher, se lever.
- **Camp** (ou B) : palette de construction — choisir, pivoter (R), poser,
  retirer. **Sons** : bouton en haut à droite.

## Architecture
- `js/config.js` — décisions + constantes
- `js/world/gen.js` — génération déterministe des blocs (ville sans fin)
- `js/world/city.js` — chunks, rues, eau, végétation, props, vie ambiante
- `js/world/building.js` — bâtiments visitables, intérieurs, toits, repères
- `js/world/materiaux.js` — matériaux PBR + textures canvas (fenêtres…)
- `js/assets.js` — chargement bibliothèque + repli CDN CC0
- `js/pieces.js` — pièces de campement · `js/cats.js` — chats errants
- `js/playerModel.js` — umano (bibliothèque + accessoires, repli procédural)
- `js/state.js` — état sérialisable + persistance locale
- `js/sound.js` — ambiance nature WebAudio · `js/input.js`, `js/camera.js`,
  `js/movement.js` (logique pure testée)

## Tests
- `node tests/movement.test.mjs` — déplacement, collisions 3D, escaliers.
- `node tests/harness.mjs` — Chrome headless : accueil, marche, construction,
  entrée d'immeuble, toit, chute, meuble emporté, ville lointaine, chats,
  mobile portrait/paysage, persistance après rechargement, captures `docs/`.
