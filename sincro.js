// Scambio con Claude online attraverso un archivio privato su GitHub: il telefono scrive telefono.json,
// Claude ogni notte alle 2 lo unisce ai dati online e risponde con claude.json. Senza rete l'app non ne ha bisogno.
const Sincro = (() => {
  let corre = false, stato = '';
  const API = 'https://api.github.com/repos/';
  async function chiama(c, file, opz = {}) {
    const r = await fetch(API + c.repo + '/contents/' + file, { cache: 'no-store', ...opz, headers: { Authorization: 'Bearer ' + c.chiave, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', ...(opz.headers || {}) } });
    if (r.status === 404 && !opz.method) return null;
    if (!r.ok) throw Object.assign(new Error('HTTP ' + r.status), { http: r.status });
    return r;
  }
  const base64 = (t) => { const b = new TextEncoder().encode(t); let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768)); return btoa(s); };
  async function giro(forza) {
    const c = Archivio.collegamento(); if (!c || corre || !navigator.onLine) return false;
    corre = true; let nuovi = 0;
    try {
      const r = await chiama(c, 'claude.json', { headers: { Accept: 'application/vnd.github.raw+json' } });
      if (r) nuovi = await Archivio.importa(await r.text());
      const ultima = Archivio.ultima();
      if (forza || ultima > (c.inviato || 0)) {
        const m = await chiama(c, 'telefono.json'), sha = m ? (await m.json()).sha : undefined;
        await chiama(c, 'telefono.json', { method: 'PUT', body: JSON.stringify({ message: 'Dati dal telefono', content: base64(JSON.stringify(Archivio.pacchetto())), sha }) });
        c.inviato = ultima;
      }
      c.quando = Date.now(); stato = ''; await Archivio.collega(c);
    } catch (e) {
      stato = e.http === 401 ? 'La chiave non è valida o è scaduta: creane una nuova.' : e.http === 403 || e.http === 404 ? 'La chiave non può scrivere in questo archivio: controlla nome e permessi.' : e.http === 409 ? 'Un’altra sincronizzazione era in corso: riprovo alla prossima apertura.' : 'Sincronizzazione non riuscita: riprovo quando torna la rete.';
    } finally { corre = false; }
    return nuovi;
  }
  return { giro, stato: () => stato };
})();
