#!/usr/bin/env python3
"""Intègre la bibliothèque assets-src dans la copie action.

- WebP peints : optimisés (192 px, terrain 256) dans assets/… puis
  embarqués en base64 dans js/assets-data.js (le connecteur GitHub ne
  pousse que du texte ; les originaux restent dans assets-src).
- SVG armes/effets/UI/silhouettes : copiés tels quels (fichiers texte),
  armes aussi embarquées en data URI pour les projectiles.
- assets/manifest.json adapté : source, original, intégration, statut.
Repli vectoriel dessiné conservé partout si un asset manque.
"""
import base64, json, os, shutil, subprocess, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(os.path.dirname(ROOT), 'assets-src')
manifest_src = json.load(open(os.path.join(SRC, 'manifest.json'), encoding='utf-8'))

# Nom moteur -> fichier source (identité visuelle vérifiée sur planche)
SPRITE_MAP = {
    'hero-idle': 'characters/gardien-idle.webp',
    'hero-run': 'characters/gardien-course-1.webp',
    'hero-run2': 'characters/gardien-course-2.webp',
    'hero-dash': 'characters/gardien-dash.webp',
    'hero-hurt': 'characters/gardien-blesse.webp',
    'hero-combo-1': 'characters/gardien-combo-1.webp',
    'hero-combo-2': 'characters/gardien-combo-2.webp',
    'hero-combo-3': 'characters/gardien-combo-3.webp',
    'hero-onde': 'characters/gardien-onde.webp',
    'hero-dead': 'characters/gardien-mort.webp',
    'enemy-swarm-walk': 'characters/scarabee-marche.webp',
    'enemy-swarm-attack': 'characters/scarabee-attaque.webp',
    'enemy-fast-walk': 'characters/loup-marche.webp',
    'enemy-fast-attack': 'characters/loup-attaque.webp',
    'enemy-armored-walk': 'characters/colosse-marche.webp',
    'enemy-armored-attack': 'characters/colosse-attaque.webp',
    'enemy-flying-walk': 'characters/gargouille-vol.webp',
    'enemy-flying-attack': 'characters/gargouille-attaque.webp',
    'enemy-boss-walk': 'characters/ogre-marche.webp',
    'enemy-boss-attack': 'characters/ogre-attaque.webp',
    'enemy-healer-walk': 'characters/papillon-vol.webp',
    'enemy-healer-attack': 'characters/papillon-soin.webp',
    'enemy-splitter-walk': 'characters/champignon-marche.webp',
    'enemy-splitter-attack': 'characters/champignon-eclat.webp',
    'enemy-mini-walk': 'characters/petit-eclat-marche.webp',
    'enemy-mini-attack': 'characters/petit-eclat-marche.webp',
    'enemy-shielded-walk': 'characters/tortue-marche.webp',
    'enemy-shielded-attack': 'characters/tortue-garde.webp',
    'tower-archer': 'towers/tour-archer.webp',
    'tower-archer-ultime': 'towers/tour-archer-ultime.webp',
    'tower-cannon': 'towers/tour-canon.webp',
    'tower-cannon-ultime': 'towers/tour-canon-ultime.webp',
    'tower-frost': 'towers/tour-gel.webp',
    'tower-frost-ultime': 'towers/tour-gel-ultime.webp',
    'tower-tesla': 'towers/tour-tesla.webp',
    'tower-tesla-ultime': 'towers/tour-tesla-ultime.webp',
    'tower-druid': 'towers/tour-druide.webp',
    'tower-druid-ultime': 'towers/tour-druide-ultime.webp',
    # tour-sniper lue comme un canon (manifeste : à régénérer) -> repli vectoriel
    'core': 'towers/noyau-cristal.webp',
    'gate': 'towers/porte-apparition.webp',
    'banner': 'towers/banniere.webp',
    'altar': 'towers/autel-relique.webp',
    'decor-tree': 'decor/arbre-chene.webp',
    'decor-pine': 'decor/pin.webp',
    'decor-rock': 'decor/rocher.webp',
    'decor-bush': 'decor/buisson.webp',
    'decor-pillar': 'decor/menhir.webp',
    'decor-crystal': 'decor/cristaux.webp',
    'decor-mushroom': 'decor/champignons.webp',
    'decor-lantern': 'decor/lanterne.webp',
    'terrain-grass': 'terrain/herbe.webp',
    'terrain-water': 'terrain/eau-marais.webp',
    'terrain-lava': 'terrain/lave-roche.webp',
}
WEAPON_MAP = {
    'weapon-arrow': 'weapons/fleche.svg',
    'weapon-shell': 'weapons/obus.svg',
    'weapon-frost-shard': 'weapons/eclat-gel.svg',
    'weapon-spores': 'weapons/spores.svg',
    'weapon-lightning': 'weapons/foudre.svg',
    'weapon-lance': 'weapons/lance-gardien.svg',
}
by_file = {a['fichier']: a for a in manifest_src['assets']}
sprites = {}
entries = []
total_embedded = 0

