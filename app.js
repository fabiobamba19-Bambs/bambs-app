{
const D = Archivio.dati, app = document.getElementById('app'), R = Math.round;
const GIORNI = ['Panca', 'Bicipiti', 'Squat', 'Trazioni', 'Spalle', 'Stacco'], PASTI = ['Colazione', 'Pranzo', 'Cena', 'Spuntini'];
const VERDI = ['#6FAF35', '#A8D07A', '#3F7A1C', '#CFE6B4'], MACRO = [['p', 'proteine', '#6FAF35', '#E4F1D6'], ['c', 'carboidrati', '#2B6BF3', '#E0EAFD'], ['f', 'grassi', '#F5A400', '#FDF0D2']];
let STORICO = {}, GARMIN = {}; // riempiti dal file personale

// ---------- utilità ----------
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
const num = (v) => { const x = parseFloat(String(v ?? '').replace(',', '.')); return Number.isFinite(x) ? x : null; };
const fmt = (v) => v === null || v === undefined ? '' : String(R(v * 100) / 100).replace('.', ',');
const mille = (v) => String(R(v)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const iso = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const data = (s) => new Date(s + 'T12:00:00');
const piu = (s, n) => { const d = data(s); d.setDate(d.getDate() + n); return iso(d); };
const oggi = () => iso(new Date());
const giornoLungo = (s, anno) => data(s).toLocaleDateString('it-IT', { day: 'numeric', month: 'long', ...(anno ? { year: 'numeric' } : {}) });
const lunedi = (s) => piu(s, -((data(s).getDay() + 6) % 7));
const oggiW = () => (data(oggi()).getDay() + 6) % 7; // 0 lunedì … 6 domenica
const btn = (a, v, testo, cls = '', extra = '') => `<button data-a="${a}" data-v="${esc(v)}" class="${cls}" ${extra}>${testo}</button>`;

// ---------- scheda ----------
const blocchi = (w) => [0, 1, 2, 3, 4].map((b) => ({
  nome: b ? 'Superserie ' + 'ABCD'[b - 1] : 'Principale', rec: b ? [150, 120, 90, 90][b - 1] : w === 1 ? 180 : 240,
  ex: (b ? PIANO[w].slice(b * 2 - 1, b * 2 + 1) : [PIANO[w][0]]).map((e) => ({ ...e, unita: /Toes|Pull Up/.test(e.n) ? 'kg aggiunti' : 'kg', inc: /DB|Shrug|Cable Lat|Lateral|Cable Op/.test(e.n) ? 1 : 2.5 })) }));
const passi = (bl) => bl.flatMap((b, bi) => b.ex[0].r.flatMap((_, r) => b.ex.map((e, xi) => ({ bi, xi, r, b, e }))));
const SCHEDA = GIORNI.map((_, w) => { const bl = blocchi(w); return { bl, st: passi(bl) }; });
const serieTot = (w) => SCHEDA[w].st.length;
const intervallo = (r) => { const a = Math.min(...r), z = Math.max(...r); return r.length + ' × ' + (a === z ? a : a + '–' + z); };
const recupero = (s) => s % 60 ? Math.floor(s / 60) + ' min ' + s % 60 + ' s' : s / 60 + ' min';

// ---------- stato della pagina ----------
const S = { tab: 'oggi', w: null, giorno: oggi(), pasto: -1, sceglie: false, foglio: '', lavoro: false, cur: null, i: 0, kg: '', reps: '', rir: null, pausa: -1, fine: 0, feel: 'ok', detto: '', trovati: [], ignoti: [], mpasto: 0, nuovo: null, peso: '', elimina: false, visto: oggi(), met: 'peso', per: 'Tutto', sett: '', gruppo: '', prossimi: -1, passi: null, ascolta: false, msg: '', col: { r: '', t: '' }, incolla: false };

// ---------- dati derivati ----------
const obiettivi = () => ({ gk: 2100, mp: 2, mf: 0.75, ...(D.impostazioni.obiettivi || {}) });
const giorno = (d) => D.giorni[d] || {};
const garmin = (d) => { const [a, m, g] = d.split('-'), x = D.garmin[a + '-' + m]; return (x && x.g && x.g[g]) || (GARMIN[a + '-' + m] || {})[g] || null; };
function pesoAl(d) {
  let best = null;
  for (const [k, v] of Object.entries(D.giorni)) if (v.w && k <= d && (!best || k > best.d)) best = { d: k, w: v.w };
  if (!best) { const k = Object.keys(STORICO).filter((x) => x <= d && STORICO[x][0]).pop(); if (k) best = { d: k, w: STORICO[k][0] }; }
  return best || { d: '', w: 75 };
}
const somma = (l) => l.reduce((o, x) => { for (const m of ['k', 'p', 'c', 'f']) o[m] += x[m] * x.g / 100; return o; }, { k: 0, p: 0, c: 0, f: 0 });
const pasti = (d) => [0, 1, 2, 3].map((i) => (giorno(d).pasti || {})[i] || []);
// Garmin per le calorie, corsa = km × peso; mai contate due volte
function moto(d) {
  const g = garmin(d), kg = pesoAl(d).w, m = giorno(d).m, letto = (D.garmin[d.slice(0, 7)] || {}).ora || '';
  // quello scritto a mano vale finché non arriva una lettura Garmin più recente
  if (m && (!g || m.vista === letto)) { const corsa = R((m.km || 0) * kg), altre = m.o || 0; return { passi: m.s, attive: g ? Math.max(0, (g.a || 0) - (g.rk || 0)) + corsa : null, corsa, altre, km: m.km || 0, mano: true }; }
  if (!g) return { passi: null, attive: null, corsa: 0, altre: 0, km: 0 };
  const corsa = R((g.km || 0) * kg), altre = (g.o || []).reduce((a, x) => a + x[1], 0);
  return { passi: g.s, attive: Math.max(0, (g.a || 0) - (g.rk || 0)) + corsa, corsa, altre, km: g.km || 0 };
}
function conto(d) {
  const o = { ...obiettivi(), ...(d < oggi() ? giorno(d).ob || {} : {}) }, kg = pesoAl(d).w, m = moto(d), k = R(o.gk) + m.corsa + m.altre;
  const tp = R(o.mp * kg), tf = R(o.mf * kg), tc = Math.max(0, R((k - tp * 4 - tf * 9) / 4));
  return { k, extra: m.corsa + m.altre, tp, tf, tc, oltre: tp * 4 + tf * 9 > k, mangiato: somma(pasti(d).flat()), kg };
}
const sedute = () => Object.entries(D.sedute).map(([id, s]) => ({ id, ...s })).filter((s) => s.serie && Object.keys(s.serie).length).sort((a, b) => a.id < b.id ? 1 : -1);
const nSerie = (s) => Object.keys(s.serie).length;
const precedente = (w, id) => sedute().find((s) => s.w === w && s.id !== id && (!id || s.id < id));
const fattaQuestaSettimana = (w) => { const l = lunedi(oggi()); return sedute().some((s) => s.w === w && !s.aperta && s.data >= l); };
const settimana = (w, id) => sedute().filter((s) => s.w === w && s.id !== id && (!id || s.id < id)).length + 1;
const nomeSettimana = (w, id) => { const n = settimana(w, id); return n === 1 ? 'benchmark' : 'settimana ' + n; };
// carico proposto: dalle serie della volta prima, secondo le ripetizioni rimaste
function proposta(w, passo, id, feel) {
  if (/Toes/.test(passo.e.n)) return 0;
  const p = precedente(w, id); if (!p) return null;
  const l = Object.values(p.serie).filter((x) => x.n === passo.e.n); if (!l.length) return null;
  const mx = Math.max(...l.map((x) => x.kg)), r = l.filter((x) => x.kg === mx).map((x) => x.rir).filter((x) => x !== null && x !== undefined), inc = passo.e.inc;
  let delta = !r.length ? 0 : Math.min(...r) >= 3 ? inc : Math.min(...r) === 0 ? -inc : 0;
  if (feel === 'stanco') delta = Math.min(0, delta);
  const base = l.find((x) => x.r === passo.r) || l.find((x) => x.kg === mx);
  return Math.max(0, base.kg === 0 && mx > 0 ? 0 : base.kg + delta);
}

// ---------- pezzi ----------
const arco = (r, w, p, c, t) => { const len = 2 * Math.PI * r; return `<circle cx="150" cy="150" r="${r}" fill="none" stroke="${t}" stroke-width="${w}"/>` + (p > 0 ? `<circle cx="150" cy="150" r="${r}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-dasharray="${(len * Math.min(1, p)).toFixed(1)} ${len.toFixed(1)}" transform="rotate(-90 150 150)"/>` : ''); };
const legenda = (m, c) => '<div class="mac">' + MACRO.map(([k, n, col]) => `<div><i style="background:${col}"></i><span><b>${R(m[k])}</b> / ${c['t' + k]} g<br>${n}</span></div>`).join('') + '</div>';
const barra = (c) => `<i class="bar" style="background:${c}"></i>`;
const dettaglioMoto = (m) => [m.km ? 'corsa ' + fmt(m.km) + ' km' : '', m.attive !== null ? m.attive + ' kcal attive' : ''].filter(Boolean).join(', ');
const aggGarmin = () => { const x = D.garmin[oggi().slice(0, 7)]; return x && x.ora ? 'Garmin, ' + (x.ora.slice(0, 10) === oggi() ? 'alle ' + x.ora.slice(11, 16) : giornoLungo(x.ora.slice(0, 10))) : 'Garmin'; };
const numero = (id, nome, v, cls) => `<div class="num"><label for="n-${id}">${nome}</label>${btn('giu', id, '−', cls, `aria-label="Diminuisci ${nome}"`)}<input id="n-${id}" data-i="${id}" inputmode="decimal" value="${esc(v)}">${btn('su', id, '+', cls, `aria-label="Aumenta ${nome}"`)}</div>`;
const foglio = (t, b) => `<div class="velo" data-a="chiudi"><div class="foglio" role="dialog" aria-label="${t}"><div class="top"><h2>${t}</h2>${btn('chiudi', '', 'Chiudi', 'link')}</div>${b}</div></div>`;

// ---------- schermate ----------
function vOggi() {
  const d = oggi(), c = conto(d), m = moto(d), rest = c.k - R(c.mangiato.k), w = oggiW(), p = pesoAl(d);
  const fatta = sedute().find((s) => s.data === d && !s.aperta), cur = S.cur, wd = cur ? cur.w : w;
  const pal = cur ? [GIORNI[cur.w], nSerie(cur) + ' di ' + serieTot(cur.w) + ' serie', btn('riprendi', '', 'Riprendi', 'pill or')]
    : fatta ? ['Allenamento fatto', GIORNI[fatta.w] + ', ' + nSerie(fatta) + ' serie', btn('tab', 'allenamento', 'Scheda', 'pill sf')]
    : wd === 6 ? ['Riposo', 'domenica', btn('tab', 'allenamento', 'Scheda', 'pill sf')]
    : [GIORNI[wd], '9 esercizi, ' + nomeSettimana(wd), btn('inizia', wd, 'Inizia', 'pill or')];
  return `<div class="scr"><header class="top"><h1>Oggi, ${giornoLungo(d)}</h1>${btn('apri', 'obiettivi', '⚙\uFE0E', 'tondo', 'aria-label="Obiettivo e dati"')}</header>
<div class="ring"><svg viewBox="0 0 300 300" role="img" aria-label="${R(c.mangiato.k)} kcal su ${c.k}">${[138, 115, 92].map((r, i) => arco(r, 18, c.mangiato[MACRO[i][0]] / (c['t' + MACRO[i][0]] || 1), MACRO[i][2], MACRO[i][3])).join('')}</svg><div><b>${Math.abs(rest)}</b><span>${rest >= 0 ? 'kcal rimaste' : 'kcal oltre'}</span><small>su ${c.k}</small></div></div>
${legenda(c.mangiato, c)}<div style="margin:16px 0 14px">${btn('cibo', '', 'Aggiungi cibo', 'big nero')}</div>
<div class="row">${barra('#FF8A2A')}<span><b>${pal[0]}</b><small>${pal[1]}</small></span>${pal[2]}</div>
<div class="row">${barra('#7A5AF0')}<span><b>${fmt(p.w)} kg</b><small>${!p.d ? 'esempio, inserisci il tuo' : p.d === d ? 'peso di oggi' : 'ultimo, ' + giornoLungo(p.d, p.d.slice(0, 4) !== d.slice(0, 4))}</small></span>${btn('peso', d, 'Aggiorna', 'pill viol')}</div>
<div class="row">${barra('#17A2C9')}<span><b>${m.passi === null ? 'Passi' : mille(m.passi) + ' passi'}</b><small>${m.passi === null ? 'da inserire' : [dettaglioMoto(m), m.mano ? 'inseriti da te' : aggGarmin()].filter(Boolean).join('. ')}${c.extra ? '<br>+' + c.extra + ' kcal da mangiare' : ''}</small></span>${btn('passi', d, 'Aggiorna', 'pill azz')}</div>${daCopiare() ? `<div class="row">${barra('#15171C')}<span><b>Salva una copia</b><small>${quandoCopia()} I dati sono solo qui</small></span>${btn('apri', 'obiettivi', 'Apri', 'pill sf')}</div>` : ''}</div>`;
}
function vScheda() {
  const l = lunedi(oggi()), w = S.w, sch = SCHEDA[w], cur = S.cur;
  return `<div class="scr"><div class="week" role="group" aria-label="La tua settimana">${['lun', 'mar', 'mer', 'gio', 'ven', 'sab'].map((g, i) => btn('giornoScheda', i, g + (fattaQuestaSettimana(i) ? ' ✓' : '') + '<b>' + data(piu(l, i)).getDate() + '</b>', i === w ? 'on' : '', `aria-label="${g}, ${GIORNI[i]}" aria-pressed="${i === w}"`)).join('')}</div>
<div class="tit"><h1>${GIORNI[w]}</h1><small>${cur && cur.w === w ? nSerie(cur) + ' di ' + sch.st.length + ' serie' : sch.st.length + ' serie, ' + nomeSettimana(w)}</small></div>
${sch.bl.map((b, bi) => `<section class="blk"><p><b>${b.nome}</b><span style="font-weight:400">recupero ${recupero(b.rec)}</span></p>${b.ex.map((e, xi) => { const k = e.r.map((_, r) => proposta(w, { bi, xi, r, b, e }, cur && cur.w === w ? cur.id : '', S.feel)).filter((x) => x); return `<div><span>${esc(e.n)}</span><em>${k.length ? fmt(Math.max(...k)) + ' kg, ' : ''}${intervallo(e.r)}</em></div>`; }).join('')}</section>`).join('')}
${cur ? '' : `<div style="border-top:1px solid var(--ln);padding:14px 0 4px"><p style="font-weight:600;margin-bottom:8px">Come ti senti oggi?</p><div class="seg" role="group">${[['ok', 'In forma'], ['stanco', 'Stanco'], ['dolore', 'Ho dolore']].map(([id, t]) => btn('feel', id, t, '', `aria-pressed="${S.feel === id}" ${S.feel === id ? 'style="background:var(--ot);color:var(--od)"' : ''}`)).join('')}</div></div>`}</div>
<div class="piede">${cur ? btn('riprendi', '', 'Riprendi ' + GIORNI[cur.w].toLowerCase(), 'big or') : btn('inizia', w, fattaQuestaSettimana(w) ? 'Inizia un’altra volta' : 'Inizia allenamento', 'big or')}</div>`;
}
const cima = () => { const n = nSerie(S.cur), t = serieTot(S.cur.w); return `<div><div class="top">${btn('esci', '', 'Esci', 'link')}<small>${n} di ${t} serie</small>${btn('apri', 'fine', 'Termina', 'link')}</div><div class="prog"><i style="width:${n / t * 100}%"></i></div></div>`; };
const mmss = (s) => Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
const mancano = () => Math.max(0, Math.ceil((S.fine - Date.now()) / 1000));
const validi = () => num(S.kg) !== null && num(S.kg) >= 0 && num(S.reps) > 0;
const testoSerie = () => !validi() ? 'Inserisci carico e ripetizioni' : S.cur.serie[S.i] ? 'Salva correzione' : 'Serie fatta';
function vSerie() {
  const c = S.cur, sch = SCHEDA[c.w], p = sch.st[S.i], altro = p.b.ex[1 - p.xi], prop = proposta(c.w, p, c.id, c.feel);
  const stesse = sch.st.map((x, i) => i).filter((i) => sch.st[i].bi === p.bi && sch.st[i].xi === p.xi);
  const hint = c.feel === 'dolore' ? 'Scegli tu, senza forzare. Se fa male, fermati.' : prop !== null && !/Toes/.test(p.e.n) ? 'Carico calcolato dalla volta scorsa' : p.r === 0 ? 'Scegli un peso con cui te ne restano 2 o 3' : 'Parti dalla serie precedente';
  const stp = (id, v, u, n) => `<div class="stp">${btn('giu', id, '−', '', `aria-label="Diminuisci ${n}"`)}<label><input id="n-${id}" data-i="${id}" inputmode="decimal" placeholder="0" autocomplete="off" value="${esc(v)}">${u}</label>${btn('su', id, '+', '', `aria-label="Aumenta ${n}"`)}</div>`;
  return `<div class="scr work">${cima()}<h1>${esc(p.e.n)}</h1><p class="g">${altro ? 'Giro' : 'Serie'} ${p.r + 1} di ${p.e.r.length}, obiettivo ${p.e.r[p.r]} ripetizioni${altro ? (p.xi === 0 ? '. Poi ' : '. Insieme a ') + esc(altro.n) : ''}</p>
<div class="chips">${stesse.map((i, n) => { const s = c.serie[i]; return btn('vaiSerie', i, s ? fmt(s.kg) + '<br>×' + s.reps : n + 1, (s ? 'ok ' : '') + (i === S.i ? 'on' : ''), `aria-label="Serie ${n + 1}${s ? ', fatta' : ''}"`); }).join('')}</div>
<div class="sp"></div>${stp('kg', S.kg, p.e.unita, 'il carico')}<div class="hr"></div>${stp('reps', S.reps, 'ripetizioni', 'le ripetizioni')}<div class="sp"></div>
<p class="g" style="margin-bottom:8px">Quante altre ne avresti fatte?</p><div class="seg" role="group" style="margin-bottom:8px">${[0, 1, 2, 3, 4, 5].map((r) => btn('rir', r, r === 5 ? '5+' : r, '', `aria-pressed="${S.rir === r}" ${S.rir === r ? 'style="background:var(--or)"' : ''}`)).join('')}</div>
<div class="rest">${mancano() > 0 ? `<b id="rec">${mmss(mancano())}</b><span class="g">di recupero</span>${btn('altri30', '', '+30 s', 'link')}${btn('salta', '', 'Salta', 'link')}` : `<span class="g">${hint}</span>`}</div>
${btn('serie', '', testoSerie(), 'big or', 'id="fatta"')}</div>`;
}
const nomeBlocco = (b) => b.nome === 'Principale' ? 'esercizio principale' : b.nome.replace('S', 's');
function vPausa() {
  const sch = SCHEDA[S.cur.w], f = sch.bl[S.pausa], b = sch.st[S.i].b;
  return `<div class="scr work">${cima()}<div class="fatto"><i aria-hidden="true"><svg width="20" height="20" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 6.5 5 9l5-6"/></svg></i><span><b>${f.ex.map((e) => esc(e.n)).join(' + ')}</b><small>completato, ${f.ex.length * f.ex[0].r.length} serie</small></span></div>
<div class="sp"></div><h1 class="pausa">In pausa</h1><p class="g" style="font-size:17px;margin-top:8px">Nessun timer. Si riparte quando lo dici tu.</p><div class="sp"></div>
<section class="card"><h2>Dopo: ${nomeBlocco(b)}</h2>${b.ex.map((e) => `<div><span>${esc(e.n)}</span><em>${intervallo(e.r)}</em></div>`).join('')}</section>
${btn('avanti', '', 'Inizia ' + nomeBlocco(b), 'big or', 'style="min-height:64px;border-radius:32px;font-size:20px"')}${btn('apri', 'scegli', 'Scegli un altro esercizio', 'link cen')}</div>`;
}
function vDiario() {
  const d = S.giorno, o = oggi(), g = giorno(d), st = STORICO[d], vecchio = !!st && !D.giorni[d], c = conto(d), m = moto(d), l = pasti(d), ieri = piu(o, -1);
  const tot = vecchio ? st[1] || 0 : R(c.mangiato.k), len = 2 * Math.PI * 100, parti = vecchio ? [tot] : l.map((x) => somma(x).k), ref = Math.max(vecchio ? tot : c.k, tot, 1);
  let acc = 0; const archi = parti.map((v, i) => { const s = v / ref * len, r = v > 0 ? `<circle cx="125" cy="125" r="100" fill="none" stroke="${VERDI[i]}" stroke-width="28" stroke-dasharray="${Math.max(s - (vecchio ? 0 : 4), 2).toFixed(1)} ${len.toFixed(1)}" transform="rotate(${(-90 + acc / len * 360).toFixed(1)} 125 125)"/>` : ''; acc += s; return r; }).join('');
  const p = vecchio ? st[0] : g.w, passiV = m.passi ?? (vecchio ? st[6] : null), corsaV = m.km || (vecchio && st[5]) || 0, all = sedute().filter((s) => s.data === d);
  return `<div class="scr"><header class="top">${btn('sposta', -1, '‹', 'tondo', 'aria-label="Giorno precedente"')}${btn('sceglie', '', d === o ? 'Oggi, ' + giornoLungo(d) : d === ieri ? 'Ieri, ' + giornoLungo(d) : giornoLungo(d, d.slice(0, 4) !== o.slice(0, 4)), 'link', 'style="font-weight:800;font-size:21px" aria-label="Scegli un giorno"')}${btn('sposta', 1, '›', 'tondo', `aria-label="Giorno successivo" ${d >= o ? 'disabled style="opacity:.3"' : ''}`)}</header>
${S.sceglie ? `<label class="num" style="font-size:16px"><span style="flex:1">Vai al giorno</span><input id="n-data" data-i="data" type="date" min="2018-01-15" max="${o}" value="${d}" style="width:auto;background:var(--sf);font:500 16px Figtree;padding:0 14px"></label>` : ''}
<div class="ring p"><svg viewBox="0 0 250 250" role="img" aria-label="${tot} kcal"><circle cx="125" cy="125" r="100" fill="none" stroke="#F0F0F2" stroke-width="28"/>${archi}</svg><div><b>${vecchio && !tot ? '–' : tot}</b><small>kcal${vecchio ? '' : ' su ' + c.k}</small></div></div>
${vecchio ? `<p class="g" style="margin:6px 0 12px">${st[2] ? R(st[2]) + ' g proteine, ' + R(st[3] || 0) + ' g carboidrati, ' + R(st[4] || 0) + ' g grassi. ' : ''}Totali dal tuo file, senza i singoli pasti.</p>`
    : legenda(c.mangiato, c) + '<div style="margin-top:12px">' + l.map((x, i) => `<div class="pasto">${btn('pasto', i, `<i class="bar" style="height:38px;background:${VERDI[i]}"></i><span><b>${PASTI[i]}</b><small>${x.length ? x.map((y) => esc(y.n)).join(', ') : 'ancora niente'}</small></span><b>${x.length ? R(somma(x).k) + ' kcal' : ''}</b>`, '', `aria-expanded="${S.pasto === i}"`)}${S.pasto === i ? x.map((y, n) => `<div class="cibo"><span>${esc(y.n)}</span><em>${fmt(y.g)} g</em><b>${R(y.k * y.g / 100)} kcal</b>${btn('togli', i + '-' + n, '×', '', `aria-label="Togli ${esc(y.n)}"`)}</div>`).join('') + `<div style="padding:4px 0 10px 24px">${btn('cibo', i, 'Aggiungi', 'pill verde')}</div>` : ''}</div>`).join('') + '</div>'}
<div class="til">${btn(vecchio ? '' : 'passi', d, `${barra('#17A2C9')}<span><b>${passiV === null || passiV === undefined ? '–' : mille(passiV)} passi</b><small>${m.passi !== null ? dettaglioMoto(m) || (m.mano ? 'inseriti da te' : 'da Garmin') : corsaV ? 'corsa ' + fmt(corsaV) + ' km' : vecchio ? 'nessun dato' : 'tocca per inserirli'}</small></span>`)}
${btn(vecchio ? '' : 'peso', d, `${barra('#7A5AF0')}<span><b>${p ? fmt(p) + ' kg' : '– kg'}</b><small>${p ? 'peso del giorno' : vecchio ? 'non registrato' : 'tocca per inserirlo'}</small></span>`)}
${all.map((s) => `<div class="due">${barra('#FF8A2A')}<span><b>${GIORNI[s.w]}</b><small>${nSerie(s)} serie, ${mille(Object.values(s.serie).reduce((a, x) => a + x.kg * x.reps, 0))} kg sollevati${s.aperta ? ', in corso' : ''}</small></span></div>`).join('')}</div>
${vecchio ? '' : `<textarea id="n-nota" data-i="nota" aria-label="Nota della giornata" placeholder="Scrivi una nota…" rows="2" style="margin-top:8px">${esc(g.nota)}</textarea>`}</div>`;
}

// ---------- cibo ----------
const alimenti = () => CIBI.map(([id, n, syn, k, p, c, f, por]) => ({ id, n, syn: syn.split(','), k, p, c, f, por })).concat(Object.entries(D.alimenti).map(([id, x]) => ({ ...x, id: 'mio-' + id, syn: [piano(x.n)] })));
const piano = (t) => String(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9%]+/g, ' ').trim();
const U = { un: 1, uno: 1, una: 1, due: 2, tre: 3, quattro: 4, cinque: 5, sei: 6, sette: 7, otto: 8, nove: 9, dieci: 10, undici: 11, dodici: 12, tredici: 13, quattordici: 14, quindici: 15, sedici: 16, diciassette: 17, diciotto: 18, diciannove: 19, mezzo: 0.5, mezza: 0.5 };
const DECINE = { venti: 20, trenta: 30, quaranta: 40, cinquanta: 50, sessanta: 60, settanta: 70, ottanta: 80, novanta: 90 };
function parola(w) {
  if (Object.hasOwn(U, w)) return U[w];
  if (/^\d+([.,]\d+)?$/.test(w)) return num(w);
  const h = w.match(/^(due|tre|quattro|cinque|sei|sette|otto|nove)?cento(.*)$/);
  if (h) { const r = h[2] ? parola(h[2]) : 0; return r === null ? null : (h[1] ? U[h[1]] : 1) * 100 + r; }
  for (const t in DECINE) { if (w === t) return DECINE[t]; if (w.startsWith(t) && Object.hasOwn(U, w.slice(t.length))) return DECINE[t] + U[w.slice(t.length)]; const m = t.slice(0, -1); if (w === m + 'uno') return DECINE[t] + 1; if (w === m + 'otto') return DECINE[t] + 8; }
  return null;
}
const PESI = { g: 1, gr: 1, grammi: 1, grammo: 1, ml: 1, millilitri: 1, etto: 100, etti: 100, kg: 1000, chilo: 1000, chili: 1000, cucchiaio: 10, cucchiai: 10, cucchiaino: 5, cucchiaini: 5, fetta: 30, bicchiere: 200, bicchieri: 200, tazza: 250, tazze: 250 };
const VUOTE = 'di d del dello della dei degli delle da il lo la i gli le l ho mangiato bevuto preso a al alla oggi per circa anche porzione porzioni scatoletta scatolette vasetto vasetti fette'.split(' '), QUANDO = { colazione: 0, pranzo: 1, cena: 2, spuntino: 3, spuntini: 3, merenda: 3 };
function leggi(testo) {
  const A = alimenti(), per = {}; A.forEach((x) => { per[x.id] = x; });
  let t = ' ' + testo.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’'`@]/g, ' ').replace(/(\d)[,.](\d)/g, '$1.$2').replace(/(\d)(?=[a-z])/g, '$1 ').replace(/[,;+\n]|\.(?!\d)/g, ' , ').replace(/\s+/g, ' ') + ' ';
  t = t.replace(/ (un|uno|1) etto e mezzo /g, ' 150 g ').replace(/ (\S+) etti e mezzo /g, (m, w) => { const v = parola(w); return v === null ? m : ' ' + (v * 100 + 50) + ' g '; }).replace(/ mezz etto /g, ' 50 g ');
  const syn = A.flatMap((x) => x.syn.map((y) => [y, x.id])).filter((x) => x[0]).sort((a, b) => b[0].length - a[0].length);
  syn.forEach(([y, id]) => { for (let k = 0; k < 2; k++) t = t.split(' ' + y + ' ').join(' @' + id + ' '); });
  const tk = t.trim().split(' '), trovati = [], ignoti = []; let pasto = null, aperto = false, c = { q: null, u: null, id: null, w: [] };
  const chiudi = () => {
    if (c.id) { const x = per[c.id], g = c.q === null ? x.por : c.u ? c.q * c.u : c.q <= 12 ? c.q * x.por : c.q; if (g > 0) trovati.push({ id: x.id, n: x.n, k: x.k, p: x.p, c: x.c, f: x.f, por: x.por, g: Math.min(3000, R(g)) }); aperto = c.q === null; }
    else if (aperto && c.q !== null && c.u && !c.w.length) { trovati[trovati.length - 1].g = Math.min(3000, R(c.q * c.u)); aperto = false; }
    else if (c.w.length) ignoti.push({ n: c.w.join(' '), g: c.q !== null && c.u ? R(c.q * c.u) : c.q > 12 ? R(c.q) : null });
    c = { q: null, u: null, id: null, w: [] };
  };
  tk.forEach((w, i) => {
    const v = parola(w);
    if ([',', 'e', 'con', 'poi', 'piu'].includes(w)) chiudi();
    else if (w[0] === '@') { if (c.id) chiudi(); c.id = w.slice(1); }
    else if (v !== null) { if (c.id) { let j = i + 1; while (j < tk.length && (Object.hasOwn(PESI, tk[j]) || VUOTE.includes(tk[j]))) j++; const mezzo = tk.slice(i + 1, j); if (c.q !== null || ((tk[j] || '')[0] === '@' && (mezzo.includes('di') || mezzo.includes('d') || !mezzo.some((m) => Object.hasOwn(PESI, m))))) chiudi(); } c.q = v; }
    else if (Object.hasOwn(PESI, w)) c.u = PESI[w];
    else if (Object.hasOwn(QUANDO, w)) pasto = QUANDO[w];
    else if (w && !VUOTE.includes(w)) c.w.push(w);
  });
  chiudi();
  return { trovati, ignoti, pasto };
}
function risultati() {
  if (S.nuovo) return '';
  const t = S.trovati, m = somma(t), prima = piu(S.giorno, -1), ieri = pasti(prima)[S.mpasto];
  return (!t.length && !S.detto ? (ieri.length ? btn('come', '', `Come ${['la colazione', 'il pranzo', 'la cena', 'gli spuntini'][S.mpasto]} del giorno prima<small>${ieri.map((x) => esc(x.n)).join(', ')}, ${R(somma(ieri).k)} kcal</small>`, 'come') : '') + `<p class="g" style="margin:14px 0 8px">Oppure tocca un alimento</p><div class="rapidi">${frequenti().map((x) => btn('rapido', x.id, esc(x.n))).join('')}</div>` : '')
    + t.map((x, i) => `<div class="trov"><span>${esc(x.n)}<small>${R(x.k * x.g / 100)} kcal</small></span>${btn('meno', i, '−', 'verde', `aria-label="Meno ${esc(x.n)}"`)}<b>${x.g} g</b>${btn('piu', i, '+', 'verde', `aria-label="Più ${esc(x.n)}"`)}</div>`).join('')
    + S.ignoti.map((x, i) => `<div class="trov"><span class="rosso">Non trovato: ${esc(x.n)}</span>${btn('crea', i, 'Aggiungi valori', '', 'style="width:auto;border-radius:22px;font-size:15px;font-weight:700;padding:0 14px;background:var(--sf)"')}</div>`).join('')
    + (t.length ? `<p style="font-size:15px;font-weight:600;margin:8px 0 10px">${R(m.p)} g proteine, ${R(m.c)} g carboidrati, ${R(m.f)} g grassi</p>${btn('mangia', '', `Aggiungi ${R(m.k)} kcal`, 'big ve')}` : '');
}
function frequenti() {
  const n = {}, A = alimenti(); Object.values(D.giorni).forEach((g) => Object.values(g.pasti || {}).flat().forEach((x) => { n[x.id] = (n[x.id] || 0) + 1; }));
  const base = ['pasta', 'riso', 'pollo', 'uova', 'tonnoolio', 'bresaola', 'pane', 'patate', 'yogurtgreco', 'banana'];
  return A.filter((x) => n[x.id] || base.includes(x.id)).sort((a, b) => (n[b.id] || 0) - (n[a.id] || 0)).slice(0, 12);
}
const MIC = '<svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>';
const vNuovo = () => `<p style="font-weight:600">Valori per 100 g. Restano salvati per le prossime volte.</p><div class="campi"><label class="due">Nome, con la marca se è confezionato<input id="n-nn" data-i="nn" value="${esc(S.nuovo.n)}" placeholder="Es. skyr bianco Müller"></label></div>
${vClaude()}
<p id="errore" class="rosso" role="status" style="font-size:15px;min-height:21px;margin-top:8px">${esc(S.msg)}</p>
<div class="campi">${[['nk', 'Calorie, kcal', 'k'], ['np', 'Proteine, g', 'p'], ['nc', 'Carboidrati, g', 'c'], ['nf', 'Grassi, g', 'f'], ['ng', 'Quanto ne hai mangiato, g', 'g']].map(([id, t, k]) => `<label class="${k === 'g' ? 'due' : ''}">${t}<input id="n-${id}" data-i="${id}" inputmode="decimal" value="${esc(S.nuovo[k])}"></label>`).join('')}</div>${btn('salvaNuovo', '', 'Salva alimento', 'big ve')}${btn('annullaNuovo', '', 'Annulla', 'link cen')}`;
const vCibo = () => foglio('Cosa hai mangiato?', `<div class="seg" role="group" aria-label="Pasto" style="margin:4px 0 12px">${PASTI.map((t, i) => btn('qualePasto', i, t, '', `aria-pressed="${S.mpasto === i}" ${S.mpasto === i ? 'style="background:var(--ve)"' : ''}`)).join('')}</div>${S.giorno !== oggi() ? `<p class="g" style="margin-bottom:8px">Per il ${giornoLungo(S.giorno, true)}</p>` : ''}
${S.nuovo ? vNuovo() : `<div class="detta"><textarea id="n-detto" data-i="detto" aria-label="Cosa hai mangiato" placeholder="Es. 100 g di pasta, 2 uova e una mela" rows="3">${esc(S.detto)}</textarea>${voce ? btn('parla', '', MIC + (S.ascolta ? 'Ferma' : 'Parla'), S.ascolta ? 'nero' : 've', `aria-label="${S.ascolta ? 'Ferma l’ascolto' : 'Detta cosa hai mangiato'}"`) : ''}</div>${!voce ? '<p class="nota" style="margin:6px 0 0">Per dettare, tocca il riquadro e usa il microfono della tastiera.</p>' : S.msg ? `<p class="rosso nota" style="margin:6px 0 0">${esc(S.msg)}</p>` : ''}<div id="ris">${risultati()}</div>${btn('nuovo', '', 'Aggiungi un prodotto confezionato', 'link cen')}<p class="nota">Valori per 100 g: tabelle CREA per i 18 alimenti più comuni, valori-alimenti.it per gli altri. Pasta, riso, carne e pesce si pesano a crudo.</p>`}`);
const vObiettivi = () => { const c = conto(oggi()), o = S.ob; return foglio('Obiettivo giornaliero', `<p id="riep" style="font-weight:600;margin-bottom:4px" class="${c.oltre ? 'rosso' : ''}">${riepilogo()}</p>${numero('gk', 'Calorie', o.gk, 'sf')}<p class="g" style="margin:10px 0 6px">Proteine / grassi per kg, come nel tuo foglio</p><div class="seg">${[['2,2', '1,2'], ['2', '0,75'], ['1,6', '0,9']].map(([a, b]) => btn('rapporto', a + '/' + b, a + ' / ' + b, o.mp === a && o.mf === b ? 'nero' : '', o.mp === a && o.mf === b ? 'style="background:var(--ink)"' : '')).join('')}</div>${numero('mp', 'Proteine, g per kg', o.mp, 'sf')}${numero('mf', 'Grassi, g per kg', o.mf, 'sf')}<p class="nota">I carboidrati sono quello che resta. L’obiettivo sale con la corsa (km × peso) e con le altre attività registrate su Garmin. I passi non lo cambiano.</p>` + vCopia()); };
const vCollega = () => { const c = Archivio.collegamento(); return '<h2 style="margin-top:22px">Claude online</h2>' + (c ? `<p class="g" style="margin:4px 0 10px">Collegata a ${esc(c.repo)}. ${c.quando ? 'Ultimo invio o controllo: ' + new Date(c.quando).toLocaleString('it-IT', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) + '.' : ''} Claude unisce i dati ogni notte alle 2.</p>${Sincro.stato() ? `<p class="rosso" style="margin-bottom:8px">${esc(Sincro.stato())}</p>` : ''}<div class="rapidi">${btn('sincro', '', 'Sincronizza ora')}${btn('scollega', '', 'Scollega')}</div>` : `<p class="g" style="margin:4px 0">Per sincronizzare serve il tuo archivio privato su GitHub e la sua chiave. La chiave resta su questo telefono.</p><div class="campi"><label class="due">Archivio<input id="n-gr" data-i="gr" value="${esc(S.col.r)}" placeholder="nomeutente/bambs-dati" autocapitalize="none" autocomplete="off"></label><label class="due">Chiave<input id="n-gt" data-i="gt" type="password" value="${esc(S.col.t)}" autocomplete="off"></label></div>${btn('collega', '', 'Collega', 'pill sf')}`); };
const quandoCopia = () => { const c = Archivio.copia(); if (!c) return 'Mai salvata.'; const g = Math.floor((Date.now() - c) / 864e5); return g < 1 ? 'Ultima copia: oggi.' : g === 1 ? 'Ultima copia: ieri.' : 'Ultima copia: ' + g + ' giorni fa.'; };
const campoCopia = (t, cls) => `<label class="${cls} foto">${t}<input type="file" id="n-copia" accept=".json,application/json"></label>`;
const vCopia = () => `<h2 style="margin-top:22px">I tuoi dati</h2><p class="g" style="margin:4px 0 10px">Sono su questo telefono. ${quandoCopia()} Salvane una ogni tanto su Drive o sul computer.</p><div class="rapidi">${btn('copia', '', 'Salva una copia', '', 'style="background:var(--ink);color:#fff"')}${campoCopia('Carica una copia', 'pill sf')}</div>${vCollega()}<p id="copiamsg" class="g" role="status" style="margin-top:8px">${esc(S.msg)}</p>`;
const daCopiare = () => { const g = Object.keys(D.giorni).sort()[0], c = Archivio.copia(); return !!g && Date.now() - (c || data(g).getTime()) > 14 * 864e5; };
const riepilogo = () => { const c = conto(oggi()); return c.oltre ? 'Proteine e grassi superano già le calorie scelte.' : `${c.tp} g proteine, ${c.tc} g carboidrati, ${c.tf} g grassi, con ${fmt(c.kg)} kg`; };
const vFogli = () => S.foglio === 'cibo' ? vCibo() : S.foglio === 'obiettivi' ? vObiettivi()
  : S.foglio === 'peso' ? foglio(S.giorno === oggi() ? 'Peso di oggi' : 'Peso, ' + giornoLungo(S.giorno), numero('peso', 'Peso, kg', S.peso, 'viol') + btn('salvaPeso', '', 'Salva', 'big vi', 'style="margin-top:8px"'))
  : S.foglio === 'passi' ? foglio(S.giorno === oggi() ? 'Passi e corsa di oggi' : 'Passi e corsa, ' + giornoLungo(S.giorno), numero('ps', 'Passi', S.passi.s, 'azz') + numero('pk', 'Corsa, km', S.passi.km, 'azz') + numero('po', 'Altre attività, kcal', S.passi.o, 'azz') + '<p class="nota">Li trovi in Garmin Connect. La corsa conta km × peso; in “altre attività” metti le calorie di nuoto o bici, non quelle della corsa.</p>' + btn('salvaPassi', '', 'Salva', 'big te', 'style="margin-top:12px"'))
  : S.foglio === 'misure' ? foglio('Misure del corpo', '<p class="g" style="margin-bottom:8px">24 giugno 2021, con la differenza dal 21 aprile.</p>' + Archivio.extra.misure.map(([n, x, y]) => `<div class="mis"><span>${n}</span><b>${fmt(y)} cm</b><em>+${fmt(y - x)}</em></div>`).join(''))
  : S.foglio === 'fine' ? foglio('Chiudere la seduta?', `<p style="margin:4px 0 14px">Hai registrato ${nSerie(S.cur)} serie su ${serieTot(S.cur.w)}. ${nSerie(S.cur) < serieTot(S.cur.w) ? 'Puoi salvare così oppure chiudere e continuare.' : 'Seduta completa.'}</p>${nSerie(S.cur) ? btn('salvaSeduta', '', 'Salva seduta', 'big or') : ''}${btn('eliminaSeduta', '', S.elimina ? 'Tocca ancora per eliminarla del tutto' : 'Elimina senza salvare', 'link cen rosso')}`)
  : S.foglio === 'scegli' ? foglio('Da cosa riparti?', SCHEDA[S.cur.w].bl.map((b, bi) => { const n = SCHEDA[S.cur.w].st.filter((x, i) => x.bi === bi && !S.cur.serie[i]).length; return n ? btn('vaiBlocco', bi, `<small>${b.nome}, ${n} serie da fare</small><b>${b.ex.map((e) => esc(e.n)).join(' + ')}</b>`, 'ripr') : ''; }).join('')) : '';

// ---------- progressi ----------
const METRICHE = { peso: ['Peso', '#7A5AF0', '#E9E4FD', '#fff', 'kg', 'media'], calorie: ['Calorie', '#6FAF35', '#E4F1D6', '#15171C', 'kcal', 'media al giorno'], passi: ['Passi', '#17A2C9', '#D9F0F6', '#15171C', '', 'passi al giorno, media'], corsa: ['Corsa', '#FF8A2A', '#FFE8D4', '#15171C', 'km', 'corsi in totale'], carichi: ['Carichi', '#FF8A2A', '#FFE8D4', '#15171C', 'kg', ''] };
const GRUPPO = {}; GRUPPI.forEach((x) => x.ex.forEach((e) => { GRUPPO[e] = x.g; }));
// un valore al giorno per misura: vecchio file, Garmin e quello che inserisci nell'app
function valori(met) {
  const v = {}, col = { peso: 0, calorie: 1, corsa: 5, passi: 6 }[met];
  for (const [d, x] of Object.entries(STORICO)) if (x[col] !== null && x[col] !== undefined) v[d] = x[col];
  if (met === 'peso') for (const [d, g] of Object.entries(D.giorni)) { if (g.w) v[d] = g.w; }
  else if (met === 'calorie') for (const d of Object.keys(D.giorni)) { const k = somma(pasti(d).flat()).k; if (k > 0) v[d] = k; }
  else {
    const gg = new Set(Object.keys(D.giorni).filter((d) => D.giorni[d].m));
    for (const [m, x] of Object.entries(GARMIN)) for (const g of Object.keys(x)) gg.add(m + '-' + g);
    for (const [m, x] of Object.entries(D.garmin)) for (const g of Object.keys(x.g || {})) gg.add(m + '-' + g);
    gg.forEach((d) => { const m = moto(d); if (m.passi !== null) v[d] = met === 'passi' ? m.passi : m.km; });
  }
  return v;
}
const media = (l) => l.reduce((a, b) => a + b, 0) / l.length;
const meseBreve = (m) => 'gen feb mar apr mag giu lug ago set ott nov dic'.split(' ')[+m.slice(5, 7) - 1] + ' ' + m.slice(0, 4);
const scorri = (l, a, sel, colore = '#15171C', testo = '#fff') => `<div class="scorri" role="group">${l.map(([v, t]) => btn(a, v, t, '', `aria-pressed="${sel === v}" ${sel === v ? `style="background:${colore};color:${testo}"` : ''}`)).join('')}</div>`;
function vGrafico() {
  const M = METRICHE[S.met], v = valori(S.met), corsa = S.met === 'corsa', anni = [...new Set(Object.keys(v).map((d) => d.slice(0, 4)))].sort().reverse();
  const per = S.per === '30' || S.per === 'Tutto' || anni.includes(S.per) ? S.per : 'Tutto', da = piu(oggi(), -29);
  const gg = Object.keys(v).filter((d) => per === 'Tutto' || (per === '30' ? d >= da : d.startsWith(per))).sort(), f = (x) => S.met === 'peso' ? fmt(R(x * 10) / 10) : corsa ? fmt(R(x * 10) / 10) : mille(x);
  const mesi = {}; gg.forEach((d) => { const k = per === '30' ? d : d.slice(0, 7); (mesi[k] = mesi[k] || []).push(v[d]); });
  const pos = (k) => per === '30' ? R((data(k) - data(da)) / 864e5) : +k.slice(0, 4) * 12 + +k.slice(5);
  const p = Object.keys(mesi).map((k) => ({ k, x: pos(k), v: corsa ? mesi[k].reduce((a, b) => a + b, 0) : media(mesi[k]) })), nome = per === '30' ? 'giorno' : 'mese';
  let grafico = '', sotto = '';
  if (p.length) {
    const x0 = p[0].x, x1 = p[p.length - 1].x, vs = p.map((q) => q.v), lo = Math.min(...vs), hi = Math.max(...vs), px = (q) => x1 === x0 ? 195 : 5 + (q.x - x0) / (x1 - x0) * 380, py = (q) => hi === lo ? 116 : 222 - (q.v - lo) / (hi - lo) * 212;
    const tratti = []; p.forEach((q, i) => { if (!i || q.x - p[i - 1].x > (per === '30' ? 7 : 3)) tratti.push([]); tratti[tratti.length - 1].push(q); });
    grafico = `<svg class="graf" viewBox="0 0 390 230" role="img" aria-label="${M[0]}, andamento per ${nome}">` + tratti.map((t) => { const s = t.map((q) => px(q).toFixed(1) + ',' + py(q).toFixed(1)); return t.length === 1 ? `<circle cx="${px(t[0]).toFixed(1)}" cy="${py(t[0]).toFixed(1)}" r="5" fill="${M[1]}"/>` : `<polygon points="${px(t[0]).toFixed(1)},230 ${s.join(' ')} ${px(t[t.length - 1]).toFixed(1)},230" fill="${M[2]}"/><polyline points="${s.join(' ')}" fill="none" stroke="${M[1]}" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"/>`; }).join('') + '</svg>';
    const et = (k) => per === '30' ? giornoLungo(k) : meseBreve(k);
    sotto = `<div class="estremi"><span>${et(p[0].k)}</span><span>${p.length > 1 ? et(p[p.length - 1].k) : ''}</span></div><div class="tre">${[[lo, nome + ' più basso'], [hi, nome + ' più alto'], [vs[vs.length - 1], 'ultimo ' + nome]].map(([x, l]) => `<div><b>${f(x)}</b><small>${l}</small></div>`).join('')}</div>`;
  }
  const tot = gg.length ? (corsa ? gg.reduce((a, d) => a + v[d], 0) : media(gg.map((d) => v[d]))) : null, quando = per === '30' ? ', ultimi 30 giorni' : per === 'Tutto' ? (anni.length ? ' ' + anni[anni.length - 1] + '–' + anni[0] : '') : ' ' + per;
  return `<div style="margin-top:20px"><p class="enorme">${tot === null ? '–' : corsa ? mille(tot) : f(tot)}<span> ${M[4]}</span></p><p class="g">${tot === null ? 'Nessun dato in questo periodo' : M[5] + quando}</p></div>${grafico}${sotto}
${scorri([['30', '30 giorni'], ['Tutto', 'Tutto'], ...anni.map((a) => [a, a])], 'periodo', per)}${S.met === 'peso' && Archivio.extra.misure.length ? btn('apri', 'misure', 'Misure del corpo', 'link cen') : ''}`;
}
function volumi(chiave) { // chiave: v0…v5 = vecchio file, altrimenti il lunedì della settimana
  const g = {}; GRUPPI.forEach((x) => { g[x.g] = { n: x.g, v: 0, s: 0, ex: {} }; });
  const metti = (e, v, s) => { const x = g[GRUPPO[e]]; if (!x || !s) return; x.v += v; x.s += s; const y = (x.ex[e] = x.ex[e] || [0, 0]); y[0] += v; y[1] += s; };
  if (chiave[0] === 'v') Object.entries(Archivio.extra.volumi).forEach(([e, l]) => metti(e, ...l[+chiave[1]]));
  else sedute().filter((s) => lunedi(s.data) === chiave).forEach((s) => Object.values(s.serie).forEach((x) => metti(x.n, x.kg * x.reps, 1)));
  return g;
}
function vCarichi() {
  const ora = lunedi(oggi()), sett = [...new Set([ora, ...sedute().map((s) => lunedi(s.data))])].sort().reverse(), sel = S.sett || ora, vecchia = sel[0] === 'v';
  const g = Object.values(volumi(sel)).sort((a, b) => b.v - a.v || b.s - a.s), mx = Math.max(1, ...g.map((x) => x.v)), tot = g.reduce((a, x) => a + x.v, 0);
  const serie = vecchia ? [0, 1, 2, 3, 4, 5].map((i) => ['v' + i, i + 1]) : sett.slice(0, 6).reverse().map((l) => [l, data(l).getDate() + '/' + (data(l).getMonth() + 1)]), storia = serie.map(([k, t]) => ({ k, t, g: volumi(k) }));
  const det = (x) => { const m = Math.max(1, ...storia.map((q) => q.g[x.n].v)); return `<div class="det"><div class="barre" role="img" aria-label="${x.n}, volume per settimana">${storia.map((q) => `<span><i style="height:${Math.max(3, R(q.g[x.n].v / m * 60))}px;background:${q.k === sel ? '#FF8A2A' : '#FFCB9C'}"></i>${q.t}</span>`).join('')}</div><p class="nota" style="margin:2px 0 8px">${vecchia ? 'Settimane del vecchio file' : 'Settimane, dal lunedì'}</p>${Object.entries(x.ex).map(([e, y]) => `<div class="es"><span>${esc(e)}</span><b>${y[1]} serie, ${y[0] ? mille(y[0]) + ' kg' : 'corpo libero'}</b></div>`).join('')}</div>`; };
  const pr = GIORNI.map((n, w) => ({ n, w, p: precedente(w, '') })).filter((x) => x.p);
  return `<div style="margin:18px 0 12px"><p class="enorme" style="font-size:54px">${mille(tot)}<span> kg</span></p><p class="g">${vecchia ? 'sollevati nella settimana ' + (+sel[1] + 1) + ' del vecchio file' + (+sel[1] > 3 ? ', incompleta' : '') : tot ? 'sollevati nella settimana del ' + giornoLungo(sel) : 'Nessuna serie nella settimana del ' + giornoLungo(sel)}</p></div>
${scorri([...sett.map((l) => [l, l === ora ? 'Questa' : giornoLungo(l)]), ...(Object.keys(Archivio.extra.volumi).length ? [0, 1, 2, 3, 4, 5].map((i) => ['v' + i, 'File ' + (i + 1)]) : [])], 'sett', sel)}
<h2 class="h2">Volume per gruppo muscolare</h2>${g.map((x) => `<div class="gr">${btn('gruppo', x.n, `<span><b>${x.n}</b><em>${x.s} serie <b>${mille(x.v)} kg</b></em></span><i><i style="width:${x.v / mx * 100}%"></i></i>`, '', `aria-expanded="${S.gruppo === x.n}"`)}${S.gruppo === x.n ? det(x) : ''}</div>`).join('')}
<p class="nota">Volume = chili × ripetizioni. Gli esercizi a corpo libero contano solo nelle serie; lo stacco è nel dorso.</p>
<h2 class="h2">Prossimi carichi</h2>${pr.length ? '<p class="g" style="margin-bottom:8px">Con 3 o più ripetizioni di margine si sale, con 0 si scende.</p>' + pr.map((x) => `<div class="gr">${btn('prossimi', x.w, `<span><b>${x.n}</b><em>dopo il ${giornoLungo(x.p.data)}</em></span>`, '', `aria-expanded="${S.prossimi === x.w}"`)}${S.prossimi === x.w ? '<div class="det">' + SCHEDA[x.w].bl.flatMap((b, bi) => b.ex.map((e, xi) => { const l = Object.values(x.p.serie).filter((y) => y.n === e.n); if (!l.length || /Toes/.test(e.n)) return ''; const k = e.r.map((_, r) => proposta(x.w, { bi, xi, r, b, e }, '', 'ok')); return `<div class="es"><span>${esc(e.n)}</span><b>${fmt(Math.max(...l.map((y) => y.kg)))} → ${fmt(Math.max(...k))} kg</b></div>`; })).join('') + '</div>' : ''}</div>`).join('') : '<p class="g">Compaiono qui dopo ogni seduta di benchmark.</p>'}`;
}
const vProgressi = () => `<div class="scr"><header class="top"><h1>Progressi</h1></header><div class="cinque" role="group">${Object.entries(METRICHE).map(([k, m]) => btn('met', k, m[0], '', `aria-pressed="${S.met === k}" ${S.met === k ? `style="background:${m[1]};color:${m[3]}"` : ''}`)).join('')}</div>${S.met === 'carichi' ? vCarichi() : vGrafico()}</div>`;

// ---------- voce ----------
let voce = null;
function capacita() { // riconoscimento vocale di Chrome: serve la rete, senza si usa la tastiera
  const R = window.SpeechRecognition || window.webkitSpeechRecognition; if (!R) return;
  const v = { avvia() { const r = new R(); r.lang = 'it-IT'; r.interimResults = false; const base = S.detto.trim(); let detto = '';
    r.onresult = (e) => { detto = [...e.results].filter((x) => x.isFinal).map((x) => x[0].transcript.trim()).join(' '); if (S.foglio === 'cibo' && !S.nuovo) mostra((base ? base + ', ' : '') + detto); };
    r.onerror = (e) => { S.msg = e.error === 'not-allowed' ? 'Microfono non consentito: usa quello della tastiera.' : e.error === 'network' ? 'La voce qui ha bisogno della rete: usa il microfono della tastiera.' : e.error === 'no-speech' ? 'Non ho sentito nulla, riprova.' : ''; };
    r.onend = () => { S.ascolta = false; v.r = null; disegna(); }; v.r = r; S.ascolta = true; r.start(); disegna(); },
    stop() { if (v.r) v.r.stop(); } };
  const rete = () => { voce = navigator.onLine ? v : null; if (S.foglio === 'cibo') dalDb(); };
  addEventListener('online', rete); addEventListener('offline', rete); rete();
}
function detta(v) { S.detto = v; const r = leggi(v); S.trovati = r.trovati; S.ignoti = r.ignoti; const cambia = r.pasto !== null && r.pasto !== S.mpasto; if (cambia) S.mpasto = r.pasto; return cambia; }
function mostra(t) { const cambia = detta(t), e = document.getElementById('n-detto'); if (cambia || !e) { disegna(); return; } e.value = t; document.getElementById('ris').innerHTML = risultati(); }
// ---------- Claude: chiedi e incolla ----------
// L'app non può parlare direttamente con il tuo account: passa la domanda all'app Claude dal menu Condividi e tu riporti la risposta.
const FORMA = 'Rispondi solo con questo JSON, valori per 100 g, null se non sei sicuro: {"nome":"","kcal":0,"proteine":0,"carboidrati":0,"grassi":0}';
const RICHIESTA_NOME = 'Cerca sul web i valori nutrizionali di questo prodotto venduto in Italia, dal sito del produttore o da una fonte affidabile: ', RICHIESTA_FOTO = 'Leggi questa etichetta nutrizionale, colonna per 100 g. ';
let foto = null;
async function passaAClaude(testo, file) {
  const copiato = navigator.clipboard ? navigator.clipboard.writeText(testo).then(() => true, () => false) : Promise.resolve(false);
  try {
    if (!navigator.share || (file && !navigator.canShare({ files: [file] }))) throw new Error('assente');
    await navigator.share(file ? { files: [file], text: testo } : { text: testo });
    S.msg = 'Quando Claude risponde, copia la risposta e torna qui su “Incolla risposta”.' + (file ? ' Se la domanda non compare accanto alla foto, incollala: è già copiata.' : '');
  } catch (e) { if (e && e.name === 'AbortError') return; S.msg = (await copiato) ? 'Domanda copiata: incollala in Claude, poi torna qui con la risposta.' : 'Condivisione non disponibile: scrivi i valori a mano.'; }
  disegna();
}
async function incolla() { try { usaRisposta(await navigator.clipboard.readText()); } catch { S.incolla = true; S.msg = 'Incolla qui sotto la risposta di Claude.'; } disegna(); }
function usaRisposta(t) {
  let r = null; try { r = JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1)); } catch { /* non è la risposta attesa */ }
  if (!r || !S.nuovo) { S.msg = 'Negli appunti non trovo la risposta di Claude: copiala e riprova.'; return false; }
  const v = ['kcal', 'proteine', 'carboidrati', 'grassi'].map((k) => typeof r[k] === 'number' && r[k] >= 0 && r[k] <= 900 ? fmt(r[k]) : '');
  [S.nuovo.k, S.nuovo.p, S.nuovo.c, S.nuovo.f] = v; if (!S.nuovo.n.trim() && r.nome) S.nuovo.n = String(r.nome).slice(0, 60);
  S.msg = v.every(Boolean) ? 'Valori inseriti: controllali prima di salvare.' : 'Alcuni valori mancano: completali tu.'; S.incolla = false; foto = null; return true;
}
const vClaude = () => navigator.onLine ? `<div class="rapidi">${btn('chiediClaude', '', 'Cerca con Claude', '', 'style="background:var(--vt)"')}${foto ? btn('inviaFoto', '', 'Invia la foto a Claude', '', 'style="background:var(--ve)"') : `<label class="pill verde foto">Fotografa etichetta<input type="file" id="n-foto" accept="image/*" capture="environment"></label>`}${btn('incolla', '', 'Incolla risposta')}</div>${S.incolla ? '<textarea id="n-risp" data-i="risp" rows="3" aria-label="Risposta di Claude" style="margin-top:8px"></textarea>' : ''}` : '<p class="g">Senza rete copia i valori dall’etichetta. Con la rete puoi chiedere a Claude.</p>';

