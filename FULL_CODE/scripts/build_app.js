// Copies core/ and one data bundle into app/www so the app runs fully offline (browser or Capacitor APK).
import { writeFileSync, mkdirSync, readdirSync, copyFileSync } from 'node:fs';
import { join } from 'node:path';
import { load, CODE } from './lib.js';

const www = join(CODE, 'app', 'www');
mkdirSync(join(www, 'core'), { recursive: true });
for (const f of readdirSync(join(CODE, 'core'))) copyFileSync(join(CODE, 'core', f), join(www, 'core', f));

const { pack, data, ...bundle } = load();
writeFileSync(join(www, 'bundle.json'), JSON.stringify({ built_at: new Date().toISOString(), ...bundle }));
console.log(`app/www ready: ${bundle.sections.length} sections, ${bundle.escalation.length} danger rules, ${bundle.register.length} register rows`);
