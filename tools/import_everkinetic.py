#!/usr/bin/env python3
"""import_everkinetic.py — importe les illustrations Everkinetic (CC BY-SA 4.0) dans l'app.

Usage (hors runtime, à la main) :
    git clone --depth 1 https://github.com/everkinetic/data.git /chemin/everkinetic
    python3 tools/import_everkinetic.py /chemin/everkinetic

Ce que fait le script, et pourquoi :
- Chaque exercice Everkinetic a 2 poses SVG (relaxation / tension), dessinées en deux calques :
  un calque blanc (fond + remplissage du corps) et un calque #333 (le trait).
  On ne garde QUE le trait : la figure devient un dessin au trait transparent, utilisé comme
  masque CSS et coloré par les tokens du thème (clair / sombre). Le remplissage blanc disparaît,
  la carte en dessous sert de fond.
- Coordonnées gardées telles quelles (tracés relatifs : arrondir déforme les traits).
- Sortie : illu/ek/<id>-a.svg (relaxation), illu/ek/<id>-b.svg (tension), js/illu-index.js
  (titres, muscles, dimensions, + correspondance avec le catalogue de l'app, revue à la main).
Les SVG produits sont une adaptation et restent sous CC BY-SA 4.0 (voir illu/LICENSE).
"""
import json, os, re, sys

# Correspondance catalogue app → Everkinetic, revue à la main.
# 'high' = même mouvement, même matériel ; 'med' = même mouvement, variante de prise/matériel.
# Absent = pas d'équivalent honnête : l'app garde son schéma maison (mieux qu'une image fausse).
MAP = {
    'inclineDbPress': ('0061', 'high'), 'flatDbPress': ('0055', 'high'), 'cableFly': ('0057', 'med'),
    'lateralRaiseDb': ('0018', 'high'), 'triPushdownRope': ('0206', 'high'), 'triOverheadDb': ('0198', 'med'),
    'cableRowClose': ('0025', 'high'), 'dbCurlSupine': ('0224', 'high'), 'hammerCurl': ('0227', 'high'),
    'gobletSquat': ('0130', 'med'), 'legPress': ('0127', 'high'), 'walkingLunge': ('0121', 'high'),
    'legExtension': ('0142', 'high'), 'standingCalf': ('0282', 'high'), 'dbShoulderPress': ('0038', 'med'),
    'machineBenchPress': ('0066', 'high'), 'rearDeltFly': ('0023', 'med'), 'dipsOrPushdown': ('0172', 'high'),
    'triUnilateralCable': ('0166', 'med'), 'barbellRow': ('0026', 'med'), 'latPulldownNeutral': ('0096', 'high'),
    'seatedCableRow': ('0025', 'high'), 'cableCurl': ('0212', 'high'), 'inclineDbCurl': ('0214', 'high'),
    'rdl': ('0118', 'high'), 'lyingLegCurl': ('0117', 'high'), 'seatedCalf': ('0279', 'high'),
    'chestPressMachine': ('0066', 'high'), 'inclineMachinePress': ('0081', 'med'), 'cableCrossover': ('0048', 'high'),
    'machineShoulderPress': ('0004', 'med'), 'tbarRow': ('0029', 'high'), 'hackSquat': ('0123', 'high'),
    'seatedLegCurl': ('0119', 'high'), 'pullUp': ('0087', 'high'), 'machinePreacherCurl': ('0236', 'high'),
    'backExtension': ('0103', 'high'), 'cableCrunch': ('0288', 'med'), 'straightBarCurl': ('0211', 'high'),
    'ezBarTriceps': ('0183', 'med'),
}
MUSCLE_FR = {
    'pectoralis major': 'Pectoraux', 'deltoid': 'Épaules', 'trapezius': 'Trapèzes', 'latissimus dorsi': 'Dos',
    'erector spinae': 'Lombaires', 'glutaeus maximus': 'Fessiers', 'ischiocrural muscles': 'Ischios',
    'quadriceps': 'Quadriceps', 'triceps brachii': 'Triceps', 'biceps brachii': 'Biceps',
    'gastrocnemius': 'Mollets', 'soleus': 'Mollets', 'abdominals': 'Abdos', 'obliques': 'Abdos',
}

def dark(fill):
    h = fill.lstrip('#')
    if len(h) == 3: h = ''.join(c * 2 for c in h)
    r, g, b = (int(h[i:i + 2], 16) for i in (0, 2, 4))
    return (0.299 * r + 0.587 * g + 0.114 * b) < 128

def strip(svg):
    vb = re.search(r'viewBox="([^"]+)"', svg).group(1)
    paths = []
    for m in re.finditer(r'<g fill="([^"]+)"[^>]*>(.*?)</g>', svg, re.S):
        if dark(m.group(1)): paths += re.findall(r'<path[^>]*\sd="([^"]+)"', m.group(2))
    if not paths: raise ValueError('aucun trait sombre')
    d = ' '.join(paths)
    # Pas d'arrondi des coordonnées : les tracés sont en commandes RELATIVES, l'erreur
    # d'arrondi se cumule le long de chaque contour et déforme les traits fins (vérifié).
    d = re.sub(r'\s+', ' ', d).replace(' -', '-')
    return vb, f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{vb}"><path d="{d}"/></svg>'

def main(src):
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    out = os.path.join(root, 'illu', 'ek'); os.makedirs(out, exist_ok=True)
    data = json.load(open(os.path.join(src, 'dist', 'exercises.json'), encoding='utf8'))
    index, total = {}, 0
    for x in data:
        frames = {f.rsplit('-', 1)[-1].split('.')[0]: f for f in x.get('svg', [])}
        if 'tension' not in frames: continue
        order = [('a', frames.get('relaxation')), ('b', frames['tension'])]
        vb = None
        for tag, f in order:
            if not f: continue
            vb, svg = strip(open(os.path.join(src, 'dist', f), encoding='utf8').read())
            p = os.path.join(out, f"{x['id']}-{tag}.svg")
            open(p, 'w', encoding='utf8').write(svg); total += len(svg)
        w, h = vb.split()[2:]
        musc = MUSCLE_FR.get((x.get('primary') or [''])[0], 'Autre')
        index[x['id']] = [x['title'].strip(), musc, int(float(w)), int(float(h)), 1 if 'relaxation' in frames else 0]
    missing = [k for k, (ek, _) in MAP.items() if ek not in index]
    if missing: sys.exit('correspondances sans image : ' + ', '.join(missing))
    js = ('/* illu-index.js — GÉNÉRÉ par tools/import_everkinetic.py, ne pas éditer à la main.\n'
          '   Illustrations : Everkinetic (Greg Priday et contributeurs), CC BY-SA 4.0, adaptées (trait seul).\n'
          '   EK[id] = [titre (anglais), muscle, largeur, hauteur, 2 poses ?] ; MAP[exId app] = [id EK, confiance]. */\n'
          'window.ILLU_LIB = ' + json.dumps({'EK': index, 'MAP': {k: list(v) for k, v in MAP.items()}}, ensure_ascii=False, separators=(',', ':')) + ';\n')
    open(os.path.join(root, 'js', 'illu-index.js'), 'w', encoding='utf8').write(js)
    print(f'{len(index)} exercices, {total // 1024} Ko de SVG, {len(MAP)} correspondances')

if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else '.')
