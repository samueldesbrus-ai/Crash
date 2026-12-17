# Noyau — action directe

**Incarne le Gardien. Protège le Noyau.**

Refonte fondamentale (décembre 2026) : on ne regarde plus une vague
suivre un chemin, on se bat dedans. Quinze arènes/biomes, six tours
de soutien, boss en duel, reliques, météo, élites, dons, Sans fin.

Boucle : **Construction** (calme, poser/améliorer les tours) →
**Assaut** (joystick, combo de lance, dash, onde, ultime ; les
ennemis chassent le Gardien ou foncent sur le Noyau) → **don**
(dont au moins un don Gardien) → assaut suivant. Boss en duel :
patterns télégraphiés, fenêtre vulnérable après chacun.

## Contrôles

Tactile (pouces) :
- **Pouce gauche** : joystick flottant (naît où le pouce se pose).
- **Pouce droit** : Attaque 88 px (combo 3 temps, visée assistée),
  Dash 68 px (i-frames, frôlement récompensé), Onde 68 px,
  Ultime 68 px (chargé par les éliminations).
- **Tap** : construire/inspecter (feuille contextuelle). En assaut,
  bouton ⚒ Construire pour la construction rapide.
- **Pincement** : zoom manuel. Option attaque automatique en pause.

Clavier : ZQSD/WASD/flèches bouger, Espace attaque/lancer,
J attaque, K/Shift dash, L onde, U ultime, B construction rapide,
P pause, V vue (Dessus par défaut, Iso basculable), 1–6 tours,
Échap annuler, +/− zoom.

## Leçons top 5 mobile, incarnées

- **Subway Surfers** : 2 gestes de base, frappe dès la 1re seconde,
  frôlement au dash (+or, +ultime, ralenti bref), reprise en un tap.
- **Roblox** : apparences du Gardien (cape/aura/traînée) débloquées
  par la progression, choix persisté (menu pause).
- **Candy Crush** : chiffres, éclats, sons, combo d'or, objectifs
  courts (aperçu d'assaut, défi, étoiles).
- **Clash Royale** : peu d'outils, contre-pick annoncé dans
  l'aperçu d'assaut, décisions sous pression.
- **Pokémon GO/Genshin** : bestiaire des créatures, défi du jour
  seedé par la date, biomes-cartes postales.

## Architecture

| Fichier | Rôle |
|---|---|
| `index.html` | Coquille : écrans, HUD, cluster combat, joystick |
| `css/noyau.css` | DA forêt profonde/or patiné, phases, ergonomie |
| `js/data.js` | Tours, ennemis, niveaux transformés en arènes |
| `js/engine.js` | État, vagues, combat tours, draft, sauvegarde |
| `js/action.js` | Gardien, caméra, IA steering, télégraphes, boss duel, sprites, top 5 |
| `js/assets-data.js` | Sprites embarqués base64 (généré, ne pas éditer) |
| `js/render.js` / `js/creatures.js` | Rendu, repli vectoriel si asset absent |
| `js/input.js` | Joystick flottant, tap, pincement, clavier |
| `js/ui.js` / `js/main.js` | HUD, écrans grimoire, démarrage |
| `assets/` | Assets individuels + `manifest.json` adapté |
| `tools/build.js` | Build → `dist/noyau.html` (fichier unique) |
| `tools/build-assets.py` | Intègre `../assets-src` → assets + base64 |
| `tools/capture.js` + `tools/rasterize.py` | Captures rastérisées |
| `tests/harness.js` | 133 tests : bot, IA, boss, ergonomie, assets |

## Assets

Bibliothèque source : `../assets-src/` (100 assets, originaux PNG).
Intégrés : 58 sprites embarqués en base64 (WebP optimisés 192 px,
terrain 256, armes SVG), SVG effets/UI et 32 silhouettes copiés
tels quels dans `assets/`. Le manifeste dit pour chaque asset où
vit l'original et comment il est intégré — le connecteur GitHub ne
pousse que du texte, aucun binaire n'est prétendu dans le dépôt.
Repli vectoriel dessiné si un asset manque (ex. tour sniper, à
régénérer : lue comme un canon).

## Vérifier

```sh
python3 tools/build-assets.py   # régénère les assets embarqués
node tools/build.js             # dist/noyau.html
node tests/harness.js           # 133 tests, bot sans pouvoirs actifs
node tools/capture.js && python3 tools/rasterize.py 01-portrait-assaut 02-paysage-assaut 03-portrait-construction 04-portrait-boss-duel 05-portrait-bord-assaut 06-portrait-centre-assaut 07-paysage-bord-assaut
```

Sauvegarde : même clé `noyau-td-save-v2`, migration douce
(anciennes sauvegardes relues, nouveaux réglages par défaut).