def optimize_webp(src_path, dst_path, size):
    os.makedirs(os.path.dirname(dst_path), exist_ok=True)
    r = subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', src_path,
                        '-vf', f'scale={size}:{size}:force_original_aspect_ratio=decrease',
                        '-c:v', 'libwebp', '-quality', '82', dst_path],
                       capture_output=True, text=True)
    if r.returncode != 0 or not os.path.exists(dst_path):
        shutil.copyfile(src_path, dst_path)
    return os.path.getsize(dst_path)

for name, fichier in SPRITE_MAP.items():
    src_path = os.path.join(SRC, fichier)
    meta = by_file.get(fichier, {})
    if not os.path.exists(src_path):
        entries.append({'sprite': name, 'source': fichier, 'statut': 'manquant',
                        'integration': 'repli vectoriel dessiné'})
        continue
    cat = fichier.split('/')[0]
    dst_rel = os.path.join('assets', fichier)
    size = 256 if cat == 'terrain' else 192
    poids = optimize_webp(src_path, os.path.join(ROOT, dst_rel), size)
    data = open(os.path.join(ROOT, dst_rel), 'rb').read()
    sprites[name] = {
        'src': 'data:image/webp;base64,' + base64.b64encode(data).decode(),
        'w': size, 'h': size,
        'anchor': meta.get('ancrage', {'x': 0.5, 'y': 0.97}),
    }
    total_embedded += len(sprites[name]['src'])
    entries.append({
        'sprite': name, 'fichier': dst_rel, 'source': 'assets-src/' + fichier,
        'original_png': meta.get('original_png'), 'categorie': meta.get('categorie'),
        'usage': meta.get('usage'), 'statut': meta.get('statut'),
        'ancrage': meta.get('ancrage'), 'poids_octets': poids,
        'integration': 'WebP optimisé embarqué base64 dans js/assets-data.js ; copie dans assets/ ; original dans assets-src',
        'note': meta.get('note', ''),
    })

for name, fichier in WEAPON_MAP.items():
    src_path = os.path.join(SRC, fichier)
    if not os.path.exists(src_path):
        continue
    dst_rel = os.path.join('assets', fichier)
    os.makedirs(os.path.dirname(os.path.join(ROOT, dst_rel)), exist_ok=True)
    shutil.copyfile(src_path, os.path.join(ROOT, dst_rel))
    data = open(src_path, 'rb').read()
    sprites[name] = {
        'src': 'data:image/svg+xml;base64,' + base64.b64encode(data).decode(),
        'w': 128, 'h': 128, 'anchor': {'x': 0.5, 'y': 0.5},
    }
    total_embedded += len(sprites[name]['src'])
    meta = by_file.get(fichier, {})
    entries.append({'sprite': name, 'fichier': dst_rel, 'source': 'assets-src/' + fichier,
                    'categorie': 'arme', 'usage': meta.get('usage'), 'statut': meta.get('statut'),
                    'ancrage': {'x': 0.5, 'y': 0.5}, 'poids_octets': len(data),
                    'integration': 'SVG individuel dans assets/ + data URI embarquée pour les projectiles'})

