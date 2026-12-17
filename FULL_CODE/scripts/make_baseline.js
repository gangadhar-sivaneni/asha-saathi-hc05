// node scripts/make_baseline.js -> rules/baseline.json. Run ONLY on the organisers' original protocols (see core/edition.js).
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { CODE, readSections } from './lib.js';
import { makeBaseline } from '../core/edition.js';
const b = makeBaseline(readSections());
writeFileSync(join(CODE, 'rules', 'baseline.json'), JSON.stringify(b) + '\n');
console.log(`${b.ids.length} sections, ${Object.keys(b.limits).length} with limits, ${b.lines.length} danger lines`);
