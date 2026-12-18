// Node-only loader: reads the organisers' pack + our rules into the plain objects core/ expects.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseCSV } from '../core/csv.js';
import { parseDocument } from '../core/protocols.js';
import { visRules } from '../core/visits.js';

export const CODE = resolve(dirname(fileURLToPath(import.meta.url)), '..'); // FULL_CODE/
export const ROOT = resolve(CODE, '..');                                    // project root

// --name value from the command line, else the default.
export const opt = (name, def) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : def;
};

export const readCSV = p => parseCSV(readFileSync(p, 'utf8'));
export const readJSONL = p => readFileSync(p, 'utf8').split(/\r?\n/).filter(l => l.trim()).map(l => JSON.parse(l));

// The pack lives in <root>/pack, or under the name it unzips to.
export function packDir() {
  // Also looks next to the project folder, where a judge may have unzipped the organisers' download.
  const fallback = ['pack', 'H5_Frontline_Health_Worker_Companion'].flatMap(d => [join(ROOT, d), join(ROOT, '..', d)]).find(d => existsSync(join(d, 'data'))) ?? join(ROOT, 'pack');
  return resolve(opt('pack', process.env.HC05_PACK ?? fallback));
}

// Every protocol file in the pack, whatever it is called and however it is written.
export function readSections() {
  const proto = join(packDir(), 'data', 'protocols');
  const taken = new Set();
  return readdirSync(proto).filter(f => /\.(md|txt)$/i.test(f)).sort().flatMap(f => {
    const { sections, codes } = parseDocument(readFileSync(join(proto, f), 'utf8'), f, taken);
    for (const c of codes) taken.add(c);
    return sections.map(s => ({ ...s, doc: f.replace(/\.\w+$/, '') }));
  });
}

export function load() {
  const pack = packDir();
  const rules = resolve(opt('rules', join(CODE, 'rules')));
  const data = join(pack, 'data');
  if (!existsSync(join(data, 'protocols'))) {
    throw new Error(`No data pack found: expected ${join(data, 'protocols')}.\nUnzip the organisers' pack into the project root (${ROOT}) (see README.md), or pass --pack <dir>.`);
  }
  const json = f => JSON.parse(readFileSync(join(rules, f), 'utf8'));
  const sections = readSections();
  return {
    pack, data, sections,
    escalation: json('escalation.json'), refusal: json('refusal.json'), synonyms: json('synonyms.json'),
    keywords: json('keywords.json'), examples: json('examples.json'),
    dangerExamples: json('danger_examples.json'), net: json('net.json'), chooser: existsSync(join(rules, 'chooser.json')) ? json('chooser.json') : null, vocab: json('vocab.json'), config: json('config.json'), baseline: json('baseline.json'), lexicon: json('lexicon.json'), vis: visRules(sections, json('vis_rules.json')).vis,
    register: readCSV(join(data, 'household_register.csv')),
  };
}

// Key-fact match like evaluate.py: lower-case, dashes/spaces normalised, whole-token sequence.
const normFact = s => String(s).toLowerCase().replace(/\s*[-–—]\s*/g, '-').replace(/\s+/g, ' ').trim();
const reEsc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export const hasFact = (text, alt) => new RegExp(`(^|[^\\p{L}\\p{N}])${reEsc(normFact(alt))}($|[^\\p{L}\\p{N}])`, 'u').test(normFact(text));
