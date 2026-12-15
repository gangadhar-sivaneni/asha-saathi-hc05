import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { load, packDir } from '../scripts/lib.js';
import { makeAssistant } from '../core/pipeline.js';
import { checkedEdition, questionRows } from '../core/imports.js';

test('judge CSV preserves quoted questions and rejects ambiguous files', () => {
  const head = 'question_id,question_text\n';
  assert.equal(questionRows('\uFEFF'+head+'A,"hello, world?"')[0].question_text,'hello, world?');
  for (const bad of ['', 'a,b\nc,d',head+'a,',head+'a,b\na,c',head+'a,"b',head+'a,b,c',head+'a,'+'z'.repeat(2001)])
    assert.throws(()=>questionRows(bad));
});

const dir = join(packDir(),'data','protocols');
test('complete edition updates citations without changing the bundled edition', {skip:!existsSync(dir)}, () => {
  const data = load();
  const files = readdirSync(dir).filter(f=>f.endsWith('.md')).map(f=>readFileSync(join(dir,f),'utf8'));
  assert.deepEqual(checkedEdition(files.slice().reverse(),data.sections),data.sections);
  const book = files.join('\n');
  const code = 'T'+Math.floor(Math.random()*100000);
  const target = data.sections.find(s=>s.id==='ANC-1.1');
  const revised = book.replace(/(### ANC-1\.1[^\n]*\n)/,'$1Saffronledger ticket code '+code+'.\n');
  const sections = checkedEdition([revised],data.sections);
  const r = makeAssistant({...data,sections})('Saffronledger ticket code?');
  assert.ok(r.text.includes(code) && r.cited.includes(target.id));
  assert.ok(!target.text.includes(code));
  for (const bad of [files.slice(1),files.concat(files[0]),[book.replace(/(### ESC-\d+\.\d+[^\n]*\n)/,'$1changed\n')]])
    assert.throws(()=>checkedEdition(bad,data.sections));
});