// ---------- copia dei dati ----------
async function salvaCopia() {
  const nome = 'bambs-copia-' + oggi() + '.json', testo = Archivio.esporta(), p = () => document.getElementById('copiamsg');
  try {
    const f = new File([testo], nome, { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = nome; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    await Archivio.copiaFatta(); S.msg = 'Copia creata: controlla nei Download il file ' + nome + '.';
  } catch { S.msg = 'Copia non riuscita, riprova.'; }
  if (p()) disegna();
}
async function carica(file) {
  try { const n = await Archivio.importa(await file.text()); riempi(); S.nuova = false; S.msg = 'Copia caricata: ' + n + ' voci nuove o aggiornate.'; }
  catch (e) { S.msg = e.message || 'File non leggibile.'; }
  disegna();
}
const vBenvenuto = () => `<main class="vuoto"><h1>Bambs Does Gym</h1><p class="g" style="margin-bottom:20px">Funziona anche senza rete. I dati restano su questo telefono.</p>${campoCopia('Carica il tuo file', 'big or benv')}${btn('zero', '', 'Inizia da zero', 'link cen')}<p class="rosso" role="status" style="margin-top:12px">${esc(S.msg)}</p></main>`;

// ---------- disegno ----------
let sporco = false;
function disegna() {
  const st = Archivio.stato();
  if (st !== 'pronto') {
    const t = { carico: 'Carico i tuoi dati…', assente: 'Il browser non permette di salvare i dati. Apri l’app con Chrome, non in una finestra in incognito.' }[st];
    app.innerHTML = `<main class="vuoto"><h1>Bambs Does Gym</h1><p>${t}</p></main>`; return;
  }
  sporco = false;
  if (S.nuova) { app.innerHTML = vBenvenuto(); return; }
  const att = document.activeElement, id = app.contains(att) ? att.id : '', sel = id && att.selectionStart !== undefined && att.type !== 'date' ? [att.selectionStart, att.selectionEnd] : null;
  const chiave = S.lavoro ? 'l' + S.i + S.pausa : S.tab + (S.tab === 'progressi' ? S.met : ''), xs = [...app.querySelectorAll('.scorri')].map((e) => e.scrollLeft), y = (app.querySelector('.scr') || {}).scrollTop || 0, yf = (app.querySelector('.foglio') || {}).scrollTop || 0, uguale = app.dataset.k === chiave;
  const corpo = S.lavoro && S.cur ? (S.pausa >= 0 ? vPausa() : vSerie()) : (S.tab === 'oggi' ? vOggi() : S.tab === 'allenamento' ? vScheda() : S.tab === 'progressi' ? vProgressi() : vDiario()) + `<nav aria-label="Navigazione">${[['oggi', 'Oggi'], ['allenamento', 'Allenamento'], ['diario', 'Diario'], ['progressi', 'Progressi']].map(([k, t]) => btn('tab', k, t, S.tab === k ? 'on' : '', S.tab === k ? 'aria-current="page"' : '')).join('')}</nav>`;
  app.innerHTML = (Archivio.errore() ? `<div class="avviso" role="status">${Archivio.errore()}</div>` : '') + corpo + (S.foglio ? vFogli() : '');
  app.dataset.k = chiave;
  if (uguale) { const a = app.querySelector('.scr'); if (a) a.scrollTop = y; app.querySelectorAll('.scorri').forEach((e, i) => { e.scrollLeft = xs[i] || 0; }); const f = app.querySelector('.foglio'); if (f) f.scrollTop = yf; }
  const e = id && document.getElementById(id);
  if (e) { e.focus({ preventScroll: true }); if (sel) try { e.setSelectionRange(...sel); } catch { /* campo senza selezione */ } }
}
const scrive = () => { const a = document.activeElement; return app.contains(a) && /INPUT|TEXTAREA/.test(a.tagName); };
// i dati nuovi non ridisegnano mentre si scrive: si aspetta la fine
const dalDb = () => {
  if (S.cur && D.sedute[S.cur.id]) S.cur = { id: S.cur.id, ...D.sedute[S.cur.id] };
  else if (!S.cur && Archivio.stato() === 'pronto') { const a = sedute().find((s) => s.aperta && s.data >= piu(oggi(), -1)); if (a) { S.cur = a; S.w = a.w; S.i = prima(a, 0); prepara(); } }
  if (scrive() || premuto) sporco = true; else disegna();
};
let premuto = false; // un ridisegno tra pressione e rilascio farebbe perdere il tocco
const riprova = () => setTimeout(() => { if (sporco && !scrive() && !premuto) disegna(); }, 300);
document.addEventListener('pointerdown', () => { premuto = true; }, true);
for (const e of ['pointerup', 'pointercancel']) document.addEventListener(e, () => { premuto = false; riprova(); }, true);
document.addEventListener('focusout', riprova);

// ---------- seduta ----------
const prima = (c, da) => { const n = SCHEDA[c.w].st.length; for (let k = 0; k < n; k++) if (!c.serie[(da + k) % n]) return (da + k) % n; return n - 1; };
function prepara() {
  const c = S.cur, p = SCHEDA[c.w].st[S.i], s = c.serie[S.i];
  if (s) { S.kg = fmt(s.kg); S.reps = fmt(s.reps); S.rir = s.rir ?? null; return; }
  let kg = null; SCHEDA[c.w].st.forEach((x, j) => { if (j < S.i && x.bi === p.bi && x.xi === p.xi && c.serie[j]) kg = c.serie[j].kg; });
  const pr = proposta(c.w, p, c.id, c.feel);
  if (c.feel === 'dolore') kg = kg ?? (/Toes/.test(p.e.n) ? 0 : null); else if (p.e.r.length === 7 ? pr !== null : kg === null) kg = pr;
  S.kg = fmt(kg); S.reps = c.feel === 'dolore' ? '' : String(p.e.r[p.r]); S.rir = null;
}
const salvaCur = () => { const { id, ...x } = S.cur; Archivio.salva('sedute/' + id, x); };
function salvaGiorno(d, x, dopo) { const g = giorno(d), o = obiettivi(); Archivio.salva('giorni/' + d, { ...g, ob: g.ob && d < oggi() ? g.ob : { gk: o.gk, mp: o.mp, mf: o.mf }, ...x }, dopo); }
function sposta(id, verso) {
  const giro = (v, passo, min) => fmt(Math.max(min, R(((num(v) || 0) + verso * passo) * 100) / 100));
  if (id === 'kg') S.kg = giro(S.kg, SCHEDA[S.cur.w].st[S.i].e.inc, 0);
  else if (id === 'reps') S.reps = giro(S.reps, 1, 1);
  else if (id === 'peso') S.peso = giro(S.peso, 0.1, 20);
  else if (id === 'ps') S.passi.s = giro(S.passi.s, 500, 0); else if (id === 'pk') S.passi.km = giro(S.passi.km, 0.5, 0); else if (id === 'po') S.passi.o = giro(S.passi.o, 50, 0);
  else { S.ob[id] = giro(S.ob[id], { gk: 50, mp: 0.1, mf: 0.05 }[id], 0); salvaOb(); }
}
const zitto = () => { if (S.ascolta && voce) voce.stop(); S.msg = ''; S.incolla = false; foto = null; };
function salvaOb() { const v = { gk: num(S.ob.gk), mp: num(S.ob.mp), mf: num(S.ob.mf) }; if (v.gk > 0 && v.mp !== null && v.mf !== null && v.mp >= 0 && v.mf >= 0) Archivio.salva('impostazioni/obiettivi', v, 600); }

const AZIONI = {
  tab(v) { S.tab = v; if (v === 'diario' || v === 'oggi') S.giorno = oggi(); if (v === 'allenamento' && !S.cur) S.w = Math.min(5, oggiW()); },
  copia() { salvaCopia(); return false; },
  collega() { const r = S.col.r.trim().replace(/^https:\/\/github\.com\//, '').replace(/\/$/, ''), t = S.col.t.trim(); if (!/^[\w.-]+\/[\w.-]+$/.test(r) || t.length < 20) { S.msg = 'Scrivi l’archivio come nomeutente/bambs-dati e incolla la chiave.'; return; } S.col = { r: '', t: '' }; Archivio.collega({ repo: r, chiave: t }).then(() => sincronizza(true)); S.msg = 'Collego…'; },
  scollega() { Archivio.collega(null); S.msg = 'Scollegata: i dati restano sul telefono.'; }, sincro() { S.msg = navigator.onLine ? 'Sincronizzo…' : 'Serve la rete.'; sincronizza(true); },
  chiediClaude() { const n = S.nuovo.n.trim(); if (!n) { S.msg = 'Scrivi prima il nome del prodotto.'; return; } passaAClaude(RICHIESTA_NOME + JSON.stringify(n.slice(0, 80)) + '. ' + FORMA); return false; },
  inviaFoto() { passaAClaude(RICHIESTA_FOTO + FORMA, foto); return false; }, incolla() { incolla(); return false; }, zero() { S.nuova = false; },
  apri(v) { S.foglio = v; S.msg = ''; S.elimina = false; if (v === 'obiettivi') { const o = obiettivi(); S.ob = { gk: fmt(o.gk), mp: fmt(o.mp), mf: fmt(o.mf) }; } },
  chiudi() { S.foglio = ''; S.nuovo = null; zitto(); },
  met(v) { S.met = v; }, periodo(v) { S.per = v; }, sett(v) { S.sett = v; }, gruppo(v) { S.gruppo = S.gruppo === v ? '' : v; }, prossimi(v) { S.prossimi = S.prossimi === +v ? -1 : +v; },
  passi(v) { S.giorno = v; const m = moto(v); S.passi = { s: m.passi === null ? '' : String(m.passi), km: m.km ? fmt(m.km) : '0', o: String(m.altre) }; S.foglio = 'passi'; },
  salvaPassi() { const s = num(S.passi.s), km = num(S.passi.km) || 0, o = num(S.passi.o) || 0; if (s === null || s < 0 || s > 200000 || km < 0 || km > 300 || o < 0 || o > 10000) return false; salvaGiorno(S.giorno, { m: { s: R(s), km, o: R(o), vista: (D.garmin[S.giorno.slice(0, 7)] || {}).ora || '' } }); S.foglio = ''; },
  parla() { S.msg = ''; if (S.ascolta) voce.stop(); else try { voce.avvia(); } catch { S.ascolta = false; S.msg = 'Microfono non disponibile: riprova o scrivi.'; } },
  giornoScheda(v) { S.w = +v; }, feel(v) { S.feel = v; },
  inizia(v) { S.w = +v; const d = oggi(); S.cur = { id: d + '-' + new Date().toTimeString().slice(0, 8).replace(/:/g, ''), data: d, w: +v, feel: S.feel, aperta: true, serie: {} }; S.i = 0; S.pausa = -1; S.fine = 0; S.lavoro = true; prepara(); },
  riprendi() { S.lavoro = true; S.w = S.cur.w; }, esci() { S.lavoro = false; S.tab = 'oggi'; if (!nSerie(S.cur)) S.cur = null; },
  vaiSerie(v) { S.i = +v; prepara(); }, rir(v) { S.rir = S.rir === +v ? null : +v; }, salta() { S.fine = 0; }, altri30() { S.fine += 30000; },
  avanti() { S.pausa = -1; }, vaiBlocco(v) { const st = SCHEDA[S.cur.w].st; S.i = st.findIndex((x, i) => x.bi === +v && !S.cur.serie[i]); S.pausa = -1; S.foglio = ''; prepara(); },
  giu(v) { sposta(v, -1); }, su(v) { sposta(v, 1); },
  serie() {
    if (!validi()) return;
    const c = S.cur, st = SCHEDA[c.w].st, p = st[S.i], era = !!c.serie[S.i];
    c.serie = { ...c.serie, [S.i]: { n: p.e.n, r: p.r, kg: num(S.kg), reps: R(num(S.reps)), rir: S.rir } }; salvaCur();
    if (nSerie(c) === st.length) { S.foglio = 'fine'; S.fine = 0; return; }
    const stesso = st.findIndex((x, i) => x.bi === p.bi && !c.serie[i]);
    if (stesso >= 0) { let n = S.i; do n = (n + 1) % st.length; while (st[n].bi !== p.bi || c.serie[n]); S.i = n; if (!era) S.fine = p.xi === p.b.ex.length - 1 ? Date.now() + p.b.rec * 1000 : 0; }
    else { S.i = prima(c, S.i); S.fine = 0; if (!era) S.pausa = p.bi; }
    prepara();
  },
  salvaSeduta() { S.cur.aperta = false; salvaCur(); S.cur = null; S.lavoro = false; S.foglio = ''; S.feel = 'ok'; S.pausa = -1; S.tab = 'oggi'; },
  eliminaSeduta() { if (nSerie(S.cur) && !S.elimina) { S.elimina = true; return; } if (D.sedute[S.cur.id]) Archivio.elimina('sedute/' + S.cur.id); S.cur = null; S.lavoro = false; S.foglio = ''; S.pausa = -1; S.tab = 'oggi'; },
  sposta(v) { const d = piu(S.giorno, +v); if (d <= oggi() && d >= '2018-01-15') { S.giorno = d; S.pasto = -1; } }, sceglie() { S.sceglie = !S.sceglie; }, pasto(v) { S.pasto = S.pasto === +v ? -1 : +v; },
  togli(v) { const [m, n] = v.split('-').map(Number); const p = pasti(S.giorno); p[m] = p[m].filter((_, i) => i !== n); salvaGiorno(S.giorno, { pasti: { ...p } }); },
  peso(v) { S.giorno = v; S.peso = fmt(giorno(v).w || pesoAl(v).w); S.foglio = 'peso'; },
  salvaPeso() { const w = num(S.peso); if (w >= 20 && w <= 300) { salvaGiorno(S.giorno, { w: R(w * 10) / 10 }); S.foglio = ''; } },
  cibo(v) { const h = new Date().getHours(); if (S.tab === 'oggi') S.giorno = oggi(); S.mpasto = v !== '' ? +v : h < 11 ? 0 : h < 15 ? 1 : h < 19 ? 3 : 2; S.foglio = 'cibo'; S.detto = ''; S.trovati = []; S.ignoti = []; S.nuovo = null; },
  qualePasto(v) { S.mpasto = +v; }, rapido(v) { const x = alimenti().find((y) => y.id === v); S.trovati = [{ id: x.id, n: x.n, k: x.k, p: x.p, c: x.c, f: x.f, por: x.por, g: x.por }]; },
  come() { S.trovati = pasti(piu(S.giorno, -1))[S.mpasto].map((x) => ({ ...x })); },
  meno(v) { const x = S.trovati[+v], s = x.id === 'uova' ? 50 : x.g <= 30 ? 5 : 10; x.g -= Math.min(x.g, s); if (!x.g) S.trovati.splice(+v, 1); }, piu(v) { const x = S.trovati[+v]; x.g += x.id === 'uova' ? 50 : x.g < 30 ? 5 : 10; },
  mangia() { zitto(); const p = pasti(S.giorno); p[S.mpasto] = p[S.mpasto].concat(S.trovati); salvaGiorno(S.giorno, { pasti: { ...p } }); if (S.tab === 'diario') S.pasto = S.mpasto; if (S.ignoti.length) { S.trovati = []; S.detto = S.ignoti.map((x) => (x.g ? x.g + ' g di ' : '') + x.n).join(', '); } else S.foglio = ''; },
  crea(v) { zitto(); const x = S.ignoti[+v]; S.nuovo = { n: x.n[0].toUpperCase() + x.n.slice(1), da: +v, k: '', p: '', c: '', f: '', g: x.g || 100 }; }, nuovo() { zitto(); S.nuovo = { n: '', da: -1, k: '', p: '', c: '', f: '', g: 100 }; }, annullaNuovo() { S.nuovo = null; zitto(); },
  salvaNuovo() {
    const x = S.nuovo, v = { n: x.n.trim().slice(0, 60), k: num(x.k), p: num(x.p), c: num(x.c), f: num(x.f) }, g = num(x.g), er = document.getElementById('errore');
    if (!piano(v.n) || [v.k, v.p, v.c, v.f].some((y) => y === null || y < 0) || !(g > 0)) { er.className = 'rosso'; er.textContent = 'Compila tutti i campi con numeri da 0 in su.'; return false; }
    if (v.k > 900 || v.p + v.c + v.f > 101) { er.className = 'rosso'; er.textContent = 'Controlla i valori: sono per 100 g?'; return false; }
    const id = piano(v.n).replace(/[ %]+/g, '-').slice(0, 60); Archivio.salva('alimenti/' + id, { ...v, por: R(g) });
    S.trovati.push({ id: 'mio-' + id, ...v, por: R(g), g: R(g) }); if (x.da >= 0) S.ignoti.splice(x.da, 1); if (!S.detto) S.detto = v.n; S.nuovo = null; zitto();
  },
  rapporto(v) { [S.ob.mp, S.ob.mf] = v.split('/'); salvaOb(); },
};
app.addEventListener('click', (e) => {
  const b = e.target.closest('[data-a]'); if (!b || !b.dataset.a || (b.classList.contains('velo') && e.target !== b)) return;
  if (AZIONI[b.dataset.a](b.dataset.v || '') !== false) disegna();
});
app.addEventListener('input', (e) => {
  const i = e.target.dataset.i, v = e.target.value; if (!i) return;
  if (i === 'kg' || i === 'reps') { S[i] = v; document.getElementById('fatta').textContent = testoSerie(); }
  else if (i === 'peso') S.peso = v;
  else if (i in { gk: 1, mp: 1, mf: 1 }) { S.ob[i] = v; salvaOb(); document.getElementById('riep').textContent = riepilogo(); }
  else if (i === 'nota') salvaGiorno(S.giorno, { nota: v.slice(0, 5000) }, 700);
  else if (i === 'detto') { if (detta(v)) disegna(); else document.getElementById('ris').innerHTML = risultati(); }
  else if (i === 'ps') S.passi.s = v; else if (i === 'pk') S.passi.km = v; else if (i === 'po') S.passi.o = v;
  else if (i === 'gr') S.col.r = v; else if (i === 'gt') S.col.t = v;
  else if (i === 'risp') { if (v.includes('}') && usaRisposta(v)) disegna(); }
  else if (i[0] === 'n' && S.nuovo) S.nuovo[i[1]] = v;
});
app.addEventListener('change', (e) => { if (e.target.id === 'n-foto' && e.target.files[0]) { foto = e.target.files[0]; S.msg = 'Foto pronta: ora inviala a Claude.'; disegna(); return; } if (e.target.id === 'n-copia' && e.target.files[0]) { carica(e.target.files[0]); return; } if (e.target.dataset.i === 'data' && e.target.value && e.target.value <= oggi()) { S.giorno = e.target.value; S.sceglie = false; disegna(); } });
setInterval(() => {
  const r = document.getElementById('rec');
  if (r) { const m = mancano(); if (m > 0) r.textContent = mmss(m); else if (!scrive() && !premuto) disegna(); else r.textContent = '0:00'; }
  if (S.visto !== oggi()) { if (S.giorno === S.visto) S.giorno = oggi(); S.visto = oggi(); if (!S.cur) S.w = Math.min(5, oggiW()); dalDb(); }
}, 500);

// ---------- avvio ----------
S.w = Math.min(5, oggiW());
async function sincronizza(forza) { const n = await Sincro.giro(forza === true); if (n === false) return; if (forza === true) S.msg = Sincro.stato() ? '' : 'Sincronizzazione riuscita.'; dalDb(); }
const riempi = () => { STORICO = Archivio.extra.storico; GARMIN = Archivio.extra.garminStorico; };
capacita();
Archivio.apri(() => { if (Archivio.stato() === 'pronto' && !S.partita) { S.partita = true; riempi(); S.nuova = Archivio.vuoto(); setTimeout(sincronizza, 1500); } dalDb(); });
addEventListener('online', () => sincronizza()); document.addEventListener('visibilitychange', () => sincronizza());
if ('serviceWorker' in navigator && location.protocol === 'https:' || location.hostname === 'localhost') navigator.serviceWorker.register('sw.js').catch(() => {});
}
