import { meaningsOf, negatedAt, normalize, tokenize } from './text.js';
import { asksAbout, matchRules } from './rules.js';
import { buildIndex, buildExamples, retrieve, STOP } from './retrieve.js';
import { extract } from './answer.js';
import { dangerScore } from './net.js';
import { chooseSection } from './chooser.js';
import { adapt, signHit, stem } from './edition.js';

const ASK = /(^|[^\p{L}])(kab|kitna|kitni|kitne|kya|kaise|kaun|kaunsa|kaunse|konsa|kahan|kyu|kyon|kis|chahiye|sakte|what|when|how|which|why|कब|कितना|कितनी|क्या|कैसे|कौन)([^\p{L}]|$)/iu;

// Search only. These expansions never feed safety rules or change a measurement.
const aliases = {
  week:'weeks', month:'months', polio:'polio opv fipv', sui:'injection tika',
  bimari:'illness', mahwari:'menstrual', ginni:'count', ginna:'count',
  नाल:'umbilical cord', गर्भनाल:'umbilical cord', नाभि:'umbilical cord', तेल:'oil',
  naal:'umbilical cord', nabhi:'umbilical cord', బొడ్డు:'umbilical cord', బొడ్డుతాడు:'umbilical cord',
  shahad:'honey', शहद:'honey', తేనె:'honey', colostrum:'breastfeeding',
  gutkha:'tobacco', gutka:'tobacco', khaini:'tobacco', cigarette:'tobacco', smoking:'tobacco',
  तंबाकू:'tobacco', तम्बाकू:'tobacco', धूम्रपान:'tobacco', పొగాకు:'tobacco',
  जिंक:'zinc', జింక్:'zinc', కోర్సు:'course',
  hafte:'weeks', hafta:'weeks', हफ्ते:'weeks', सप्ताह:'weeks', వారాలు:'weeks',
  टीका:'vaccine', टीके:'vaccines', टीकाकरण:'immunisation', teeka:'vaccine', tike:'vaccines',
  teeke:'vaccines', shots:'vaccines', tikein:'vaccines', టీకాలు:'vaccines',
  mahine:'months', महीने:'months', నెలల:'months', saal:'years', साल:'years',
  माहवारी:'menstrual period lmp', पंजीकरण:'registration', रजिस्ट्रेशन:'registration',
  गर्भावस्था:'pregnancy', प्रेगनेंसी:'pregnancy', तारीख:'date', डिलीवरी:'delivery',
  नवजात:'newborn', नहलाना:'bathe', नहला:'bathe', నిమిషాలు:'minutes',
  walking:'physical activity', walk:'physical activity', bidi:'tobacco', namak:'salt', नमक:'salt',
  నడక:'physical activity', nadaka:'physical activity', sachets:'packets', packet:'packets',
  chhoot:'missed', chhut:'missed', छूट:'missed', छूटा:'missed', restart:'restart',
  दूध:'milk', स्तनपान:'breastfeeding', जन्म:'birth', पिलाना:'feed',
  rojulu:'days', khatam:'ends', csv:'columns', fields:'columns', headers:'columns', header:'columns', operation:'caesarean',
  khaane:'food', khane:'food', bukhar:'fever', halka:'mild', tareekh:'date',
  हफ्तों:'weeks', chhoota:'missed', mahiney:'months',
  mr2:'mr 2', fipv3:'fipv 3', उम्र:'age', umar:'age', vayasu:'age',
  // Hindi-script spellings of Latin protocol terms (search only)
  कैल्शियम:'calcium', आयरन:'iron', फोलिक:'folic', एसिड:'acid', एमआर:'mr', एचपीवी:'hpv', एचबीएनसी:'hbnc', जेएसएसके:'jssk',
  डीपीटी:'dpt', पेंटा:'penta', ओपीवी:'opv', बीसीजी:'bcg', आईएफए:'ifa', ओआरएस:'ors', टीडी:'td', टीटी:'tt', एएनसी:'anc',
  बीपी:'bp', एमयूएसी:'muac', // Everyday Hindi-script, Telugu, Marathi and Bengali words (search only)
  गाड़ी:'vehicle transport gaadi', मुफ्त:'free muft', मुफ़्त:'free muft', शुगर:'sugar', जांच:'check jaanch', जाँच:'check jaanch', बच्चा:'child bachcha', बच्चे:'child bachche', बच्ची:'child bachchi',
  शिशु:'infant baby', बुखार:'fever bukhar', दस्त:'diarrhoea dast', खांसी:'cough khansi', खाँसी:'cough khansi', सांस:'breathing saans', साँस:'breathing saans', खून:'blood khoon', कमी:'kami', वजन:'weight wajan',
  सूजन:'swelling sujan', पेशाब:'urine peshab', दवाई:'medicine', दवा:'medicine', खाना:'food khana', खाने:'food khana', पानी:'water paani', घोल:'solution ghol', अस्पताल:'hospital', घर:'home ghar', प्रसव:'delivery', गर्भवती:'pregnant',
  विज़िट:'visit', विजिट:'visit', दौरा:'visit', सूची:'list', लिस्ट:'list', रजिस्टर:'register', दिन:'days', घंटे:'hours ghante', मिनट:'minutes', सुई:'injection tika', खुराक:'dose', बूस्टर:'booster', विटामिन:'vitamin', खसरा:'measles khasra',
  कुपोषण:'malnutrition', कुपोषित:'malnutrition', बांह:'arm muac', बाँह:'arm muac', नाप:'measure', नमक:'salt', कीड़े:'worms keede', ऑपरेशन:'caesarean operation', जुड़वां:'twins judwa', एम्बुलेंस:'ambulance transport', तापमान:'temperature', ठंडा:'cold', गर्म:'warm', कंगारू:'kangaroo skin',
  మాత్ర:'tablet goli', మాత్రలు:'tablet goli', ఐరన్:'iron ifa', కాల్షియం:'calcium', గర్భిణి:'pregnant', గర్భిణీ:'pregnant', గర్భం:'pregnancy', ప్రసవం:'delivery', కాన్పు:'delivery', బిడ్డ:'baby', పాప:'baby', బాబు:'baby', పిల్లలు:'children', పిల్లలకు:'children', శిశువు:'newborn',
  టీకా:'vaccine tika', సూది:'injection tika', జ్వరం:'fever bukhar', విరేచనాలు:'diarrhoea dast', దగ్గు:'cough khansi', శ్వాస:'breathing saans', రక్తం:'blood khoon', రక్తహీనత:'anaemia', బరువు:'weight', వాపు:'swelling', నీళ్లు:'water', ఆహారం:'food', పాలు:'milk', తల్లిపాలు:'breastfeeding', స్నానం:'bathe',
  రోజుల:'days', వారం:'weeks', వారాల:'weeks', నెల:'months', నెలలు:'months', గంటల:'hours', షుగర్:'sugar', బీపీ:'bp', ఉప్పు:'salt', జాబితా:'list', సందర్శన:'visit', విజిట్:'visit', ఆసుపత్రి:'hospital', ఉచిత:'free', వాహనం:'vehicle transport', కవలలు:'twins', తేదీ:'date', నమోదు:'registration',
  garbhini:'pregnant', garbhavati:'pregnant', bidda:'baby', pillalu:'children', pillalaki:'children', pillala:'children', teeka:'vaccine tika', soodi:'injection tika', jwaram:'fever bukhar', jvaram:'fever bukhar', virechanalu:'diarrhoea dast', daggu:'cough khansi', raktam:'blood khoon', baruvu:'weight', vaapu:'swelling', neellu:'water', paalu:'milk', snanam:'bathe', sandarshana:'visit', kanpu:'delivery', prasavam:'delivery', maatra:'tablet goli', matra:'tablet goli', vaaram:'weeks', vaaralu:'weeks', varalu:'weeks', nelalu:'months', nelala:'months', rojula:'days', uppu:'salt',
  taap:'fever bukhar', tapasni:'check jaanch', tapasnisathi:'check jaanch', जुलाब:'diarrhoea dast', julab:'diarrhoea dast', bal:'baby', balala:'baby', garodar:'pregnant', lasikaran:'vaccine tika', las:'vaccine tika', athavde:'weeks', aathavde:'weeks', mahinyat:'months', vajan:'weight',
  jor:'fever bukhar', jwor:'fever bukhar', bachchar:'child', shishu:'infant', soptaho:'weeks', mash:'months', tikar:'vaccine tika', ojon:'weight', poati:'pregnant',
  ayaran:'iron ifa', aayran:'iron ifa', ungli:'glucometer random', namkeen:'salt', format:'form', gaadi:'vehicle transport', muft:'free',
  गोली:'tablet', लाल:'red', रंग:'colour', सेंटीमीटर:'cm', टेप:'tape'
};

