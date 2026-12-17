#!/usr/bin/env python3
"""Rastérise les ops canvas de tools/capture.js en PNG (PIL).
Overlay DOM schématique aux vraies tailles CSS."""
import json, os, re, subprocess, sys
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
manifest = json.load(open(os.path.join(ROOT, 'assets', 'manifest.json'), encoding='utf-8'))
sprite_file = {e['sprite']: e['fichier'] for e in manifest['assets'] if e.get('sprite') and e.get('fichier')}
cache = {}
def sprite_img(name):
    if name in cache: return cache[name]
    f = sprite_file.get(name)
    img = None
    if f:
        p = os.path.join(ROOT, f)
        if p.endswith('.svg'):
            img = None
        else:
            try: img = Image.open(p).convert('RGBA')
            except Exception:
                tmp = f'/tmp/sprite-{name}.png'
                subprocess.run(['ffmpeg','-v','error','-y','-i',p,tmp], check=False)
                if os.path.exists(tmp): img = Image.open(tmp).convert('RGBA')
    cache[name] = img
    return img

def parse_color(style, alpha=1):
    if not style: return (0,0,0,255)
    if style.startswith('{'):
        try:
            stops = json.loads(style).get('stops') or []
            if stops: return parse_color(stops[len(stops)//2][1], alpha)
        except Exception: pass
        return (40,60,50,int(255*alpha))
    m = re.match(r'rgba?\(([^)]+)\)', style)
    if m:
        parts = [float(x) for x in m.group(1).split(',')]
        a = parts[3] if len(parts) > 3 else 1
        return (int(parts[0]), int(parts[1]), int(parts[2]), int(255*a*alpha))
    if style.startswith('#'):
        h = style[1:]
        if len(h) == 3: h = ''.join(c*2 for c in h)
        return (int(h[0:2],16), int(h[2:4],16), int(h[4:6],16), int(255*alpha))
    return (200,200,200,int(255*alpha))

def font(size):
    for p in ('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
              '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'):
        if os.path.exists(p): return ImageFont.truetype(p, max(9,int(size)))
    return ImageFont.load_default()

def rasterize(name):
    data = json.load(open(os.path.join(ROOT,'captures',name+'.json'), encoding='utf-8'))
    w, h = data['view']['w'], data['view']['h']
    S = 1/3  # ops en pixels device (dpr=3 du harness)
    img = Image.new('RGBA', (w,h), (16,32,24,255))
    for op in data['ops']:
        layer = Image.new('RGBA', (w,h), (0,0,0,0))
        d = ImageDraw.Draw(layer)
        alpha = op.get('alpha', 1)
        if op['kind'] in ('fill','stroke'):
            color = parse_color(op.get('style'), alpha)
            for seg in op['path']:
                if seg['t'] == 'poly':
                    pts = [(p[0]*S, p[1]*S) for p in seg['pts']]
                    if len(pts) >= 3:
                        if op['kind'] == 'fill': d.polygon(pts, fill=color)
                        else: d.line(pts+[pts[0]], fill=color, width=max(1,int(op.get('width',1)*S)))
                elif seg['t'] in ('M','L'):
                    pass
            # lignes ouvertes
            pts = [(s['p'][0]*S, s['p'][1]*S) for s in op['path'] if s['t'] in ('M','L')]
            if len(pts) >= 2 and op['kind'] == 'stroke':
                d.line(pts, fill=color, width=max(1,int(op.get('width',1)*S)))
            elif len(pts) >= 3 and op['kind'] == 'fill':
                d.polygon(pts, fill=color)
        elif op['kind'] == 'image':
            if op.get('w') is None or op.get('h') is None: sp = None
            else: sp = sprite_img(op['name'])
            if sp:
                tw, th = abs(op['w'])*S, abs(op['h'])*S
                if tw > 2 and th > 2:
                    resized = sp.resize((int(tw), int(th)))
                    if op['w'] < 0: resized = resized.transpose(Image.FLIP_LEFT_RIGHT)
                    if alpha < 1:
                        a = resized.split()[3].point(lambda v: int(v*alpha))
                        resized.putalpha(a)
                    layer.alpha_composite(resized, (int(min(op['x'], op['x']+op['w'])*S), int(op['y']*S)))
        elif op['kind'] == 'text':
            m = re.search(r'(\d+(?:\.\d+)?)px', op.get('font') or '')
            size = (float(m.group(1)) if m else 13) * S
            color = parse_color(op.get('style'), alpha)
            anchor = {'left':'lm','center':'mm','right':'rm'}.get(op.get('align') or 'left','lm')
            d.text((op['x']*S, op['y']*S), op['text'], fill=color, font=font(size), anchor=anchor)
        img.alpha_composite(layer)
    # Overlay DOM schématique : positions/tailles CSS réelles (2026-12-17)
    d = ImageDraw.Draw(img)
    def pill(x0,y0,x1,y1,label,fill=(20,34,26,225)):
        d.rounded_rectangle([x0,y0,x1,y1], radius=min(28,(y1-y0)//2), fill=fill, outline=(232,196,118,255), width=2)
        d.text(((x0+x1)/2,(y0+y1)/2), label, fill=(246,220,154,255), font=font(13), anchor='mm')
    # HUD haut : stats + vitesse/menu, bouton Vue
    pill(10,8,86,64,'260 or'); pill(92,8,160,64,'13 vies'); pill(166,8,242,64,'1/15')
    pill(w-122,8,w-66,64,'1x'); pill(w-60,8,w-10,64,'menu')
    pill(w-158,72,w-10,128,'Vue : Dessus')
    if 'draft' in name:
        cw, ch = min(560,w-24), min(int(h*0.88), 540)
        x0, y0 = (w-cw)//2, (h-ch)//2
        d.rectangle([0,0,w,h], fill=(4,10,7,170))
        d.rounded_rectangle([x0,y0,x0+cw,y0+ch], radius=26, fill=(24,42,30,250), outline=(232,196,118,255), width=2)
        d.text((w/2,y0+36), "La forêt t'offre un don", fill=(246,220,154,255), font=font(20), anchor='mm')
        for i in range(3):
            cy = y0+78+i*100
            d.rounded_rectangle([x0+18,cy,x0+cw-18,cy+88], radius=20, fill=(36,56,42,255), outline=(232,196,118,200), width=2)
            d.text((x0+40,cy+44), f'Don {i+1} (carte 88px, choix tactile)', fill=(242,232,210,255), font=font(15), anchor='lm')
    elif 'assaut' in name or 'boss' in name:
        # Pastille d'assaut compacte haut-gauche (204x119), bas-gauche libre
        pw = min(204, int(w*0.54))
        d.rounded_rectangle([10,72,10+pw,191], radius=22, fill=(20,34,26,232), outline=(232,196,118,255), width=2)
        d.text((20,96), 'Assaut 1 · 8 restants', fill=(242,232,210,255), font=font(14), anchor='lm')
        pill(20,116,10+pw-10,172,'Assaut 2 en avance +16 or')
        # Construire rond à droite, au-dessus du cluster (bottom 330)
        bx, by = w-12-34, h-330-34
        d.ellipse([bx-34,by-34,bx+34,by+34], fill=(30,44,34,230), outline=(246,220,154,255), width=2)
        d.text((bx,by), 'Construire', fill=(246,220,154,255), font=font(10), anchor='mm')
        # Cluster combat (bottom 118, 172x196)
        for (cx,cy,r,label) in [(w-56,h-118-44,44,'Combo'),(w-12-96-34,h-118-40,34,'Dash'),
                                (w-12-18-34,h-118-130,34,'Onde'),(w-12-96-34,h-118-118,34,'Ultime')]:
            d.ellipse([cx-r,cy-r,cx+r,cy+r], fill=(30,44,34,225), outline=(246,220,154,255), width=2)
            d.text((cx,cy), label, fill=(246,220,154,255), font=font(11), anchor='mm')
        # Zone joystick libre bas-gauche
        d.ellipse([28,h-230,152,h-106], outline=(246,220,154,160), width=2)
        d.text((90,h-88), 'joystick libre', fill=(246,220,154,220), font=font(12), anchor='mm')
        if 'toast' in name:
            tw = int(w*0.64)
            pill(10, h-330-46, 10+int(w*0.58), h-330, 'Construction rapide : case libre')
    else:
        # Construction : pouvoirs colonne droite (top 142), barre basse
        for i in range(4):
            cy = 142+28+i*62
            d.ellipse([w-66,cy-28,w-10,cy+28], fill=(30,44,34,225), outline=(246,220,154,255), width=2)
        d.rounded_rectangle([10,h-96,w-10,h-10], radius=22, fill=(20,34,26,235), outline=(232,196,118,255), width=2)
        d.text((24,h-53), 'Construction · assaut 1/10', fill=(242,232,210,255), font=font(14), anchor='lm')
        pill(w-158,h-86,w-20,h-20,"Lancer l'assaut")
    out = os.path.join(ROOT,'captures',name+'.png')
    img.convert('RGB').save(out)
    print(out, img.size)

for n in sys.argv[1:]:
    rasterize(n)
