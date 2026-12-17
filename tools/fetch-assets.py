#!/usr/bin/env python3
"""Télécharge les assets CC0 (Poly Haven + ambientCG) et les optimise pour le web mobile.
Sorties : assets/textures/*.webp, assets/models/*.glb, assets/ciel.hdr, ~/.cache/plastruk-assets/manifest.json
Licences : Poly Haven CC0 (https://polyhaven.com/license), ambientCG CC0 (https://ambientcg.com/license).
"""
import json, urllib.request, os, io, struct, zipfile, sys
from PIL import Image

ROOT = os.path.join(os.path.dirname(__file__), '..')
RAW = os.path.expanduser('~/.cache/plastruk-assets'); os.makedirs(RAW, exist_ok=True)
UA = {'User-Agent': 'Mozilla/5.0 PlastrUk asset fetch (CC0)'}
manifest = []

def fetch(url, dest):
    if os.path.exists(dest) and os.path.getsize(dest) > 0: return dest
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req) as r: data = r.read()
    open(dest, 'wb').write(data); return dest

def getjson(url):
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req) as r: return json.load(r)

def ph_files(i): return getjson(f'https://api.polyhaven.com/files/{i}')

def save_webp(img, dest, maxsize, quality=82):
    if max(img.size) > maxsize: img.thumbnail((maxsize, maxsize), Image.LANCZOS)
    img.save(dest, 'WEBP', quality=quality, method=6)
    return os.path.getsize(dest)

