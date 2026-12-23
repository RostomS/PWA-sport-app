/* POIDS : la typographie porte la charge. Plus c'est lourd, plus la lettre est grasse et large. */
{
  const css = `
.d-poids{font-family:Anybody,Arial Black,sans-serif}
.pn{position:absolute;inset:0;background:var(--c);color:var(--i);overflow:hidden;padding:16px 16px 0;display:flex;flex-direction:column}
.pn .top{display:flex;justify-content:space-between;font-size:16px;font-variation-settings:'wght' 600,'wdth' 90;line-height:1.3}
.cap{position:relative;flex:none;width:100%}.cap>span{position:absolute;left:0;top:0;white-space:nowrap;font-size:100px;line-height:1;transform-origin:0 0;will-change:transform;pointer-events:none}
.cap b{font-weight:inherit;display:inline-block}
.exl{list-style:none;margin:14px 0 0;padding:0;flex:1;display:flex;flex-direction:column}
.exl button{flex:1;min-height:44px;width:100%;display:flex;align-items:center;justify-content:space-between;border-top:2px solid var(--i);text-align:left;font-size:19px;line-height:1.05;gap:10px}
.exl li{flex:1;display:flex}.exl em{font-style:normal;flex:none}
.go{flex:none;height:72px;margin:0 -16px;background:var(--i);color:var(--c);font-size:26px;font-variation-settings:'wght' 800,'wdth' 110;display:block;width:calc(100% + 32px)}
.pnav{flex:none;display:grid;grid-template-columns:repeat(4,auto);justify-content:space-between;height:62px;align-items:center}
.pnav button{height:48px;min-width:44px;font-size:17px;font-variation-settings:'wght' 480,'wdth' 76;transition:font-variation-settings .45s cubic-bezier(.2,1.4,.4,1)}
.pnav button[aria-current]{font-variation-settings:'wght' 900,'wdth' 125}
.stp{display:grid;grid-template-columns:64px 1fr 64px;align-items:center;text-align:center;margin:14px 0 6px;font-size:17px;font-variation-settings:'wght' 500,'wdth' 90}
.stp button{height:56px;border:2px solid var(--i);font-size:0;position:relative}.stp button::before,.stp button[data-d='1']::after{content:'';position:absolute;left:50%;top:50%;width:26px;height:5px;margin:-2.5px 0 0 -13px;background:var(--i)}.stp button[data-d='1']::after{transform:rotate(90deg)}
.reps{display:flex;gap:4px;height:76px;align-items:stretch;touch-action:none;margin-top:4px}
.reps i{flex:1;background:var(--i);transform-origin:bottom;transition:transform .35s cubic-bezier(.2,1.5,.4,1)}
.repl{display:flex;justify-content:space-between;font-size:17px;font-variation-settings:'wght' 600,'wdth' 95;margin:8px 0 12px}
.sets{display:flex;gap:6px;margin:12px 0 0}.sets i{flex:1;height:14px;border:2px solid var(--i);position:relative;overflow:hidden}.sets i::after{content:'';position:absolute;inset:0;background:var(--i);transform:scaleX(0);transform-origin:left;transition:transform .4s cubic-bezier(.2,1,.2,1)}.sets i.on::after{transform:none}
.lay{position:absolute;inset:0;background:var(--c);color:var(--i);display:flex;flex-direction:column;justify-content:center;padding:16px}
.lay p{margin:18px 0 0;font-size:21px;line-height:1.2;font-variation-settings:'wght' 600,'wdth' 95}
.rb{position:absolute;left:16px;right:16px;bottom:20px;display:grid;grid-template-columns:1fr 1fr;gap:10px}.rb button{height:60px;font-size:19px;font-variation-settings:'wght' 800,'wdth' 100;background:#0B1033;color:#FFD3E2}
.cols{flex:1;display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:14px 0 10px}.cols div{position:relative;border:2px solid var(--i);overflow:hidden}
.cols .t{position:absolute;inset:0;border:0;padding:10px 8px;font-size:17px;line-height:1.15;font-variation-settings:'wght' 700,'wdth' 80}.cols .t strong{display:block;font-size:38px;line-height:1;font-variation-settings:'wght' 900,'wdth' 70;font-weight:inherit}
.cols .fill{position:absolute;inset:0;border:0;background:var(--i);color:var(--c)}
.eat{display:flex;gap:8px;overflow-x:auto;margin:0 -16px;padding:0 16px 10px;touch-action:pan-x;scrollbar-width:none}.eat button{flex:none;height:52px;padding:0 16px;border:2px solid var(--i);font-size:16px;font-variation-settings:'wght' 700,'wdth' 90}
.wall{flex:1;display:flex;flex-direction:column;justify-content:space-between;margin:12px 0 4px}.wall .cap em{position:absolute;right:0;bottom:-2px;font-style:normal;font-size:16px;background:var(--c);padding:0 0 0 6px;font-variation-settings:'wght' 800,'wdth' 90}`;
  const PAL = { home: ['#2438F5', '#FFD3E2'], session: ['#2438F5', '#FFD3E2'], food: ['#0B5A3C', '#CFF27A'], volume: ['#FFC21C', '#4A0D2B'] };
  const NAV = [['home', 'Jour'], ['session', 'Séance'], ['food', 'Repas'], ['volume', 'Muscles']];
  let M = null; // métriques des capitales
  function metrics() { if (M) return M; const x = document.createElement('canvas').getContext('2d'); x.font = '900 100px Anybody'; const m = x.measureText('H'); const a = m.fontBoundingBoxAscent, d = m.fontBoundingBoxDescent, cap = m.actualBoundingBoxAscent; return M = { cap, y0: 50 + (a - d) / 2 - cap }; }
  const vs = (h) => `'wght' ${Math.round(clamp(lerp(140, 900, h), 100, 900))},'wdth' ${Math.round(clamp(lerp(55, 140, h), 50, 150))}`;
  // Cale un mot sur un rectangle exact, quelle que soit sa graisse du moment.
  function fit(span, W, H, acc) { const m = metrics(), w = span.offsetWidth || 1, cap = m.cap * (acc ? 1.27 : 1), y0 = m.y0 - (acc ? m.cap * .27 : 0), sy = H / cap; span.style.transform = `translateY(${-y0 * sy}px) scale(${W / w},${sy})`; }
  function word(box, txt, H, heavy) { // lettres à ressort
    box.style.height = H + 'px'; box.innerHTML = `<span aria-hidden="true">${[...txt].map(c => `<b>${c}</b>`).join('')}</span>`; box.setAttribute('role', 'img'); box.setAttribute('aria-label', txt);
    const span = box.firstChild, ls = [...span.children].map(el => ({ el, s: new Spring(0, 120, 11) })), W = box.clientWidth; let live = false;
    const paint = () => { ls.forEach(l => l.el.style.fontVariationSettings = vs(l.s.x)); fit(span, W, H); };
    const wake = () => { if (live) return; live = true; Loop.add(dt => { let m = false; ls.forEach(l => { if (l.s.step(dt)) m = true; }); if (!box.isConnected) return live = false; paint(); if (!m) live = false; return m; }); };
    paint(); return { ls, W, set(f) { ls.forEach((l, i) => l.s.to = f(i)); wake(); }, kick(v) { ls.forEach(l => l.s.v = v); wake(); }, start(h) { ls.forEach((l, i) => setTimeout(() => { l.s.to = h; wake(); }, RM ? 0 : i * 90)); } };
  }
  const heft = (kg) => clamp((kg - 6) / 34, 0, 1);

  DIR.poids = {
    notes: { t: 'Le chiffre pèse ce que tu soulèves', p: 'Pas de carte ni de cadre : une couleur par univers, et des lettres qui s’épaississent avec la charge. Fais glisser le doigt sur le chiffre pour le sentir changer.',
      l: [['Ce qui bouge', 'La graisse et la largeur des lettres, la chute du chiffre à la validation, le niveau de couleur qui monte pendant le repos, le mur de record.'], ['Son atout', 'Des chiffres immenses et des contrastes francs, donc la plus lisible en pleine série. La plus légère aussi : 57 Ko de police, aucune image.'], ['Son risque', 'Très affirmée. Les écrans denses (recettes, réglages) devront rester calmes, sinon l’œil fatigue.']] },
    mount(root, api) {
      root.innerHTML = `<style>${css}</style>`; let pane = null, num = null, busy = false, stop = null;
      const H = () => root.clientHeight;
      const nav = (s) => `<nav class="pnav">${NAV.map(([k, l]) => `<button data-go="${k}" ${k === s ? 'aria-current="page"' : ''}>${l}</button>`).join('')}</nav>`;
      const V = {
        home(p) {
          p.innerHTML = `<div class="top"><span>Mardi 22 décembre</span><span>51 min</span></div><div class="cap" style="margin-top:14px"></div>
            <ul class="exl">${EX.map((e, i) => `<li><button data-ex="${i}" style="font-variation-settings:${vs(heft(e.kg) * .72 + .28).replace(/'wdth' \d+/, `'wdth' ${Math.round(lerp(78, 100, heft(e.kg)))}`)}"><span>${e.s}</span><em>${e.kg} kg</em></button></li>`).join('')}</ul><button class="go">Commencer Push A</button>${nav('home')}`;
          const w = word($('.cap', p), 'PUSH', Math.min(H() * .27, H() - 460)); w.start(.62);
          const c = $('.cap', p); c.style.touchAction = 'none'; const near = (dx, dy, f, e) => { const r = c.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * 4; w.set(i => clamp(1.15 - Math.abs(i + .5 - x) * .55, 0, 1)); }; drag(c, near, () => w.set(() => .62));
          if (!RM) $$('.exl button', p).forEach((b, i) => anim(b, [{ transform: 'translateX(110%)' }, { transform: 'none' }], { duration: 620, delay: 160 + i * 45 }));
        },
        session(p) {
          const e = EX[S.ex]; p.innerHTML = `<div class="top" style="font-size:24px;line-height:1.05"><span>${e.n}</span></div><div class="top" style="margin-top:6px"><span>${e.sets} séries de ${e.r}</span><span>Avant : ${e.last}</span></div>
            <div class="sets">${Array.from({ length: e.sets }, (_, i) => `<i class="${i < S.done ? 'on' : ''}"></i>`).join('')}</div>
            <div class="cap" style="margin-top:16px;touch-action:none;cursor:ns-resize"></div>
            <div class="stp"><button data-d="-1" aria-label="Moins lourd">−</button><span>${e.unit}</span><button data-d="1" aria-label="Plus lourd">+</button></div>
            <div class="reps" aria-hidden="true">${Array.from({ length: 15 }, () => '<i></i>').join('')}</div><div class="repl"><span class="rl"></span><span>glisse pour changer</span></div>
            <button class="go" style="margin-top:auto">Série ${S.done + 1} faite</button>${nav('session')}`;
          const box = $('.cap', p), h = clamp(H() - 482, 120, 330); const mk = () => { num = word(box, String(S.kg), h); num.set(() => heft(S.kg)); };
          mk(); let k0; drag(box, (dx, dy, f) => { if (f) { k0 = S.kg; return; } const t = clamp(k0 + Math.round((dx - dy) / 26) * e.step, 4, 50); if (t !== S.kg) setKg(t); });
          const rp = $('.reps', p); const reps = () => { $$('i', rp).forEach((b, i) => b.style.transform = `scaleY(${i < S.reps ? .55 + .45 * (i / 14) : .06})`); $('.rl', p).textContent = S.reps + ' répétitions'; };
          const at = (dx, dy, f, ev) => { const r = rp.getBoundingClientRect(); S.reps = clamp(Math.ceil((ev.clientX - r.left) / r.width * 15), 1, 15); reps(); }; drag(rp, at); setTimeout(reps, 60);
        },
        food(p) {
          p.innerHTML = `<div class="top"><span>Mangé aujourd’hui</span><span>sur ${GOALS.k.toLocaleString('fr-FR')} kcal</span></div><div class="cap" style="margin-top:14px"></div>
            <div class="cols">${['Protéines', 'Glucides', 'Lipides'].map(n => { const t = `<div class="t"><strong></strong>${n}</div>`; return `<div>${t}<div class="fill">${t}</div></div>`; }).join('')}</div>
            <div class="eat">${FOODS.map((f, i) => `<button data-eat="${i}">${f[0]}</button>`).join('')}</div>${nav('food')}`;
          const sp = [0, 0, 0].map(() => new Spring(0, 90, 10)), k = new Spring(0, 60, 15), big = $('.cap', p), HH = H() * .17; big.style.height = HH + 'px'; big.innerHTML = '<span></span>'; const cs = $$('.cols>div', p); let live = false, shown = '';
          const paint = () => { sp.forEach((s, i) => { $('.fill', cs[i]).style.clipPath = `inset(${clamp(100 - s.x * 100, 0, 100)}% 0 0 0)`; const v = Math.round(s.x * [GOALS.p, GOALS.c, GOALS.f][i]) + ' g'; $$('strong', cs[i]).forEach(b => b.textContent = v); }); const t = Math.round(k.x).toLocaleString('fr-FR').replace(/\s/g, '\u2009'); const sEl = big.firstChild; if (t !== shown) { sEl.textContent = shown = t; } sEl.style.fontVariationSettings = vs(clamp(k.x / GOALS.k, .05, 1)); fit(sEl, big.clientWidth, HH); };
          p.feed = () => { pct().forEach((v, i) => sp[i].to = v); k.to = kcal(); if (!live) { live = true; Loop.add(dt => { if (!p.isConnected) return false; let m = k.step(dt); sp.forEach(s => { if (s.step(dt)) m = true; }); paint(); if (!m) { live = false; } return m; }); } }; paint(); p.feed();
        },
        volume(p) {
          p.innerHTML = `<div class="top"><span>Cette semaine</span><span>séries par muscle</span></div><div class="wall">${VOL.map(([m, n]) => `<div class="cap" role="img" aria-label="${m} ${n} séries"><span aria-hidden="true">${m.toUpperCase()}</span></div>`).join('')}</div>${nav('volume')}`;
          const w = $('.wall', p), tot = VOL.reduce((a, v) => a + v[1] + 3, 0), av = H() - 16 - 22 - 62 - 20 - VOL.length * 7;
          $$('.cap', w).forEach((c, i) => { const [m, n] = VOL[i], hh = (n + 3) / tot * av, sp = c.firstChild, W = c.clientWidth - 34; c.style.height = hh + 'px'; sp.style.fontVariationSettings = vs(n / 16); fit(sp, W, hh, m[0] === 'É'); c.insertAdjacentHTML('beforeend', `<em>${n}</em>`);
            if (!RM) { const s = new Spring(0, 90, 11), base = sp.style.transform; s.to = n / 16; const t0 = i * 45; let t = 0; sp.style.fontVariationSettings = vs(0); fit(sp, W, hh, m[0] === 'É'); Loop.add(dt => { t += dt * 1000; if (t < t0) return true; const a = s.step(dt); sp.style.fontVariationSettings = vs(s.x); fit(sp, W, hh, m[0] === 'É'); return a && c.isConnected; }); } });
        },
      };
      function show(s, from) {
        const old = pane, p = document.createElement('div'); p.className = 'pn'; p.style.cssText = `--c:${PAL[s][0]};--i:${PAL[s][1]}`; root.append(p); pane = p; V[s](p);
        if (old) { const i = NAV.findIndex(n => n[0] === s) * 25; anim(p, [{ clipPath: `inset(94% ${75 - i}% 0% ${i}%)` }, { clipPath: `inset(60% 0% 0% 0%)`, offset: .45 }, { clipPath: 'inset(0% 0% 0% 0%)' }], { duration: 620, easing: 'cubic-bezier(.7,0,.15,1)' }).finished.then(() => old.remove()); anim(old, [{ transform: 'none' }, { transform: 'translateY(-14%)' }], { duration: 620 }); }
      }
      function setKg(v) { const d = Math.sign(v - S.kg), l0 = String(S.kg).length; S.kg = v; const b = $('.cap', pane); if (String(v).length !== l0) { num = word(b, String(v), parseFloat(b.style.height)); num.ls.forEach(l => l.s.x = heft(v)); } else num.ls.forEach((l, i) => l.el.textContent = String(v)[i]); num.set(() => heft(v)); num.kick(d * 5); }
      async function done() {
        if (busy) return; busy = true; const r = validate(), box = $('.cap', pane), sp = box.firstChild, i = S.done - 1, drop = pane.clientHeight - box.offsetTop - box.offsetHeight - 134; const base = sp.style.transform;
        if (!RM) { box.style.zIndex = 3; anim(box, [{ transform: 'none' }, { transform: 'translateY(-26px)', offset: .3, easing: 'cubic-bezier(.6,0,1,.6)' }, { transform: `translateY(${drop}px)`, offset: .72 }, { transform: `translateY(${drop + box.offsetHeight * .3}px) scaleY(.7)`, offset: .82 }, { transform: `translateY(${drop}px)` }], { duration: 560, easing: 'linear' }); await wait(420); anim(pane, [{ transform: 'none' }, { transform: 'translateY(12px)' }, { transform: 'translateY(-6px)' }, { transform: 'none' }], { duration: 260 }); }
        const st = $$('.sets i', pane)[i]; if (st) st.classList.add('on'); try { navigator.vibrate && navigator.vibrate(18); } catch (e) {} await wait(260);
        if (r.pr) await record(); rest();
      }
      function rest() {
        if (stop) return; busy = true; const mk = (a, b) => { const l = document.createElement('div'); l.className = 'lay'; l.style.cssText = `--c:${a};--i:${b}`; l.innerHTML = '<div class="cap"><span></span></div><p></p>'; root.append(l); return l; };
        const A = mk('#2438F5', '#FFD3E2'), B = mk('#FFD3E2', '#2438F5'), bt = document.createElement('div'); bt.className = 'rb'; bt.innerHTML = '<button data-r="add">15 s de plus</button><button data-r="skip">Passer</button>'; root.append(bt);
        let left = REST, tot = REST, last = ''; const HH = H() * .3; [A, B].forEach(l => { $('.cap', l).style.height = HH + 'px'; $('p', l).textContent = S.done >= EX[S.ex].sets ? 'Ensuite : ' + EX[(S.ex + 1) % EX.length].n : `Ensuite : série ${S.done + 1}, ${S.kg} kg`; }); if (!RM) anim(A, [{ transform: 'translateY(100%)' }, { transform: 'none' }], { duration: 380 });
        const draw = () => { const p = 1 - clamp(left / tot, 0, 1), t = mmss(Math.ceil(left)); B.style.clipPath = `inset(${(1 - p) * 100}% 0 0 0)`; if (t !== last) { last = t; [A, B].forEach(l => { const s = $('.cap span', l); s.textContent = t; s.style.fontVariationSettings = vs(.02 + p * .9); fit(s, l.clientWidth - 32, HH); }); } };
        draw(); stop = () => { off(); stop = null; bt.remove(); A.remove(); B.style.clipPath = 'none'; nextIfDone(); const old = pane; pane = null; show('session'); old.remove(); root.append(B); anim(B, [{ clipPath: 'inset(0 0 0 0)' }, { clipPath: 'inset(0 0 100% 0)' }], { duration: 520, easing: 'cubic-bezier(.7,0,.2,1)' }).finished.then(() => B.remove()); if (!RM) anim($('.cap', pane), [{ transform: 'translateY(-110%)' }, { transform: 'none' }], { duration: 760, delay: 180, easing: 'cubic-bezier(.3,1.5,.5,1)' }); busy = false; };
        const off = Loop.add(dt => { left -= dt * SPEED; draw(); if (left <= 0) { stop && stop(); return false; } return true; });
        bt.addEventListener('click', e => { const a = e.target.dataset.r; if (a === 'skip') stop && stop(); if (a === 'add') { left += 15; tot = Math.max(tot, left); } });
      }
      function record() {
        return new Promise(res => { const l = document.createElement('div'); l.className = 'lay'; l.style.cssText = '--c:#FF4F9A;--i:#1A0F5C;padding:0;display:block'; const N = 8, HT = H(), t = S.kg + ' KG'; l.innerHTML = Array.from({ length: N }, (_, i) => `<div class="cap" style="position:absolute;top:0;left:0;right:0;height:${HT / N}px;transform-origin:0 0;background:${i % 2 ? '#FF4F9A' : '#1A0F5C'};color:${i % 2 ? '#1A0F5C' : '#FF4F9A'};overflow:hidden"><span aria-hidden="true">${i === 3 ? 'NOUVEAU' : i === 4 ? 'RECORD' : t}</span></div>`).join(''); l.setAttribute('role', 'img'); l.setAttribute('aria-label', `Nouveau record, ${S.kg} kilos`); root.append(l);
          const rows = $$('.cap', l); rows.forEach((r, i) => { const s = r.firstChild; s.style.fontVariationSettings = vs(.55 + (i % 3) * .2); fit(s, l.clientWidth - 16, HT / N - 14); s.style.transform = 'translate(8px,7px) ' + s.style.transform; });
          let T = 0, open = 0; const off = Loop.add(dt => { T += dt; open = Math.min(1, T / .7); const w = rows.map((_, i) => RM ? 1 : Math.pow(1.15 + Math.sin(T * 3.4 - i * .85), 2) * .8 + (i === 3 || i === 4 ? 1.5 : .12)), sum = w.reduce((a, b) => a + b); let y = 0; rows.forEach((r, i) => { const h = w[i] / sum * HT; r.style.transform = `translateY(${y}px) scaleY(${h / (HT / N) + .004})`; y += h; }); return !RM; });
          anim(l, [{ clipPath: 'inset(50% 0 50% 0)' }, { clipPath: 'inset(0 0 0 0)' }], { duration: 520, easing: 'cubic-bezier(.7,0,.1,1)' }); let end = false; const close = () => { if (end) return; end = true; off(); l.remove(); res(); }; l.addEventListener('click', close); setTimeout(close, 4200); });
      }
      const click = (e) => { const b = e.target.closest('button'); if (!b || busy) return; if (b.dataset.go) { if (b.dataset.go !== S.scr) api.go(b.dataset.go); } else if (b.dataset.ex) { pick(+b.dataset.ex); api.go('session'); } else if (b.dataset.d) setKg(bump(+b.dataset.d)); else if (b.dataset.eat) { eat(+b.dataset.eat); pane.feed(); } else if (b.classList.contains('go')) S.scr === 'home' ? api.go('session') : done(); };
      root.addEventListener('click', click); show('home');
      return { go: show, rest, pr: async () => { if (busy) return; busy = true; await record(); busy = false; }, off() { root.removeEventListener('click', click); Loop.subs.clear(); stop = null; } };
    },
  };
}
