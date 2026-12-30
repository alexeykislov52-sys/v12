'use strict';
require('./helpers/sqlite-shim');
const test = require('node:test');
const assert = require('node:assert');
const { buildPlan } = require('../src/core/importer');
const { parseEmails } = require('../src/core/claimList');
const { AppDatabase } = require('../src/db/appDatabase');

test('Email из списка заполняются по КП или названию и не затирают имеющиеся', () => {
  const db = new AppDatabase(':memory:');
  db.applyPlan(buildPlan([{ name: 'S', rows: [['Название организации', 'КП', 'REST'], ['А', '1', 10], ['Б', '2', 20]] }], { defaultSupplier: 'П' }), 'f.xlsx');
  const list = parseEmails([{ rows: [['КП', 'Потребитель', 'Email'], [1, '', 'a@x.ru'], ['', 'б', 'b@x.ru'], ['1', '', 'new@x.ru'], ['9', '', 'z@x.ru'], ['2', '', 'плохой']] }]);
  const r = db.importEmails(list);
  assert.equal(r.updated, 2);
  assert.deepStrictEqual(r.problems.map((p) => p.reason), ['Email уже заполнен', 'не найден', 'неверный Email']);
});