# ---------- Textures Poly Haven (diff 1K->1024 webp, normal 512, rough 256) ----------
TEXTURES = {
 'worn_brick_wall':'façade brique usée', 'brick_wall_02':'façade brique rouge',
 'damaged_plaster':'façade plâtre abîmé laissant voir la brique', 'cracked_concrete_wall':'façade béton fissuré',
 'worn_mossy_plasterwall':'façade plâtre mousseux', 'blue_plaster_weathered':'façade plâtre bleu délavé',
 'asphalt_02':'asphalte fissuré des rues', 'concrete_pavement_02':'trottoirs en dalles béton',
 'leafy_grass':'sol herbeux', 'brown_mud_dry':'terre battue de la clairière',
 'grey_roof_tiles':'toits en tuiles grises', 'rusty_metal':'métal rouillé (voitures, conteneurs)',
 'wood_planks_grey':'planches grises (palissade, abri)', 'bark_brown_01':'écorce des troncs',
 'forest_leaves_02':'litière de feuilles (sols intérieurs / sous-bois)',
}
for tid, usage in TEXTURES.items():
    f = ph_files(tid); sizes = {}
    for kind, key, maxs, q in [('diff','Diffuse',1024,82), ('nor','nor_gl',512,80), ('rough','Rough',256,75)]:
        url = f[key]['1k']['jpg']['url']
        raw = fetch(url, f'{RAW}/{tid}_{kind}.jpg')
        dest = f'{ROOT}/assets/textures/{tid}_{kind}.webp'
        sizes[kind] = save_webp(Image.open(raw).convert('RGB'), dest, maxs, q)
    manifest.append(dict(nom=tid, source='Poly Haven', url=f'https://polyhaven.com/a/{tid}',
                         licence='CC0', usage=usage, octets=sum(sizes.values())))
    print('texture', tid, sum(sizes.values())//1024, 'Ko')

# ---------- ambientCG : herbe détaillée + toile de tente ----------
for aid, usage in [('Ground037','herbe détaillée des terrains vagues'), ('Fabric060','toile de la tente / hamac')]:
    zpath = fetch(f'https://ambientcg.com/get?file={aid}_1K-JPG.zip', f'{RAW}/{aid}.zip')
    z = zipfile.ZipFile(zpath); total = 0
    for kind, suffix, maxs in [('diff','_Color.jpg',1024), ('nor','_NormalGL.jpg',512), ('rough','_Roughness.jpg',256)]:
        name = [n for n in z.namelist() if n.endswith(suffix)]
        if not name: continue
        img = Image.open(io.BytesIO(z.read(name[0]))).convert('RGB')
        total += save_webp(img, f'{ROOT}/assets/textures/{aid.lower()}_{kind}.webp', maxs)
    manifest.append(dict(nom=aid, source='ambientCG', url=f'https://ambientcg.com/a/{aid}',
                         licence='CC0', usage=usage, octets=total))
    print('texture ambientCG', aid, total//1024, 'Ko')

# ---------- Feuillage alpha (extrait du modèle island_tree_01, Poly Haven CC0) ----------
f = ph_files('island_tree_01')
leaf_diff = fetch(f['leaves_diff']['1k']['png']['url'], f'{RAW}/leaves_diff.png')
leaf_alpha = fetch(f['leaves_alpha']['1k']['png']['url'], f'{RAW}/leaves_alpha.png')
d = Image.open(leaf_diff).convert('RGB'); a = Image.open(leaf_alpha).convert('L')
rgba = d.copy(); rgba.putalpha(a.resize(d.size))
n = save_webp(rgba, f'{ROOT}/assets/textures/feuillage_alpha.webp', 1024, 85)
manifest.append(dict(nom='island_tree_01 (feuillage)', source='Poly Haven',
    url='https://polyhaven.com/a/island_tree_01', licence='CC0',
    usage='cartes de feuillage alpha des arbres et lianes', octets=n))
print('feuillage alpha', n//1024, 'Ko')

# ---------- HDRI ciel de jour ----------
h = ph_files('kloofendal_43d_clear_puresky')
fetch(h['hdri']['1k']['hdr']['url'], f'{ROOT}/assets/ciel.hdr')
manifest.append(dict(nom='kloofendal_43d_clear_puresky', source='Poly Haven',
    url='https://polyhaven.com/a/kloofendal_43d_clear_puresky', licence='CC0',
    usage='ciel + éclairage ambiant (jour fixe)', octets=os.path.getsize(f'{ROOT}/assets/ciel.hdr')))
print('hdri', os.path.getsize(f'{ROOT}/assets/ciel.hdr')//1024, 'Ko')

# ---------- Modèles Poly Haven glTF 1K -> GLB optimisé (textures 512 webp, ARM retiré) ----------
MODELS = {
 'covered_car':'voiture abandonnée sous bâche', 'street_lamp_01':'lampadaires',
 'painted_wooden_bench':'bancs', 'metal_trash_can':'poubelles métalliques rouillées',
 'concrete_road_barrier':'barrières béton', 'wooden_crate_01':'caisses en bois',
 'barrel_03':'tonneaux', 'planter_box_01':'jardinières', 'trashbag':'sacs poubelle',
 'fern_02':'fougères', 'grass_medium_01':'touffes d’herbe 3D', 'nettle_plant':'orties',
 'stone_fire_pit':'feu de camp (pièce de construction)', 'wooden_lantern_01':'lanterne (construction)',
 'painted_wooden_table':'table (construction)', 'painted_wooden_chair_01':'chaise (construction)',
 'tree_stump_01':'souches', 'fire_hydrant':'bouches d’incendie',
}
def optimize_glb(mid):
    f = ph_files(mid); node = f['gltf']['1k']['gltf']
    gdir = f'{RAW}/{mid}'; os.makedirs(gdir, exist_ok=True)
    gpath = fetch(node['url'], f'{gdir}/{mid}_1k.gltf')
    for rel, info in node.get('include', {}).items():
        dest = os.path.join(gdir, rel); os.makedirs(os.path.dirname(dest), exist_ok=True)
        fetch(info['url'], dest)
    gltf = json.load(open(gpath))
    # triangles
    tris = 0
    for mesh in gltf.get('meshes', []):
        for prim in mesh['primitives']:
            acc = gltf['accessors'][prim['indices']] if 'indices' in prim else gltf['accessors'][prim['attributes']['POSITION']]
            tris += acc['count'] // 3
    # buffers + images -> un seul bloc binaire GLB
    blob = bytearray(); views = []
    def add_view(data, target=None):
        while len(blob) % 4: blob.append(0)
        off = len(blob); blob.extend(data)
        v = {'buffer': 0, 'byteOffset': off, 'byteLength': len(data)}
        if target: v['target'] = target
        views.append(v); return len(views) - 1
    old_views = gltf['bufferViews']
    bin_data = open(os.path.join(gdir, gltf['buffers'][0]['uri']), 'rb').read()
    new_view_idx = {}
    for i, v in enumerate(old_views):
        start = v.get('byteOffset', 0)
        chunk = bin_data[start:start + v['byteLength']]
        nv = add_view(chunk, v.get('target'))
        if 'byteStride' in v: views[nv]['byteStride'] = v['byteStride']
        new_view_idx[i] = nv
    for acc in gltf['accessors']:
        if 'bufferView' in acc: acc['bufferView'] = new_view_idx[acc['bufferView']]
    # images : redimensionnées 512 webp ; on retire les cartes ARM (roughness par défaut)
    arm_images = set()
    for mat in gltf.get('materials', []):
        pbr = mat.get('pbrMetallicRoughness', {})
        if 'metallicRoughnessTexture' in pbr:
            tex = gltf['textures'][pbr['metallicRoughnessTexture']['index']]
            arm_images.add(tex['source']); del pbr['metallicRoughnessTexture']
            pbr['roughnessFactor'] = 0.92
    new_images = []; img_remap = {}
    for i, img in enumerate(gltf.get('images', [])):
        if i in arm_images: continue
        p = os.path.join(gdir, img['uri'])
        im = Image.open(p)
        buf = io.BytesIO()
        if max(im.size) > 512: im.thumbnail((512, 512), Image.LANCZOS)
        im.save(buf, 'WEBP', quality=82, method=6)
        vi = add_view(buf.getvalue())
        img_remap[i] = len(new_images)
        new_images.append({'bufferView': vi, 'mimeType': 'image/webp', 'name': img.get('name', '')})
    gltf['images'] = new_images
    for tex in gltf.get('textures', []):
        if tex['source'] in img_remap: tex['source'] = img_remap[tex['source']]
    gltf['bufferViews'] = views
    gltf['buffers'] = [{'byteLength': len(blob)}]
    js = json.dumps(gltf, separators=(',', ':')).encode()
    while len(js) % 4: js += b' '
    while len(blob) % 4: blob.append(0)
    glb = struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(blob))
    glb += struct.pack('<II', len(js), 0x4E4F534A) + js
    glb += struct.pack('<II', len(blob), 0x004E4942) + bytes(blob)
    dest = f'{ROOT}/assets/models/{mid}.glb'
    open(dest, 'wb').write(glb)
    return len(glb), tris

for mid, usage in MODELS.items():
    size, tris = optimize_glb(mid)
    manifest.append(dict(nom=mid, source='Poly Haven', url=f'https://polyhaven.com/a/{mid}',
                         licence='CC0', usage=usage, octets=size, triangles=tris))
    print('modèle', mid, size//1024, 'Ko', tris, 'tris')

json.dump(manifest, open(os.path.expanduser('~/.cache/plastruk-assets/manifest.json'), 'w'), ensure_ascii=False, indent=1)
print('TOTAL', sum(m['octets'] for m in manifest)//1048576, 'Mo,', len(manifest), 'assets')