// Prefer the document addressing the requested task, even when surrounding
// background contains a lot of vocabulary from a different protocol.
function rerank(hits, words, vis, similar, chosen, added) {
  const set = new Set(words);
  const any = (...xs) => xs.some(x => set.has(x));
  const q = words.join(' ');
  const weights = new Map();
  function prefer(id, n=24) { weights.set(id, Math.max(n, weights.get(id) ?? 0)); }
  const list = any('list','planner','register','window','priority','overdue','columns','csv','सूची') || /due this week|due today/.test(q);
  const vaccine = any('vaccines','vaccine','tika','bcg','tikakaran','immunisation','immunization','pcv','opv','penta','rvv','fipv','dpt','mr');
  if (any('register','registration') && any('pregnancy','pregnant','antenatal','garbhavati','गर्भवती') &&
      !any('list','planner','columns','csv','overdue','window','bp','pressure','hb','haemoglobin')) prefer('ANC-1.1',58);
  // "pregnancy me BP kitna ho to high": the limit, not the follow-up list.
  if (any('bp','pressure') && any('pregnancy','pregnant','anc','antenatal','garbhavati','garbhvati','garbhwati','गर्भवती') && /\b(?:high|badha|zyada|uchch|limit|kitn[aei]|what|maan\w*)\b/.test(q) && !any('dm','htn','overdue')) prefer('ANC-4.1',60);
  if (any('polio','fipv') && any('injection','sui','tika','vaccine') && /\b9 (?:\S+ )?months?\b/.test(q)) prefer('IMM-2.3',70);
  // Month components of an older child's age do not indicate infant eligibility.
  if (vaccine && any('months','month') &&
      !any('years','year','yrs','yr','saal','साल','वर्ष','ఏళ్లు','సంవత్సరాలు','hpv','td','tt','booster','school','gap','interval','missed','delayed','between','late','restart') &&
      /\b[1-3] (?:\S+ )?months?\b/.test(q)) prefer('IMM-2.2',38);
  if (list) {
    if (any('fields','csv','columns','column','format')) prefer('VIS-6.2');
    if (any('duplicate','duplicates','twice','repeated','do') && any('date','tareekh','tarikh','duplicate','duplicates')) prefer('VIS-1.4',65);
    if (any('week','status','upcoming')) prefer('VIS-1.2');
    if ((any('priority','priorities') && !any('cbac')) || (any('pehle') && !vaccine)) prefer('VIS-6.1');
    if (any('risk','risky') && !any('hrp','pregnancy','pregnant')) prefer('VIS-5.1');
    if (any('hrp')) prefer('VIS-2.3');
    if (any('anc','edd') && !any('bp','pressure','hb') && any('window','planner','list','register','overdue')) prefer('VIS-2.1');
    if (vaccine && any('age','years','upper')) prefer('VIS-1.3');
    if (vaccine && any('session','tracking','mobilise')) prefer('IMM-1.2',40);
    if (vaccine && any('din','days','gap','booster','dpt')) prefer('VIS-3.1',36);
    if (any('hbnc')) prefer('VIS-4.1',35);
  }
  if (any('td','tt')) {
    if (any('school','adolescent','adolescents','students','class','स्कूल')) prefer('IMM-2.5',40);
    else if (!list && any('pregnancy','pregnant','tt','booster','weeks','pehle')) prefer('IMM-4.1',36);
  }
  const reaction = any('reaction','reactions','ghav','scar','jagah','site','rash','daane','redness','sores');
  if (any('khasra','measles','rubella','खसरा') && !reaction) prefer('IMM-2.3',40);
  if (vaccine && reaction) prefer('IMM-3.1',40);
  // A list of vaccines for a stated age is a schedule request.
  const ageList = any('weeks') && !any('register','visit','planner','overdue','priority','window','columns');
  if (vaccine && (!list || ageList) && !reaction) {
    if (any('bcg','hepb') || /\bopv (?:zero|0)\b/.test(q)) prefer('IMM-2.1',42);
    if (/\bmr 1\b/.test(q) && !any('gap','between','fipv')) prefer('IMM-2.3',35);
    if (any('weeks') && !any('gap','interval','antar','between','minimum','baad')) prefer('IMM-2.2',32);
    if (any('penta','rvv','pcv','rotavirus') && !any('booster','gap','interval','between')) prefer('IMM-2.2');
    if (any('late','restart','delayed','dobara') && !any('booster','fipv','pcv')) prefer('IMM-1.1',38);
    if (any('fipv') && any('missed','delayed','catchup') && !/fipv [12] /.test(q)) prefer('IMM-2.4',38);
    if (any('je')) prefer('IMM-2.4',40);
    if (any('school','adolescents','स्कूल') && !any('hpv')) prefer('IMM-2.5');
    if (any('fever','bukhar','dast') && any('aaj','today','eligible','sakta','sakte') && !any('baad','after')) prefer('IMM-1.1',32);
    if (any('gap','interval','antar','between','minimum')) prefer('IMM-2.6');
  }
  if (any('breastfeeding','milk','doodh','colostrum') && any('birth','first','pehla','पहला','पहली','janam','colostrum','shahad')) prefer('HBNC-2.1',35);
  if (any('bathe','bath','bathing')) prefer('HBNC-2.2',36);
  if (any('newborn','navjaat','navjat','नवजात') && any('fever','bukhar','बुखार')) prefer('ESC-4.3',42);
  if (any('temperature','temp') && any('newborn','baby','bachche','infant','navjaat') && !any('fever','bukhar')) prefer('HBNC-2.2');
  if (any('hbnc') && any('dekhna','dekhu','observe','checks','check')) prefer('HBNC-1.3',36);
  if (any('ambulance','एम्बुलेंस') && !any('jssk')) prefer('ANC-5.2',44);
  if (any('cbac')) prefer('NCD-1.1',50);
  if (any('hbyc') || (any('hbnc') && any('ends','post','finished'))) prefer('HBNC-4.1',36);
  else if (!any('ambulance','transport','taiyari') && (any('hbnc') || (any('birth','delivery','delivered') && any('visits','visit','followups')))) prefer('HBNC-1.1',23);
  if (any('sncu','lbw') || (any('kg') && any('born','birth','delivery','hua','paida'))) prefer('HBNC-1.2',32);
  if (any('registration','lmp') && !list && !any('td','hpv')) prefer('ANC-1.1');
  if (any('haemoglobin','hb') && !any('treatment','iron','ifa','goli','retest')) prefer('ANC-3.1');
  if (/khoon ki kami|anaemia|anemia/.test(q) && any('food','eat','khana','khaane','diet')) prefer('ANC-3.2',48);
  if (any('salt','exercise','walking','activity','bidi','tobacco','smoking') && any('bp','sugar','diabetes','htn','ncd','hypertension')) prefer('NCD-3.1',32);
  if (any('bp') && /usi din|same day/.test(q)) prefer('NCD-1.2');
  if (any('muac') && !any('mam','sam','dobara','repeat') && any('age','naapna','measure','measuring','used','उम्र')) prefer('NUT-1.1');
  if (any('ors') && any('packets') && any('home','ghar','mother','maa','many','kitne')) prefer('CHD-1.2',30);
  if (any('bukhar','fever') && any('home','ghar','fluids') && !vaccine && !any('pregnant','newborn','navjaat')) prefer('CHD-2.3');
  // Distinguish the action being asked about from incidental history.
  if (vaccine && any('gap','interval','antar','between')) prefer('IMM-2.6',65);
  if (vaccine && any('report','reporting','serious','hospitalisation')) prefer('IMM-3.2',55);
  if (any('vitamin') && any('second','dusri','doosri','subsequent','total','aage')) prefer('IMM-2.4',48);
  if (any('fipv') && any('third','teesra','3rd') && !any('missed','delayed')) prefer('IMM-2.3',44);
  if (any('mother','maa','jachcha') && any('check','ask','poochna','poochte','postnatal') && any('visit','delivery','postnatal')) prefer('HBNC-3.1',54);
  if (any('pad','pads') && any('delivery','postpartum','prasav')) prefer('ESC-3.1',40);
  if (any('missed','miss') && any('anc') && !any('register','list')) prefer('ANC-1.2',45);
  if (any('pregnant','pregnancy') && any('feet','pair','legs') && any('swelling','sujan')) prefer('ANC-4.2',36);
  if (any('ors') && (any('mix','ghol','gholna','prepare','preparation') || (any('water','paani') && any('packet','litre','liter','litres')))) prefer('CHD-1.1',45);
  if (list && /\b(?:pcv|penta|opv|dpt|rvv|fipv|mr) \d/.test(q)) prefer('VIS-3.1',45);
  const muac = q.match(/\bmuac (?:is |hai )?(\d+(?:\.\d+)?)\b/);
  if (muac && Number(muac[1]) < vis?.high_risk?.muac_below_cm && any('active','alert','bhookh','appetite','playing','khel')) {
    prefer('NUT-1.2',30);
    prefer('NUT-2.2',32);
  }
  if (any('lmp','mahwari','maahwari','माहवारी') && any('edd','delivery','date') && !any('anc','window')) prefer('ANC-1.1',42);
  if (any('bimari','illness') && any('feed','feeding','khana','food','feeds')) prefer('CHD-1.4',38);
  if (any('bp','hypertension') && !any('anc','pregnant','pregnancy','garbhvati','weeks','गर्भवती','delivery','list','register','followup','checkup') &&
      (!any('sugar','diabetes') && any('camp','screening','hypertension','pehli','first','diagnosis'))) prefer('NCD-1.2',32);
  if (any('saans','breaths','breathing','सांस') && any('count','counting','gine','ginni','ginna','ginti','गिनें')) prefer('CHD-3.1',36);
  if (any('td') && (any('due') || (list && any('days','din')))) prefer('VIS-2.2',45);
  if (any('hbnc') && (/hbnc d\d+/.test(q) || any('overdue'))) prefer('VIS-4.1',48);
  if (list && any('bp','sugar','htn','dm') && any('date','followup','last','blank')) prefer('VIS-5.3',42);
  if (list && vaccine && any('overdue','grace')) prefer('VIS-1.3',60);
  if (any('honey','ghutti','colostrum') && any('baby','newborn','navjaat','milk','breastfeeding','doodh','bachche','bachcha','infant','birth')) prefer('HBNC-2.1',50);
  if (any('umbilical','cord') && any('oil','ash','clean','care','apply','dry','powder','ointment','tel','raakh')) prefer('HBNC-2.3',52);
  if (any('screening','screened','screen') && any('bp','sugar','hypertension','diabetes') &&
      !words.some(t => /^\d{2,3}$/.test(t)) && !any('referral','high','referred','refer')) prefer('NCD-1.1',42);
  if (any('zinc') && !any('ors','vaccine','tika')) prefer('CHD-1.3',46);
  if (any('calcium') && !any('iron','ifa') && any('pregnancy','pregnant','course','duration','weeks')) prefer('ANC-2.3',39);
  // VIS repeats ANC, vaccine and HBNC timings for building the list. Prefer the care document unless the list is meant.
  const planning = list || any('due','pending','baaki','status','grace','hrp','followup','visits','lmp','edd','din','days','entry','row','code','horizon','रजिस्टर','लिस्ट','प्रायोरिटी','జాబితా','రిజిస్టర్','jabita','yaadi','talika')
    || /\b(?:pehle|first) (?:kis|kiske|kahan|whose|which house|visit)|kiske ghar|किसके घर|whom to visit|aaj kahan/.test(q);
  const aside = id => (!planning && id.startsWith('VIS-') ? VISIT_ASIDE : 0);
  // Only boost positive BM25 matches. The evidence and scope checks still apply.
  const total = h => h.score - aside(h.section.id) + (added.has(h.section.id) ? 0 : weights.get(h.section.id) ?? 0) * HAND + (similar.get(h.section.id) ?? 0) * EXAMPLE_WEIGHT + (chosen.get(h.section.id) ?? 0) * CHOOSER_WEIGHT;
  return hits.sort((a, b) => total(b) - total(a));
}

