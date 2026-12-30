'use strict';
// Пени по ч. 14 ст. 155 ЖК РФ: 31–90 день просрочки — 1/300 ставки, с 91-го — 1/130.
// Ставка — на день расчёта; до 31.12.2026 не выше 9,5% (ПП РФ № 329 от 18.03.2025).

const DAY = 86400000;
const utc = (y, m, d) => Date.UTC(y, m - 1, d);
const iso = (s) => { const [y, m, d] = String(s).split('-').map(Number); return utc(y, m, d); };

/** Срок оплаты месяца 'YYYY-MM': 10-е следующего месяца, с февраля 2026 — 15-е (177-ФЗ); выходной переносится. */
function dueDate(month) {
  const [y, m] = month.split('-').map(Number);
  let t = utc(y, m + 1, month >= '2026-02' ? 15 : 10);
  while ([0, 6].includes(new Date(t).getUTCDay())) t += DAY;
  return t;
}

const MORATORIA = { m2022: ['2022-04-01', '2022-10-01'], m2020: ['2020-04-06', '2020-12-31'] };

/** manual — ставка задана вручную и берётся как есть. */
function rateFor(date, keyRate, manual) { return !manual && iso(date) < utc(2027, 1, 1) ? Math.min(9.5, keyRate) : keyRate; }

// дни зависят только от месяца и параметров, поэтому на тысячах строк считаются один раз
const cache = new Map();
function countDays(month, date, m2022, m2020) {
  const key = [month, date, m2022, m2020].join('|');
  if (cache.has(key)) return cache.get(key);
  const skip = Object.entries({ m2022, m2020 }).filter(([, on]) => on).map(([k]) => MORATORIA[k].map(iso));
  const due = dueDate(month), end = iso(date);
  let days300 = 0, days130 = 0;
  for (let t = due + 31 * DAY; t <= end; t += DAY) {
    if (skip.some(([a, b]) => t >= a && t <= b)) continue;
    if (t <= due + 90 * DAY) days300++; else days130++;
  }
  const res = { days300, days130 };
  cache.set(key, res);
  return res;
}

/** Пени на остаток долга за месяц по состоянию на date (включительно). */
function penaltyFor(debt, month, { date, keyRate, m2022 = true, m2020 = false, manualRate = false }) {
  if (!(debt > 0)) return { penalty: 0, days300: 0, days130: 0 };
  const { days300, days130 } = countDays(month, date, m2022, m2020);
  const r = rateFor(date, keyRate, manualRate) / 100;
  return { penalty: Math.round(debt * r * (days300 / 300 + days130 / 130) * 100) / 100, days300, days130 };
}

module.exports = { dueDate, penaltyFor, rateFor };
