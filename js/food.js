/* Food — journal alimentaire, base d'aliments, macros. Logique pure (aucun DOM). Expose window.Food.
   Base : CIQUAL 2025 (ANSES, Licence Ouverte Etalab 2.0), 3 175 aliments génériques, valeurs pour 100 g,
   chargée à la demande (data/ciqual.json, ~300 Ko, mise en cache par le service worker).
   Journal : State.food.days['AAAA-MM-JJ'] = [ { id, meal, fid, name, g, kcal, p, c, f, fib, t } ].
   Les totaux du jour alimentent State.energy.days[k].kcalIn / protein (src 'journal') : la boucle adaptative
   et la cible existantes (js/nutrition.js) fonctionnent sans changement. */
(function () {
  const S = () => Store.State;
  const F = () => (S().food = S().food || { days: {}, custom: [], favs: [], recents: [] });

  const MEALS = [['b', 'Petit-déjeuner'], ['l', 'Déjeuner'], ['d', 'Dîner'], ['s', 'Collations']];
  // Repas par défaut selon l'heure (on peut toujours changer).
  const mealNow = () => { const h = new Date().getHours(); return h < 11 ? 'b' : h < 15 ? 'l' : h < 18 ? 's' : 'd'; };

  // ---------------- base CIQUAL ----------------
  let DB = null, loading = null;
  const norm = (s) => String(s || '').toLowerCase().replace(/œ/g, 'oe').replace(/æ/g, 'ae').normalize('NFD').replace(/[̀-ͯ]/g, '');
  function load() {
    if (DB) return Promise.resolve(DB);
    if (!loading) loading = fetch('data/ciqual.json').then(r => r.json()).then(j => {
      DB = { groups: j.g, src: j.src, list: j.f.map(a => ({ id: 'c' + a[0], name: a[1], grp: j.g[a[2]], n: norm(a[1]),
        per: { kcal: a[3], p: a[4], c: a[5], f: a[6], sug: a[7], fib: a[8], sat: a[9], salt: a[10] }, src: 'ciqual' })) };
      DB.byId = {}; DB.list.forEach(x => DB.byId[x.id] = x);
      return DB;
    }).catch(e => { loading = null; throw e; });
    return loading;
  }
  const ready = () => !!DB;

  // Synonymes courts → termes CIQUAL (les noms CIQUAL sont descriptifs : « Poulet, filet, sans peau, cuit »).
  const SYN = { steak: 'boeuf steak', 'steak hache': 'boeuf steak hache', blanc: 'poulet filet',
    yaourt: 'yaourt', yogourt: 'yaourt', patate: 'pomme de terre', pdt: 'pomme de terre', avoine: 'flocons avoine',
    pain: 'pain', oeufs: 'oeuf', fromage: 'fromage', coca: 'cola', soda: 'boisson gazeuse' };
  // Aliments courants en musculation absents de CIQUAL : valeurs TYPE d'étiquette, à remplacer par la sienne.
  const EXTRA = [
    { id: 'x1', name: 'Protéine en poudre (whey), valeur type d’étiquette', grp: 'compléments', per: { kcal: 380, p: 78, c: 6, f: 6, sug: 4, fib: 0, sat: 3, salt: 0.5 }, src: 'type' },
    { id: 'x2', name: 'Skyr nature 0 %, valeur type d’étiquette', grp: 'produits laitiers', per: { kcal: 63, p: 11, c: 4, f: 0.2, sug: 4, fib: 0, sat: 0.1, salt: 0.1 }, src: 'type' },
    { id: 'x3', name: 'Barre protéinée, valeur type d’étiquette', grp: 'compléments', per: { kcal: 360, p: 33, c: 30, f: 12, sug: 3, fib: 10, sat: 6, salt: 0.6 }, src: 'type' },
  ];
  // Aliments de base (codes CIQUAL) : remontés en tête quand ils correspondent à la recherche.
  const STAPLE = new Set([9104, 9811, 36018, 36306, 6251, 13005, 13039, 13034, 13021, 13014, 15000, 15202, 4003, 4102, 20587, 20507,
    9341, 9683, 7200, 28900, 26229, 26041, 26023, 20304, 20320, 22010, 22505, 19644, 13004, 19041, 17270, 32140, 12115, 12110, 31005,
    31008, 18004, 19590, 16400, 7001, 7100, 7110, 19593, 19594, 19860].map(c => 'c' + c));
  const BAD = /pr[ée]emball|fait maison|restauration|sandwich|surgel|appertis|en poudre|semi-conserve|enrichi/;

  function byId(id) {
    if (!id) return null;
    if (id[0] === 'c') return DB ? DB.byId[id] : null;
    if (id[0] === 'x') return EXTRA.find(x => x.id === id) || null;
    return F().custom.find(x => x.id === id) || null;
  }

  // Recherche : tous les mots doivent apparaître ; bonus si le nom COMMENCE par le premier mot, si le mot est
  // en début de mot, si l'aliment est brut (pas un plat préparé), s'il est récent ou favori ; malus de longueur.
  function search(q, limit) {
    limit = limit || 40;
    let nq = norm(q).trim(); if (!nq) return [];
    if (SYN[nq]) nq = SYN[nq];
    const toks = nq.split(/[\s,']+/).filter(t => t.length > 0).map(t => t.replace(/s$/, ''));
    const pool = (DB ? DB.list : []).concat(EXTRA.map(x => Object.assign({ n: norm(x.name) }, x)), F().custom.map(x => Object.assign({ n: norm(x.name) }, x)));
    const fav = new Set(F().favs), rec = F().recents;
    const out = [];
    for (const x of pool) {
      let sc = 0, ok = true;
      for (let i = 0; i < toks.length; i++) {
        const t = toks[i], at = x.n.indexOf(t);
        if (at < 0) { ok = false; break; }
        if (at === 0 && i === 0) sc += 120;
        else if (/[\s,('-]/.test(x.n[at - 1] || ' ')) sc += 25;
      }
      if (!ok) continue;
      if (BAD.test(x.n) && !BAD.test(nq)) sc -= 40;
      if (/\bcrue?s?\b/.test(x.n) && !/cru/.test(nq)) sc -= 8; // on mange plus souvent cuit
      if (STAPLE.has(x.id)) sc += 45;
      if (fav.has(x.id)) sc += 60;
      const ri = rec.indexOf(x.id); if (ri >= 0) sc += 50 - ri;
      if (x.src === 'user' || x.src === 'off') sc += 30;
      sc -= x.name.length / 4;
      out.push([sc, x]);
    }
    return out.sort((a, b) => b[0] - a[0]).slice(0, limit).map(a => a[1]);
  }

  // Portions usuelles (grammes). Ordres de grandeur, déclarés comme tels dans l'UI.
  const PORTIONS = [
    [/^oeuf (cru|dur|poche|a la coque|au plat|brouille)/, [['1 œuf', 55], ['2 œufs', 110], ['3 œufs', 165]]],
    [/^banane, chair/, [['1 banane', 120]]],
    [/^pomme, (pulpe|chair)/, [['1 pomme', 150]]],
    [/^(orange|kiwi|poire)/, [['1 fruit', 130]]],
    [/^pain de mie/, [['1 tranche', 25], ['2 tranches', 50]]],
    [/^(pain|baguette)/, [['1 tranche', 30], ['¼ baguette', 60]]],
    [/^yaourt|^skyr/, [['1 pot', 125]]],
    [/^fromage blanc|^petit-suisse/, [['1 bol', 150], ['100 g', 100]]],
    [/^lait\b/, [['1 verre', 200], ['1 bol', 300]]],
    [/^huile/, [['1 c. à café', 5], ['1 c. à soupe', 10]]],
    [/^beurre/, [['1 noisette', 5], ['1 portion', 10]]],
    [/^(riz|pates|semoule|quinoa|boulgour|lentille|pois chiche|haricot)[^,]*, .*cuit/, [['1 assiette', 200], ['½ assiette', 120]]],
    [/^(riz|pates|semoule|quinoa|boulgour)[^,]*, .*cru/, [['1 portion crue', 80]]],
    [/^flocons d.avoine/, [['1 bol', 40], ['1 c. à soupe', 10]]],
    [/^(amande|noix|noisette|cajou|pistache|cacahuete)/, [['1 poignée', 30]]],
    [/^(poulet|dinde|boeuf|porc|veau|saumon|thon|cabillaud|colin)/, [['1 portion', 120], ['1 filet', 150]]],
    [/^proteine en poudre/, [['1 dose', 30]]],
    [/^barre proteinee/, [['1 barre', 55]]],
    [/^fromage|^(emmental|comte|camembert|mozzarella|chevre)/, [['1 portion', 30]]],
    [/^(pomme de terre|patate douce)/, [['1 moyenne', 150]]],
    [/^avocat/, [['½ avocat', 80]]],
  ];
  function portions(food) {
    if (!food) return [];
    if (food.portionG > 0) return [[food.portionLabel || '1 portion', food.portionG]];
    const n = norm(food.name);
    for (const [re, ps] of PORTIONS) if (re.test(n)) return ps;
    return [];
  }

  const r1 = (x) => Math.round(x * 10) / 10;
  function scale(food, g) {
    const k = (g || 0) / 100, p = food.per;
    return { partial: ['p', 'f', 'c', 'fib'].some(field => p[field] == null),
      kcal: Math.round((p.kcal || 0) * k), p: r1((p.p || 0) * k), c: r1((p.c || 0) * k), f: r1((p.f || 0) * k), fib: r1((p.fib || 0) * k), sug: r1((p.sug || 0) * k) };
  }

  // ---------------- journal ----------------
  const list = (k) => F().days[k] || [];
  function totals(k, meal) {
    const t = { kcal: 0, p: 0, c: 0, f: 0, fib: 0, n: 0 };
    for (const e of list(k)) { if (meal && e.meal !== meal) continue; if (e.partial) t.partial = true; t.kcal += e.kcal || 0; t.p += e.p || 0; t.c += e.c || 0; t.f += e.f || 0; t.fib += e.fib || 0; t.n++; }
    t.p = r1(t.p); t.c = r1(t.c); t.f = r1(t.f); t.fib = r1(t.fib); return t;
  }
  // Recopie les totaux dans le journal énergie (une seule vérité pour la cible adaptative).
  function syncDay(k) {
    const ed = (S().energy = S().energy || { days: {} }).days;
    const d = Object.assign({}, ed[k] || {});
    if (list(k).length) {
      const t = totals(k);
      d.kcalIn = Math.round(t.kcal); d.protein = Math.round(t.p);
      d.src = d.intakeSource = d.proteinSource = 'journal';
    } else {
      if ((d.proteinSource || d.src) === 'journal') { delete d.protein; delete d.proteinSource; }
      if ((d.intakeSource || d.src) === 'journal') { delete d.kcalIn; delete d.intakeSource; delete d.src; }
    }
    ed[k] = d;
  }
  async function save(k) {
    if (k) syncDay(k);
    await Store.saveMeta({ food: S().food, energy: S().energy });
  }
  function touchRecent(fid) {
    if (!fid) return; const r = F().recents.filter(x => x !== fid); r.unshift(fid); F().recents = r.slice(0, 30);
  }
  let seq = 0;
  async function add(k, o) {
    const e = Object.assign({ id: Date.now() * 100 + (seq++ % 100), t: new Date().toISOString() }, o);
    (F().days[k] = F().days[k] || []).push(e); touchRecent(e.fid); await save(k); return e;
  }
  async function update(k, id, patch) {
    const e = list(k).find(x => x.id === id); if (!e) return null; Object.assign(e, patch); await save(k); return e;
  }
  async function remove(k, id) {
    const i = list(k).findIndex(x => x.id === id); if (i < 0) return null;
    const [e] = F().days[k].splice(i, 1); if (!F().days[k].length) delete F().days[k]; await save(k); return e;
  }
  async function restore(k, e) { (F().days[k] = F().days[k] || []).push(e); await save(k); }
  // Recopie un repas d'un jour vers un autre (« comme hier »).
  async function copyMeal(from, to, meal) {
    const src = list(from).filter(e => e.meal === meal); if (!src.length) return 0;
    const t = new Date().toISOString();
    for (const e of src) (F().days[to] = F().days[to] || []).push(Object.assign({}, e, { id: Date.now() * 100 + (seq++ % 100), t }));
    await save(to); return src.length;
  }
  function entryFrom(food, g, meal) {
    return Object.assign({ meal, fid: food.id, name: food.name, g: Math.round(g) }, scale(food, g));
  }
  async function toggleFav(fid) {
    const f = F().favs, i = f.indexOf(fid); if (i >= 0) f.splice(i, 1); else f.unshift(fid); await Store.saveFood(); return i < 0;
  }
  async function saveCustom(food) {
    const c = F().custom; const i = c.findIndex(x => x.id === food.id);
    if (i >= 0) c[i] = food; else c.unshift(food); await Store.saveFood(); return food;
  }
  // Jours « exploitables » : au moins 2 prises alimentaires notées (meilleur indicateur d'adhérence publié).
  function loggedDays(n) {
    let c = 0; for (let i = 0; i < n; i++) { const k = Energy.key(Date.now() - i * 864e5); if (new Set(list(k).map(e => e.meal)).size >= 2) c++; } return c;
  }

  // ---------------- recettes (repas enregistrés) ----------------
  // Somme des ingrédients d'un repas ; valeurs pour 100 g rapportées au poids final (cuit si indiqué : l'eau perdue
  // ou absorbée à la cuisson change la densité, pas les calories totales).
  async function saveRecipe(k, meal, name, finalG) {
    const items = list(k).filter(e => e.meal === meal); if (!items.length) return null;
    const t = totals(k, meal); const rawG = items.reduce((a, e) => a + (e.g || 0), 0);
    const W = finalG > 0 ? finalG : rawG; if (!(W > 0)) return null;
    const r = 100 / W;
    const food = { id: 'u' + Date.now(), name, grp: 'mes recettes', src: 'user', recipe: true,
      per: { kcal: Math.round(t.kcal * r), p: r1(t.p * r), c: r1(t.c * r), f: r1(t.f * r), fib: r1(t.fib * r), sug: null },
      portionG: Math.round(W), portionLabel: '1 recette entière', items: items.map(e => ({ name: e.name, g: e.g, kcal: e.kcal })) };
    await saveCustom(food); return food;
  }

  // ---------------- saisie express (langage naturel, locale) ----------------
  // « 200 g riz, 2 œufs, 1 yaourt et 30 g amandes » → lignes { qty, food, g }. Aucune IA : nombre + unité + recherche.
  // Sans unité : petit nombre = portions usuelles de l'aliment (2 œufs = 2 × 55 g), grand nombre = grammes.
  const UNIT = { g: 1, gr: 1, gramme: 1, grammes: 1, kg: 1000, ml: 1, cl: 10, l: 1000 };
  function parseExpress(q) {
    if (!/\d/.test(q || '')) return [];
    return String(q).split(/,(?!\d)|[;+\n]|\s+et\s+/i).map(x => x.trim()).filter(Boolean).map(raw => {
      const m = raw.match(/^(\d+(?:[.,]\d+)?)\s*(kg|grammes?|gr|g|ml|cl|l)?\.?\s+(?:de\s+|d['’]\s*)?(.+)$/i);
      if (!m) return { raw, food: null };
      const n = parseFloat(m[1].replace(',', '.')); const unit = m[2] ? m[2].toLowerCase() : null; const what = m[3];
      const food = search(what, 1)[0] || null; if (!food) return { raw, food: null };
      let g;
      if (unit) g = n * (UNIT[unit] || 1);
      else { const por = portions(food); g = n <= 12 && por.length ? n * por[0][1] : n <= 12 ? n * 100 : n; }
      return { raw, food, g: Math.round(g), unitless: !unit };
    });
  }

  // ---------------- modes de suivi & motivation ----------------
  // complet · proteines (kcal masquées, calculées en arrière-plan) · pause (rien à remplir, historique gardé).
  const prefs = () => (S().settings.nutrition = S().settings.nutrition || {});
  const mode = () => prefs().mode || 'complet';

  // ---------------- macros ----------------
  // Protéines : reprises de la cible énergie (1,6–2,2 g/kg ; 1,8–2,2 en sèche ; ISSN / Morton 2018). Si la masse
  // grasse est connue et en sèche : 2,3–3,1 g/kg de masse maigre (Helms 2014, revue narrative, athlètes secs).
  // Lipides : % de l'énergie (sèche 25 %, autres 30 %), plancher 0,6 g/kg ; sous ~20 % de l'énergie, une méta-analyse
  // (Whittaker 2021, 6 essais) observe une testostérone un peu plus basse chez l'homme. Glucides : le reste.
  // Fibres : 30 g/j (repère ANSES adulte).
  function plan() {
    const t = Energy.target(); if (t.missing && t.missing.length) return { missing: t.missing };
    const kg = t.bmr.kg; const p = S().settings.profile || {}; const o = S().settings.nutrition || {};
    let prot = t.protein.target, protHow = `${String(Math.round(prot / kg * 10) / 10).replace('.', ',')} g/kg`;
    if (o.protGkg > 0) { prot = Math.round(o.protGkg * kg); protHow = `${String(o.protGkg).replace('.', ',')} g/kg (réglé)`; }
    else if (t.goal === 'seche' && p.bodyFatPct > 0 && p.bodyFatPct < 60) {
      const lbm = kg * (1 - p.bodyFatPct / 100); prot = Math.round(lbm * 2.7);
      protHow = `2,7 g/kg de masse maigre (${Math.round(lbm)} kg)`;
    }
    const fatPct = o.fatPct > 0 ? o.fatPct : (t.goal === 'seche' ? 25 : 30);
    let fat = Math.round(Math.max(t.kcal * fatPct / 100 / 9, kg * 0.6));
    let carbs = Math.round((t.kcal - prot * 4 - fat * 9) / 4);
    const warn = [];
    if (carbs < 100) warn.push('Glucides sous 100 g : l’entraînement intense peut en pâtir. Envisage un déficit plus doux.');
    if (fat * 9 / t.kcal < 0.2) warn.push('Lipides sous 20 % de l’énergie.');
    if (carbs < 0) carbs = 0;
    return { kcal: t.kcal, low: t.low, high: t.high, p: prot, c: carbs, f: fat, fib: 30, protHow, fatPct, perMeal: Math.round(kg * 0.4), warn, t };
  }

  // ---------------- Open Food Facts (réseau, à la demande uniquement) ----------------
  // Seul le code-barres est envoyé. Base collaborative (ODbL) : valeurs parfois manquantes ou fausses → on
  // les montre avant d'enregistrer et on peut les corriger. Le produit trouvé devient un aliment personnel (cache).
  const validEan = (c) => /^\d{8}$|^\d{12,14}$/.test(String(c || '').trim());
  async function offLookup(code) {
    code = String(code || '').replace(/\D/g, '');
    if (!validEan(code)) return { error: 'format' };
    const have = F().custom.find(x => x.ean === code); if (have) return { food: have, cached: true };
    let j;
    try {
      const r = await fetch(`https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=product_name,product_name_fr,brands,nutriments,serving_quantity`);
      j = await r.json();
    } catch (e) { return { error: 'network' }; }
    if (!j || j.status === 0 || !j.product) return { error: 'notfound' };
    const pr = j.product, n = pr.nutriments || {};
    const v = (k) => { const x = n[k + '_100g']; return x == null || x === '' || isNaN(+x) ? null : Math.round(+x * 100) / 100; };
    let kcal = v('energy-kcal'); if (kcal == null && v('energy') != null) kcal = Math.round(v('energy') / 4.184);
    const name = (pr.product_name_fr || pr.product_name || 'Produit ' + code).trim() + (pr.brands ? ' · ' + String(pr.brands).split(',')[0].trim() : '');
    const food = { id: 'o' + code, ean: code, name, grp: 'Open Food Facts', src: 'off',
      per: { kcal: kcal, p: v('proteins'), c: v('carbohydrates'), f: v('fat'), sug: v('sugars'), fib: v('fiber'), sat: v('saturated-fat'), salt: v('salt') },
      portionG: +pr.serving_quantity > 0 ? Math.round(+pr.serving_quantity) : 0, portionLabel: '1 portion (étiquette)' };
    const missing = ['kcal', 'p', 'c', 'f'].filter(k => food.per[k] == null);
    return { food, missing };
  }

  window.Food = { saveRecipe, parseExpress, prefs, mode, validEan, offLookup, MEALS, mealNow, load, ready, norm, search, byId, portions, scale, list, totals, syncDay, add, update, remove, restore,
    copyMeal, entryFrom, toggleFav, saveCustom, loggedDays, plan, src: () => DB && DB.src, EXTRA };
})();