// Chosen on question sets that did not supply the examples (docs/eval_results.md, 2026-12-17).
const EXAMPLE_WEIGHT = 20, CHOOSER_WEIGHT = 20, HAND = 0.5, VISIT_ASIDE = 12, ADDED_FIRST = 15;
const equivalents = {
  ...aliases,
  exercise: 'physical activity', kasrat: 'physical activity', vyayam: 'physical activity',
  nehlana: 'bathe', nahlana: 'bathe', nehlaye: 'bathe', nahana: 'bathe',

  wapas: 'back', chhodne: 'drop',
  haemoglobin: 'hb', second: '2nd', third: '3rd', fourth: '4th'
};
// Diseases and treatments: if the question names one, an added document must mention it before it may answer.
const NAMED = new Set('tuberculosis malaria dengue leprosy anaemia diabetes hypertension cancer asthma jaundice cataract paralysis medicine tablet dose treatment injection ointment contraception'.split(' '));
// Everyday verbs and fillers that say nothing about the topic, so they cannot count for or against an added document.
const SMALL_TALK = new Set('milta milti milte baje chalta chalti chalte chal karwana karwani karwane karani hoga hogi honge lena leni lene deta dete deti jata jati jate jaata aata aati aate samay time batana bataye bataiye batayein puchna poochna please sakta chahiye zaroori jaroori kaam pehle baad tak hota hoti hote lagta lagti rakhna rakhe rakhein karein karte karti kis kisko kiska kitne kitna kitni'.split(' '));
const PEOPLE = new Set(['ANM', 'ASHA', 'AWW', 'PHC', 'CHC', 'MO', 'OK', 'SIR', 'HW']);
// A counted breathing rate. The fixed rules already compared it with the age cut-off (ESC-4.2, ESC-5.2).
const READING = /\b\d+ (?:times |breaths? |baar )?(?:per|a|ek|har) (?:min|minute)\b/;
// A written blood pressure ("134/86"): the fixed rules compared it with every limit, so a normal one is not a danger sign.
const BP = /(?<![\d/])\d{2,3}\s*\/\s*\d{2,3}(?![\d/])/;
// Routine tasks often mention ages and pregnancy. Require stronger evidence only
// from the secondary classifier, keeping fixed danger checks independent.
const ROUTINE_TOPIC = /\b(?:vaccines?|vaccination|immuni[sz]ation|booster|penta|opv|ipv|dpt|pcv|bcg|register|roster|visit list|schedule|beneficiary|jssk|jsy|portal|login|upload|password|reimbursement)\b/i;
const SYMPTOM = /\b(?:bleed\w*|blood|khoon|breath\w*|saans|fever|bukhar|vomit\w*|ulti|pain|dard|swelling|sujan|fits?|jhatke|unconscious|behosh|rash|cry\w*|weak\w*|sudden\w*|achanak|collapse\w*|emergency|reaction)\b/i;
const cardinals = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty'.split(' ');
function searchTerms(words) {
  const terms = words.flatMap(w => Object.hasOwn(equivalents, w)
    ? [w, ...equivalents[w].split(' ')] : [w]);
  return terms.map((w, i) => {
    if (!['weeks','months','years'].includes(terms[i + 1])) return w;
    const n = cardinals.indexOf(w);
    return n < 0 ? w : String(n);
  });
}

