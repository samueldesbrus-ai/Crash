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
    # Overlay DOM schématique (vraies tailles CSS)
    d = ImageDraw.Draw(img)
    d.rectangle([0,0,w,30], fill=(20,28,22,200))
    d.text((10,15), 'stage canvas (HUD DOM au-dessus, non rastérisé)', fill=(246,220,154,255), font=font(12), anchor='lm')
    if 'assaut' in name or 'boss' in name:
        # joystick gauche + cluster combat droite
        d.ellipse([28,h-190,152,h-66], outline=(246,220,154,200), width=2)
        d.ellipse([62,h-156,118,h-100], fill=(246,220,154,120))
        for (cx,cy,r,label) in [(w-62,h-72,44,'ATTAQUE'),(w-140,h-62,34,'DASH'),
                                (w-62,h-158,34,'ONDE'),(w-140,h-146,34,'ULT')]:
            d.ellipse([cx-r,cy-r,cx+r,cy+r], fill=(30,44,34,215), outline=(246,220,154,255), width=2)
            d.text((cx,cy), label, fill=(246,220,154,255), font=font(11), anchor='mm')
        d.rectangle([8,h-64,150,h-8], fill=(20,28,22,215))
        d.text((79,h-36), 'barre compacte', fill=(220,230,210,255), font=font(12), anchor='mm')
    else:
        d.rectangle([0,h-150,w,h], fill=(20,28,22,230))
        d.text((w//2,h-110), 'Construction : tours · pouvoirs · Lancer l\'assaut',
               fill=(246,220,154,255), font=font(14), anchor='mm')
    out = os.path.join(ROOT,'captures',name+'.png')
    img.convert('RGB').save(out)
    print(out, img.size)

for n in sys.argv[1:]:
    rasterize(n)
