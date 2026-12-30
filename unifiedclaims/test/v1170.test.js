'use strict';
require('./helpers/sqlite-shim');
const test = require('node:test');
const assert = require('node:assert');
const { buildPlan } = require('../src/core/importer');
const { penaltyFor, dueDate } = require('../src/core/penalty');
const { AppDatabase } = require('../src/db/appDatabase');

test('пени: сроки, ставки 1/300 и 1/130, потолок 9,5%', () => {
  assert.equal(new Date(dueDate('2026-01')).toISOString().slice(0, 10), '2026-02-10');
  assert.equal(new Date(dueDate('2026-02')).toISOString().slice(0, 10), '2026-03-16');
  assert.deepStrictEqual(penaltyFor(1000, '2026-01', { date: '2026-06-30', keyRate: 14 }), { penalty: 55.54, days300: 60, days130: 50 });
  assert.equal(penaltyFor(1000, '2026-01', { date: '2026-03-12', keyRate: 14 }).penalty, 0);
});
test('расчёт меняет только долг с выбранной даты и только выбранных потребителей', () => {
  const db = new AppDatabase(':memory:');
  db.applyPlan(buildPlan([{ name: 'S', rows: [['Название организации', 'КП', 'PERIODS', 'REST'], ['А', '1', '01.12.2022', 1000], ['А', '1', '01.01.2026', 1000], ['Б', '2', '01.01.2026', 1000]] }], { defaultSupplier: 'П' }), 'f.xlsx');
  const a = db.listConsumers({}).find((c) => c.full_name === 'А').id;
  const o = { consumerIds: [a], from: '2023-01-01', date: '2026-06-30', keyRate: 14, m2022: true };
  assert.equal(db.calcPenalty(o).summary.after, 55.54);
  assert.equal(db.listAllContracts().reduce((s, c) => s + c.penalty, 0), 0);
  db.calcPenalty({ ...o, apply: true });
  assert.equal(db.listAllContracts().reduce((s, c) => s + c.penalty, 0), 55.54);
  assert.equal(db.db.prepare('SELECT sum(penalty) s FROM contract_snapshots').get().s, 55.54);
});

test('ставка, заданная вручную, берётся без ограничения', () => {
  const o = { date: '2026-06-30', keyRate: 14 };
  assert.equal(penaltyFor(1000, '2026-01', { ...o, manualRate: true }).penalty, 81.85);
  assert.equal(penaltyFor(1000, '2026-01', o).penalty, 55.54);
});

test('в выгрузке расчёта есть услуга', () => {
  const db = new AppDatabase(':memory:');
  db.applyPlan(buildPlan([{ name: 'S', rows: [['Название организации', 'КП', 'PERIODS', 'NAME_USL', 'REST'], ['А', '1', '01.01.2026', 'Отопление', 100], ['А', '1', '01.01.2026', 'Вода', 50]] }], { defaultSupplier: 'П' }), 'f.xlsx');
  const { rows } = db.calcPenalty({ from: '2023-01-01', date: '2026-06-30', keyRate: 14 });
  assert.deepStrictEqual(rows.map((r) => [r[5], r[6]]).sort(), [['Вода', 50], ['Отопление', 100]]);
});