// SCP-1.2: verify that the requested use and patient group are covered.
// Filter both excerpts. A matching drug name alone does not establish scope.
const generic = new Set(('i can you help could should would tell please me about where which who give take need want ' +
  'hospital clinic village patient family health medical home baby boy girl child mother man woman doctor children old years ' +
  'year day days months month hours age time now taken after before today get at hospital in the have has had be with by if ' +
  'this there all problem new good one two first for form during late normal aap mujhe saal din mahine bachcha bachche').split(' '));

function applicableHits(hits, norm, terms, ix) {
  const q = norm.raw;
  const child = /\b(?:bach+[aei]|bacch[aei]|bachw[ae]|babu|baby|babies|infant|kids?|child(?:ren)?|toddler|pediatric|paediatric|newborn|son|daughter|ladk[ai]|bet[ai]|pillav\w*|paapa|papa)\b|बच्च|शिशु|बेट[ाी]|పిల్ల|బాబు|పాప/u.test(q)
    || /\b(?:[1-9]|1[0-7])[- ]*(?:year[s]?[- ]*old|yr[- ]*old|saal (?:ka|ke|ki))\b/.test(q);
  const maternal = /pregnan|garbh|antenatal|trimester|\b(?:anc|lmp|edd|pregnent|prasav|postpartum)\b|गर्भ|प्रेग|గర్భ/.test(q);
  const deworm = /albendazol|deworm|keede|keedo|kide|worm tablet|कीड़|एल्बेंड|అల్బెండ/.test(q);
  const dose = /\b(?:dosage|dosing|dose|mg|ml|milligrams?|kitn[ai]|units?|how much|enni|entha)\b|कितन|खुराक|डोज|మోతాదు/.test(q);
  const supplement = /\b(?:calcium|folic|iron|ifa|lal goli)\b|आयरन|कैल्शियम/.test(q);
  if (child && (deworm || (supplement && dose && !maternal))) return [];
  if (deworm && !maternal) return [];
  // A generic demographic or a location alone cannot support an answer.
  const anchors = terms.filter(t => !STOP.has(t) && !generic.has(t) && !/^\d/.test(t));
  if (/\b(?:which|what|choose|recommend|suggest)\s+(?:\w+ ){0,2}(?:drug|medication|medicine|antibiotic|syrup|pill|ointment|cream|tablet)s?\b/.test(q)
      || /\b(?:drug|medicine|pill|syrup|tablet) (?:should|can|could) i give\b/.test(q)) return [];
  // Protocol topics where "dose" means a recorded vaccine/supplement dose, not a medicine to prescribe.
  const knownTopic = terms.some(w => /^(?:zinc|ors|iron|ifa|folic|calcium|vitamin|vaccine|tika|td|tt|bcg|opv|ipv|fipv|rvv|pcv|dpt|penta|pentavalent|mr|hpv|hepb|rota|rotavirus|hep|hepatitis|session|mcp|register|vhnd|tikakaran|immunisation|immunization|hbnc|anc|jssk|muac)$/.test(w));
  if (dose && !knownTopic && !deworm && !supplement &&
      /\b(?:dose|dosage|dosing|mg|medicine|syrup|injection|tablet|capsule|drug|ointment|cream|antibiotic|pill|drops)\b|दवा|మందు/.test(q)) return [];
  return hits.filter(({section: {id}}) => {
    if (!anchors.some(t => ix.tf[ix.positions.get(id)].has(t))) return false;
    if (child && !maternal && /^(ANC-|HBNC-3\.|IMM-4\.1$)/.test(id)) return false;
    if (deworm) return id === 'ANC-2.4';
    if (dose && terms.includes('zinc')) return id === 'CHD-1.3';
    if (dose && /\bors\b/.test(q)) return id.startsWith('CHD-1.');
    return true;
  });
}

