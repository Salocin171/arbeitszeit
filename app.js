import * as C from './calc.js';

const KEY = 'arbeitszeit';
const $ = s => document.querySelector(s);
const pad = n => String(n).padStart(2, '0');
// "Heute" aus lokaler Zeit (toISOString wäre UTC und nach Mitternacht falsch)
const today = () => {
  const d = new Date();
  return { y: d.getFullYear(), m: d.getMonth() + 1, iso: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` };
};

// ---------- Daten ----------

function load() {
  const raw = localStorage.getItem(KEY);
  if (raw) {
    try { return C.normalize(JSON.parse(raw)); }
    catch { // unlesbare Daten nie einfach überschreiben: einmal wegsichern
      localStorage.setItem(`${KEY}-defekt-${Date.now()}`, raw);
      localStorage.removeItem(KEY);
      setTimeout(() => alert('Deine gespeicherten Daten konnten nicht gelesen werden. Bitte unter „Einstellungen“ deine Sicherung einlesen.'));
    }
  }
  return { version: 1, years: [C.emptyYear(today().y)] };
}

function save() {
  try { localStorage.setItem(KEY, JSON.stringify(data)); }
  catch { alert('Speichern hat leider nicht geklappt. Bitte die App neu öffnen.'); }
}

let data = load();
const defaultYear = () => (data.years.find(y => y.year === today().y) ?? data.years.at(-1)).year;
const ui = { tab: 'home', month: null, year: defaultYear() };
const year = () => data.years.find(y => y.year === ui.year) ?? data.years.at(-1);
navigator.storage?.persist?.(); // bittet den Browser, die Daten nicht zu löschen

// ---------- Bausteine ----------

const card = (html, tone = '') => `<section class="card ${tone}">${html}</section>`;
const bar = (p, tone = '') =>
  `<div class="bar ${tone}" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(p * 100)}"><i style="width:${p * 100}%"></i></div>`;
const arrow = v => ({ plus: '▲', minus: '▼' })[C.tone(v)] ?? '=';
const addButton = (month = '') => `<button class="primary" data-act="add" data-v="${month}">＋ Stunden eintragen</button>`;

function yearSwitcher() {
  const ys = data.years.map(y => y.year), i = ys.indexOf(year().year);
  return `<div class="years">
    <button class="round" data-act="year" data-v="${ys[i - 1]}" ${i > 0 ? '' : 'disabled'} aria-label="Vorheriges Jahr">‹</button>
    <span>${year().year} <i class="season" aria-hidden="true">${season.icon}</i></span>
    <button class="round" data-act="year" data-v="${ys[i + 1]}" ${i < ys.length - 1 ? '' : 'disabled'} aria-label="Nächstes Jahr">›</button>
  </div>`;
}

// ---------- Übersicht ----------

function home() {
  const y = year(), t = today(), s = C.saldo(y), last = C.lastCountedMonth(y), run = C.runningMonth(y), tone = C.tone(s);

  let saldo = '<h2>Mein Saldo</h2>';
  const carry = y.carryOver ?? 0;
  if (last || carry) {
    const amount = C.fmt(Math.abs(s));
    const basis = [last && `Bis Ende ${C.MONTHS[last - 1]}`, carry && `mit Übertrag ${C.fmtSigned(carry)}`].filter(Boolean).join(', ');
    saldo += `<div class="line wrap"><p class="status ${tone}">${arrow(s)} ${C.statusText(s)}</p>
      <p class="num ${tone}">${C.fmtSigned(s)} Std.</p></div>
      <p>${!tone ? 'Du hast genau so viel gearbeitet, wie nötig war.'
        : `Du hast ${amount} Stunden ${s > 0 ? 'mehr' : 'weniger'} gearbeitet als nötig.`}</p>
      <p class="muted small">${basis}</p>`;
  } else {
    saldo += `<p class="status">Noch keine Monate eingetragen</p>
      <p>Sobald du Stunden einträgst, siehst du hier, ob du im Plus oder im Minus bist.</p>`;
  }
  if (run) saldo += `<hr><p class="muted">Laufender Monat (${C.MONTHS[run - 1]}): ${C.fmt(C.haben(y, run))} von ${C.fmt(C.soll(y, run))} Stunden. Er wird am Monatsende in den Saldo eingerechnet.</p>`;

  const r = C.remaining(y), p = C.progress(y);
  let rest = `<h2>Noch zu arbeiten in ${y.year}</h2>`;
  if (y.yearlyTarget <= 0) rest += '<p>Bitte trage zuerst das Jahressoll unter „Einstellungen“ ein.</p>';
  else {
    rest += r > 0 ? `<p class="num xl">${C.fmt(r)} Stunden</p>`
      : `<p class="status plus">✓ Jahressoll erreicht</p>${r < -0.005 ? `<p>${C.fmt(-r)} Stunden darüber</p>` : ''}`;
    rest += `${bar(p)}<p>${C.fmt(C.totalHaben(y))} von ${C.fmt(y.yearlyTarget)} Std. geschafft (${Math.round(p * 100)}&nbsp;%)</p>`;
  }

  let hint = '';
  if (!data.years.some(x => x.year === t.y)) hint = `Das Jahr ${t.y} ist noch nicht angelegt. Du kannst es unter „Einstellungen“ starten.`;
  else if (y.year === t.y && !C.entriesIn(y, t.m).length) hint = `${C.MONTHS[t.m - 1]}: noch nichts eingetragen.`;

  return yearSwitcher() + card(saldo, last ? tone : '') + card(rest)
    + (hint ? `<p class="hint">${hint}</p>` : '') + addButton();
}

function chart(y) {
  const rows = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].filter(m => C.isCounted(y, m))
    .map(m => ({ m, d: C.haben(y, m) - C.soll(y, m) }));
  if (!rows.length) return '';
  const max = Math.max(...rows.map(r => Math.abs(r.d)), 0.01);
  return card(`<h2>Plus und Minus pro Monat</h2>
    <div class="chart" role="img" aria-label="Diagramm: Plus und Minus pro Monat">
      ${rows.map(({ m, d }) => {
        const w = `style="width:${(Math.abs(d) / max) * 100}%"`, tone = C.tone(d);
        return `<div class="row"><span>${C.MONTHS_SHORT[m - 1]}</span>
          <div class="half neg">${d < 0 ? `<i class="minus" ${w}></i>` : ''}</div>
          <div class="half pos">${d > 0 ? `<i class="plus" ${w}></i>` : ''}</div>
          <b class="${tone}">${C.fmtSigned(d)}</b></div>`;
      }).join('')}
    </div>
    <p class="muted small">Grün und „+“ = mehr gearbeitet als Soll, Rot und „−“ = weniger.</p>`);
}

