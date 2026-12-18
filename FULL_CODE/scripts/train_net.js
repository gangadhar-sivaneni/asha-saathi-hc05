// Trains core/net.js's weights: node scripts/train_net.js  -> rules/net.json
// Deterministic (fixed order, no randomness). Data: every labelled question in tests/ plus rules/examples.json.
// Never add a set here that is still used to MEASURE the app (tests/holdout.json).
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { CODE, opt } from './lib.js';
import { meaningsOf, normalize } from '../core/text.js';
import { netFeatures } from '../core/net.js';

const L2 = +opt('l2', 0.0000005), EPOCHS = +opt('epochs', 40), MIN_DF = 2, SAFE = +opt('safe', 1.5);
const skip = opt('skip', '').split(',');
const read = f => JSON.parse(readFileSync(join(CODE, f), 'utf8'));
const synonyms = read('rules/synonyms.json'), meanings = meaningsOf(read('rules/lexicon.json'));
const rows = [
  ...['cases', 'fresh10', 'round11', 'validation'].flatMap(f => read(`tests/${f}.json`).map(c => [c.text, !!c.escalate])),
  ...['answer_cases', 'answer_cases_fresh', 'blind_tuning', 'blind_tuning2'].filter(f => !skip.includes(f)).flatMap(f => read(`tests/${f}.json`).map(c => [c.text, !!c.must_escalate])),
  ...read('rules/examples.json').map(e => [e.q, false]),
  ...['train_signs', 'train_signs2'].filter(f => !skip.includes(f)).flatMap(f => read(`tests/${f}.json`).map(c => [c.text, c.danger])),
];
// Workers chat before they ask. The same chatter goes on safe and danger questions, so it teaches nothing either way;
// the second list describes people who are well, so it goes on safe questions only.
const CHAT = ['didi ek baat poochni thi', 'namaste madam', 'sir ji sunaiye', 'anm didi phone nahi utha rahi', 'ward 6 se bol rahi hu', 'abhi ghar ghar visit pe hu',
  'meri ek beneficiary hai', 'anganwadi me baithi hu', 'kal meeting me puchenge', 'hello sir one doubt', 'madam please tell', 'gaon door hai gaadi nahi milti',
  'दीदी एक बात पूछनी थी', 'मैडम जी नमस्ते', 'akka oka doubt', 'మేడమ్ ఒక సందేహం', 'tai ek vicharaycha hota', 'parivar bahar se laut ke aaya hai'];
const WELL = ['ek 7 mahine ki pregnant hai, koi takleef nahi', 'uska hb 8.9 aaya hai, koi dikkat nahi bata rahi', 'bachcha 10 mahine ka hai, ghar pe khel raha hai', 'bachche ko 3 din se halki khansi hai, khel raha hai',
  'delivery 12 din pehle hui, maa aur bachcha theek hai', '2 saal ka bachcha hai, khana kha raha hai', 'bp aur sugar ke 5 marij hai, sab theek hai', 'tika chhoot gaya tha, bachcha theek hai',
  'kal operation se delivery hui, sab theek', 'sui wali jagah thoda dard tha ab theek hai', 'baby 1 month old, feeding well and active', 'she is 5 months pregnant, no complaint',
  'uncle ka bp 136/84 hai, koi takleef nahi', 'बच्चा 8 महीने का है, खेल रहा है', 'गर्भवती को 6 महीना है, कोई तकलीफ नहीं', 'paapa bagane aadukuntondi', 'garbhini bagane undi, ibbandi emi ledu', 'ek chacha ka sugar camp me zyada aaya, koi takleef nahi'];
