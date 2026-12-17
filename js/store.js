/* store.js — Persistance IndexedDB + état applicatif en mémoire.
   Tout est local (aucun backend). On charge tout en mémoire au boot pour un rendu
   synchrone fluide, on persiste en asynchrone. Stores : exercises, sessions, meta. */
(function () {
  const DB_NAME = 'chrono-musculation';
  const DB_VERSION = 2;
  const PROGRAMS_VERSION = 3; // ↑ à incrémenter quand le contenu des programmes intégrés change

  function openDB() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains('exercises')) db.createObjectStore('exercises', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('sessions')) db.createObjectStore('sessions', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta', { keyPath: 'key' });
        if (!db.objectStoreNames.contains('body')) db.createObjectStore('body', { keyPath: 'id' }); // v2 : suivi corporel
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  let db = null;
  function tx(store, mode) { return db.transaction(store, mode).objectStore(store); }
  function reqP(r) { return new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); }
  function getAll(store) { return reqP(tx(store, 'readonly').getAll()); }
  // Le succès d'une requête ne garantit pas la validation de la transaction.
  function write(stores, apply) {
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(stores, 'readwrite');
      transaction.oncomplete = () => resolve();
      transaction.onabort = () => reject(transaction.error || new Error('Écriture annulée'));
      try { apply(name => transaction.objectStore(name)); }
      catch (err) { transaction.abort(); reject(err); }
    });
  }
  function put(store, val) { return write([store], get => get(store).put(val)); }
  function del(store, key) { return write([store], get => get(store).delete(key)); }
  function saveMeta(values) {
    return write(['meta'], get => {
      for (const [key, value] of Object.entries(values)) get('meta').put({ key, value });
    });
  }
  function getMeta(key) { return reqP(tx('meta', 'readonly').get(key)); }
  function putMeta(key, value) { return put('meta', { key, value }); }

  // ---- État en mémoire (source de vérité pour le rendu) ----
  const State = {
    exercises: [],          // liste complète (base + custom), archived inclus
    sessions: [],           // historique loggé (ordre chrono croissant)
    settings: null,
    programs: {},           // bibliothèque : { programId -> séances éditables }
    draft: null,            // séance en cours, persistée dans meta
    goals: [],              // objectifs (meta 'goals')
    energy: { days: {} },   // journal énergie (meta 'energy')
    food: { days: {}, custom: [], favs: [], recents: [] }, // journal alimentaire (meta 'food')
  };

  function exMap() { const m = {}; State.exercises.forEach(e => m[e.id] = e); return m; }
  State.ex = (id) => State.exercises.find(e => e.id === id);

  function defaultSettings() {
    return {
      onboarded: false,
      profile: {},           // objectif, expérience, etc. (rempli à l'onboarding)
      plans: [],             // plans "si-alors" : [{ id, day, time, anchor }]
      programId: 'ppl6',     // programme actif dans la bibliothèque
      customPrograms: [],    // programmes créés par l'utilisateur (métadonnées)
      mode: 6,               // conservé pour la logique de repli fatigue (PPL↔U/L)
      restByRole: { compound: 150, isolation: 90 },
      increments: { 'haltère': 2, 'barre': 2.5, 'câble': 2.5, 'machine': 5, 'poids du corps': 1 },
      barWeight: 20,
      plates: [25, 20, 15, 10, 5, 2.5, 1.25],
      reminderTime: null,
      startDate: new Date().toISOString(),
      rotation: { queue: [], cyclePos: 0, programId: 'ppl6' },
      deload: { lastDeloadDate: new Date().toISOString(), active: false, activeUntil: null },
      cardioDefault: { duration: 25, incline: 8, speed: 5.5 },
    };
  }

  // Clone des templates de programme (blocks -> objets {exId,sets}) pour édition persistante.
  function seedProgram(src) {
    return src.map(t => ({
      id: t.id, name: t.name, code: t.code, focus: t.focus, note: t.note || '',
      droppedFromSixDay: t.droppedFromSixDay || null,
      blocks: t.blocks.map(([exId, sets]) => ({ exId, sets })),
    }));
  }

  function buildQueue(order, cyclePos, n = 8) {
    const q = [], ids = (order || []).map(t => t.id);
    if (!ids.length) return { queue: [], cyclePos: 0 };
    let p = cyclePos % ids.length;
    for (let i = 0; i < n; i++) { q.push(ids[p]); p = (p + 1) % ids.length; }
    return { queue: q, cyclePos: p };
  }

  async function load() {
    db = await openDB();
    let exs = await getAll('exercises');
    if (!exs.length) {
      // premier lancement : seed
      exs = DATA.BASE_EXERCISES.map(e => ({ ...e, custom: false, archived: false }));
      for (const e of exs) await put('exercises', e);
    }
    State.exercises = exs;

    State.sessions = (await getAll('sessions')).sort((a, b) => a.date.localeCompare(b.date));
    State.body = (await getAll('body')).sort((a, b) => a.date.localeCompare(b.date));

    let s = (await getMeta('settings'))?.value;
    const firstRun = !s;
    if (!s) { s = defaultSettings(); await putMeta('settings', s); }
    // migration douce des clés manquantes
    State.settings = Object.assign(defaultSettings(), s);
    // Utilisateur déjà installé (avant l'onboarding) : ne pas lui réimposer l'intro.
    if (!firstRun && s.onboarded === undefined) State.settings.onboarded = true;
    // Migration mode → programId pour les installations antérieures à la bibliothèque.
    if (!s.programId) State.settings.programId = State.settings.mode === 4 ? 'ul4' : 'ppl6';

    // Bibliothèque de programmes (éditable, persistée), versionnée pour recevoir les
    // mises à jour de contenu des programmes intégrés (nouveaux programmes, notes, exos).
    let progs = (await getMeta('programs'))?.value;
    const pv = (await getMeta('programsVersion'))?.value || 0;
    // Réordonner les blocs d'origine sans remplacer les séries, les notes ou le nom.
    if (progs && pv === 2) {
      const oldOrder = {
        pushA: 'inclineDbPress,flatDbPress,cableFly,lateralRaiseDb,triPushdownRope,triOverheadDb',
        legsB: 'rdl,hipThrust,lyingLegCurl,bulgarianSplit,seatedCalf,cableCrunch',
        upperA: 'inclineDbPress,latPulldownWide,dbRow,lateralRaiseDb,cableRowClose,triPushdownRope,dbCurlSupine',
        p5_push: 'inclineDbPress,dbShoulderPress,machineBenchPress,cableLateralRaise,triPushdownRope,dipsOrPushdown',
        p3_push: 'inclineDbPress,dbShoulderPress,chestPressMachine,cableLateralRaise,triPushdownRope,triOverheadDb',
      };
      for (const pr of DATA.PROGRAMS) for (const t of progs[pr.id] || []) {
        if (oldOrder[t.id] !== t.blocks.map(b => b.exId).join(',')) continue;
        const order = pr.sessions.find(x => x.id === t.id)?.blocks;
        const sorted = order?.map(([id]) => t.blocks.find(b => b.exId === id));
        if (sorted?.length === t.blocks.length && sorted.every(Boolean)) t.blocks = sorted;
      }
    }
    if (!progs || pv < PROGRAMS_VERSION) {
      progs = progs || {};
      progs.ppl6 ||= (await getMeta('program6'))?.value;
      progs.ul4 ||= (await getMeta('program4'))?.value;
      for (const pr of DATA.PROGRAMS) progs[pr.id] ||= seedProgram(pr.sessions);
      await saveMeta({ programs: progs, programsVersion: PROGRAMS_VERSION });
    }
    State.programs = progs;

    State.draft = (await getMeta('draft'))?.value || null;
    State.goals = (await getMeta('goals'))?.value || [];
    State.energy = (await getMeta('energy'))?.value || { days: {} };
    State.food = Object.assign({ days: {}, custom: [], favs: [], recents: [] }, (await getMeta('food'))?.value || {});

    // init file d'attente rotation si vide ou programme incohérent
    const rot = State.settings.rotation;
    if (!rot.queue.length || rot.programId !== State.settings.programId) {
      const built = buildQueue(currentOrder(), rot.cyclePos || 0);
      rot.queue = built.queue; rot.cyclePos = built.cyclePos; rot.programId = State.settings.programId;
      await saveSettings();
    }
  }

  function currentOrder() { return State.programs[State.settings.programId] || State.programs['ppl6']; }
  function templateById(id) {
    const cur = currentOrder(); const t = cur.find(x => x.id === id); if (t) return t;
    for (const k in State.programs) { const f = State.programs[k].find(x => x.id === id); if (f) return f; }
    return null;
  }
  function allPrograms() { return DATA.PROGRAMS.concat(State.settings.customPrograms || []); }
  function activeProgram() { return allPrograms().find(p => p.id === State.settings.programId) || DATA.PROGRAMS[0]; }

  // ---- Persistance ----
  const saveSettings = () => putMeta('settings', State.settings);
  const saveProgram = () => putMeta('programs', State.programs);
  const saveExercise = (e) => put('exercises', e);
  const saveSession = (s) => put('sessions', s);
  const saveDraft = () => putMeta('draft', State.draft);
  const clearDraft = () => { State.draft = null; return putMeta('draft', null); };
  const saveBody = (entry) => put('body', entry);
  const saveGoals = () => putMeta('goals', State.goals);
  const saveEnergy = () => putMeta('energy', State.energy);
  const saveFood = () => putMeta('food', State.food);
  const deleteSession = (id) => del('sessions', id);

  // ---- Rotation (suit l’usage, pas le calendrier) ----
  function refillQueue() {
    const rot = State.settings.rotation, ids = (currentOrder() || []).map(t => t.id);
    if (!ids.length) { rot.queue = []; return; }
    while (rot.queue.length < 8) { rot.queue.push(ids[rot.cyclePos % ids.length]); rot.cyclePos = (rot.cyclePos + 1) % ids.length; }
  }
  function upcoming(n = 4) { refillQueue(); return State.settings.rotation.queue.slice(0, n).map(templateById); }
  function todayTemplate() { refillQueue(); const id = State.settings.rotation.queue[0]; return id ? templateById(id) : null; }

  function consumeRotation(doneTemplateId) {
    const rot = State.settings.rotation;
    const i = rot.queue.indexOf(doneTemplateId);
    if (i >= 0) rot.queue.splice(i, 1); else rot.queue.shift();
    refillQueue();
  }

  async function advanceRotation(doneTemplateId) {
    consumeRotation(doneTemplateId);
    await saveSettings();
  }

  async function finishSession(session) {
    const previous = State.settings.rotation;
    State.settings.rotation = { ...previous, queue: previous.queue.slice() };
    try {
      consumeRotation(session.templateId);
      await write(['meta', 'sessions'], get => {
        get('sessions').add(session);
        get('meta').put({ key: 'settings', value: State.settings });
        get('meta').put({ key: 'draft', value: null });
      });
      State.sessions.push(session);
      State.draft = null;
    } catch (error) {
      State.settings.rotation = previous;
      throw error;
    }
  }

  // Réordonnancement ponctuel : "aujourd'hui je fais X" (la séance en tête se décale d'un cran).
  async function bumpToFront(templateId) {
    const rot = State.settings.rotation;
    const i = rot.queue.indexOf(templateId);
    if (i > 0) { rot.queue.splice(i, 1); rot.queue.unshift(templateId); }
    else if (i < 0) rot.queue.unshift(templateId);
    refillQueue(); await saveSettings();
  }

  async function rebuildRotation() {
    const rot = State.settings.rotation;
    const built = buildQueue(currentOrder(), 0);
    rot.queue = built.queue; rot.cyclePos = built.cyclePos; rot.programId = State.settings.programId;
    await saveSettings();
  }

  // Change de programme actif. Historique intact, rotation reconstruite, aucune donnée perdue.
  async function setProgram(id) {
    if (!State.programs[id] || State.settings.programId === id) return;
    if (!State.programs[id].length) return 'empty'; // un programme sans séance ne peut pas être actif
    State.settings.programId = id;
    const meta = allPrograms().find(p => p.id === id);
    // NB : les programmes perso n'ont pas de `sessions` dans leurs métadonnées → on
    // compte les séances réellement stockées.
    State.settings.mode = id === 'ul4' ? 4 : id === 'ppl6' ? 6 : (State.programs[id] || []).length || 6;
    await rebuildRotation();
    await saveSettings();
  }
  // ---- Création / duplication / suppression (programmes et séances) ----
  async function createProgram(name) {
    const id = 'cp_' + Date.now().toString(36);
    const meta = { id, name: name || 'Mon programme', days: 'sur mesure', mode: 'Programme personnalisé',
      desc: 'Ton programme, tes séances.', rationale: 'Programme créé par toi : ajoute tes séances, mets-y les exercices que tu veux et organise l’ordre. La rotation suit ensuite tes séances comme pour les programmes intégrés.', custom: true };
    (State.settings.customPrograms = State.settings.customPrograms || []).push(meta);
    State.programs[id] = [];
    await saveSettings(); await saveProgram();
    return id;
  }
  async function deleteProgram(id) {
    if (!(State.settings.customPrograms || []).some(p => p.id === id)) return; // intégrés non supprimables
    State.settings.customPrograms = State.settings.customPrograms.filter(p => p.id !== id);
    delete State.programs[id];
    if (State.settings.programId === id) { State.settings.programId = 'ppl6'; State.settings.mode = 6; await rebuildRotation(); }
    await saveSettings(); await saveProgram();
  }
  const newTplId = () => 't_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  async function addTemplate(programId, tpl) {
    const list = State.programs[programId]; if (!list) return null;
    const id = newTplId();
    list.push({ id, name: tpl.name || 'Nouvelle séance', code: tpl.code || 'PERSO', focus: tpl.focus || '', note: '', blocks: [] });
    await saveProgram(); if (programId === State.settings.programId) await rebuildRotation();
    return id;
  }
  async function duplicateTemplate(programId, tplId) {
    const list = State.programs[programId]; const src = list && list.find(t => t.id === tplId); if (!src) return null;
    const copy = JSON.parse(JSON.stringify(src)); copy.id = newTplId(); copy.name = src.name + ' (copie)';
    list.splice(list.indexOf(src) + 1, 0, copy);
    await saveProgram(); if (programId === State.settings.programId) await rebuildRotation();
    return copy.id;
  }
  async function removeTemplate(programId, tplId) {
    const list = State.programs[programId]; if (!list) return;
    const i = list.findIndex(t => t.id === tplId); if (i < 0) return;
    list.splice(i, 1);
    await saveProgram(); if (programId === State.settings.programId) await rebuildRotation();
  }

  // Compat : la logique de repli fatigue bascule PPL(6) ↔ Upper/Lower(4).
  async function setMode(mode) { await setProgram(mode === 4 ? 'ul4' : 'ppl6'); }

  function saveIntake(energy, entry) {
    return write(entry ? ['meta', 'body'] : ['meta'], get => {
      get('meta').put({ key: 'energy', value: energy });
      if (entry) get('body').put(entry);
    });
  }

  function prepareRestore(data) {
    const check = valid => { if (!valid) throw new Error('Sauvegarde incompatible'); };
    const record = x => x && typeof x === 'object' && !Array.isArray(x);
    const list = (a, test) => Array.isArray(a) && a.every(x => record(x) && test(x));
    const dated = x => typeof x.date === 'string' && Number.isFinite(Date.parse(x.date));
    const unique = a => a.every(x => (typeof x.id === 'string' && x.id.length) || Number.isFinite(x.id))
      && new Set(a.map(x => x.id)).size === a.length;
    check(data?._app === 'chronographe' && [1, 2].includes(data._version));
    if (data._version === 2) {
      check(data.programsVersion === PROGRAMS_VERSION);
      for (const k of ['body','goals','food','energy','draft','programs']) check(Object.hasOwn(data, k));
    }
    const { exercises, sessions, body = [], goals = [], energy = { days: {} }, food = { days: {} }, draft = null } = data;
    check(list(exercises, e => typeof e.name === 'string') && exercises.length && unique(exercises));
    const ids = new Set(exercises.map(x => x.id));
    const block = b => ids.has(b.exId) && list(b.sets, s => typeof s.done === 'boolean');
    check(list(sessions, s => dated(s) && list(s.entries, block)) && unique(sessions));
    check(list(body, b => dated(b) && (b.weight == null || Number.isFinite(+b.weight))) && unique(body));
    check(list(goals, g => ['lift', 'weight', 'waist', 'freq', 'volume'].includes(g.type)
      && Number.isFinite(Date.parse(g.createdAt))) && unique(goals));
    check(record(energy?.days) && Object.values(energy.days).every(d => record(d)
      && ['kcalIn', 'protein', 'steps', 'activeKcal'].every(k => d[k] == null || Number.isFinite(d[k]))));
    check(record(food?.days) && Object.values(food.days).every(a => list(a, e => typeof e.name === 'string')));
    for (const k of ['custom','favs','recents']) check(food[k] === undefined || Array.isArray(food[k]));
    if (food.custom) check(list(food.custom, f => typeof f.name === 'string' && record(f.per)));
    check(record(data.settings));
    const settings = { ...defaultSettings(), ...data.settings };
    check(record(settings.profile) && record(settings.increments) && record(settings.restByRole)
      && record(settings.cardioDefault) && record(settings.deload) && record(settings.rotation)
      && Array.isArray(settings.rotation.queue) && Array.isArray(settings.customPrograms)
      && Array.isArray(settings.plans) && Array.isArray(settings.plates));
    const programs = data.programs || (data._version === 1 && (data.program6 || data.program4)
      ? { ppl6: data.program6, ul4: data.program4 } : null);
    check(record(programs));
    for (const pr of DATA.PROGRAMS) {
      if (data._version === 1 && programs[pr.id] == null) programs[pr.id] = seedProgram(pr.sessions);
    }
    for (const templates of Object.values(programs)) {
      check(list(templates, t => typeof t.name === 'string' && list(t.blocks,
        b => ids.has(b.exId) && Number.isInteger(b.sets) && b.sets > 0)) && unique(templates));
    }
    const order = programs[settings.programId];
    check(Array.isArray(order) && order.length);
    if (!Number.isInteger(settings.rotation.cyclePos) || settings.rotation.cyclePos < 0 || !settings.rotation.queue.length || settings.rotation.queue.some(id => !order.some(t => t.id === id)))
      settings.rotation = { ...buildQueue(order, 0), programId: settings.programId };
    check(draft === null || (record(draft) && typeof draft.name === 'string' && list(draft.blocks, block) && record(draft.cardio)
      && Number.isFinite(Date.parse(draft.startedAt))));
    return { exercises, sessions, body, meta: { settings, programs, programsVersion: PROGRAMS_VERSION, goals, energy, food, draft } };
  }

  async function restore(data) {
    const snapshot = prepareRestore(data);
    await write(['exercises', 'sessions', 'body', 'meta'], get => {
      for (const name of ['exercises', 'sessions', 'body']) {
        const store = get(name);
        store.clear();
        snapshot[name].forEach(row => store.add(row));
      }
      get('meta').clear();
      for (const [key, value] of Object.entries(snapshot.meta)) get('meta').add({ key, value });
    });
  }

  window.Store = {
    PROGRAMS_VERSION, prepareRestore, restore, finishSession, saveMeta, saveIntake,
    load, State, exMap, currentOrder, templateById, activeProgram, allPrograms,
    createProgram, deleteProgram, addTemplate, duplicateTemplate, removeTemplate,
    saveSettings, saveProgram, saveExercise, saveSession, saveDraft, clearDraft, saveBody, saveGoals, saveEnergy, saveFood, deleteSession,
    upcoming, todayTemplate, advanceRotation, bumpToFront, setMode, setProgram, rebuildRotation,
    // accès direct pour import/export
    _put: put, _getAll: getAll, _putMeta: putMeta,
  };
})();
