// Copies core/ and one data bundle into app/www so the app runs fully offline (browser or Capacitor APK).
import { readFileSync, writeFileSync, mkdirSync, readdirSync, copyFileSync, existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { load, CODE } from './lib.js';
import { selftestCases } from './selftest_cases.js';

const www = join(CODE, 'app', 'www');
mkdirSync(join(www, 'core'), { recursive: true });
for (const f of readdirSync(join(CODE, 'core'))) copyFileSync(join(CODE, 'core', f), join(www, 'core', f));

const { pack, data, ...bundle } = load();
// The protocol book ships as the app's default book. No question and no household row leaves this script.
const { sections, escalation, refusal, register } = bundle;
const ids = new Set(sections.map(s => s.id));
if (!sections.length || ids.size !== sections.length || sections.some(s => !s.id || !s.title || !s.text.trim()) ||
    !escalation.length || !refusal.length || !register.length) {
  throw new Error('Incomplete HC-05 pack or rules. Check protocols, register and rules before packaging.');
}
const missing = bundle.baseline.ids.filter(id => !ids.has(id)), extra = [...ids].filter(id => !bundle.baseline.ids.includes(id));
if (missing.length || extra.length) console.warn(`NOTE: protocols differ from the original book. Missing: ${missing.join(', ') || '-'}. New: ${extra.join(', ') || '-'}`);
bundle.registerColumns = Object.keys(register[0]);
delete bundle.register;
bundle.vis = JSON.parse(readFileSync(join(CODE, 'rules', 'vis_rules.json'), 'utf8')); // built-in defaults; the app reads the tables of the user's own VIS document
writeFileSync(join(www, 'bundle.json'), JSON.stringify({ built_at: new Date().toISOString(), ...bundle }));
writeFileSync(join(www, 'selftest.json'), JSON.stringify(selftestCases(CODE))); // cases for About → Safety check
console.log(`app/www ready: default book of ${bundle.sections.length} sections, no household rows, ${bundle.escalation.length} built-in danger rules`);

// Optional cloud sync: ship the user's own Supabase URL + anon key if they created sync.config.json (git-ignored).
const cfg = join(CODE, 'sync.config.json'), target = join(www, 'sync-config.json');
if (existsSync(cfg)) {
  const {url,anonKey} = JSON.parse(readFileSync(cfg,'utf8'));
  const publicKey = typeof anonKey === 'string' && (anonKey.startsWith('sb_publishable_') ||
    (anonKey.startsWith('eyJ') && JSON.parse(Buffer.from(anonKey.split('.')[1],'base64url')).role==='anon'));
  if (!publicKey) throw Error('Use only a Supabase publishable key or legacy anon key.');
  writeFileSync(target,JSON.stringify({url,anonKey}));
  console.log('cloud sync: enabled (sync.config.json)');
}
else { rmSync(target, { force: true }); console.log('cloud sync: off (no sync.config.json)'); }
