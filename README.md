# Noyau — Tower Defense

Défends le cœur de la forêt. Quinze niveaux, six tours, un Gardien,
des reliques, des ultimes, la météo, les élites — et un mode Sans fin.

Refonte « 35 % → 649 % » (décembre 2026) : la carte occupe tout l'écran,
l'interface ne montre que la décision en cours. Toucher une case libre
ouvre la feuille de construction ; toucher une tour ouvre ses actions ;
les pouvoirs vivent en gros boutons ronds sur le bord droit ; succès,
aide et réglages vivent dans des écrans séparés, façon grimoire moderne.

## Jouer

Ouvrir `index.html` dans un navigateur (aucun serveur requis), ou le
fichier unique `dist/noyau.html` produit par le build.

- **Toucher une case libre** : choisir la tour à poser (pose immédiate).
- **Toucher une tour** : améliorer, spécialiser, ciblage, vendre.
- **Toucher le Gardien**, puis une case : il s'y déplace.
- **Pouvoirs** (bord droit) : météore, nova de gel, bénédiction, surcharge.
- **Vue** : bascule dessus / isométrique, mémorisée.
- Clavier : Espace lancer, P pause, 1-6 tours, Q/W/E/R pouvoirs, V vue, Échap annuler.

## Architecture

| Fichier | Rôle |
|---|---|
| `index.html` | Coquille légère : écrans, HUD, feuilles contextuelles |
| `css/noyau.css` | Direction artistique : forêt profonde, pierre, or patiné |
| `js/data.js` | Constantes, tours, ennemis, niveaux, biomes, reliques |
| `js/engine.js` | État, projection, chemins, vagues, combat, pouvoirs, draft, héros |
| `js/render.js` | Terrain organique, décor, tours, projectiles, effets, ambiance |
| `js/creatures.js` | Créatures ennemies vectorielles animées |
| `js/ui.js` | HUD, feuilles contextuelles, écrans et modales |
| `js/input.js` | Tactile et clavier : un geste = une intention |
| `js/audio.js` | Effets et musique adaptative procéduraux (WebAudio) |
| `js/title-art.js` | Key art de l'écran-titre (WebP en base64, dépôt 100 % texte) |
| `js/main.js` | Démarrage, écran-titre, boucle |
| `assets/icons/` | Icônes SVG des tours |
| `tools/build.js` | Build sans dépendance → `dist/noyau.html` |
| `tests/harness.js` | 108 tests : gameplay, bot, ergonomie mesurée, budgets d'effets |

Les modules sont des scripts classiques chargés dans l'ordre ; ils
partagent la portée globale. Le build les concatène en un seul fichier.

## Build et tests

```sh
node tools/build.js     # produit dist/noyau.html
node tests/harness.js   # 108 tests sur le bundle
```

Le harness simule des parties complètes (bot qui gagne les 15 niveaux,
Sans fin qui finit par tuer, défaite sans tours), la séquence tactile
portrait réelle (case → feuille → pose → amélioration → vague), la
révélation progressive des pouvoirs et les plafonds d'effets.

## Sauvegarde

`localStorage`, clé `noyau-td-save-v2` : étoiles, défis, succès,
statistiques, records, vue préférée, réglages. Les sauvegardes des
versions précédentes sont relues telles quelles.
