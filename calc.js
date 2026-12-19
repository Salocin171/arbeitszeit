// Reine Rechenlogik (ohne DOM), damit sie mit `node calc.test.mjs` geprüft werden kann.
// Regeln wie in der Numbers-Tabelle „Arbeitszeit“. Monate sind 1…12.

export const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli',
  'August', 'September', 'Oktober', 'November', 'Dezember'];
export const MONTHS_SHORT = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];
const ALL = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
const EPS = 0.005;

// Datum bleibt ein String "yyyy-mm-dd": new Date("2026-01-15") wäre UTC und kann den Tag verschieben.
export const monthOf = e => +e.date.slice(5, 7);
export const entriesIn = (y, m) =>
  y.entries.filter(e => monthOf(e) === m).sort((a, b) => a.date.localeCompare(b.date));
export const soll = (y, m) => y.monthlySoll[m - 1];
export const haben = (y, m) => entriesIn(y, m).reduce((s, e) => s + e.hours, 0);

/** Zählt für den Saldo: hat Einträge UND (Monatssumme ODER Monatsende vorbei). */
export function isCounted(y, m, now = new Date()) {
  const list = entriesIn(y, m);
  if (!list.length) return false;
  return list.some(e => e.isMonthTotal) || new Date(y.year, m, 1) <= now; // 1. des Folgemonats, lokale Zeit
}

const counted = (y, now) => ALL.filter(m => isCounted(y, m, now));
/** Saldo = Übertrag aus dem Vorjahr + (Haben − Soll) aller gezählten Monate. */
export const saldo = (y, now) => counted(y, now).reduce((s, m) => s + haben(y, m) - soll(y, m), y.carryOver ?? 0);
export const lastCountedMonth = (y, now) => counted(y, now).pop();
export const runningMonth = (y, now) => ALL.find(m => entriesIn(y, m).length && !isCounted(y, m, now));
export const totalHaben = y => y.entries.reduce((s, e) => s + e.hours, 0);
export const remaining = y => y.yearlyTarget - totalHaben(y);
export const remainingAfter = (y, m) =>
  y.yearlyTarget - ALL.filter(i => i <= m).reduce((s, i) => s + haben(y, i), 0);
export const progress = y =>
  y.yearlyTarget > 0 ? Math.min(Math.max(totalHaben(y) / y.yearlyTarget, 0), 1) : 0;

/** 'plus' | 'minus' | '' – für CSS-Klassen. */
export const tone = v => (Math.abs(v) < EPS ? '' : v > 0 ? 'plus' : 'minus');
export const statusText = v => (Math.abs(v) < EPS ? 'Ausgeglichen' : v > 0 ? 'Im Plus' : 'Im Minus');

// Ohne Tausenderpunkt, damit angezeigte Werte wieder als Eingabe gelesen werden können.
const nf = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 2, useGrouping: false });
export const fmt = v => nf.format(Math.abs(v) < EPS ? 0 : v);
export const fmtSigned = v => (Math.abs(v) < EPS ? '0' : (v > 0 ? '+' : '\u2212') + nf.format(Math.abs(v)));

/** "7,5" oder "7.5" → 7.5; leer oder ungültig → null. */
export function parse(text) {
  const s = String(text ?? '').trim().replace(',', '.').replace('\u2212', '-');
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

/** Prüft eine Stundeneingabe. mode: 'day' | 'month'. Gibt { hours } oder { error } zurück (leer: beides null). */
export function checkHours(text, mode) {
  if (!String(text ?? '').trim()) return { hours: null, error: null };
  const h = parse(text);
  if (h === null) return { hours: null, error: 'Bitte eine Zahl eingeben, zum Beispiel 7,5' };
  if (mode === 'day' && (h <= 0 || h > 24)) return { hours: null, error: 'Für einen Tag bitte mehr als 0 und höchstens 24 Stunden eingeben' };
  if (mode === 'month' && (h < 0 || h > 400)) return { hours: null, error: 'Für einen Monat bitte zwischen 0 und 400 Stunden eingeben' };
  return { hours: h, error: null };
}

export const uid = () =>
  globalThis.crypto?.randomUUID?.() ?? Date.now().toString(36) + Math.random().toString(36).slice(2);

export const emptyYear = (year, base) => ({
  year,
  monthlySoll: base ? [...base.monthlySoll] : Array(12).fill(0),
  yearlyTarget: base ? base.yearlyTarget : 0,
  carryOver: base ? Math.round(saldo(base) * 100) / 100 : 0, // Saldo des Vorjahres wird Übertrag
  entries: [],
});

const num = v => typeof v === 'number' && Number.isFinite(v) && v >= 0;

/** Prüft gespeicherte oder importierte Daten ({ version, years }) und gibt eine saubere Kopie zurück. Wirft bei Fehlern. */
export function normalize(data) {
  const years = data?.years;
  if (!Array.isArray(years) || !years.length) throw new Error('Keine Jahre in der Datei gefunden.');
  if (new Set(years.map(y => y?.year)).size !== years.length) throw new Error('Ein Jahr kommt doppelt vor.');
  return {
    version: 1,
    years: years.map(y => {
      if (!Number.isInteger(y?.year) || y.year < 2000 || y.year > 2100) throw new Error('Ungültiges Jahr.');
      if (!Array.isArray(y.monthlySoll) || y.monthlySoll.length !== 12 || !y.monthlySoll.every(num))
        throw new Error(`Soll-Stunden für ${y.year} sind ungültig.`);
      if (!num(y.yearlyTarget)) throw new Error(`Jahressoll für ${y.year} ist ungültig.`);
      const carryOver = y.carryOver ?? 0;
      if (typeof carryOver !== 'number' || !(Math.abs(carryOver) <= 1000)) throw new Error(`Übertrag für ${y.year} ist ungültig.`);
      if (!Array.isArray(y.entries)) throw new Error(`Einträge für ${y.year} fehlen.`);
      return {
        year: y.year,
        monthlySoll: [...y.monthlySoll],
        yearlyTarget: y.yearlyTarget,
        carryOver,
        entries: y.entries.map(e => {
          const ok = typeof e?.date === 'string' && /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(e.date)
            && e.date.startsWith(`${y.year}-`) && num(e.hours);
          if (!ok) throw new Error(`Ein Eintrag in ${y.year} ist ungültig.`);
          // id landet in HTML-Attributen: nur harmlose Zeichen übernehmen
          const id = typeof e.id === 'string' && /^[\w-]{1,64}$/.test(e.id) ? e.id : uid();
          return { id, date: e.date, hours: e.hours, isMonthTotal: e.isMonthTotal === true };
        }),
      };
    }).sort((a, b) => a.year - b.year),
  };
}