// One question -> one result. The order is fixed (docs/PLAN.md section 4):
//   1. danger-sign rules (before anything else; nothing later can undo an escalation)
//   2. refusal rules + "retrieval not confident" -> refuse and redirect to a doctor
//   3. answer = the best section's own sentences, citing the top 2 leaf sections
// Same code runs in Node (submission files) and in the phone's WebView (app).
export function makeAssistant({ sections, escalation: builtIn, baseline, lexicon = {}, refusal, synonyms, keywords, examples = [], dangerExamples = [], net = null, chooser = null, vocab = {}, config, vis }) {
  // The fixed rules, with limits and extra signs taken from the loaded protocol text (core/edition.js).
  const meanings = meaningsOf(lexicon), expand = w => [...(meanings.get(w) ?? []), ...(Object.hasOwn(equivalents, w) ? equivalents[w].split(' ') : [])];
  const edition = adapt({ sections, escalation: builtIn, vocab, baseline, expand }), { escalation, signs: bookSigns, added } = edition;
  // An added document can be in any language: index the English meanings of its words beside the words themselves.
  const ix = buildIndex(sections, added.size ? { ...keywords, ...Object.fromEntries(sections.filter(s => added.has(s.id)).map(s =>
    [s.id, [...new Set(tokenize([s.group, s.title, s.text].join(' ')).flatMap(expand))].join(' ')])) } : keywords);
  ix.positions = new Map(sections.map((s, i) => [s.id, i]));
  // Built on first use: the app paints first, then calls ask.warm().
  const lazy = build => { let made; return () => (made ??= build()); };
  // Examples and hints were written for the original sections. They never count for a different section with the same id.
  const original = list => list.map(e => ({ q: e.q, ids: e.ids.filter(id => !added.has(id)) })).filter(e => e.ids.length);
  const similarTo = lazy(() => buildExamples([...original(examples), ...ownExamples()], q => searchTerms(normalize(q, synonyms).tokens)));
  // A section the user added has no written examples, so its own title and sentences stand in for them.
  const ownExamples = () => sections.filter(s => added.has(s.id)).flatMap(s =>
    [s.title, s.group + ' ' + s.title, ...s.text.split(/\n+|(?<=[.!?।])\s+/)].filter(q => q.trim().length > 8).map(q => ({ q, ids: [s.id] })));
  const signLike = lazy(() => buildExamples(original(dangerExamples), q => normalize(q, synonyms).tokens));
  const byId = new Map(sections.map(s => [s.id, s]));
  const opts = { fuzzyMin: config.fuzzy_min_len ?? 7, vocab, negatable: config.negatable ?? [] };

  // Sections the user added: every content word of the question counts through all its meanings. `covers` = the added
  // text speaks about most of what was asked, and no unknown name (a medicine, a disease) is left over.
  function addedHits(norm, focus, terms) {
    if (!added.size) return { hits: [], covers: false, names: false };
    const asked = [...new Set(norm.tokens)].filter(w => !STOP.has(w) && !generic.has(w) && !SMALL_TALK.has(w) && !/^\d/.test(w)).map(w => [w, ...expand(w), stem(w)]);
    const wide = [...new Set([...terms, ...asked.flat()])];
    const has = (id, w) => { const tf = ix.tf[ix.positions.get(id)]; return tf.has(w) || stems.get(id).has(stem(w)); };
    const hits = retrieve(ix, wide, ix.N, [...focus, ...focus.flatMap(expand)]).filter(h => added.has(h.section.id) && asked.some(ws => ws.some(w => !generic.has(w) && has(h.section.id, w))));
    const best = hits[0]?.section.id;
    const met = best ? asked.filter(ws => ws.some(w => has(best, w))).length : 0;
    // The user's document speaks about more of the question than any original section does: it goes first.
    const old = asked.length ? Math.max(0, ...sections.filter(s => !added.has(s.id)).map(s => { const tf = ix.tf[ix.positions.get(s.id)]; return asked.filter(ws => ws.some(w => tf.has(w))).length; })) : 0;
    if (met > old) for (const h of hits) h.score += ADDED_FIRST;
    const unknown = asked.filter(([w, ...more]) => !more.length && w.length > 4 && !ix.df.has(w) && ![...added].some(id => has(id, w))).length;
    // A named thing (dengue, tablet, treatment) that the added text never mentions is still outside the book.
    const names = !!best && asked.filter(([w]) => (meanings.get(w) ?? []).some(en => NAMED.has(en))).every(ws => ws.some(w => has(best, w)));
    return { hits, covers: met > 0 && met >= asked.length * 0.4 && !unknown, names };
  }
  const stems = new Map([...added].map(id => [id, new Set([...ix.tf[ix.positions.get(id)].keys()].map(stem))]));

  function ask(question) {
    const t0 = performance.now();
    const norm = normalize(question, synonyms);
    const done = r => ({ ...r, sources: r.cited.map(id => byId.get(id)).filter(Boolean), latency_ms: performance.now() - t0 });

    // Preserve a report even if a separate clause asks for a definition.
    const clauses = String(question).split(/(?<=[?])|[,;!\n।]+|(?<!\d)\.|\.(?!\d)/).map(x => x.trim()).filter(Boolean);
    const educational = asksAbout(norm);
    const reports = educational ? clauses.map(c => normalize(c, synonyms)).filter(c => !asksAbout(c)) : [norm];
    const esc = reports.flatMap(c => matchRules(c, escalation, opts));
    const about = educational && !esc.length;
    if (bookSigns.length && !about) {
      const own = norm.tokens.map(w => new Set([w, ...expand(w)].map(stem)));
      for (const r of bookSigns) if (signHit(r, own, norm.tokens, norm.raw) && (!r.who || matchRules(norm, [{ when: [r.who] }], opts).length)) esc.push(r);
    }
    // focus = the clause that asks: the last one with "?" or a question word, else the last clause.
    const asks = clauses.filter(c => c.includes('?') || ASK.test(c));
    const focus = searchTerms(normalize((asks.length ? asks : clauses).pop() ?? '', synonyms).tokens);
    let terms = searchTerms(norm.tokens);
    // A short name in capitals (JE, HPV, JSSK) is what the question is about, wherever it stands in the sentence.
    for (const name of String(question).match(/\b[A-Z]{2,5}\b/g) ?? []) if (!PEOPLE.has(name)) focus.push(...searchTerms([name.toLowerCase()]));
    // A sign the worker says is absent ("bleeding nahi hai", "no fever") is not her topic: keep it out of the book search
    // (only symptom words, so "doodh nahi pee raha" still searches doodh). The danger rules above judge negation themselves.
    const t = norm.tokens, said = new Set(t.filter((w, i) => !negatedAt(t, i + 1) && t[i - 1] !== 'no'));
    const denied = new Set(searchTerms(t.filter((w, i) => SYMPTOM.test(w) && !said.has(w))));
    if (denied.size && terms.some(w => !denied.has(w))) { terms = terms.filter(w => !denied.has(w)); focus.splice(0, focus.length, ...focus.filter(w => !denied.has(w))); }
    if (terms.includes('hb')) {
      const followUp = terms.some(w => ['dobara','retest','repeat','goli','treatment','ilaj','ilaaj','karna','sudhar'].includes(w));
      terms.push(followUp ? 'treatment' : 'haemoglobin');
    }
    const hints = [];
    if (terms.includes('hospital')) hints.push('institutional');
    else if (terms.includes('ghar')) hints.push('home');
    const { hits: newHits, covers, names } = addedHits(norm, focus, terms);

    // Second check (core/net.js): no fixed rule fired, but the wording is like known danger reports. Escalate only.
    // A question that also matches a refusal rule ("which medicine ...") needs a stronger match.
    const ref = matchRules(norm, refusal, opts);
    // The bar is higher when something else already explains the question: a normal BP or counted breathing rate, a
    // refusal rule, the user's own document, or a section chooser that is sure this is a routine topic (zinc days, vaccines due).
    const chosen = chooser ? chooseSection(chooser, norm.tokens, meanings) : new Map();
    // The topic of the question counts even when that section is not on this phone; only the ranking needs the section.
    const [topic, sure] = [...chosen].reduce((a, b) => (b[1] > a[1] ? b : a), ['', 0]);
    for (const id of chosen.keys()) if (added.has(id) || !byId.has(id)) chosen.delete(id);
    const routine = ROUTINE_TOPIC.test(norm.raw) && !SYMPTOM.test(norm.joined) && !topic.startsWith('ESC-');
    const limit = BP.test(norm.raw) ? config.net_threshold_bp : READING.test(norm.numeric) ? config.net_threshold_reading : ref.length || (covers && names) || routine ? config.net_threshold_strict
      : sure >= config.chooser_sure && !topic.startsWith('ESC-') ? config.net_threshold_routine : config.net_threshold;
    if (!esc.length && !about && net && dangerScore(net, norm.tokens, meanings) > limit) {
      const like = [...signLike()(norm.tokens)].sort((a, b) => b[1] - a[1]).map(([id]) => byId.get(id)).filter(Boolean).slice(0, 2);
      for (const s of like.length ? like : [byId.get('ESC-1.2') ?? { id: 'ESC-1.2', title: 'Possible danger sign' }]) {
        esc.push({ id: 'SIMILAR', section: s.id, sign: s.title, action: 'Possible danger sign: if not sure, treat it as present and refer.' });
      }
    }
    if (esc.length) {
      // A built-in check stays on when its document was deleted; it just has no section to cite.
      const fromBook = new Set(bookSigns.map(x => x.section));
      const cited = [...new Set([...esc.map(x => x.section), ...(esc[0].also ?? [])])].filter(id => byId.has(id) && (!added.has(id) || fromBook.has(id))).slice(0, 2);
      // Name the sign of the first matching rule per cited section (protocol wording: key facts live here).
      const signs = cited.length ? cited.map(id => esc.find(x => x.section === id)).filter(Boolean).map(x => `${x.sign} [${x.section}]`) : [esc[0].sign];
      const r = esc[0], sec = byId.get(r.section);
      // Keep the full action and cited signs. Only add a complete sentence
      // when it fits, instead of repeating a long source paragraph.
      const lead = [config.escalate_prefix, r.action, 'Danger sign:'].filter(Boolean).join(' ');
      const full = signs.join('; ');
      const summary = lead.length + full.length + 2 <= 400 ? full : signs[0];
      const heading = lead.length + summary.length + 2 > 400 ? lead.replace(/ Danger sign:$/, '') : lead;
      const alert = [heading, summary + '.']
        .filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
      const room = 400 - alert.length - 1;
      const detail = sec && room > 0 ? extract(sec, norm.tokens, ix, room) : '';
      return done({
        type: 'ESCALATE', escalate: true, refused: false, rule_ids: esc.map(x => x.id), cited, action: r.action ?? '', signs: signs.join('; '),
        text: detail && detail.length <= room ? alert + ' ' + detail : alert,
      });
    }

    const hits = rerank([...applicableHits(retrieve(ix, terms, ix.N, focus), norm, terms, ix).filter(h => !added.has(h.section.id)), ...newHits]
      .filter(h => h.score >= (config.min_score ?? 0)), terms, vis, similarTo()(terms), covers ? new Map() : chosen, added).slice(0, 2);
    terms.push(...hints);
    // Ordinal words help select a table row but should not promote unrelated schedules.
    const ordinal = { pehla: '1st', doosra: '2nd', dusra: '2nd', teesra: '3rd', chautha: '4th', पहला: '1st', पहली: '1st', दूसरा: '2nd', तीसरा: '3rd', चौथा: '4th' };
    for (const word of norm.tokens) if (Object.hasOwn(ordinal, word)) terms.push(ordinal[word]);
    // A topic the user added is no longer out of scope, unless the question names something the book does not.
    const inBook = covers && names && added.has(hits[0]?.section.id);
    if ((ref.length && !inBook) || !hits.length || hits[0].score < (config.min_score ?? 0)) {
      return done({
        type: 'REFUSED', escalate: false, refused: true, rule_ids: ref.map(x => x.id), reason: ref[0]?.reason ?? '',
        cited: [ref[0]?.section ?? config.scope_section].filter(id => byId.has(id)),
        text: `${config.refusal_text}${ref[0]?.reason ? ` Reason: ${ref[0].reason}.` : ''}`,
      });
    }

    const selected = [];
    const passage = extract(hits.map(h => h.section), terms, ix, 370, focus, selected);
    return done({
      type: 'ANSWER', escalate: false, refused: false, rule_ids: [],
      cited: selected,
      text: `${passage} [${selected.join(', ')}]`,
    });
  }
  ask.edition = edition;
  ask.warm = () => { similarTo(); signLike(); };
  return ask;
}