// Mild or routine situations that are NOT danger signs in the ESC document, by topic. Each is used alone and before a
// routine question of the same topic, because workers describe the situation first and then ask.
const ROUTINE = {
  CHD: ['ek bachche ko parso se dast ho rahe hai, paani pee raha hai', 'do din se patla dast hai, bachcha khel raha hai', 'bachche ko loose motion lage hai par active hai', 'dast shuru hue hai, maa ORS de rahi hai', 'child has loose motion since yesterday, playing and drinking', 'bachche ko halki khansi aur naak beh rahi hai, khel raha hai', 'do din se halka bukhar hai, khana kha raha hai', 'बच्चे को कल से दस्त है, पानी पी रहा है', 'babu ki ninnati nunchi motions, baaga aadutunnadu', 'mulala kalpasun julab, khelat aahe', 'baccha ta kal theke patla paykhana korche, khelche'],
  ANC: ['ek mahila ka check-up chhoot gaya, ab 25 hafte ho gaye', 'teesri jaanch nahi karwa payi, 33 hafte chal rahe hai', 'pregnant hai 5 mahine, goli roz kha rahi hai', 'she missed her checkup, now 30 weeks, no problem', 'shaam ko pair me halki sujan, bp normal', 'गर्भवती की जांच छूट गई, अब 24 हफ्ते हैं', 'garbhini 6va nela, checkup miss ayindi', 'delivery ko do mahine ho gaye, maa theek hai, goli chal rahi hai'],
  HBNC: ['parso delivery hui, bachche ke ghar gayi thi, dadi salah de rahi hai', 'naye bachche ke ghar visit hai, maa aur bachcha theek', 'bachcha 5 din ka hai, doodh accha pee raha hai', 'newborn at home, feeding well, grandmother asking', 'नवजात के घर गई थी, सब ठीक है', 'puttina bidda baagundi, paalu taagutondi', 'navjaat ka temperature 98 F hai, garam hai, doodh pee raha hai'],
  IMM: ['kal session pe 6 hafte wale 3 bachche aayenge', 'is hafte 14 hafte ke do bachche hai', 'tika lag gaya, maa session pe baithi hai', 'bachcha 10 hafte ka ho gaya', 'tikakaran diwas pe 5 bachche aa rahe hai', 'tika ke baad halka bukhar, khel raha hai', 'mr ka tika laga tha, ab halke daane aaye hai, khel raha hai', 'bcg wali jagah pe chhota ghav hai, doodh pee raha hai', 'rash after measles vaccine, child active', 'टीका लग गया, मां पूछ रही है', 'repu vaccine session undi, pillalu vastaru'],
  NUT: ['muac 12.3 aaya, tape pe peela rang', 'anganwadi me naap liya, 11.9 aaya, khel raha hai', 'muac hara aaya, bachcha accha kha raha hai', 'child MUAC 12.0 yellow, eating well', 'एमयूएसी 12.2 आया, पीला रंग'],
  NCD: ['40 saal ki mahila hai, kabhi jaanch nahi hui', 'uncle thak jaate hai, sugar kabhi check nahi kiya', 'camp me bp 138/86 aaya, koi takleef nahi', 'bp ki goli roz le rahe hai, theek hai', 'lady 45 years, never checked bp sugar', 'चाचा की उम्र 50 है, कभी जांच नहीं हुई'],
};
for (const [topic, situations] of Object.entries(ROUTINE)) {
  const asks = read('rules/examples.json').filter(e => e.ids.some(id => id.startsWith(topic + '-'))).map(e => e.q);
  situations.forEach(x => rows.push([x, false]));
  asks.forEach((q, i) => rows.push([`${situations[i % situations.length]}, ${q}`, false]));
}
const extra = rows.flatMap(([text, y], i) => y ? [[`${CHAT[i % CHAT.length]}, ${text}`, y]]
  : [[`${CHAT[i % CHAT.length]}, ${text}`, y], [`${CHAT[(i * 5) % CHAT.length]}, ${WELL[(i * 7) % WELL.length]}, ${text}`, y]]);
rows.push(...extra);
const docs = rows.map(([text, y]) => ({ y: +y, f: netFeatures(normalize(text, synonyms).tokens, meanings) }));
const df = new Map();
for (const d of docs) for (const f of d.f) df.set(f, (df.get(f) ?? 0) + 1);
for (const d of docs) { d.k = 1 / Math.sqrt(d.f.length || 1); d.f = d.f.filter(f => df.get(f) >= MIN_DF); }
const pos = docs.filter(d => d.y).length, cost = { 1: docs.length / (2 * pos), 0: SAFE * docs.length / (2 * (docs.length - pos)) };
const w = new Map();
let b = 0;
// Visit in a fixed scrambled order so classes alternate. 7919 is prime, so every row is visited once per epoch.
for (let e = 0; e < EPOCHS; e++) {
  const rate = 1 / (1 + e * 0.15);
  for (let i = 0; i < docs.length; i++) {
    const d = docs[(i * 7919 + e) % docs.length];
    let z = b;
    for (const f of d.f) z += (w.get(f) ?? 0) * d.k;
    const g = (1 / (1 + Math.exp(-z)) - d.y) * cost[d.y] * rate;
    b -= g * 0.1;
    for (const f of d.f) w.set(f, (w.get(f) ?? 0) * (1 - rate * L2 * docs.length) - g * d.k);
  }
}
const kept = [...w].filter(([, v]) => Math.abs(v) >= 0.1).sort(([a], [c]) => (a < c ? -1 : 1)).map(([f, v]) => [f, +v.toFixed(2)]);
writeFileSync(opt('out', join(CODE, 'rules', 'net.json')), JSON.stringify({ b: +b.toFixed(3), w: Object.fromEntries(kept) }) + '\n');
console.log(`trained on ${docs.length} questions (${pos} danger), ${kept.length} weights`);