// ---------- Monate ----------

function months() {
  const y = year();
  return yearSwitcher() + chart(y) + [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(m => {
    const h = C.haben(y, m), s = C.soll(y, m), d = h - s, has = C.entriesIn(y, m).length > 0;
    const tone = C.isCounted(y, m) ? C.tone(d) : '';
    const right = C.isCounted(y, m) ? `<b class="${tone}">${C.fmtSigned(d)} Std.</b>`
      : `<span class="pill">${has ? 'läuft' : 'offen'}</span>`;
    return `<button class="card month ${tone}" data-act="month" data-v="${m}">
      <div class="line"><h3>${C.MONTHS[m - 1]}</h3>${right}<span class="chev" aria-hidden="true">›</span></div>
      ${bar(s > 0 ? Math.min(h / s, 1) : 0, tone)}
      <div class="line muted"><span>Soll ${C.fmt(s)}</span><span>${has ? `Gearbeitet ${C.fmt(h)}` : 'Noch nichts eingetragen'}</span></div>
    </button>`;
  }).join('') + '<p class="muted small center">Tippe auf einen Monat, um Einträge zu sehen oder zu ändern.</p>';
}

function monthDetail(m) {
  const y = year(), list = C.entriesIn(y, m), h = C.haben(y, m), s = C.soll(y, m), d = h - s;
  const counted = C.isCounted(y, m), tone = counted ? C.tone(d) : '';
  const head = (counted
    ? `<p class="status ${tone}">${arrow(d)} ${C.statusText(d)}</p><p class="num ${tone}">${C.fmtSigned(d)} Stunden zum Soll</p>`
    : `<p class="status">${list.length ? 'Monat läuft' : 'Noch nichts eingetragen'}</p>
       <p class="muted">${list.length ? 'Wird am Monatsende in den Saldo eingerechnet.' : 'Trage deine Stunden ein.'}</p>`)
    + bar(s > 0 ? Math.min(h / s, 1) : 0, tone)
    + `<div class="stats"><div><small>Gearbeitet</small><b>${C.fmt(h)} Std.</b></div>
       <div><small>Soll</small><b>${C.fmt(s)} Std.</b></div>
       <div><small>Noch offen im Jahr</small><b>${C.fmt(C.remainingAfter(y, m))} Std.</b></div></div>`;

  const sollCard = `<h2>Soll-Stunden dieses Monats</h2>
    <label class="field">Soll <input type="text" inputmode="decimal" data-field="soll" value="${C.fmt(s)}"> Std.</label>`;

  const rows = list.map(e => {
    const [yy, mm, dd] = e.date.split('-').map(Number);
    const label = e.isMonthTotal ? 'Monatssumme<small>Alle Stunden des Monats</small>'
      : new Date(yy, mm - 1, dd).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' });
    return `<li><button class="entry" data-act="edit" data-v="${e.id}" aria-label="Eintrag ändern">
        <span>${label}</span><b>${C.fmt(e.hours)} Std.</b></button>
      <button class="trash" data-act="delete" data-v="${e.id}" aria-label="Eintrag löschen">🗑</button></li>`;
  }).join('');
  const entries = `<h2>Einträge</h2>${list.length ? `<ul class="entries">${rows}</ul><p class="muted small">Zum Ändern auf einen Eintrag tippen.</p>`
    : '<p class="muted">Noch keine Einträge in diesem Monat.</p>'}`;

  return card(head, tone) + card(sollCard) + card(entries) + addButton(m);
}

// ---------- Einstellungen ----------

function settings() {
  const y = year(), on = k => (document.documentElement.classList.contains(k) ? 'checked' : '');
  return card(`<h2>Jahr ${y.year}</h2>
      <div class="pair">
        <label class="stack">Jahressoll<span class="unit"><input type="text" inputmode="decimal" data-field="target" value="${C.fmt(y.yearlyTarget)}"> Std.</span></label>
        <label class="stack">Übertrag aus ${y.year - 1}<span class="unit"><input type="text" data-field="carry" value="${C.fmt(y.carryOver ?? 0)}" autocomplete="off"> Std.</span></label>
      </div>
      <button class="secondary" data-act="newyear">Neues Jahr starten</button>`)
    + card(`<h2>Anzeige</h2>
      <label class="switch">Große Schrift <input type="checkbox" role="switch" data-field="large" ${on('large')}></label>
      <label class="switch">Hoher Kontrast <input type="checkbox" role="switch" data-field="hc" ${on('hc')}></label>`)
    + card(`<h2>Datensicherung</h2>
      <p>Speichere ab und zu eine Sicherung.</p>
      <div class="pair"><button class="secondary" data-act="export">Speichern</button>
      <label class="secondary button">Einlesen<input type="file" data-field="import" class="vh"></label></div>`);
}

// ---------- Jahreszeiten-Deko (nur Schmuck) ----------
// Zum Ausprobieren: ?saison=weihnachten | winter | fruehling | sommer | herbst
const SEASONS = {
  weihnachten: { icon: '🎄', fall: ['❄️', '❄️', '✨'], ground: '🎁🎄⭐️🎄🎁' },
  winter: { icon: '⛄️', fall: ['❄️'], ground: '⛄️' },
  fruehling: { icon: '🌷', fly: '🐦', ground: '🌷🌼🌸🌱🌷🌼🌸' },
  sommer: { icon: '☀️', fly: '🦋', ground: '🌻🌾🌻🌾🌻' },
  herbst: { icon: '🍂', fall: ['🍂', '🍁'], ground: '🍄🍂🎃🍂🍄' },
};
const season = (() => {
  const m = new Date().getMonth() + 1;
  return SEASONS[new URLSearchParams(location.search).get('saison')]
    ?? SEASONS[m === 12 ? 'weihnachten' : m <= 2 ? 'winter' : m <= 5 ? 'fruehling' : m <= 8 ? 'sommer' : 'herbst'];
})();

function decorate() {
  const rnd = (a, b) => (a + Math.random() * (b - a)).toFixed(2);
  const fall = !season.fall ? [] : Array.from({ length: 16 }, (_, i) => `<span class="fall" style="left:${rnd(0, 100)}%;font-size:${rnd(0.7, 1.4)}rem;animation-duration:${rnd(9, 18)}s;animation-delay:-${rnd(0, 18)}s">${season.fall[i % season.fall.length]}</span>`);
  const fly = season.fly ? [0, 1, 2].map(i =>
    `<span class="fly" style="top:calc(env(safe-area-inset-top) + ${rnd(0, 3.5)}rem);animation-delay:-${i * 8 + +rnd(0, 3)}s">${season.fly}</span>`) : [];
  $('.deco').innerHTML = fall.concat(fly).join('');
}

// ---------- Zeichnen ----------

function render() {
  const detail = ui.tab === 'months' && ui.month;
  $('#title').textContent = detail ? C.MONTHS[ui.month - 1] : { home: 'Arbeitszeit', months: 'Monate', settings: 'Einstellungen' }[ui.tab];
  $('.back').hidden = !detail;
  $('.top').hidden = !detail && ui.tab !== 'settings'; // Übersicht/Monate: Jahreswechsler ist die Kopfzeile
  document.querySelectorAll('.tabs button').forEach(b => b.setAttribute('aria-current', b.dataset.v === ui.tab ? 'page' : 'false'));
  $('#view').innerHTML = (detail ? monthDetail(ui.month) : { home, months, settings }[ui.tab]())
    + (ui.tab === 'home' ? `<div class="ground" aria-hidden="true">${season.ground}</div>` : '');
}

// ---------- Eintragen-Dialog ----------

let ed = null;

function openEditor(month, entry) {
  const y = year(), t = today();
  let date = t.y === y.year ? t.iso : y.year < t.y ? `${y.year}-12-31` : `${y.year}-01-01`;
  if (month && +date.slice(5, 7) !== month) date = `${y.year}-${pad(month)}-01`;
  ed = entry
    ? { id: entry.id, mode: entry.isMonthTotal ? 'month' : 'day', date: entry.date, month: C.monthOf(entry), text: C.fmt(entry.hours) }
    : { mode: 'day', date, month: +date.slice(5, 7), text: '' };
  renderEditor();
  $('#editor').showModal();
  $('#editor').scrollTop = 0;
}

function renderEditor() {
  const y = year(), day = ed.mode === 'day';
  const modes = ed.id ? '' : `<div class="seg">${[['day', 'Ein Tag'], ['month', 'Ganzer Monat']].map(([v, l]) =>
    `<button data-act="mode" data-v="${v}" aria-pressed="${ed.mode === v}">${l}</button>`).join('')}</div>`;
  const when = day
    ? card(`<label><h2>An welchem Tag?</h2><input type="date" data-ed="date" min="${y.year}-01-01" max="${y.year}-12-31" value="${ed.date}"></label>`)
    : ed.id ? ''
      : card(`<h2>Welcher Monat?</h2><div class="grid">${C.MONTHS_SHORT.map((n, i) =>
        `<button data-act="edmonth" data-v="${i + 1}" aria-pressed="${ed.month === i + 1}" aria-label="${C.MONTHS[i]}">${n}</button>`).join('')}</div>`);
  const quick = day ? `<div class="quick">${[4, 6, 7.5, 8].map(v =>
    `<button data-act="quick" data-v="${C.fmt(v)}">${C.fmt(v)}</button>`).join('')}</div>` : '';

  $('#editor').innerHTML = `<div class="sheet">
    <div class="sheet-head"><h1 id="ed-title">${ed.id ? 'Eintrag ändern' : 'Stunden eintragen'}</h1>
      <button class="link" data-act="close">Abbrechen</button></div>
    ${modes}${when}
    ${card(`<label><h2>${day ? 'Wie viele Stunden?' : `Summe aller Stunden im ${C.MONTHS[ed.month - 1]}`}</h2>
      <span class="hours"><input id="hours" type="text" inputmode="decimal" autocomplete="off" placeholder="0" data-ed="text" value="${ed.text}"> Std.</span></label>
      ${quick}<p id="ed-msg" role="status"></p>`)}
    <button class="primary" id="ed-save" data-act="save">✓ Speichern</button>
  </div>`;
  updateEditor();
}

function editorCheck() {
  const { hours, error } = C.checkHours(ed.text, ed.mode);
  const dateOk = ed.mode === 'month' || (/^\d{4}-\d\d-\d\d$/.test(ed.date) && ed.date.startsWith(`${year().year}-`));
  return { hours, error: error ?? (dateOk ? null : 'Bitte einen Tag aus diesem Jahr wählen') };
}

function updateEditor() {
  const { hours, error } = editorCheck(), msg = $('#ed-msg');
  msg.className = error ? 'error' : 'muted small';
  msg.textContent = error ? `⚠️ ${error}` : ed.mode === 'month' && !ed.id ? 'Die Summe ersetzt eine bereits eingetragene Monatssumme.' : '';
  $('#ed-save').disabled = hours === null || !!error;
}

function saveEditor() {
  const { hours, error } = editorCheck();
  if (hours === null || error) return;
  const y = year();
  if (ed.id) {
    const e = y.entries.find(x => x.id === ed.id);
    if (e) { e.hours = hours; if (!e.isMonthTotal) e.date = ed.date; }
  } else if (ed.mode === 'day') {
    y.entries.push({ id: C.uid(), date: ed.date, hours, isMonthTotal: false });
  } else {
    y.entries = y.entries.filter(e => !(e.isMonthTotal && C.monthOf(e) === ed.month));
    y.entries.push({ id: C.uid(), date: `${y.year}-${pad(ed.month)}-15`, hours, isMonthTotal: true });
  }
  save();
  $('#editor').close();
  render();
}

// ---------- Sicherung ----------

async function exportData() {
  const file = new File([JSON.stringify(data, null, 2)], `arbeitszeit-${today().iso}.json`, { type: 'application/json' });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); } catch (e) { if (e.name !== 'AbortError') alert('Teilen hat nicht geklappt.'); }
    return;
  }
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(file), download: file.name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}

