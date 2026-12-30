'use strict';
require('./helpers/sqlite-shim');
const test = require('node:test');
const assert = require('node:assert');
const { buildPlan } = require('../src/core/importer');
const { AppDatabase } = require('../src/db/appDatabase');

const plan = (rows) => buildPlan([{ name: 'S', rows: [['Название организации', 'Поставщик', 'Номер договора', 'REST'], ...rows] }], {});
test('тип выгрузки определяет, что обнуляется', () => {
  for (const [zeroMode, total] of [['full', 40], ['suppliers', 240], ['partial', 290]]) {
    const db = new AppDatabase(':memory:');
    db.applyPlan(plan([['А', 'П1', '1', 100], ['Б', 'П2', '2', 200], ['В', 'П1', '3', 50]]), 'a.xlsx');
    const next = plan([['А', 'П1', '1', 40]]);
    assert.deepStrictEqual(db.diffPlan(next, zeroMode).absentSuppliers, ['П2']);
    db.applyPlan(next, 'b.xlsx', { zeroMode });
    assert.equal(db.listAllContracts().reduce((s, c) => s + c.debt, 0), total, zeroMode);
  }
});
