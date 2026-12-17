# Assets de PlastrÜk — sources et licences

Samuel a rejeté le premier monde procédural (« monde 3D de gros bébé ») et demandé
de piocher dans des bibliothèques d'assets gratuits. Tout vient de bibliothèques
à licence claire, vérifiée une par une :

- **Poly Haven** — tous les assets sont **CC0** (domaine public) :
  https://polyhaven.com/license
- **ambientCG** — tous les assets sont **CC0 1.0** : https://ambientcg.com/license
- **Chat** — « Orange Tabby » by vinish.dev (https://vinish.dev/free-3d-models/),
  **CC BY 4.0** ; modifié : décimé de 57 767 à 8 253 triangles et textures
  réduites pour le mobile, robes variées par teinte.
- **Personnage umano** — « Adventurer » de **Quaternius**, via Poly Pizza
  (https://poly.pizza/m/5EGWBMpuXq), **CC0** (domaine public, page vérifiée
  le 2026-12-17). Rigé, clips Idle/Walk/Run/Roll/Interact/Wave conservés
  (les autres retirés pour le poids), 10 198 triangles, 1,4 Mo.
  Accessoires de Samuel ajoutés aux os : bandeau rouge, cheveux mi-longs,
  machette en bandoulière, sacoche cuir, brassard rouge (couleur du camp).
  Honnête : les modèles gratuits riggés sont low-poly stylisés, pas
  réalistes — c'est le moins « gros bébé » trouvé en CC0.
- **Three.js r160** (vendored, `vendor/`) — licence MIT, © three.js authors.
- Sons : **aucun échantillon externe**, tout est synthétisé en WebAudio
  (oiseaux, vent, feuilles, ronronnement, crépitement, machette).

Optimisation mobile : textures 1024 px max en WebP (normales 512, roughness 256),
modèles GLB décimés (meshoptimizer) et compactés, instancing partout.
Poids total des assets locaux : **~11 Mo**, aucun fichier > 2,5 Mo.
Si les fichiers binaires sont absents (branche GitHub poussée en texte seul),
le jeu charge automatiquement les originaux depuis les URL officielles
Poly Haven (CC0, CORS ouvert) — voir `js/assets.js`.
Script de récupération reproductible : `tools/fetch-assets.py`.

| Asset | Source | Licence | Usage | Poids |
|---|---|---|---|---|
| worn_brick_wall | [Poly Haven](https://polyhaven.com/a/worn_brick_wall) | CC0 | façade brique usée | 308 Ko |
| brick_wall_02 | [Poly Haven](https://polyhaven.com/a/brick_wall_02) | CC0 | façade brique rouge | 309 Ko |
| damaged_plaster | [Poly Haven](https://polyhaven.com/a/damaged_plaster) | CC0 | façade plâtre abîmé laissant voir la brique | 213 Ko |
| cracked_concrete_wall | [Poly Haven](https://polyhaven.com/a/cracked_concrete_wall) | CC0 | façade béton fissuré | 333 Ko |
| worn_mossy_plasterwall | [Poly Haven](https://polyhaven.com/a/worn_mossy_plasterwall) | CC0 | façade plâtre mousseux | 300 Ko |
| blue_plaster_weathered | [Poly Haven](https://polyhaven.com/a/blue_plaster_weathered) | CC0 | façade plâtre bleu délavé | 91 Ko |
| asphalt_02 | [Poly Haven](https://polyhaven.com/a/asphalt_02) | CC0 | asphalte fissuré des rues | 432 Ko |
| concrete_pavement_02 | [Poly Haven](https://polyhaven.com/a/concrete_pavement_02) | CC0 | trottoirs en dalles béton | 324 Ko |
| leafy_grass | [Poly Haven](https://polyhaven.com/a/leafy_grass) | CC0 | sol herbeux | 433 Ko |
| brown_mud_dry | [Poly Haven](https://polyhaven.com/a/brown_mud_dry) | CC0 | terre battue de la clairière | 530 Ko |
| grey_roof_tiles | [Poly Haven](https://polyhaven.com/a/grey_roof_tiles) | CC0 | toits en tuiles grises | 217 Ko |
| rusty_metal | [Poly Haven](https://polyhaven.com/a/rusty_metal) | CC0 | métal rouillé (voitures, conteneurs) | 155 Ko |
| wood_planks_grey | [Poly Haven](https://polyhaven.com/a/wood_planks_grey) | CC0 | planches grises (palissade, abri) | 161 Ko |
| bark_brown_01 | [Poly Haven](https://polyhaven.com/a/bark_brown_01) | CC0 | écorce des troncs | 383 Ko |
| forest_leaves_02 | [Poly Haven](https://polyhaven.com/a/forest_leaves_02) | CC0 | litière de feuilles (sols intérieurs / sous-bois) | 489 Ko |
| Ground037 | [ambientCG](https://ambientcg.com/a/Ground037) | CC0 | herbe détaillée des terrains vagues | 552 Ko |
| Fabric060 | [ambientCG](https://ambientcg.com/a/Fabric060) | CC0 | toile de la tente / hamac | 73 Ko |
| island_tree_01 (feuillage) | [Poly Haven](https://polyhaven.com/a/island_tree_01) | CC0 | cartes de feuillage alpha des arbres et lianes | 44 Ko |
| kloofendal_43d_clear_puresky | [Poly Haven](https://polyhaven.com/a/kloofendal_43d_clear_puresky) | CC0 | ciel + éclairage ambiant (jour fixe) | 1156 Ko |
| covered_car | [Poly Haven](https://polyhaven.com/a/covered_car) | CC0 | voiture abandonnée sous bâche | 428 Ko · 6918 tris |
| street_lamp_01 | [Poly Haven](https://polyhaven.com/a/street_lamp_01) | CC0 | lampadaires | 761 Ko · 5655 tris |
| painted_wooden_bench | [Poly Haven](https://polyhaven.com/a/painted_wooden_bench) | CC0 | bancs | 66 Ko · 630 tris |
| metal_trash_can | [Poly Haven](https://polyhaven.com/a/metal_trash_can) | CC0 | poubelles métalliques rouillées | 561 Ko · 4877 tris |
| concrete_road_barrier | [Poly Haven](https://polyhaven.com/a/concrete_road_barrier) | CC0 | barrières béton | 1424 Ko · 6092 tris |
| wooden_crate_01 | [Poly Haven](https://polyhaven.com/a/wooden_crate_01) | CC0 | caisses en bois | 238 Ko · 6576 tris |
| barrel_03 | [Poly Haven](https://polyhaven.com/a/barrel_03) | CC0 | tonneaux | 82 Ko · 1473 tris |
| planter_box_01 | [Poly Haven](https://polyhaven.com/a/planter_box_01) | CC0 | jardinières | 302 Ko · 4856 tris |
| trashbag | [Poly Haven](https://polyhaven.com/a/trashbag) | CC0 | sacs poubelle | 156 Ko · 4482 tris |
| fern_02 | [Poly Haven](https://polyhaven.com/a/fern_02) | CC0 | fougères | 204 Ko · 6232 tris |
| grass_medium_01 | [Poly Haven](https://polyhaven.com/a/grass_medium_01) | CC0 | touffes d’herbe 3D | 1091 Ko · 5486 tris |
| nettle_plant | [Poly Haven](https://polyhaven.com/a/nettle_plant) | CC0 | orties | 999 Ko · 4700 tris |
| stone_fire_pit | [Poly Haven](https://polyhaven.com/a/stone_fire_pit) | CC0 | feu de camp (pièce de construction) | 196 Ko · 3887 tris |
| wooden_lantern_01 | [Poly Haven](https://polyhaven.com/a/wooden_lantern_01) | CC0 | lanterne (construction) | 335 Ko · 5009 tris |
| painted_wooden_table | [Poly Haven](https://polyhaven.com/a/painted_wooden_table) | CC0 | table (construction) | 52 Ko · 600 tris |
| painted_wooden_chair_01 | [Poly Haven](https://polyhaven.com/a/painted_wooden_chair_01) | CC0 | chaise (construction) | 83 Ko · 724 tris |
| tree_stump_01 | [Poly Haven](https://polyhaven.com/a/tree_stump_01) | CC0 | souches | 1107 Ko · 4922 tris |
| fire_hydrant | [Poly Haven](https://polyhaven.com/a/fire_hydrant) | CC0 | bouches d’incendie | 1992 Ko · 5438 tris |
| personnage-bibliotheque (Adventurer) | [Quaternius / Poly Pizza](https://poly.pizza/m/5EGWBMpuXq) | CC0 | umano (28) | 1 395 Ko · 10 198 tris |
| chat (Orange Tabby) | [vinish.dev](https://vinish.dev/free-3d-models/cats) | CC BY 4.0 | chats errants (22, 23) | 643 Ko · 8 253 tris |
