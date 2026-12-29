'use strict';
// Список для массового создания претензий из Excel: столбцы «КП» и «Договор».

const clean = (v) => String(v ?? '').trim().toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, '').replace(/^№/, '');
const cleanKp = (v) => clean(v).replace(/\.0+$/, '');
const headKey = (v) => clean(v).replace(/[^a-zа-я]/g, '');
const KP_HEADS = ['кп', 'номеркп', 'kp', 'kpnom', 'kpnumber'];
const DOG_HEADS = ['договор', 'номердоговора', 'dognab', 'contract', 'contractnumber'];

/** Строки { row, kp, contract } из первого листа, где есть заголовок «КП» или «Договор». */
function parseList(sheets) {
  for (const sheet of sheets) {
    const rows = sheet.rows || [];
    for (let h = 0; h < Math.min(rows.length, 20); h++) {
      const heads = (rows[h] || []).map(headKey);
      const k = heads.findIndex((x) => KP_HEADS.includes(x)), d = heads.findIndex((x) => DOG_HEADS.includes(x));
      if (k < 0 && d < 0) continue;
      return rows.slice(h + 1).map((r, i) => ({ row: h + i + 2, kp: String(k < 0 ? '' : r[k] ?? '').trim(), contract: String(d < 0 ? '' : r[d] ?? '').trim() }))
        .filter((x) => x.kp || x.contract);
    }
  }
  throw new Error('В файле не найдены столбцы «КП» и «Договор». Скачайте шаблон и заполните его.');
}

/** Сопоставление: если заполнены оба поля, должны совпасть оба; если одно — по нему. */
function matchList(list, contracts) {
  const byKp = new Map(), byDog = new Map();
  const add = (m, key, c) => { if (!key) return; if (!m.has(key)) m.set(key, []); m.get(key).push(c); };
  for (const c of contracts) { add(byKp, cleanKp(c.kp_number), c); add(byDog, clean(c.contract_number), c); }
  const ids = new Set(), problems = [];
  let found = 0;
  for (const x of list) {
    const kp = cleanKp(x.kp), dog = clean(x.contract);
    const hits = (kp ? byKp.get(kp) || [] : byDog.get(dog) || []).filter((c) => !kp || !dog || clean(c.contract_number) === dog);
    const free = hits.filter((c) => c.debt + c.penalty > 0 && !c.open_claims);
    for (const c of free) ids.add(c.id);
    if (free.length) { found++; continue; }
    const reason = !hits.length ? 'не найден в базе' : hits.some((c) => c.open_claims) ? 'уже есть претензия в работе' : 'нет задолженности';
    problems.push({ row: x.row, kp: x.kp, contract: x.contract, reason });
  }
  return { total: list.length, found, ids: [...ids], problems };
}

/** Строки { row, kp, name, email } из листа с колонкой Email и колонкой КП или «Потребитель». */
function parseEmails(sheets) {
  for (const sheet of sheets) {
    const rows = sheet.rows || [];
    for (let h = 0; h < Math.min(rows.length, 20); h++) {
      const heads = (rows[h] || []).map(headKey);
      const e = heads.findIndex((x) => ['email', 'эл', 'элпочта', 'почта'].includes(x));
      const k = heads.findIndex((x) => KP_HEADS.includes(x)), n = heads.findIndex((x) => ['потребитель', 'названиеорганизации', 'namepotreb'].includes(x));
      if (e < 0 || (k < 0 && n < 0)) continue;
      return rows.slice(h + 1).map((r, i) => ({ row: h + i + 2, kp: String(k < 0 ? '' : r[k] ?? '').trim(), name: String(n < 0 ? '' : r[n] ?? '').trim(), email: String(r[e] ?? '').trim() }))
        .filter((x) => x.email);
    }
  }
  throw new Error('Нужны колонка «Email» и колонка «КП» или «Потребитель».');
}

module.exports = { parseList, matchList, parseEmails, clean, cleanKp };
