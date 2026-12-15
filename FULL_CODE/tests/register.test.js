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
