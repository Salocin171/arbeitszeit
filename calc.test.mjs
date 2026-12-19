// Selbsttest der Rechenlogik: `node calc.test.mjs`
// Nutzt erfundene Zahlen. Liegt die private seed-data.json daneben, wird sie zusätzlich geprüft (ohne Zahlen hier zu verraten).
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import * as C from './calc.js';

const y = C.normalize({
  years: [{
    year: 2030, yearlyTarget: 100, monthlySoll: [10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10],
    entries: [
      { date: '2030-01-15', hours: 12.5, isMonthTotal: true }, // Jan +2,5
      { date: '2030-02-03', hours: 4 }, { date: '2030-02-10', hours: 3 }, // Feb 7 aus Tagen
      { date: '2030-03-02', hours: 6 }, // März läuft (now = 20.3.)
    ],
  }],
}).years[0];
const now = new Date(2030, 2, 20);

assert.equal(C.haben(y, 2), 7);
assert.equal(C.isCounted(y, 1, now), true);   // Monatssumme
assert.equal(C.isCounted(y, 2, now), true);   // Februar vorbei
assert.equal(C.isCounted(y, 3, now), false);  // läuft
assert.equal(C.isCounted(y, 3, new Date(2030, 3, 1)), true); // ab 1. April
assert.equal(C.isCounted(y, 4, now), false);  // leer
assert.ok(Math.abs(C.saldo(y, now) - (2.5 - 3)) < 1e-9);
assert.equal(C.runningMonth(y, now), 3);
assert.equal(C.lastCountedMonth(y, now), 2);
assert.ok(Math.abs(C.remaining(y) - 74.5) < 1e-9);  // alle Einträge, auch laufender Monat
assert.ok(Math.abs(C.remainingAfter(y, 2) - 80.5) < 1e-9);
assert.ok(Math.abs(C.progress(y) - 0.255) < 1e-9);
assert.equal(C.progress({ ...y, yearlyTarget: 0 }), 0);
// Übertrag zählt im Saldo, nicht bei „noch zu arbeiten“; neues Jahr übernimmt den Saldo
const yc = { ...y, carryOver: 23.25 };
assert.ok(Math.abs(C.saldo(yc, now) - (23.25 + 2.5 - 3)) < 1e-9);
assert.equal(C.remaining(yc), C.remaining(y));
assert.equal(C.saldo({ ...y, entries: [], carryOver: -4 }, now), -4);
assert.equal(C.emptyYear(2031, yc).carryOver, Math.round(C.saldo(yc) * 100) / 100);
assert.equal(C.parse('\u22125,5'), -5.5);
assert.throws(() => C.normalize({ years: [{ ...y, carryOver: 'x' }] }));
assert.ok(y.entries.every(e => e.id));

assert.equal(C.fmt(12.34), '12,34');
assert.equal(C.fmt(12), '12');
assert.equal(C.fmt(1234.5), '1234,5');
assert.equal(C.fmt(-0.001), '0');
assert.equal(C.fmtSigned(2.5), '+2,5');
assert.equal(C.fmtSigned(-3), '\u22123');
assert.equal(C.fmtSigned(0.004), '0');
assert.equal(C.parse('7,5'), 7.5);
assert.equal(C.parse(' 7.5 '), 7.5);
assert.equal(C.parse(''), null);
assert.equal(C.parse('7abc'), null);
assert.equal(C.parse('1,2,3'), null);
assert.equal(C.checkHours('', 'day').error, null);
assert.equal(C.checkHours('0', 'day').hours, null);
assert.equal(C.checkHours('24', 'day').hours, 24);
assert.equal(C.checkHours('24,5', 'day').hours, null);
assert.equal(C.checkHours('0', 'month').hours, 0);
assert.equal(C.checkHours('401', 'month').hours, null);

assert.throws(() => C.normalize({ years: [] }));
assert.throws(() => C.normalize({ years: [{ ...y, monthlySoll: [1] }] }));
assert.throws(() => C.normalize({ years: [{ ...y, entries: [{ date: '2029-01-01', hours: 1 }] }] }));
assert.equal(C.normalize({ years: [{ ...y, entries: [{ id: '"><x', date: '2030-01-01', hours: 1 }] }] })
  .years[0].entries[0].id.includes('"'), false);

const seedPath = new URL('./seed-data.json', import.meta.url);
if (existsSync(seedPath)) {
  const seed = C.normalize(JSON.parse(readFileSync(seedPath, 'utf8')));
  const y26 = seed.years.find(x => x.year === 2026);
  // Unabhängig nachgerechnet (alle Seed-Einträge sind Monatssummen), keine echten Zahlen im Repo
  const expected = y26.entries.reduce((s, e) => s + e.hours - y26.monthlySoll[C.monthOf(e) - 1], y26.carryOver);
  assert.equal(C.fmtSigned(C.saldo(y26, new Date(2026, 11, 19))), C.fmtSigned(expected));
  assert.equal(C.fmt(C.remaining(y26)), C.fmt(y26.yearlyTarget - C.totalHaben(y26)));
  console.log('seed-data.json: ok');
}
console.log('Alle Tests bestanden.');
