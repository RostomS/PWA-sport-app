/* Socle commun aux trois directions : mêmes données, même parcours, un seul moteur d'animation. */
const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t;
const fr = (v) => String(Math.round(v * 10) / 10).replace('.', ',');
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const wait = (ms) => new Promise(r => setTimeout(r, RM ? Math.min(ms, 60) : ms));

// Une seule boucle requestAnimationFrame ; elle s'arrête quand plus rien ne bouge.
const Loop = { subs: new Set(), on: false, last: 0,
  add(f) { this.subs.add(f); if (!this.on) { this.on = true; this.last = performance.now(); requestAnimationFrame(t => this.run(t)); } return () => this.subs.delete(f); },
  run(t) { const dt = Math.min(.033, Math.max(.001, (t - this.last) / 1000)); this.last = t; for (const f of [...this.subs]) if (f(dt, t / 1000) === false) this.subs.delete(f);
    if (this.subs.size) requestAnimationFrame(n => this.run(n)); else this.on = false; } };

// Ressort : interruptible, il repart toujours de sa position et de sa vitesse actuelles.
class Spring { constructor(x, k = 170, c = 18) { this.x = this.to = x; this.v = 0; this.k = k; this.c = c; }
  step(dt) { if (RM) { this.x = this.to; this.v = 0; return false; } const n = Math.ceil(dt / .008), h = dt / n; for (let i = 0; i < n; i++) { this.v += (-this.k * (this.x - this.to) - this.c * this.v) * h; this.x += this.v * h; } return Math.abs(this.v) > .002 || Math.abs(this.x - this.to) > .002; } }

const anim = (el, kf, o) => el.animate(kf, Object.assign({ duration: 500, easing: 'cubic-bezier(.2,.9,.2,1)', fill: 'both' }, o, RM ? { duration: 1, delay: 0, iterations: 1 } : {}));

// Glisser horizontal ou vertical : renvoie l'écart cumulé en pixels.
function drag(el, move, end) { let id = null, x0, y0;
  el.addEventListener('pointerdown', e => { id = e.pointerId; x0 = e.clientX; y0 = e.clientY; try { el.setPointerCapture(id); } catch (_) {} move(0, 0, true, e); });
  el.addEventListener('pointermove', e => { if (e.pointerId === id) move(e.clientX - x0, e.clientY - y0, false, e); });
  const up = e => { if (e.pointerId === id) { id = null; end && end(e.clientX - x0, e.clientY - y0, e); } }; el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); }

const EX = [
  { n: 'Développé incliné haltères', s: 'Développé incliné', m: 'Pectoraux', sets: 4, r: '8 à 10', kg: 32, last: '30 kg × 10', best: 32, step: 2, unit: 'kg par haltère' },
  { n: 'Développé couché haltères', s: 'Développé couché', m: 'Pectoraux', sets: 3, r: '8 à 10', kg: 30, last: '30 kg × 8', best: 32, step: 2, unit: 'kg par haltère' },
  { n: 'Écarté à la poulie', s: 'Écarté poulie', m: 'Pectoraux', sets: 3, r: '12 à 15', kg: 15, last: '15 kg × 12', best: 15, step: 2, unit: 'kg par côté' },
  { n: 'Élévations latérales', s: 'Élévations latérales', m: 'Épaules', sets: 3, r: '12 à 15', kg: 10, last: '10 kg × 12', best: 10, step: 2, unit: 'kg par haltère' },
  { n: 'Extension triceps haltère', s: 'Triceps haltère', m: 'Triceps', sets: 3, r: '10 à 12', kg: 20, last: '20 kg × 10', best: 20, step: 2, unit: 'kg' },
  { n: 'Extension à la corde', s: 'Triceps corde', m: 'Triceps', sets: 2, r: '12 à 15', kg: 25, last: '25 kg × 12', best: 25, step: 2, unit: 'kg' },
];
const VOL = [['Dos', 16], ['Épaules', 14], ['Pectoraux', 13], ['Quadriceps', 12], ['Biceps', 10], ['Triceps', 9], ['Ischios', 7], ['Fessiers', 5], ['Mollets', 4], ['Abdos', 3]];
const GOALS = { p: 150, c: 305, f: 87, k: 2600 };
const FOODS = [['Riz cuit 250 g', 7, 70, 1], ['Poulet 150 g', 44, 0, 5], ['Skyr 200 g', 20, 8, 0], ['Huile d’olive 15 g', 0, 0, 15], ['Lentilles 200 g', 18, 32, 1], ['Amandes 40 g', 8, 4, 21]];
const S = { scr: 'home', ex: 0, kg: 32, reps: 10, done: 0, p: 62, c: 98, f: 28 };
const kcal = () => S.p * 4 + S.c * 4 + S.f * 9;
const pct = () => [S.p / GOALS.p, S.c / GOALS.c, S.f / GOALS.f];
const eat = (i) => { const f = FOODS[i]; S.p += f[1]; S.c += f[2]; S.f += f[3]; };
const pick = (i) => { S.ex = i; S.kg = EX[i].kg; S.done = 0; S.reps = 10; };
const bump = (d) => { S.kg = clamp(S.kg + d * EX[S.ex].step, 4, 50); return S.kg; };
// Valide la série : dit s'il y a record et si l'exercice est fini.
function validate() { const e = EX[S.ex]; const pr = S.kg > e.best; if (pr) e.best = S.kg; S.done++; e.kg = S.kg; const end = S.done >= e.sets; return { pr, end }; }
function nextIfDone() { if (S.done >= EX[S.ex].sets) pick((S.ex + 1) % EX.length); }
const REST = 90, SPEED = 9; // repos accéléré pour la démo
const DIR = {};
