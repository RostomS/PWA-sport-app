"""Convertit la table CIQUAL 2025 (ANSES, Licence Ouverte Etalab 2.0) en data/ciqual.json compact.
Source : https://doi.org/10.57745/RDMHWY — fichier « Table Ciqual 2025_FR_2025_11_03.xlsx ».
Usage : python3 -I tools/import_ciqual.py chemin/ciqual.xlsx data/ciqual.json
Format de sortie : {"v": "2025-11-03", "g": [noms de groupes], "f": [[code, nom, g, kcal, prot, gluc, lip, sucres, fibres, ags, sel], ...]}
Valeurs pour 100 g. Conventions CIQUAL : « - » = non mesuré (null), « traces » = 0, « < x » = x/2
(convention usuelle d'estimation d'une valeur sous la limite de quantification — déclarée)."""
import json, re, sys
import openpyxl

src, dst = sys.argv[1], sys.argv[2]
ws = openpyxl.load_workbook(src, read_only=True)
ws = ws[ws.sheetnames[0]]
rows = ws.iter_rows(values_only=True)
next(rows)
COLS = {'kcal': 10, 'p': 14, 'c': 16, 'f': 17, 'sug': 18, 'fib': 26, 'sat': 31, 'salt': 49}

def val(x):
    if x is None: return None
    s = str(x).strip().replace(',', '.')
    if s in ('-', ''): return None
    if s.lower().startswith('traces'): return 0
    m = re.match(r'^<\s*([\d.]+)', s)
    if m: return round(float(m.group(1)) / 2, 2)
    try: return round(float(s), 2)
    except ValueError: return None

groups, gidx, out = [], {}, []
for r in rows:
    if not r or not r[6] or not r[7]: continue
    code, name = str(r[6]), re.sub(r'\s+', ' ', str(r[7])).strip()
    if code == '24999' or 'aliment moyen' in name.lower(): continue  # moyennes génériques, inutiles à la saisie
    g = (r[4] or r[3] or 'divers').replace('\n', ' ').strip()
    g = re.sub(r'\s+', ' ', g)
    if g not in gidx: gidx[g] = len(groups); groups.append(g)
    v = {k: val(r[i]) for k, i in COLS.items()}
    if v['kcal'] is None: continue
    out.append([int(code), name, gidx[g], round(v['kcal']), v['p'], v['c'], v['f'], v['sug'], v['fib'], v['sat'], v['salt']])

json.dump({'v': '2025-11-03', 'src': 'CIQUAL 2025 — ANSES — Licence Ouverte Etalab 2.0', 'g': groups, 'f': out},
          open(dst, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print(len(out), 'aliments,', len(groups), 'groupes')
