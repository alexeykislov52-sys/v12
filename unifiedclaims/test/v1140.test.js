'use strict';
require('./helpers/sqlite-shim');
const test = require('node:test');
const assert = require('node:assert');
const { buildPlan } = require('../src/core/importer');
const { AppDatabase } = require('../src/db/appDatabase');

const head = ['Название организации', 'Номер договора', 'PERIODS', 'NAME_USL', 'REST', 'итого пени'];
const up = (db, rows) => db.applyPlan(buildPlan([{ name: 'S', rows: [head, ...rows] }], { defaultSupplier: 'П' }), 'f.xlsx');
const row = (n, dog, debt, pen = 0) => [n, dog, '01.01.2026', 'Вода', debt, pen];
const state = (db) => db.db.prepare('SELECT c.contract_number n,c.debt,c.penalty,l.service_name s,l.debt ld FROM contracts c LEFT JOIN debt_lines l ON l.contract_id=c.id ORDER BY 1').all();
function make() {
  const db = new AppDatabase(':memory:');
  up(db, [row('А', '1', 100, 1), row('Б', '2', 200)]);
  db.db.prepare("UPDATE import_batches SET imported_at='2026-01-01 00:00:00'").run();
  return db;
}

test('отмена последней загрузки возвращает долги и строки услуг, включая обнулённые', () => {
  const db = make(), before = state(db);
  up(db, [row('А', '1', 40, 5), row('В', '3', 7)]);
  const r = db.rollbackBatch(db.listBatches()[0].id);
  assert.deepStrictEqual(state(db), before);
  assert.equal(r.restored, 2);
});
test('отмена промежуточной, затем последней загрузки возвращает исходное состояние', () => {
  const db = make(), before = state(db);
  up(db, [row('А', '1', 40), row('Б', '2', 200)]);
  const mid = db.listBatches()[0].id;
  up(db, [row('А', '1', 10), row('Б', '2', 200)]);
  const last = db.listBatches()[0].id;
  db.rollbackBatch(mid);
  assert.equal(state(db)[0].debt, 10);
  db.rollbackBatch(last);
  assert.deepStrictEqual(state(db), before);
});
test('загрузка из прежней версии восстанавливается по снимку и помечается как приблизительная', () => {
  const db = make();
  up(db, [row('А', '1', 40), row('Б', '2', 200)]);
  db.db.exec("DELETE FROM import_undo; UPDATE import_batches SET details=''");
  const r = db.rollbackBatch(db.listBatches()[0].id);
  assert.equal(r.approximate, true);
  assert.deepStrictEqual(state(db).map((x) => x.debt), [100, 200]);
});
test('удалённый потребитель не участвует в сравнении выгрузок', () => {
  const db = make();
  up(db, [row('А', '1', 40), row('Б', '2', 200)]);
  db.deleteConsumers([db.listConsumers({}).find((c) => c.full_name === 'Б').id], { force: true });
  const c = db.analyticsCompare();
  assert.deepStrictEqual([c.summary.from.debt, c.summary.to.debt], [100, 40]);
  assert.deepStrictEqual(db.insightsPivot({}, { rows: ['district'], measures: ['debt', 'delta_debt'] }).grandTotals, [40, -60]);
});
test('объединение карточек сохраняет историю долга', () => {
  const db = new AppDatabase(':memory:');
  up(db, [row('А', '1', 100), row('А копия', '1', 100)]);
  const id = (n) => db.listConsumers({}).find((c) => c.full_name === n).id;
  const [a, b] = [id('А'), id('А копия')];
  db.mergeConsumers(a, [b]);
  assert.equal(db.db.prepare('SELECT sum(debt) s FROM contract_snapshots').get().s, 100);
});
