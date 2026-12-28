// Salvataggio sul telefono (IndexedDB): nessun server, nessun account.
const Archivio = (() => {
  const dati = { giorni: {}, sedute: {}, alimenti: {}, garmin: {}, impostazioni: {} };
  const extra = { storico: {}, garminStorico: {}, misure: [], volumi: {} }; // arrivano dal file personale, mai dal codice
  const timer = {}, coda = {}, tolti = {}; // tolti: cosa hai cancellato e quando, così la sincronizzazione non lo riporta
  let collegamento = null;
  let db = null, avvisa = () => {}, stato = 'carico', errore = '', copia = 0, scrittura = Promise.resolve();

  const attendi = (r) => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  const finita = (t) => new Promise((ok, no) => { t.oncomplete = ok; t.onerror = t.onabort = () => no(t.error); });
  const colloca = (path, v) => { const [c, id] = path.split('/'); if (v) dati[c][id] = v; else delete dati[c][id]; };
  const valido = (path) => { const p = path.split('/'); return p.length === 2 && Object.hasOwn(dati, p[0]) && /^[\w.:~@+-]{1,80}$/.test(p[1]) && !['__proto__', 'constructor', 'prototype'].includes(p[1]); };

  function scrivi() { // tutto quello in coda, in una sola transazione
    scrittura = scrittura.then(async () => {
      const lista = Object.entries(coda); if (!lista.length || !db) return;
      lista.forEach(([p]) => delete coda[p]);
      try {
        const t = db.transaction('voci', 'readwrite'), s = t.objectStore('voci');
        lista.forEach(([p, v]) => { if (v === null) s.delete(p); else s.put(v, p); });
        await finita(t); errore = '';
      } catch (e) {
        lista.forEach(([p, v]) => { if (!(p in coda)) coda[p] = v; });
        errore = e && e.name === 'QuotaExceededError' ? 'Spazio finito sul telefono: le ultime modifiche non sono salvate.' : 'Non riesco a salvare. Non chiudere l’app e riprova.';
        setTimeout(scrivi, 5000);
      }
      if (errore) avvisa();
    });
    return scrittura;
  }
  function salva(path, v, dopo = 0) {
    const doc = JSON.parse(JSON.stringify({ ...v, t: Date.now() }));
    colloca(path, doc); coda[path] = doc;
    if (path in tolti) { delete tolti[path]; coda.tolti = { ...tolti }; }
    clearTimeout(timer[path]); if (dopo) timer[path] = setTimeout(scrivi, dopo); else scrivi();
  }
  function elimina(path) { colloca(path, null); clearTimeout(timer[path]); coda[path] = null; tolti[path] = Date.now(); coda.tolti = { ...tolti }; scrivi(); }

  async function apri(cambia) {
    avvisa = cambia;
    try {
      const r = indexedDB.open('bambs', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('voci');
      db = await attendi(r);
      const s = db.transaction('voci').objectStore('voci'), [k, v] = await Promise.all([attendi(s.getAllKeys()), attendi(s.getAll())]);
      k.forEach((p, i) => { if (p === 'copia') copia = v[i]; else if (p === 'tolti') Object.assign(tolti, v[i]); else if (p === 'collegamento') collegamento = v[i]; else if (p.startsWith('extra/')) extra[p.slice(6)] = v[i]; else if (valido(p)) colloca(p, v[i]); });
      stato = 'pronto';
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
    } catch { stato = 'assente'; }
    avvisa();
  }
  // la chiusura dell'app non deve perdere il testo appena scritto
  document.addEventListener('visibilitychange', () => { if (document.hidden) scrivi(); });
  addEventListener('pagehide', scrivi);

  const vuoto = () => Object.values(dati).every((c) => !Object.keys(c).length) && !Object.keys(extra.storico).length;
  const esporta = () => JSON.stringify({ app: 'bambs-does-gym', versione: 1, creato: new Date().toISOString(), dati, tolti, extra });
  const pacchetto = () => ({ app: 'bambs-does-gym', versione: 1, creato: new Date().toISOString(), dati, tolti });
  const ultima = () => Math.max(0, ...Object.values(dati).flatMap((c) => Object.values(c).map((v) => v.t || 0)), ...Object.values(tolti));
  function collega(c) { collegamento = c; coda.collegamento = c; return scrivi(); } // la chiave resta qui: non entra mai nelle copie
  async function copiaFatta() { copia = Date.now(); const t = db.transaction('voci', 'readwrite'); t.objectStore('voci').put(copia, 'copia'); await finita(t); }
  // unisce il file ai dati presenti: per ogni voce resta la più recente
  const eta = (v) => v.t || (typeof v.ora === 'number' ? v.ora : Date.parse(v.ora)) || 0; // i mesi di Garmin hanno solo l'ora di lettura
  async function importa(testo) {
    let f; try { f = typeof testo === 'string' ? JSON.parse(testo) : testo; } catch { throw new Error('Questo file non si legge: scegli la copia creata dall’app.'); }
    if (!f || f.app !== 'bambs-does-gym' || !f.dati) throw new Error('Questo file non è una copia di Bambs Does Gym.');
    let n = 0, cambiati = false;
    for (const [c, voci] of Object.entries(f.dati)) for (const [id, v] of Object.entries(voci || {})) {
      const p = c + '/' + id; if (!valido(p) || !v || typeof v !== 'object' || Array.isArray(v)) continue;
      const qui = dati[c][id], t = eta(v); if ((qui && eta(qui) >= t) || (tolti[p] || 0) >= t && p in tolti) continue;
      colloca(p, v); coda[p] = v; n++; if (p in tolti) { delete tolti[p]; cambiati = true; }
    }
    for (const [p, t] of Object.entries(f.tolti || {})) {
      if (!valido(p) || typeof t !== 'number') continue; const [c, id] = p.split('/'), qui = dati[c][id];
      if (qui && (qui.t || 0) < t) { colloca(p, null); coda[p] = null; n++; }
      if (!dati[c][id] && (tolti[p] || 0) < t) { tolti[p] = t; cambiati = true; }
    }
    if (cambiati) coda.tolti = { ...tolti };
    for (const k of Object.keys(extra)) { const v = f.extra && f.extra[k]; if (v && typeof v === 'object' && Object.keys(v).length) { extra[k] = v; coda['extra/' + k] = v; } }
    await scrivi(); if (errore) throw new Error(errore);
    return n;
  }
  return { dati, extra, pacchetto, ultima, collega, collegamento: () => collegamento, salva, elimina, apri, esporta, importa, copiaFatta, vuoto, copia: () => copia, stato: () => stato, errore: () => errore };
})();