async function importData(input) {
  const file = input.files[0];
  input.value = '';
  if (!file) return;
  let next;
  try { next = C.normalize(JSON.parse(await file.text())); }
  catch (e) { alert(`Diese Datei kann leider nicht eingelesen werden.\n${e instanceof SyntaxError ? 'Es ist keine Sicherungsdatei.' : e.message}`); return; }
  const list = next.years.map(y => y.year).join(', ');
  if (!confirm(`Sicherung mit den Jahren ${list} einlesen?\n\nAlle Daten in der App werden dadurch ersetzt.`)) return;
  data = next;
  save();
  ui.year = defaultYear();
  render();
  alert('Fertig! Die Daten wurden eingelesen.');
}

// ---------- Bedienung ----------

const actions = {
  tab: v => { ui.tab = v; ui.month = null; render(); scrollTo(0, 0); },
  back: () => { ui.month = null; render(); },
  year: v => { ui.year = +v; render(); },
  month: v => { ui.month = +v; render(); scrollTo(0, 0); },
  add: v => openEditor(+v || null),
  edit: v => openEditor(null, year().entries.find(e => e.id === v)),
  delete: v => {
    if (!confirm('Eintrag löschen?\n\nDieser Eintrag wird entfernt.')) return;
    year().entries = year().entries.filter(e => e.id !== v);
    save(); render();
  },
  newyear: () => {
    const last = data.years.at(-1), next = last.year + 1;
    const fresh = C.emptyYear(next, last);
    if (!confirm(`Neues Jahr ${next} starten?\n\nDie Soll-Stunden werden von ${last.year} übernommen. Dein Saldo von ${last.year} (${C.fmtSigned(fresh.carryOver)} Std.) wird als Übertrag mitgenommen. Beides kannst du danach in den Einstellungen ändern.\n\nAlle bisherigen Jahre bleiben erhalten.`)) return;
    data.years.push(fresh);
    ui.year = next;
    save(); render();
  },
  export: exportData,
  close: () => $('#editor').close(),
  mode: v => { ed.mode = v; renderEditor(); },
  edmonth: v => { ed.month = +v; renderEditor(); },
  quick: v => { ed.text = v; $('#hours').value = v; updateEditor(); },
  save: saveEditor,
};

