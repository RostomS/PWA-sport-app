/* Direction épurée : une seule ligne, dessinée sur un canvas, que tous les écrans se partagent.
   Anneau (accueil, séance, repas), minuteur (repos), courbe (progrès) : même objet, autres cibles. */
{
  const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t, TAU = Math.PI * 2;
  const nf = (n) => Math.round(n).toLocaleString('fr-FR').replace(/\s/g, ' '), mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  const stage = $('#stage'), cv = $('#cv'), x = cv.getContext('2d'), ui = $('#ui'), tabs = $('#tabs'), num = $('#num'), sheet = $('#sheet'), veil = $('#veil'), root = document.documentElement;

  const EX = [['Développé incliné haltères', 'Développé incliné', 4, 32, 10, '30 kg × 10', 'kg par haltère'], ['Développé couché haltères', 'Développé couché', 3, 30, 8, '30 kg × 8', 'kg par haltère'], ['Écarté à la poulie', 'Écarté à la poulie', 3, 15, 12, '15 kg × 12', 'kg par côté'], ['Élévations latérales', 'Élévations latérales', 3, 10, 12, '10 kg × 12', 'kg par haltère'], ['Extension triceps haltère', 'Extension triceps', 3, 20, 10, '20 kg × 10', 'kg'], ['Extension à la corde', 'Extension à la corde', 2, 25, 12, '25 kg × 12', 'kg']]
    .map(([n, s, sets, kg, reps, last, unit]) => ({ n, s, sets, kg, reps, last, unit, best: kg }));
  const FOODS = [['Poulet', '150 g', 44, 0, 5], ['Riz cuit', '250 g', 7, 70, 1], ['Skyr', '200 g', 20, 8, 0]], GOAL = { k: 2600, p: 150, c: 305, f: 87 };
  const HIST = [33, 35, 34, 37, 38, 38, 41, 43], DATES = ['3 novembre', '10 novembre', '17 novembre', '24 novembre', '1er décembre', '8 décembre', '15 décembre', '22 décembre'];
  const MUS = [['Dos', 16], ['Épaules', 14], ['Pectoraux', 13], ['Quadriceps', 12], ['Biceps', 10]];
  const S = { scr: '', ex: 0, done: 0, kg: 32, reps: 10, edit: 'kg', p: 62, c: 98, f: 28, week: 1 };
  const kcal = () => S.p * 4 + S.c * 4 + S.f * 9;

  /* Ressorts et boucle : elle s'arrête dès que plus rien ne bouge. */
  class Sp { constructor(v, k = 120, c = 19) { this.x = this.to = v; this.v = 0; this.k = k; this.c = c; } step(dt) { if (RM) { this.x = this.to; return false; } for (let i = 0, h = dt / 3; i < 3; i++) { this.v += (-this.k * (this.x - this.to) - this.c * this.v) * h; this.x += this.v * h; } return Math.abs(this.v) + Math.abs(this.x - this.to) > .004; } }
  const G = { cx: new Sp(195), cy: new Sp(300), r: new Sp(100), u: new Sp(0, 55, 14), amp: new Sp(0, 70, 11), w: new Sp(9), orb: new Sp(0, 150, 15), solid: new Sp(0), nx: new Sp(195), ny: new Sp(300), ns: new Sp(1), dot: new Sp(0), dx: new Sp(1, 260, 26) };
  const seg = Array.from({ length: 6 }, () => ({ a: new Sp(1, 90, 17), b: new Sp(1, 90, 17), f: new Sp(0, 90, 15) }));
  let W, H, dpr, area = { w: 340, h: 200 }, waves = [], rays = null, fly = [], breath = 0, breathing = false, rest = null, busy = false, on = false, dirty = false, last = 0, C = {};
  const rgb = (h) => { const n = parseInt(h.slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255]; }, mix = (a, b, t) => `rgb(${a.map((v, i) => Math.round(lerp(v, b[i], t)))})`;
  const colors = () => { const s = getComputedStyle(root), g = (k) => rgb(s.getPropertyValue(k).trim().replace(/^#(.)(.)(.)$/, '#$1$1$2$2$3$3')); C = { ac: g('--ac'), bg: g('--bg'), line: g('--line') }; };
  // Courbe lissée passant par les points.
  const LO = Math.min(...HIST), SPAN = Math.max(...HIST) - LO, SL = HIST.slice(1).map((v, i) => v - HIST[i]), TG = HIST.map((_, i) => i === 0 ? SL[0] : i === HIST.length - 1 ? SL[i - 1] : SL[i - 1] * SL[i] <= 0 ? 0 : 2 * SL[i - 1] * SL[i] / (SL[i - 1] + SL[i]));
  const yAt = (t) => { const n = HIST.length - 1, p = clamp(t, 0, 1) * n, i = Math.min(n - 1, Math.floor(p)), f = p - i, f2 = f * f, f3 = f2 * f; return ((2 * f3 - 3 * f2 + 1) * HIST[i] + (f3 - 2 * f2 + f) * TG[i] + (3 * f2 - 2 * f3) * HIST[i + 1] + (f3 - f2) * TG[i + 1] - LO) / SPAN; };
  // Un point de la ligne, t de 0 à 1. La courbure tombe à zéro quand l'anneau se déroule.
  function P(t) { const u = clamp(G.u.x, 0, 1), L = lerp(TAU * G.r.x, area.w, u), k = TAU * (1 - u) / L, s = (.5 - t) * L, ay = G.cy.x + G.r.x * (1 - u); let px, py; if (k < 1e-5) { px = s; py = 0; } else { px = Math.sin(k * s) / k; py = -(1 - Math.cos(k * s)) / k; } return [G.cx.x + px, ay + py - G.amp.x * (yAt(1 - t) - .5) * area.h]; }
  function trace(a, b) { x.beginPath(); if (G.u.x < .001 && Math.abs(G.amp.x) < .001) { x.arc(G.cx.x, G.cy.x, Math.max(1, G.r.x), a * TAU - Math.PI / 2, b * TAU - Math.PI / 2); return; } const n = Math.max(2, Math.ceil((b - a) * 170)); for (let i = 0; i <= n; i++) { const p = P(lerp(a, b, i / n)); i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1]); } }
  function draw() {
    x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, W, H); x.lineCap = x.lineJoin = 'round'; const { cx, cy, r } = G, u = clamp(G.u.x, 0, 1), ac = `rgb(${C.ac})`;
    waves.forEach(w => { x.strokeStyle = `rgba(${C.ac},${.35 * (1 - w.p) ** 2})`; x.lineWidth = 2; x.beginPath(); x.arc(cx.x, cy.x, r.x + 8 + 70 * (1 - (1 - w.p) ** 3), 0, TAU); x.stroke(); });
    if (u < .98) { x.globalAlpha = 1 - u; x.fillStyle = mix(C.bg, C.ac, lerp(.10, 1, clamp(G.solid.x, 0, 1))); x.beginPath(); x.arc(cx.x, cy.x, Math.max(0, r.x * (G.orb.x + breath)), 0, TAU); x.fill(); x.globalAlpha = 1; }
    if (u > .5) { const g = x.createLinearGradient(0, cy.x - area.h / 2, 0, cy.x + area.h / 2 + 18); g.addColorStop(0, `rgba(${C.ac},${.16 * (u - .5) * 2})`); g.addColorStop(1, `rgba(${C.ac},0)`); trace(0, 1); x.lineTo(cx.x - area.w / 2, cy.x + area.h / 2 + 18); x.lineTo(cx.x + area.w / 2, cy.x + area.h / 2 + 18); x.fillStyle = g; x.fill(); }
    x.lineWidth = G.w.x; const many = seg.filter(s => s.b.x - s.a.x > .02).length > 1, gap = many ? (G.w.x + 7) / 2 / (TAU * r.x) : 0;
    seg.forEach(s => { const a = s.a.x + gap, b = s.b.x - gap; if (b - a < .004) return; if (u < .6) { x.strokeStyle = `rgb(${C.line})`; trace(a, b); x.stroke(); } const f = clamp(s.f.x, 0, 1.02); if (f > .004) { x.strokeStyle = ac; trace(a, lerp(a, b, f)); x.stroke(); } });
    if (rays) for (let i = 0; i < 40; i++) { const p = clamp((rays.t - i % 5 * .05) / .95, 0, 1); if (p <= 0 || p >= 1) continue; const e = 1 - (1 - p) ** 3, a = i / 40 * TAU, r0 = r.x + 14 + e * r.x * .22, l = r.x * .18 * Math.sin(p * Math.PI) * (i % 2 ? .6 : 1); x.strokeStyle = `rgba(${C.ac},${1 - p * p})`; x.lineWidth = 2.5; x.beginPath(); x.moveTo(cx.x + Math.cos(a) * r0, cy.x + Math.sin(a) * r0); x.lineTo(cx.x + Math.cos(a) * (r0 + l), cy.x + Math.sin(a) * (r0 + l)); x.stroke(); }
    fly.forEach(o => { for (let i = 0; i < 9; i++) { const q = clamp(o.p - i * .022, 0, 1), e = q * q * (3 - 2 * q), a = (1 - e) ** 2, b = 2 * e * (1 - e), c = e * e; x.fillStyle = `rgba(${C.ac},${(1 - i / 9) ** 1.6})`; x.beginPath(); x.arc(a * o.x + b * o.mx + c * o.tx, a * o.y + b * o.my + c * o.ty, 5.5 * (1 - i / 11), 0, TAU); x.fill(); } });
    if (G.dot.x > .02) { const p = P(1 - G.dx.x), k = G.dot.x; x.fillStyle = `rgb(${C.bg})`; x.beginPath(); x.arc(p[0], p[1], 11 * k, 0, TAU); x.fill(); x.fillStyle = ac; x.beginPath(); x.arc(p[0], p[1], 7 * k, 0, TAU); x.fill(); }
    num.style.transform = `translate(${G.nx.x}px,${G.ny.x}px) scale(${G.ns.x})`;
  }
  function frame(t) {
    const dt = clamp((t - last) / 1000, .001, .034); last = t; dirty = false; let m = false; for (const k in G) if (G[k].step(dt)) m = true; seg.forEach(s => { for (const k of ['a', 'b', 'f']) if (s[k].step(dt)) m = true; });
    waves = waves.filter(w => (w.p += dt / 1.1) < 1); if (rays && (rays.t += dt / 1.5) > 1.2) rays = null; fly = fly.filter(o => { o.p += dt / .62; if (o.p >= 1) { o.end(); return false; } return true; }); if (waves.length || rays || fly.length) m = true;
    const bt = breathing && !RM ? (1 - Math.cos((t - breathing) / 10000 * TAU)) / 2 * .16 : 0; breath += (bt - breath) * Math.min(1, dt * 5); if (breathing || breath > .002) m = true; else breath = 0;
    if (rest) { rest.left -= dt; const s = Math.max(0, Math.ceil(rest.left)); if (s !== rest.s) { rest.s = s; setNum(mmss(s)); } seg[0].f.to = seg[0].f.x = lerp(seg[0].f.x, clamp(rest.left / rest.tot, 0, 1), Math.min(1, dt * 9)); m = true; if (rest.left <= 0) endRest(); }
    draw(); if (dirty || m && !(RM && !rest)) requestAnimationFrame(frame); else on = false;
  }
  const wake = () => { dirty = true; if (!on) { on = true; last = performance.now(); requestAnimationFrame(frame); } };

  /* Chiffres roulants : chaque colonne tourne par le plus court chemin. */
  let DW = null; const wide = (c, tab) => { if (!DW) { x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.font = '600 100px Figtree'; DW = [...'0123456789'].map(d => x.measureText(d).width / 100); x.restore(); } return (tab ? Math.max(...DW) : DW[+c]) + .004 + 'em'; };
  const wrap = document.createElement('div'); wrap.className = 'w'; num.append(wrap); let cols = [];
  function setNum(str) { num.setAttribute('aria-label', str); const ch = [...str].reverse(), tab = str.includes(':'); while (cols.length > ch.length) { const c = cols.pop(); c.el.classList.add('x'); setTimeout(() => c.el.remove(), 400); }
    ch.forEach((c, i) => { const dig = /\d/.test(c); let o = cols[i]; const fitW = (q) => { if (dig) q.el.style.setProperty('--w', wide(c, tab)); }; if (o && (o.p == null) === dig) { const n = mk(c, dig); fitW(n); o.el.replaceWith(n.el); cols[i] = n; return; } if (!o) { o = mk(c, dig); fitW(o); o.el.classList.add('x'); wrap.prepend(o.el); cols[i] = o; o.el.offsetWidth; o.el.classList.remove('x'); return; } if (dig) { fitW(o); let d = +c - o.p % 10; if (d > 5) d -= 10; if (d < -5) d += 10; if (!d) return; let q = o.p + d; if (q < 1 || q > 28) { const j = q < 1 ? 10 : -10; o.r.style.transition = 'none'; o.p += j; o.r.style.transform = `translateY(${-o.p * 1.16}em)`; o.r.offsetWidth; o.r.style.transition = ''; q += j; } o.p = q; o.r.style.transform = `translateY(${-q * 1.16}em)`; } }); }
  function mk(c, dig) { const el = document.createElement('span'); if (!dig) { el.className = 'd ' + (c === ':' ? 'p' : 's'); el.textContent = c === ':' ? ':' : ''; return { el }; } el.className = 'd'; const r = document.createElement('span'), p = 10 + +c; r.className = 'r'; r.innerHTML = Array.from({ length: 30 }, (_, i) => `<b>${i % 10}</b>`).join(''); r.style.transform = `translateY(${-p * 1.16}em)`; el.append(r); return { el, r, p }; }
  const setSegs = (fills) => seg.forEach((s, k) => { const n = fills.length; s.a.to = k < n ? k / n : 1; s.b.to = k < n ? (k + 1) / n : 1; s.f.to = k < n ? fills[k] : 0; });
  const rel = (el) => { const r = el.getBoundingClientRect(), o = stage.getBoundingClientRect(); return { x: r.left - o.left, y: r.top - o.top, w: r.width, h: r.height }; };
  const pulse = () => { if (!RM) { waves.push({ p: 0 }); G.orb.v += 2.4; } wake(); };

  /* Écrans */
  const V = {
    home: () => `<div class="top" style="--i:0"><div><h2>Push A</h2><p class="sub">Mardi 22 décembre</p></div></div><div class="slot"><button class="orb" data-a="start">Commencer<small>51 min</small></button></div>
      <ul class="rows" style="--i:2">${EX.slice(0, 3).map(e => `<li><span>${e.s}</span><span>${e.kg} kg</span></li>`).join('')}</ul><button class="more" style="--i:3" data-a="sheet">Voir les 6 exercices</button><div class="pad"></div>`,
    session() { const e = EX[S.ex]; return `<div class="top"><div><h2>${e.n}</h2><p class="sub">Série ${S.done + 1} sur ${e.sets}, avant ${e.last}</p></div><button class="quiet" data-a="quit">Quitter</button></div><div class="slot"><p></p></div>
      <div class="sw" style="--i:1"><button data-a="kg"><strong></strong></button><button data-a="reps"><strong></strong></button></div><div class="rul" style="--i:2"><button data-a="less" aria-label="Moins"></button><div class="win"><div class="tr"></div></div><button data-a="plus" aria-label="Plus"></button></div><button class="cta" style="--i:3;margin-bottom:26px" data-a="ok">Valider la série</button>`; },
    rest() { const e = EX[S.ex], n = EX[(S.ex + 1) % 6]; return `<div class="top"><div><h2>Repos</h2><p class="sub">Ensuite, ${S.done >= e.sets ? n.s.toLowerCase() : `série ${S.done + 1} à ${S.kg} kg`}</p></div></div><div class="slot"></div><div class="two" style="--i:1"><button data-a="more">15 s de plus</button><button data-a="skip">Reprendre</button></div>`; },
    food: () => `<div class="top"><div><h2>Repas</h2><p class="sub">Mardi 22 décembre</p></div></div><div class="slot"><p>sur ${nf(GOAL.k)} kcal</p></div><div class="mac" style="--i:1">${['Protéines', 'Glucides', 'Lipides'].map(n => `<div><strong></strong>${n}<span class="bar"><i></i></span></div>`).join('')}</div>
      <ul class="rows fd" style="--i:2">${FOODS.map((f, i) => `<li><span>${f[0]}<small>${f[1]}, ${f[2] * 4 + f[3] * 4 + f[4] * 9} kcal</small></span><button class="add" data-a="eat" data-i="${i}" aria-label="Ajouter ${f[0]}"></button></li>`).join('')}</ul><div class="pad"></div>`,
    prog: () => `<div class="top"><div><h2>Développé incliné</h2><p class="sub">Force estimée, +10 kg en huit semaines</p></div></div><div class="nslot"></div><p class="sub dt" style="text-align:center;margin:0">kg, 22 décembre</p><div class="slot" style="margin:16px 0 22px"><div class="hint"></div></div><div class="ax" style="--i:1"><span>3 nov.</span><span>22 déc.</span></div>
      <ul class="rows mv" style="--i:2">${MUS.map(([m, n]) => `<li><span>${m}</span><span class="bar"><i data-v="${n / 16}"></i></span><span>${n}</span></li>`).join('')}</ul><div class="pad"></div>`,
  };
  const TAB = [['home', 'Aujourd’hui'], ['prog', 'Progrès'], ['food', 'Repas']]; let cur = null;
  function show(s, first) {
    S.scr = s; const old = cur; if (old) { old.classList.remove('new'); old.classList.add('off'); setTimeout(() => old.remove(), 170); }
    cur = document.createElement('div'); cur.className = 'scr new'; cur.innerHTML = V[s](); ui.append(cur); const i = TAB.findIndex(t => t[0] === s); tabs.classList.toggle('hide', i < 0); if (i >= 0) { tabs.style.setProperty('--t', i); $$('button', tabs).forEach((b, k) => k === i ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')); }
    const cx0 = $$('.slot', cur)[0], an = cur.classList; an.remove('new'); const z = rel(cx0), ns = $('.nslot', cur), nz = ns && rel(ns); an.add('new'); const line = s === 'prog';
    const r = Math.min(z.w * .4, z.h / 2 - 8); G.cx.to = z.x + z.w / 2; G.cy.to = z.y + z.h / 2; G.r.to = r; area = { w: z.w - 14, h: z.h - 30 }; G.u.to = line ? 1 : 0; G.amp.to = line ? 1 : 0; G.dot.to = line ? 1 : 0; G.dx.to = 1; if (!line) G.dx.x = 1; G.w.to = line ? 4 : s === 'home' ? 7 : 9;
    G.nx.to = nz ? nz.x + nz.w / 2 : G.cx.to; G.ny.to = nz ? nz.y + nz.h / 2 : G.cy.to - (s === 'rest' ? 0 : r * .08); G.ns.to = line ? .72 : s === 'food' ? r / 172 : s === 'rest' ? r / 180 : r / 124; num.style.transitionDelay = s === 'home' || old && num.style.opacity === '1' ? '0s' : '.12s'; num.style.opacity = s === 'home' ? 0 : 1; $$('.slot p', cur).forEach(p => p.style.transform = `translate(-50%,${r * .4}px)`);
    breathing = s === 'rest' ? performance.now() : false; G.orb.to = s === 'home' ? .84 : s === 'rest' ? .66 : line ? 0 : .8; G.solid.to = s === 'home' ? 1 : 0;
    if (s === 'home') { const o = $('.orb', cur); o.style.width = o.style.height = r * 1.68 + 'px'; setSegs(Array.from({ length: 6 }, (_, k) => k < S.week ? 1 : 0)); }
    if (s === 'session') { setSegs(Array.from({ length: EX[S.ex].sets }, (_, k) => k < S.done ? 1 : 0)); ruler(); }
    if (s === 'food') { feed(true); } if (s === 'prog') { setSegs([1]); setNum('43'); scrub(z); requestAnimationFrame(() => requestAnimationFrame(() => $$('.mv i', cur).forEach((b, k) => { b.style.transitionDelay = k * 60 + 200 + 'ms'; b.style.setProperty('--v', b.dataset.v); }))); }
    if (first) { for (const k in G) G[k].x = G[k].to; G.orb.x = .3; seg.forEach(q => { q.a.x = q.a.to; q.b.x = q.b.to; }); } wake();
  }

  /* Règle graduée : défilement natif, donc l'inertie est celle du téléphone. */
  let tr = null; const conf = () => { const e = EX[S.ex]; return S.edit === 'kg' ? { lo: 2, hi: 60, st: e.kg % 2 ? 1 : 2, maj: e.kg % 2 ? 5 : 10 } : { lo: 1, hi: 30, st: 1, maj: 5 }; };
  function label() { setNum(String(S[S.edit])); const [a, b] = $$('.sw strong', cur); a.textContent = S.kg + ' kg'; b.textContent = S.reps + ' reps'; }
  function ruler() { const c = conf(), kg = S.edit === 'kg'; tr = $('.tr', cur); const n = Math.round((c.hi - c.lo) / c.st) + 1; tr.innerHTML = Array.from({ length: n }, (_, i) => { const v = c.lo + i * c.st; return `<i ${v % c.maj ? '' : 'class="m"'} data-v="${v}"></i>`; }).join(''); $('.sw', cur).classList.toggle('b', !kg); $$('.sw button', cur).forEach((b, i) => b.setAttribute('aria-pressed', kg === !i)); $('.slot p', cur).textContent = kg ? EX[S.ex].unit : 'répétitions';
    let quiet = true; tr.scrollLeft = (S[S.edit] - c.lo) / c.st * 18; label(); setTimeout(() => quiet = false, 80); const t = tr;
    t.onscroll = () => { if (quiet || t !== tr) return; const v = c.lo + clamp(Math.round(t.scrollLeft / 18), 0, n - 1) * c.st; if (v !== S[S.edit]) { S[S.edit] = v; label(); } };
    let id = null, x0, s0; t.onpointerdown = (e) => { if (e.pointerType !== 'mouse') return; id = e.pointerId; x0 = e.clientX; s0 = t.scrollLeft; t.setPointerCapture(id); t.style.scrollSnapType = 'none'; }; t.onpointermove = (e) => { if (id === e.pointerId) t.scrollLeft = s0 - (e.clientX - x0); }; t.onpointerup = t.onpointercancel = () => { if (id == null) return; id = null; t.scrollTo({ left: Math.round(t.scrollLeft / 18) * 18, behavior: RM ? 'auto' : 'smooth' }); setTimeout(() => t.style.scrollSnapType = '', 300); }; }
  let aim = null, aimT; const nudge = (d) => { const c = conf(), n = Math.round((c.hi - c.lo) / c.st), i = clamp((aim ?? Math.round(tr.scrollLeft / 18)) + d, 0, n); aim = i; clearTimeout(aimT); aimT = setTimeout(() => aim = null, 450); tr.scrollTo({ left: i * 18, behavior: RM ? 'auto' : 'smooth' }); };

  stage.addEventListener('pointerdown', e => { if (e.target.closest('.orb')) { G.orb.to = .78; wake(); addEventListener('pointerup', () => { if (S.scr === 'home') { G.orb.to = .84; wake(); } }, { once: true }); } });

  /* Séance */
  const wait = (ms) => new Promise(r => setTimeout(r, RM ? 40 : ms));
  async function ok() { if (busy) return; busy = true; const e = EX[S.ex]; if (aim != null && S.edit === 'kg') S.kg = conf().lo + aim * conf().st; const pr = S.kg > e.best; e.kg = S.kg; seg[S.done].f.to = 1; S.done++; if (S.edit !== 'kg') setNum(String(S.kg)); pulse(); try { navigator.vibrate && navigator.vibrate(12); } catch (_) {} await wait(520);
    if (pr) { e.best = S.kg; const tp = $('.top', cur); tp.style.minHeight = tp.offsetHeight + 'px'; $('h2', cur).textContent = 'Nouveau record'; $('.sub', cur).textContent = `${e.s}, ${S.kg} kg`; $$('.top h2,.top .sub', cur).forEach(n => { n.style.animation = 'none'; n.offsetWidth; n.style.animation = 'hey .6s cubic-bezier(.2,.8,.2,1)'; }); $$('.sw,.rul,.cta,.quiet', cur).forEach(n => { n.style.transition = 'opacity .3s'; n.style.opacity = 0; }); seg.forEach(s => { s.f.to = s.b.to > s.a.to ? 1 : 0; }); G.solid.to = 0; G.orb.to = .9; G.orb.v = 3; if (!RM) rays = { t: 0 }; pulse(); setTimeout(pulse, 260); await new Promise(r => setTimeout(r, 2400)); }
    busy = false; rest = { left: 90, tot: 90, s: 90 }; setSegs([1]); setNum('1:30'); show('rest'); }
  function endRest() { if (!rest) return; rest = null; seg[0].f.to = 0; if (S.done >= EX[S.ex].sets) { S.ex = (S.ex + 1) % 6; S.done = 0; S.kg = EX[S.ex].kg; S.reps = EX[S.ex].reps; } S.edit = 'kg'; show('session'); }

  /* Repas : l'aliment vole jusqu'à la ligne, qui s'allonge à l'arrivée. */
  function feed() { const f = clamp(kcal() / GOAL.k, 0, 1); setSegs([f]); setNum(nf(kcal())); requestAnimationFrame(() => requestAnimationFrame(() => $$('.mac div', cur).forEach((d, i) => { const k = 'pcf'[i]; $('strong', d).textContent = S[k] + ' g'; $('i', d).style.setProperty('--v', clamp(S[k] / GOAL[k], 0, 1)); }))); $$('.mac strong', cur).forEach((s, i) => s.textContent = S['pcf'[i]] + ' g'); wake(); }
  function eat(b) { const f = FOODS[+b.dataset.i], r = rel(b), t = P(clamp(seg[0].f.to, 0, 1)); b.classList.add('ok'); setTimeout(() => b.classList.remove('ok'), 1000); const end = () => { S.p += f[2]; S.c += f[3]; S.f += f[4]; if (S.scr === 'food') { feed(); G.orb.v += 1.2; } }; if (RM) return end(); fly.push({ x: r.x + 22, y: r.y + 22, tx: t[0], ty: t[1], mx: lerp(r.x, t[0], .2), my: Math.min(r.y, t[1]) - 40, p: 0, end }); wake(); }

  /* Progrès : le doigt suit la courbe. */
  function scrub(z) { const el = $('.hint', cur), at = (e) => { const t = clamp((e.clientX - stage.getBoundingClientRect().left - z.x - 7) / area.w, 0, 1), i = Math.round(t * 7); G.dx.to = t; setNum(String(HIST[i])); $('.dt', cur).textContent = `kg, ${DATES[i]}`; wake(); }; let id = null; el.onpointerdown = (e) => { id = e.pointerId; el.setPointerCapture(id); G.dot.to = 1.35; at(e); }; el.onpointermove = (e) => { if (id === e.pointerId) at(e); }; el.onpointerup = el.onpointercancel = () => { if (id == null) return; id = null; G.dot.to = 1; G.dx.to = Math.round(G.dx.to * 7) / 7; wake(); }; }

  /* Feuille des exercices */
  const openSheet = (o) => { sheet.style.setProperty('--y', '0px'); sheet.classList.toggle('on', o); veil.classList.toggle('on', o); sheet.setAttribute('aria-hidden', !o); if (o) sheet.innerHTML = `<h2>Push A</h2>${EX.map((e, i) => `<button data-a="pick" data-i="${i}"><span>${e.s}</span><span>${e.sets} × ${e.reps}, ${e.kg} kg</span></button>`).join('')}`; };
  { let y0 = null, d = 0; sheet.addEventListener('pointerdown', e => { y0 = e.clientY; d = 0; }); addEventListener('pointermove', e => { if (y0 == null) return; d = Math.max(0, e.clientY - y0); if (d > 6) { sheet.classList.add('drag'); sheet.style.setProperty('--y', d + 'px'); } }); const up = () => { if (y0 == null) return; y0 = null; sheet.classList.remove('drag'); d > 90 ? openSheet(false) : sheet.style.setProperty('--y', '0px'); }; addEventListener('pointerup', up); addEventListener('pointercancel', up);
    veil.onclick = () => openSheet(false);
    stage.addEventListener('click', e => { const b = e.target.closest('button'); if (!b || d > 6 && sheet.contains(b)) return; const a = b.dataset.a; if (b.dataset.t) { if (b.dataset.t !== S.scr) show(b.dataset.t); return; } if (busy) return;
      if (a === 'start') { pulse(); show('session'); } else if (a === 'sheet') openSheet(true); else if (a === 'pick') { S.ex = +b.dataset.i; S.done = 0; S.kg = EX[S.ex].kg; S.reps = EX[S.ex].reps; S.edit = 'kg'; openSheet(false); show('session'); } else if (a === 'quit') show('home'); else if (a === 'kg' || a === 'reps') { if (S.edit !== a) { S.edit = a; aim = null; ruler(); } } else if (a === 'less') nudge(-1); else if (a === 'plus') nudge(1); else if (a === 'ok') ok(); else if (a === 'more' && rest) { rest.left += 15; rest.tot = Math.max(rest.tot, rest.left); } else if (a === 'skip') endRest(); else if (a === 'eat') eat(b); }); }

  /* Couleur et thème */
  const COL = [['corail', 'Corail', '#f9603f'], ['bleu', 'Bleu', '#2f6beb'], ['vert', 'Vert', '#0b8459'], ['encre', 'Encre', 'var(--ink)']];
  $('#cols').innerHTML = COL.map(([k, n, c]) => `<button id="c-${k}" role="radio" aria-label="${n}" data-c="${k}" style="--c:${c}"><i></i></button>`).join('');
  const setCol = (k) => { root.dataset.col = k; $$('[data-c]').forEach(b => b.setAttribute('aria-checked', b.dataset.c === k)); colors(); wake(); }, setMode = (m) => { root.dataset.mode = m; $('#mode').setAttribute('aria-label', m === 'dark' ? 'Passer en clair' : 'Passer en sombre'); colors(); wake(); };
  $('#cols').onclick = (e) => { const b = e.target.closest('button'); if (b) setCol(b.dataset.c); }; $('#mode').onclick = () => setMode(root.dataset.mode === 'dark' ? 'light' : 'dark');
  function size() { W = stage.clientWidth; H = stage.clientHeight; dpr = Math.min(3, devicePixelRatio || 1); cv.width = W * dpr; cv.height = H * dpr; }
  tabs.innerHTML = TAB.map(([k, n]) => `<button data-t="${k}">${n}</button>`).join(''); let w0 = innerWidth, h0 = innerHeight; addEventListener('resize', () => { if (innerWidth === w0 && Math.abs(innerHeight - h0) < 80) return; w0 = innerWidth; h0 = innerHeight; size(); show(S.scr); });
  window.__app = { S, G, seg, get loop() { return on; } };
  document.fonts.load('600 40px Figtree').finally(() => { size(); setMode(root.dataset.theme === 'dark' || !root.dataset.theme && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'); setCol('corail'); setNum('32'); show('home', true); });
}
