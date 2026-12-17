#!/usr/bin/env python3
"""Compacte des GLB : retire les sommets inutilisés après décimation et
redimensionne les textures embarquées (512 px WebP). Usage: compact-glb.py fichier.glb..."""
import json, struct, io, sys
from PIL import Image

COMP = {5120:('b',1),5121:('B',1),5122:('h',2),5123:('H',2),5125:('I',4),5126:('f',4)}
NCOMP = {'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}

def lire_glb(chemin):
    data = open(chemin,'rb').read()
    magic, ver, longueur = struct.unpack('<III', data[:12])
    assert magic == 0x46546C67
    off = 12; gltf = None; blob = b''
    while off < len(data):
        clen, ctype = struct.unpack('<II', data[off:off+8]); off += 8
        chunk = data[off:off+clen]; off += clen
        if ctype == 0x4E4F534A: gltf = json.loads(chunk)
        elif ctype == 0x004E4942: blob = chunk
    return gltf, blob

def ecrire_glb(chemin, gltf, blob):
    js = json.dumps(gltf, separators=(',',':')).encode()
    while len(js) % 4: js += b' '
    blob = bytearray(blob)
    while len(blob) % 4: blob.append(0)
    out = struct.pack('<III', 0x46546C67, 2, 12+8+len(js)+8+len(blob))
    out += struct.pack('<II', len(js), 0x4E4F534A) + js
    out += struct.pack('<II', len(blob), 0x004E4942) + bytes(blob)
    open(chemin,'wb').write(out)
    return len(out)

def compacte(chemin):
    gltf, blob = lire_glb(chemin)
    vues, accesseurs = gltf['bufferViews'], gltf['accessors']
    def octets_accesseur(i):
        a = accesseurs[i]; v = vues[a['bufferView']]
        debut = v.get('byteOffset',0) + a.get('byteOffset',0)
        fmt, taille = COMP[a['componentType']]
        pas = v.get('byteStride', taille * NCOMP[a['type']])
        elem = taille * NCOMP[a['type']]
        return [blob[debut+k*pas:debut+k*pas+elem] for k in range(a['count'])], a
    nouveau_blob = bytearray(); nouvelles_vues = []; nouveaux_acc = []
    def ajouter_vue(data, cible=None):
        while len(nouveau_blob) % 4: nouveau_blob.append(0)
        off = len(nouveau_blob); nouveau_blob.extend(data)
        v = {'buffer':0,'byteOffset':off,'byteLength':len(data)}
        if cible: v['target'] = cible
        nouvelles_vues.append(v); return len(nouvelles_vues)-1
    def ajouter_accesseur(data, type_, comp, cible=None, minmax=None):
        vi = ajouter_vue(data, cible)
        a = {'bufferView':vi,'componentType':comp,'count':len(data)//(COMP[comp][1]*NCOMP[type_]),'type':type_}
        if minmax: a['min'], a['max'] = minmax
        nouveaux_acc.append(a); return len(nouveaux_acc)-1
    # Primitives : compacter les sommets utilisés
    for mesh in gltf.get('meshes',[]):
        for prim in mesh['primitives']:
            if 'indices' not in prim: continue
            idx_brut, idx_acc = octets_accesseur(prim['indices'])
            fmt = COMP[idx_acc['componentType']][0]
            indices = [struct.unpack('<'+fmt, b)[0] for b in idx_brut]
            utilises = sorted(set(indices))
            remap = {v:i for i,v in enumerate(utilises)}
            for nom, ai in list(prim['attributes'].items()):
                elems, a = octets_accesseur(ai)
                data = b''.join(elems[v] for v in utilises)
                minmax = None
                if nom == 'POSITION':
                    pts = [struct.unpack('<fff', elems[v]) for v in utilises]
                    minmax = ([min(p[k] for p in pts) for k in range(3)],
                              [max(p[k] for p in pts) for k in range(3)])
                prim['attributes'][nom] = ajouter_accesseur(data, a['type'], a['componentType'], 34962, minmax)
            comp = 5123 if len(utilises) < 65536 else 5125
            fmt2 = 'H' if comp == 5123 else 'I'
            data = b''.join(struct.pack('<'+fmt2, remap[i]) for i in indices)
            prim['indices'] = ajouter_accesseur(data, 'SCALAR', comp, 34963)
    # Accesseurs hors primitives (animations, skins) : recopier tels quels
    utilises_acc = set()
    for mesh in gltf.get('meshes',[]):
        for prim in mesh['primitives']:
            utilises_acc.update(prim['attributes'].values()); utilises_acc.add(prim.get('indices'))
    # (les nouveaux indices ci-dessus pointent déjà dans nouveaux_acc ; on recopie
    #  les anciens accesseurs référencés par animations/skins)
    remap_acc = {}
    def recopier(ai):
        if ai in remap_acc: return remap_acc[ai]
        elems, a = octets_accesseur(ai)
        data = b''.join(elems)
        minmax = (a['min'], a['max']) if 'min' in a else None
        ni = ajouter_accesseur(data, a['type'], a['componentType'], None, minmax)
        remap_acc[ai] = ni; return ni
    for anim in gltf.get('animations',[]):
        for sampler in anim['samplers']:
            sampler['input'] = recopier(sampler['input'])
            sampler['output'] = recopier(sampler['output'])
    for skin in gltf.get('skins',[]):
        if 'inverseBindMatrices' in skin:
            skin['inverseBindMatrices'] = recopier(skin['inverseBindMatrices'])
    # Images : 512 px WebP
    for img in gltf.get('images',[]):
        if 'bufferView' not in img: continue
        v = vues[img['bufferView']]
        brut = blob[v.get('byteOffset',0):v.get('byteOffset',0)+v['byteLength']]
        im = Image.open(io.BytesIO(brut))
        if max(im.size) > 512: im.thumbnail((512,512), Image.LANCZOS)
        buf = io.BytesIO(); im.save(buf, 'WEBP', quality=82, method=6)
        img['bufferView'] = ajouter_vue(buf.getvalue())
        img['mimeType'] = 'image/webp'
    gltf['bufferViews'] = nouvelles_vues
    gltf['accessors'] = nouveaux_acc
    gltf['buffers'] = [{'byteLength': len(nouveau_blob)}]
    return ecrire_glb(chemin, gltf, nouveau_blob)

for chemin in sys.argv[1:]:
    avant = __import__('os').path.getsize(chemin)
    apres = compacte(chemin)
    print(chemin.split('/')[-1], avant//1024, '->', apres//1024, 'Ko')