# SVG effets/UI + silhouettes : fichiers individuels copiés tels quels
copied_svg = 0
for sub in ('weapons', 'effects', 'ui'):
    src_dir = os.path.join(SRC, sub)
    if not os.path.isdir(src_dir):
        continue
    for fn in sorted(os.listdir(src_dir)):
        if not fn.endswith('.svg'):
            continue
        dst_rel = os.path.join('assets', sub, fn)
        if any(e.get('fichier') == dst_rel for e in entries):
            continue
        os.makedirs(os.path.dirname(os.path.join(ROOT, dst_rel)), exist_ok=True)
        shutil.copyfile(os.path.join(src_dir, fn), os.path.join(ROOT, dst_rel))
        copied_svg += 1
        meta = by_file.get(f'{sub}/{fn}', {})
        entries.append({'sprite': None, 'fichier': dst_rel, 'source': f'assets-src/{sub}/{fn}',
                        'categorie': meta.get('categorie'), 'usage': meta.get('usage'),
                        'statut': meta.get('statut'), 'ancrage': meta.get('ancrage'),
                        'poids_octets': os.path.getsize(os.path.join(ROOT, dst_rel)),
                        'integration': 'SVG individuel dans le repo (bibliothèque ; effets/UI dessinés par le moteur pour l\'instant)'})
sil_dir = os.path.join(SRC, 'svg-silhouettes')
sil_count = 0
for dirpath, _, files in os.walk(sil_dir):
    for fn in files:
        if fn.endswith('.svg'):
            rel = os.path.relpath(os.path.join(dirpath, fn), SRC)
            dst = os.path.join(ROOT, 'assets', rel)
            os.makedirs(os.path.dirname(dst), exist_ok=True)
            shutil.copyfile(os.path.join(dirpath, fn), dst)
            sil_count += 1
entries.append({'sprite': None, 'fichier': 'assets/svg-silhouettes/', 'source': 'assets-src/svg-silhouettes/',
                'categorie': 'silhouette', 'usage': 'Silhouettes monochromes currentColor (ombres/brouillard/minimap)',
                'statut': 'validé', 'poids_octets': None,
                'integration': f'{sil_count} SVG individuels copiés ; bibliothèque, non affichés pour l\'instant'})

# Assets source non intégrés (morts ennemies, sniper, décor non branché…)
integrated_sources = {e['source'].replace('assets-src/', '') for e in entries if e.get('source')}
for a in manifest_src['assets']:
    if a['fichier'] not in integrated_sources:
        raison = ('à régénérer (lu comme un canon) : repli vectoriel' if 'sniper' in a['fichier']
                  else 'bibliothèque : mort = particules/âme moteur' if 'mort' in a['fichier']
                  else 'bibliothèque : non branché au rendu actuel')
        entries.append({'sprite': None, 'fichier': None, 'source': 'assets-src/' + a['fichier'],
                        'original_png': a.get('original_png'), 'categorie': a.get('categorie'),
                        'usage': a.get('usage'), 'statut': a.get('statut'),
                        'ancrage': a.get('ancrage'), 'poids_octets': a.get('poids_octets'),
                        'integration': raison, 'note': a.get('note', '')})

os.makedirs(os.path.join(ROOT, 'assets'), exist_ok=True)
adapted = {
    'jeu': 'Noyau — action directe',
    'direction_artistique': manifest_src.get('direction_artistique'),
    'conventions': manifest_src.get('conventions'),
    'chaine_png_svg': manifest_src.get('chaine_png_svg'),
    'integration': {
        'sprites_embarques': len(sprites),
        'poids_base64_octets': total_embedded,
        'svg_individuels': copied_svg,
        'silhouettes_svg': sil_count,
        'originaux': 'assets-src/ (PNG dans assets-src/png/, WebP 256/512) — workspace uniquement, le connecteur GitHub ne pousse que du texte',
        'repli': 'dessin vectoriel du moteur si un asset manque ou ne charge pas',
    },
    'assets': entries,
}
json.dump(adapted, open(os.path.join(ROOT, 'assets', 'manifest.json'), 'w', encoding='utf-8'),
          ensure_ascii=False, indent=1)

with open(os.path.join(ROOT, 'js', 'assets-data.js'), 'w', encoding='utf-8') as f:
    f.write('/* Généré par tools/build-assets.py depuis assets-src — ne pas éditer.\n')
    f.write('   Sprites WebP/SVG embarqués en base64 ; repli vectoriel si absent. */\n')
    f.write('window.NOYAU_ASSETS = ')
    json.dump({'sprites': sprites}, f)
    f.write(';\n')
print(f"sprites embarqués: {len(sprites)} | base64: {total_embedded} octets | "
      f"SVG copiés: {copied_svg} | silhouettes: {sil_count} | entrées manifeste: {len(entries)}")