document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]');
  if (b && !b.disabled) actions[b.dataset.act](b.dataset.v);
});

// Eingaben im Dialog: nur Meldung/Knopf aktualisieren, damit die Tastatur offen bleibt
const edInput = e => {
  const k = e.target.dataset.ed;
  if (k) { ed[k] = e.target.value; updateEditor(); }
};
document.addEventListener('input', edInput);
document.addEventListener('change', edInput); // manche iOS-Datumsauswahlen melden nur 'change'

document.addEventListener('change', e => {
  const el = e.target, f = el.dataset.field;
  if (f === 'carry') {
    const v = C.parse(el.value); // Minus erlaubt: Minusstunden aus dem Vorjahr
    if (v === null || Math.abs(v) > 1000) alert('Bitte eine Zahl eingeben, zum Beispiel 23,25 oder -5');
    else { year().carryOver = v; save(); }
    render();
  } else if (f === 'soll' || f === 'target') {
    const v = C.parse(el.value);
    if (v === null || v < 0 || v > 5000) alert('Bitte eine Zahl eingeben, zum Beispiel 7,5');
    else {
      if (f === 'soll') year().monthlySoll[ui.month - 1] = v; else year().yearlyTarget = v;
      save();
    }
    render();
  }
  else if (f === 'large' || f === 'hc') {
    document.documentElement.classList.toggle(f, el.checked);
    localStorage.setItem(`${KEY}-${f}`, el.checked ? '1' : '0');
  } else if (f === 'import') importData(el);
});

decorate();
render();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js');
