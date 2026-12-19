import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseDate,visitList } from '../core/visits.js';
import { parseCSV,parseRegister,exportCSV,remainingRecords } from '../core/csv.js';
const vis = JSON.parse(readFileSync(new URL('../rules/vis_rules.json',import.meta.url)));
const parse = text => parseRegister(text,parseDate,vis);

test('register rejects malformed or ambiguous rows before replacing active data',()=>{
  for (const row of ['x,2024-02-30','x,2024-01-01\nx,2020-01-01','x,','x,2024-01-02,extra','x,"2024-01-01','x','x,"2020-01-01"x',',2024-01-01']) {
    assert.throws(()=>parse('member_id,dob\n'+row),row);
  }
  assert.throws(()=>parse('member_id,dob,dob\nx,2000-01-01,2000-01-02'));
  assert.throws(()=>parse('member_id,dob,child_vaccines\nx,2023-01-01,BCG:bad'),{row:2,field:'child_vaccines'});
});

test('imported records drive visit generation and CSV escaping',()=>{
  const rows = parse('\uFEFFmember_id,dob,name,ncd_condition\r\nx,29/02/1988,"A, ""B""",HTN');
  assert.equal(rows[0].name,'A, "B"');
  const list = visitList(rows,vis,'2026-10-26');
  assert.equal(list[0].member_id,'x');
  assert.equal(list[0].due_item,'BP-followup');
  assert.equal(parseCSV(exportCSV([{name:'=1+2'}],['name']))[0].name,"'=1+2");
});

test('delivery confirmation retains later, duplicate and rechecked records',()=>{
  const a={time:'a'}, b={time:'b'};
  assert.deepEqual(remainingRecords([a,b,a],[a]),[b,a]);
  assert.deepEqual(remainingRecords([b],[a]),[b]);
  assert.deepEqual(remainingRecords([b],[]),[b]);
});

test('forgiving import: friendly headers, semicolons, dates, yes/no, and bad rows skipped not fatal', async () => {
  const { readRegister } = await import('../core/csv.js');
  const text = 'Member ID;Village Name;Date of Birth;Pregnant;LMP;ANC visit dates\n' +
    'A1;Amrapur;04/08/1996;Yes;20-Jun-2026;\nA2;Amrapur;31/02/2026;No;;\nA1;Amrapur;1990-01-01;no;;\nA3;Amrapur;1 Jan 2020;n;;\n';
  const { rows, skipped } = readRegister(text, parseDate, vis);
  assert.deepEqual(rows.map(r => [r.member_id, r.village, r.dob, r.pregnant ?? '', r.lmp_date ?? '']),
    [['A1', 'Amrapur', '1996-08-04', 'Y', '2026-06-20'], ['A3', 'Amrapur', '2020-01-01', 'N', '']]);
  assert.deepEqual(skipped, [{ row: 3, field: 'dob' }, { row: 4, field: 'member_id' }]);
  assert.throws(() => readRegister('name,age\nx,1\n', parseDate, vis), /columns/);
  assert.throws(() => readRegister('member_id,dob\nA,not-a-date\n', parseDate, vis), /rows/);
});
