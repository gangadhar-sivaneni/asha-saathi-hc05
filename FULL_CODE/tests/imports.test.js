import test from 'node:test';
import assert from 'node:assert/strict';
import { questionRows } from '../core/imports.js';

test('judge CSV preserves quoted questions and rejects ambiguous files', () => {
  const head = 'question_id,question_text\n';
  assert.equal(questionRows('\uFEFF'+head+'A,"hello, world?"')[0].question_text,'hello, world?');
  for (const bad of ['', 'a,b\nc,d',head+'a,',head+'a,b\na,c',head+'a,"b',head+'a,b,c',head+'a,'+'z'.repeat(2001)])
    assert.throws(()=>questionRows(bad));
});
