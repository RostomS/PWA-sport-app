{
  const stage = $('#stage'), notes = $('#notes'), why = $('#why'); let cur = null, key = null;
  const api = { go(scr) { S.scr = scr; cur.go(scr); } };
  function openDir(k) {
    if (!DIR[k]) k = 'poids'; if (cur) cur.off(); stage.innerHTML = ''; stage.className = 'd-' + k; key = k;
    $$('[data-dir]').forEach(b => b.setAttribute('aria-selected', b.dataset.dir === k));
    const d = DIR[k], n = d.notes; S.scr = 'home'; cur = d.mount(stage, api);
    notes.innerHTML = `<h1>${n.t}</h1><p>${n.p}</p><div class="play"><button data-play="session">Une série</button><button data-play="rest">Le repos</button><button data-play="pr">Un record</button></div>
      <dl>${n.l.map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl>
      <p class="small">Données d’exemple. Le repos défile ${SPEED} fois plus vite que la réalité.</p>`;
    if (location.hash.slice(1) !== k) { try { history.replaceState(null, '', '#' + k); } catch (e) {} }
  }
  const sheet = (on) => { notes.classList.toggle('on', on); why.setAttribute('aria-expanded', on); why.textContent = on ? 'Fermer' : 'Infos'; };
  document.addEventListener('click', e => {
    const d = e.target.closest('[data-dir]'), pl = e.target.closest('[data-play]');
    if (d) { sheet(false); openDir(d.dataset.dir); } else if (e.target.closest('#why')) sheet(!notes.classList.contains('on'));
    else if (pl) { sheet(false); if (S.scr !== 'session') api.go('session'); const a = pl.dataset.play; if (a === 'pr') { const e = EX[S.ex]; S.kg = e.best = e.best + e.step; } if (a !== 'session') setTimeout(() => cur[a](), RM ? 50 : 700); }
    else if (notes.classList.contains('on') && !e.target.closest('#notes')) sheet(false);
  });
  let rz; let w0 = innerWidth; addEventListener('resize', () => { if (innerWidth === w0) return; w0 = innerWidth; clearTimeout(rz); rz = setTimeout(() => openDir(key), 200); });
  addEventListener('hashchange', () => { const h = location.hash.slice(1); if (h !== key && DIR[h]) openDir(h); });
  document.fonts.load('900 40px Anybody'); document.fonts.load('900 40px Archivo'); document.fonts.load('200 40px Hanken');
  document.fonts.ready.then(() => Promise.all(['900 40px Anybody', '900 40px Archivo', '200 40px Hanken'].map(f => document.fonts.load(f)))).finally(() => openDir(location.hash.slice(1) || 'poids'));
}
