/* SCÈNE : le chiffre est un projecteur. La lumière traverse les lettres et balaie la brume. */
{
  const css = `
.d-scene{background:#070506;color:#fff;font-family:Archivo,Arial,sans-serif;font-variation-settings:'wdth' 108}
.d-scene canvas{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
.su{position:absolute;inset:0;display:flex;flex-direction:column;padding:18px 20px 0;opacity:0;transition:opacity .28s}.su.on{opacity:1}
.su h2{margin:0;font-size:22px;line-height:1.15;font-variation-settings:'wght' 650,'wdth' 112;letter-spacing:-.01em}
.su .sub{font-size:16px;color:#e9dfe0;margin:4px 0 0;display:flex;justify-content:space-between}
.lmp{display:flex;gap:10px;margin-top:14px}.lmp i{width:16px;height:16px;border-radius:50%;background:rgba(255,255,255,.22);transition:background .3s,transform .5s cubic-bezier(.2,2,.4,1)}.lmp i.on{background:#fff;transform:scale(1.25)}
.zone{flex:1;touch-action:none;cursor:ew-resize}
.set{list-style:none;margin:0 0 14px;padding:0}.set button{width:100%;min-height:47px;display:grid;grid-template-columns:22px 1fr auto;align-items:center;text-align:left;font-size:18px;gap:10px;font-variation-settings:'wght' 520,'wdth' 108}
.set i{width:12px;height:12px;border-radius:50%;background:var(--h)}.set em{font-style:normal;font-variation-settings:'wght' 700,'wdth' 108}
.cta{height:64px;border-radius:32px;background:#fff;color:#120b0c;font-size:19px;font-variation-settings:'wght' 750,'wdth' 112;flex:none;width:100%;transition:transform .15s}.cta:active,.rnd:active{transform:scale(.95)}
.snav{flex:none;height:64px;display:flex;justify-content:space-between;align-items:center;font-size:16px;color:#d9cfd1}.snav button{height:48px;min-width:44px;position:relative;font-variation-settings:'wght' 520,'wdth' 104}.snav [aria-current]{color:#fff;font-variation-settings:'wght' 800,'wdth' 104}
.row{display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;font-size:17px}.rnd{width:60px;height:60px;border-radius:50%;border:2px solid rgba(255,255,255,.75);position:relative;transition:transform .15s}.rnd::before,.rnd[data-d='1']::after{content:'';position:absolute;left:50%;top:50%;width:22px;height:3px;margin:-1.5px 0 0 -11px;background:#fff}.rnd[data-d='1']::after{transform:rotate(90deg)}
.bulbs{display:flex;height:52px;align-items:center;justify-content:space-between;touch-action:none}.bulbs i{width:15px;height:15px;border-radius:50%;background:#fff;opacity:.2;transition:opacity .2s,transform .35s cubic-bezier(.2,2,.4,1);transform:scale(.6)}.bulbs i.on{opacity:1;transform:none}
.two{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:22px}.two button{height:62px;border-radius:31px;font-size:18px;font-variation-settings:'wght' 700,'wdth' 110;border:2px solid rgba(255,255,255,.75)}.two button:last-child{background:#fff;color:#120b0c}
.mac{position:absolute;text-align:center;transform:translate(-50%,-50%);font-size:16px;line-height:1.15;font-variation-settings:'wght' 600,'wdth' 105;text-shadow:0 0 10px rgba(0,0,0,.45)}.mac strong{display:block;font-size:27px;font-weight:inherit;font-variation-settings:'wght' 800,'wdth' 110}
.fds{display:flex;gap:10px;overflow-x:auto;margin:0 -20px 8px;padding:0 20px;scrollbar-width:none}.fds button{flex:none;height:52px;padding:0 18px;border-radius:26px;border:2px solid rgba(255,255,255,.7);font-size:16px;font-variation-settings:'wght' 620,'wdth' 106}
.mus{flex:1;display:flex;flex-direction:column;margin-top:12px}.mus div{flex:1;display:flex;align-items:center;gap:12px;font-size:20px;font-variation-settings:'wght' 720,'wdth' 112;text-shadow:0 1px 8px rgba(0,0,0,.6)}.mus b{font-weight:inherit;min-width:30px}`;
  const H = { Pectoraux: [1, .1, .2], 'Épaules': [1, .36, .05], Triceps: [1, .72, .16], Dos: [.08, .36, 1], Biceps: [.05, .75, .85], Quadriceps: [.12, .85, .3], Ischios: [.5, .85, .1], Fessiers: [.95, .2, .6], Mollets: [.35, .4, 1], Abdos: [.85, .85, .95] };
  const css3 = (c) => `rgb(${c.map(v => Math.round(255 * Math.pow(v, .6))).join(' ')})`;
  const FS = `precision highp float;uniform vec2 R;uniform float T;uniform sampler2D M;uniform vec4 B[10];uniform vec4 C[10];uniform vec4 D[3];uniform vec3 E[3];uniform vec4 L;uniform vec3 K;uniform vec2 G;
float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
void main(){vec2 p=vec2(gl_FragCoord.x,R.y-gl_FragCoord.y)/R.x;float asp=R.y/R.x;vec3 c=vec3(.006,.003,.004);
float z=.35+1.05*(.6*n(p*2.6+vec2(T*.09,-T*.05))+.4*n(p*6.1-vec2(T*.07,T*.11)));
for(int i=0;i<10;i++){vec4 b=B[i];if(C[i].r+C[i].g+C[i].b<.004)continue;vec2 d=p-b.xy,u=vec2(sin(b.z),cos(b.z));float t=dot(d,u),s=d.x*u.y-d.y*u.x,w=.012+max(t,0.)*b.w;float e=s/w;
c+=C[i].rgb*exp(-e*e*1.7)*smoothstep(-.02,.05,t)*smoothstep(C[i].a+.22,C[i].a-.3,t)*z*(.5+.7/(1.+t*3.5));}
for(int i=0;i<3;i++){if(D[i].w<.004)continue;float d=length(p-D[i].xy)/max(D[i].z,.001);c+=E[i]*D[i].w*(smoothstep(1.02,.93,d)*(.62+.25*d)+.10*exp(-max(d-1.,0.)*5.))*(.8+.25*z);}
if(L.w>.004){vec2 dl=(L.xy-p)*L.z/30.;vec2 q=p+dl*h(gl_FragCoord.xy+fract(T)*7.);float a=0.,w=1.;for(int i=0;i<30;i++){vec2 u=vec2(q.x,q.y/asp);a+=texture2D(M,u).a*w*step(0.,u.x)*step(u.x,1.)*step(0.,u.y)*step(u.y,1.);w*=.957;q+=dl;}
c+=K*a/30.*L.w*(.45+.75*z);}
c*=1.-G.y*smoothstep(G.x*asp,(G.x+.13)*asp,p.y);c=1.-exp(-c*1.7);c=pow(c,vec3(.78));c+=(h(gl_FragCoord.xy+T)-.5)/110.;gl_FragColor=vec4(c,1);}`;
  const NAV = [['home', 'Jour'], ['session', 'Séance'], ['food', 'Repas'], ['volume', 'Muscles']];

  DIR.scene = {
    notes: { t: 'Le chiffre est un projecteur', p: 'La charge est une lumière qui traverse les lettres et balaie la brume. Chaque groupe musculaire a sa couleur de projecteur. Glisse le doigt sur le chiffre : la lampe te suit.',
      l: [['Ce qui bouge', 'Les faisceaux et la brume, calculés en direct. À la validation, la lampe pousse à fond. Le repos est une lampe qui traverse la scène de gauche à droite.'], ['Son atout', 'La plus spectaculaire, et la plus proche de ton univers live. Côté repas, trois lumières se mélangent : assiette équilibrée, le centre devient blanc.'], ['Son risque', 'Fond noir obligatoire, donc peu lisible en plein soleil. La carte graphique travaille en continu, ce qui coûte de la batterie.']] },
    mount(root, api) {
      root.innerHTML = `<style>${css}</style><canvas></canvas><canvas></canvas><div class="su"></div>`;
      const [gc, tc] = $$('canvas', root); let ui = $('.su', root), W = root.clientWidth, HT = root.clientHeight, asp = HT / W, dead = false, stop = null, busy = false, mode = 'home', T = 3, shade = 0;
      const gl = gc.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' }), tx = tc.getContext('2d'), sm = document.createElement('canvas'), sx = sm.getContext('2d', { willReadFrequently: false });
      const dpr = Math.min(3, devicePixelRatio || 1); tc.width = W * dpr; tc.height = HT * dpr; gc.width = Math.round(W * Math.min(1, dpr)); gc.height = Math.round(HT * Math.min(1, dpr)); sm.width = 512; sm.height = Math.round(512 * asp);
      let U = {}, tex;
      if (gl) { const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(o)); return o; }, P = gl.createProgram(); gl.attachShader(P, sh(gl.VERTEX_SHADER, 'attribute vec2 a;void main(){gl_Position=vec4(a,0,1);}')); gl.attachShader(P, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(P); gl.useProgram(P);
        gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); const a = gl.getAttribLocation(P, 'a'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0); ['R', 'T', 'M', 'B', 'C', 'D', 'E', 'L', 'K', 'G'].forEach(k => U[k] = gl.getUniformLocation(P, k));
        tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex); [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]].forEach(([k, v]) => gl.texParameteri(gl.TEXTURE_2D, k, v)); gl.viewport(0, 0, gc.width, gc.height); }
      // Lampes : chaque valeur glisse vers sa cible, avec un départ décalé pour un allumage en cascade.
      const bm = Array.from({ length: 10 }, () => ({ v: [.5, -.05, 0, .12, 0, 0, 0, 2], to: [.5, -.05, 0, .12, 0, 0, 0, 2], d: 0, sw: 0 })), dc = [0, 1, 2].map(() => ({ x: .5, y: 1, r: new Spring(0, 80, 9), i: 0, ti: 0 }));
      const lx = new Spring(.5, 60, 9), ly = new Spring(.2, 60, 12), pw = new Spring(0, 40, 10), len = new Spring(.8, 40, 10), K = [1, 1, 1], Kt = [1, 1, 1];
      const lamp = (i, o, delay = 0) => { const b = bm[i]; b.to = o || [b.to[0], b.to[1], b.to[2], b.to[3], 0, 0, 0, b.to[7]]; b.d = delay; b.sw = 0; if (o && b.v[4] + b.v[5] + b.v[6] < .02) { b.v[0] = o[0]; b.v[1] = o[1]; b.v[2] = o[2]; b.v[3] = o[3]; b.v[7] = o[7]; } };
      const colr = (c, k) => c.map(v => v * k), tint = (c) => { Kt[0] = c[0]; Kt[1] = c[1]; Kt[2] = c[2]; };
      // Découpe lumineuse : le même tracé sert au chiffre net et à la texture que la lumière traverse.
      function gobo(lines) { for (const [c, k] of [[tx, dpr], [sx, 512 / W]]) { c.setTransform(k, 0, 0, k, 0, 0); c.clearRect(0, 0, W, HT); c.fillStyle = '#fff'; c.textAlign = 'left'; c.textBaseline = 'alphabetic'; for (const l of lines) { c.font = `${l.w || 850} expanded 100px Archivo`; const m = c.measureText(l.t), l0 = m.actualBoundingBoxLeft, mw = l0 + m.actualBoundingBoxRight, mh = c.measureText('H0').actualBoundingBoxAscent; const s = Math.min(l.W / mw, l.H / mh), sxx = Math.min(l.W / mw, s * 1.18); c.save(); c.translate(W / 2 - mw * sxx / 2 + l0 * sxx, l.y + (l.H + mh * s) / 2); c.scale(sxx, s); c.fillText(l.t, 0, 0); c.restore(); } }
        if (gl) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sm); kick(); }
      const fb = new Float32Array(40), fc = new Float32Array(40), fd = new Float32Array(12), fe = new Float32Array([1, .06, .08, .06, .85, .16, .1, .2, 1]);
      function frame(dt) { if (dead) return false; T += dt; const m = RM ? 1 : 1 - Math.exp(-dt * 6);
        bm.forEach((b, i) => { if ((b.d -= dt) <= 0 || RM) for (let j = 0; j < 8; j++) b.v[j] += (b.to[j] - b.v[j]) * m; const sw = RM ? 0 : (b.sw || .045) * Math.sin(T * (b.sw ? 1.7 : .55) + i * 1.9); fb.set([b.v[0], b.v[1], b.v[2] + (mode === 'volume' ? 0 : sw), b.v[3]], i * 4); fc.set([b.v[4], b.v[5], b.v[6], b.v[7]], i * 4); });
        [lx, ly, pw, len].forEach(s => s.step(dt)); dc.forEach((d, i) => { d.r.step(dt); d.i += (d.ti - d.i) * m; fd.set([d.x, d.y, d.r.x, d.i], i * 4); }); for (let j = 0; j < 3; j++) K[j] += (Kt[j] - K[j]) * m;
        if (gl) { gl.uniform2f(U.R, gc.width, gc.height); gl.uniform1f(U.T, RM ? 3 : T); gl.uniform4fv(U.B, fb); gl.uniform4fv(U.C, fc); gl.uniform4fv(U.D, fd); gl.uniform3fv(U.E, fe); gl.uniform4f(U.L, lx.x + (RM ? 0 : Math.sin(T * .7) * .05), ly.x, len.x, Math.max(0, pw.x)); gl.uniform3fv(U.K, K); shade += ((mode === 'home' ? .72 : mode === 'session' ? .74 : 0) - shade) * m; gl.uniform2f(U.G, mode === 'home' ? .36 : .52, shade); gl.drawArrays(gl.TRIANGLES, 0, 3); }
        return !RM; }
      let off = null; const kick = () => { if (RM) Loop.add(frame); else if (!off) off = Loop.add(frame); };
      const Hh = (kg) => clamp((kg - 6) / 34, .05, 1), col = () => H[EX[S.ex].m];
      const nav = (s) => `<nav class="snav">${NAV.map(([k, l]) => `<button data-go="${k}" ${k === s ? 'aria-current="page"' : ''}>${l}</button>`).join('')}</nav>`;
      const box = () => { const z = $('.zone', ui), r = z.getBoundingClientRect(), o = root.getBoundingClientRect(); return { y: r.top - o.top, h: r.height }; };
      function kgGobo() { const b = box(), h = Math.min(b.h * .74, 250); gobo([{ t: String(S.kg), W: W * .86, H: h, y: b.y + (b.h - h) / 2 - 4 }]); pw.to = lerp(4.5, 10, Hh(S.kg)); len.to = lerp(.75, .95, Hh(S.kg)); ly.to = (b.y + b.h * .32) / W; }
      const V = {
        home() {
          ui.innerHTML = `<h2>Push A</h2><p class="sub"><span>Mardi 22 décembre</span><span>51 min</span></p><div class="zone"></div><ul class="set">${EX.map((e, i) => `<li><button data-ex="${i}"><i style="--h:${css3(H[e.m])}"></i><span>${e.s}</span><em>${e.kg} kg</em></button></li>`).join('')}</ul><button class="cta">Commencer</button>${nav('home')}`;
          const b = box(); gobo([{ t: 'PUSH', W: W * .9, H: b.h * .56, y: b.y + b.h * .22 }]); tint([1, .14, .2]); lx.to = .5; ly.to = (b.y + b.h * .3) / W; pw.to = 8; len.to = .85;
          EX.forEach((e, i) => { const x = (i + .5) / 6; lamp(i, [x, -.06, (.5 - x) * .9, .10, ...colr(H[e.m], .28 + .5 * Hh(e.kg)), 1.5], .15 + i * .09); });
          drag($('.zone', ui), (dx, dy, f, e) => { const r = root.getBoundingClientRect(); lx.to = (e.clientX - r.left) / W; ly.to = (e.clientY - r.top) / W; }, () => { lx.to = .5; });
        },
        session() {
          const e = EX[S.ex]; ui.innerHTML = `<h2>${e.n}</h2><p class="sub"><span>${e.sets} séries de ${e.r}</span><span>Avant : ${e.last}</span></p><div class="lmp">${Array.from({ length: e.sets }, (_, i) => `<i class="${i < S.done ? 'on' : ''}"></i>`).join('')}</div><div class="zone"></div>
            <div class="row"><button class="rnd" data-d="-1" aria-label="Moins lourd"></button><span>${e.unit}</span><button class="rnd" data-d="1" aria-label="Plus lourd"></button></div><div class="bulbs" aria-hidden="true">${'<i></i>'.repeat(15)}</div><div class="row"><span class="rl"></span></div><button class="cta">Série ${S.done + 1} faite</button>${nav('session')}`;
          tint(col()); lx.to = .5; kgGobo(); [[.06, .5], [.94, -.5]].forEach(([x, a], i) => lamp(i, [x, -.06, a, .13, ...colr(col(), .75), 1.9], i * .12)); lamp(2, [.5, -.06, 0, .2, ...colr(col(), .4), 1.5], .3);
          let k0; const o = root.getBoundingClientRect(); drag($('.zone', ui), (dx, dy, f, ev) => { if (f) k0 = S.kg; lx.to = (ev.clientX - o.left) / W; const t = clamp(k0 + Math.round((dx - dy) / 26) * e.step, 4, 50); if (t !== S.kg) { S.kg = t; kgGobo(); } }, () => { lx.to = .5; });
          const bl = $('.bulbs', ui), reps = () => { $$('i', bl).forEach((b, i) => b.classList.toggle('on', i < S.reps)); $('.rl', ui).textContent = S.reps + ' répétitions'; }; drag(bl, (a, b, f, ev) => { const r = bl.getBoundingClientRect(); S.reps = clamp(Math.ceil((ev.clientX - r.left) / r.width * 15), 1, 15); reps(); }); setTimeout(reps, 80);
        },
        food() {
          ui.innerHTML = `<h2>Mangé aujourd’hui</h2><p class="sub"><span>sur ${GOALS.k.toLocaleString('fr-FR')} kcal</span></p><div class="zone"></div><div class="fds">${FOODS.map((f, i) => `<button data-eat="${i}">+ ${f[0]}</button>`).join('')}</div>${nav('food')}`;
          const b = box(), cx = W / 2, cy = b.y + b.h * .66, d = W * .165; [[0, -1], [-.87, .5], [.87, .5]].forEach((v, i) => { const x = cx + v[0] * d, y = cy + v[1] * d; dc[i].x = x / W; dc[i].y = y / W; ui.insertAdjacentHTML('beforeend', `<div class="mac" style="left:${cx + v[0] * d * 1.95}px;top:${cy + v[1] * d * 1.75}px"><strong></strong>${['Protéines', 'Glucides', 'Lipides'][i]}</div>`); });
          tint([.9, .9, 1]); ui.feed = () => { const q = pct(); dc.forEach((o, i) => { o.r.to = .12 + .19 * Math.sqrt(Math.min(1.1, q[i])); o.ti = .95; }); $$('.mac strong', ui).forEach((s, i) => s.textContent = [S.p, S.c, S.f][i] + ' g'); const h = b.h * .17; gobo([{ t: Math.round(kcal()).toLocaleString('fr-FR').replace(/\s/g, ' '), W: W * .8, H: h, y: b.y + 14, w: 800 }]); }; ui.feed(); lx.to = .5; ly.to = (b.y + 20) / W; pw.to = 2; len.to = .8; if (RM) kick();
        },
        volume() {
          ui.innerHTML = `<h2>Cette semaine</h2><p class="sub"><span>séries par muscle</span></p><div class="mus">${VOL.map(([m, n]) => `<div><b>${n}</b>${m}</div>`).join('')}</div>${nav('volume')}`; tx.clearRect(0, 0, W * dpr, HT * dpr); pw.to = 0; const o = root.getBoundingClientRect();
          $$('.mus div', ui).forEach((d, i) => { const r = d.getBoundingClientRect(), y = (r.top - o.top + r.height / 2) / W; lamp(i, [-.06, y, Math.PI / 2, .035, ...colr(H[VOL[i][0]], .55 + .06 * VOL[i][1]), .12 + VOL[i][1] / 16 * .95], .1 + i * .07); }); kick();
        },
      };
      function show(s) { mode = s; ui.classList.remove('on'); const o = ui; ui = document.createElement('div'); ui.className = 'su'; o.replaceWith(ui); for (let i = 0; i < 10; i++) lamp(i); dc.forEach(d => { d.ti = 0; d.r.to = 0; }); pw.x *= .3; V[s](); requestAnimationFrame(() => requestAnimationFrame(() => ui.classList.add('on'))); }
      async function done() { if (busy) return; busy = true; const r = validate(); const i = $$('.lmp i', ui)[S.done - 1]; if (i) i.classList.add('on'); pw.v = 190; len.v = 3; bm.slice(0, 3).forEach(b => { b.v[4] *= 2.6; b.v[5] *= 2.6; b.v[6] *= 2.6; }); try { navigator.vibrate && navigator.vibrate(18); } catch (e) {} await wait(620); if (r.pr) await record(); rest(); }
      function rest() { if (stop || dead) return; busy = true; const old = ui; ui = document.createElement('div'); ui.className = 'su'; old.replaceWith(ui); mode = 'rest'; ui.innerHTML = `<h2>Repos</h2><p class="sub"><span>${S.done >= EX[S.ex].sets ? 'Ensuite : ' + EX[(S.ex + 1) % EX.length].n : `Ensuite : série ${S.done + 1}, ${S.kg} kg`}</span></p><div class="zone"></div><div class="two"><button data-r="add">+15 s</button><button data-r="skip">Passer</button></div>`; requestAnimationFrame(() => ui.classList.add('on')); for (let i = 0; i < 10; i++) lamp(i);
        const b = box(), h = 150, y = b.y + b.h * .42; let left = REST, tot = REST, last = ''; pw.to = 9; const warm = col();
        const tick = (dt) => { if (dead) return false; left -= dt * SPEED; const p = 1 - clamp(left / tot, 0, 1), t = mmss(Math.max(0, Math.ceil(left))); if (t !== last) { last = t; gobo([{ t, W: W * .88, H: h, y }]); } lx.to = -.1 + p * 1.2; ly.to = (y - 30) / W - Math.sin(p * Math.PI) * .45; len.to = .9; tint([lerp(.1, warm[0], p * p), lerp(.3, warm[1], p * p), lerp(1, warm[2], p * p)]); pw.to = lerp(6, 11, p); if (left <= 0) { stop && stop(); return false; } return true; };
        const offT = Loop.add(tick); stop = () => { offT(); stop = null; nextIfDone(); busy = false; pw.v = 120; show('session'); }; ui.addEventListener('click', e => { const a = e.target.dataset.r; if (a === 'skip') stop && stop(); if (a === 'add') { left += 15; tot = Math.max(tot, left); } }); }
      function record() { return new Promise(res => { mode = 'pr'; const old = ui; ui = document.createElement('div'); ui.className = 'su'; old.replaceWith(ui); ui.innerHTML = '<div class="zone"></div>'; ui.setAttribute('aria-label', `Nouveau record, ${S.kg} kilos`); const n = Object.values(H); gobo([{ t: String(S.kg), W: W * .9, H: 230, y: HT * .3 }, { t: 'RECORD', W: W * .9, H: 56, y: HT * .3 + 254 }]); tint([1, .2, .1]); pw.to = 5.5; pw.v = 40; len.to = 1; ly.to = HT * .42 / W;
        bm.forEach((b, i) => { const top = i % 2 === 0, x = (i + .5) / 10; lamp(i, [x, top ? -.06 : asp + .06, top ? (.5 - x) * .8 : Math.PI + (x - .5) * .8, .055, ...colr(n[i], .6), 2.6], i * .06); b.sw = RM ? 0 : .55; }); let t = 0; const o = Loop.add(dt => { t += dt; lx.to = .5 + Math.sin(t * 1.9) * .42; return mode === 'pr'; }); let end = false; const close = () => { if (end) return; end = true; o(); mode = 'x'; res(); }; ui.addEventListener('click', close); setTimeout(close, 4200); kick(); }); }
      const click = (e) => { const b = e.target.closest('button'); if (!b || busy) return; if (b.dataset.go) { if (b.dataset.go !== S.scr) api.go(b.dataset.go); } else if (b.dataset.ex) { pick(+b.dataset.ex); api.go('session'); } else if (b.dataset.d) { bump(+b.dataset.d); lx.v = +b.dataset.d * 5; pw.v = 60; kgGobo(); } else if (b.dataset.eat) { eat(+b.dataset.eat); pw.v = 50; ui.feed(); } else if (b.classList.contains('cta')) S.scr === 'home' ? api.go('session') : done(); };
      root.addEventListener('click', click); show('home'); kick();
      return { go: show, rest, pr: async () => { if (busy) return; busy = true; await record(); busy = false; if (!dead) show('session'); }, off() { dead = true; stop = null; root.removeEventListener('click', click); Loop.subs.clear(); const x = gl && gl.getExtension('WEBGL_lose_context'); x && x.loseContext(); } };
    },
  };
}
