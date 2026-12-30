'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { parseList, matchList } = require('../src/core/claimList');

const contracts = [
  { id: 1, kp_number: '1319058436', contract_number: '923/ГБУ-2024', debt: 10, penalty: 0, open_claims: 0 },
  { id: 2, kp_number: '222', contract_number: 'А-1', debt: 5, penalty: 0, open_claims: 1 },
  { id: 3, kp_number: '333', contract_number: 'А-2', debt: 0, penalty: 0, open_claims: 0 },
];
test('список КП и договоров из Excel сопоставляется с договорами', () => {
  const list = parseList([{ rows: [['КП', 'Договор'], [1319058436, '923/гбу-2024 '], ['222', ''], ['', 'А-2'], ['1319058436', 'чужой'], ['', '']] }]);
  const r = matchList(list, contracts);
  assert.deepStrictEqual(r.ids, [1]);
  assert.equal(r.total, 4);
  assert.deepStrictEqual(r.problems.map((p) => p.reason), ['уже есть претензия в работе', 'нет задолженности', 'не найден в базе']);
});
test('файл без нужных столбцов отклоняется', () => assert.throws(() => parseList([{ rows: [['a', 'b']] }]), /КП/));
