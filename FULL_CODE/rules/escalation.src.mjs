// SOURCE of the danger-sign layer: edit THIS file, then run `npm run rules` to write rules/vocab.json and
// rules/escalation.json (never edit those two by hand). `node rules/escalation.src.mjs --check` (run by npm test)
// fails if the JSON is out of date. Every threshold below is copied from the ESC protocol document; no other source.
// Format of vocab entries, conditions and rules: docs/PLAN.md section 6.
import { writeFileSync, readFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const out = dirname(fileURLToPath(import.meta.url));
const check = process.argv.includes('--check');
const R = String.raw;
const L = (...a) => a.join('|');

// ---------- numbers (regex, first capture group) ----------
const N = {
  AGE_DAYS: R`(?<![\d.])(\d{1,2})\s*(?:din|dino|days?|divas|diwas|दिन|দিন)\s*(?:ka|ki|ke|kaa|old|purana|purani|chya|का|की|के)`,
  AGE_WEEKS: R`(?<![\d.])(\d{1,2})\s*(?:hafte|hafta|week|weeks|saptah|हफ्ते|हफ्ता)\s*(?:ka|ki|ke|old|का|की|के)`,
  AGE_MONTHS: R`(?<![\d.])(\d{1,2})\s*(?:mahinyacha|mahinyachi|mahinyache|mahinyanchi|mahinyanchya|masher|maser|nelala|nelalu|నెలల)(?![a-z])|(?<![\d.])(\d{1,2})\s*(?:mahine|mahina|maheene|month|months|mahinyacha|mahinyachi|महीने|মাস)\s*(?:ka\b|ke\b|kaa\b|old\b|chya\b|का|के|er\b|ki(?=\s+(?:bachchi|bachi|beti|baby|ladki|bitiya|munni|gudiya|bacchi))|की(?=\s*बच्ची))`,
  PREG_WEEKS: R`(?<![\d.])(\d{1,2})\s*(?:hafte|hafta|week|weeks|wk|wks|हफ्ते|aathavde|aathavda|saptah)(?!\s*(?:ka|ke|old|se|का|के|से)\b)(?!\s*(?:ki|की)\s*(?:bachchi|bachi|beti|baby|ladki|बच्ची)\b)`,
  PREG_MONTHS_KI: R`(?<![\d.])(\d{1,2})\s*(?:mahine|mahina|month|months|maheene)\s*(?:ki|wali)\s*(?:hai|h|ho gayi|hogayi|pregnant|garbhvati|bahu|beneficiary|mahila|aurat)\b`,
  PREG_MONTH_ORD: R`(?<![\d.])(\d{1,2})(?:st|nd|rd|th|va|vaan|ve|wa|wan|vi)\s*(?:month|mahina|mahine|maah)`,
  PREG_MONTHS: R`(?<![\d.])(\d{1,2})\s*(?:month|months|mahina|mahine|maheene|mash|maser|mas|nela|maah|महीने|महीना|মাস)(?!\s*(?:ka|ke|ki|kaa|wale|old|se|baad|pehle|ka bachcha|baby|का|के|की|से|वाले)\b)`,
  AGE_YEARS: R`(?<![\d.])(\d{1,2}(?:\.\d)?)\s*(?:saal|sal|year|years|yr|yrs|varsh|varshachya|varshacha|baras|बरस|साल|বছর)`,
  DAYS_SINCE: R`(?<!(?:delivery|prasav|janam|paida|डिलीवरी|प्रसव)\D{0,8})(?<![\d.])(\d{1,3})\s*(?:din|dino|dinon|days?|divas|diwas|roj|rojula|rojulu|दिन|দিন)\s*(?:se|nunchi|theke|ho gaye|ho gya|ho gaya|hue|huye|tak|from|since|bhar|zala|zale|pasun|पासून|से|ধরে)`,
  WEEKS_SINCE: R`(?<!(?:delivery|prasav|janam|paida|डिलीवरी|प्रसव)\D{0,8})(?<![\d.])(\d{1,2})\s*(?:hafte|hafta|hafton|weeks?|saptah)\s*(?:se|ho gaye|ho gya|hue|tak|from|since)`,
  HOURS: R`(?<![\d.])(\d{1,2})\s*(?:ghante|ghanta|ghanton|hours?|hrs?|घंटे|ঘণ্টা)`,
  TEMP_F: R`(?<![\d.])(\d{2,3}(?:\.\d+)?)\s*(?:°|º|deg(?:ree)?s?)?\s*(?:f\b|fahrenheit|farenheit)`,
  TEMP_C: R`(?<![\d.])(\d{2}(?:\.\d+)?)\s*(?:°|º|deg(?:ree)?s?)?\s*(?:c\b|celsius|centigrade)`,
  TEMP_BEFORE: R`(?<![\d.])(\d{2,3}(?:\.\d+)?)\s*(?:temperature|temp|bukhar|fever|tapman|tap|ताप|बुखार)`,
  TEMP_DEG: R`(?<![\d.])(\d{2,3}(?:\.\d+)?)\s*(?:degree|degrees|deg|डिग्री|°)(?!\s*[cf]\b)`,
  TEMP_NEAR: R`(?<![a-z])(?:bukhar|bukhaar|fever|temp\w*|taap|tap|tapman|taapman|thermometer|तापमान|बुखार|थर्मामीटर)(?![a-z])\D{0,15}?(\d{2,3}(?:\.\d+)?)(?![\d.])`,
  BR_AFTER: R`(?<![a-z])(?:saans|sans|shwas|shwaas|swas|shwash|breath\w*|rr|respiratory rate|resp rate|श्वास|सांस|শ্বাস|శ్వాస|oopiri)(?![a-z])\D{0,32}?(\d{2,3})(?![\d.])`,
  BR_RATE: R`(?<![\d.])(\d{2,3})\s*(?:breaths?|saans|sans|baar|times|bar|श्वास)?\s*(?:/|per|prati|ek|1|a)\s*(?:min|minute|mint|minat|मिनट)`,
  BR_TIMES: R`(?<![\d.])(\d{2,3})\s*(?:baar|bar|times|dafa)\s*(?:saans|breath\w*|सांस)`,
  BR_PERMIN: R`(?:minute|min|mint|मिनट)\s*(?:me|में)?\s*(\d{2,3})\s*(?:baar|bar|times|saans|breath)`,
  HB_UNIT: R`(?<![\d.])(\d{1,2}(?:\.\d)?)\s*(?:g/dl|gm/dl|g dl|gram|grams|gm|gms|ग्राम)`,
  KG: R`(?<![\d.])(\d(?:\.\d{1,3})?)\s*(?:kg|kgs|kilo|kilogram|किलो)`,
  KG_NEAR: R`(?<![a-z])(?:wajan|vajan|wazan|weight|वजन)(?![a-z])\D{0,10}?(\d(?:\.\d{1,3})?)(?![\d.])`,
  GRAMS: R`(?<![\d.])(\d{3,4})\s*(?:g|gm|gms|gram|grams|ग्राम)\b`,
  HB: R`(?<![a-z])(?:hb|hemoglobin|haemoglobin|hgb|हीमोग्लोबिन)(?![a-z])\D{0,10}?(\d{1,2}(?:\.\d)?)(?![\d.])`,
  MUAC: R`(?<![a-z])(?:muac|baanh|bazu|बांह)(?![a-z])\D{0,15}?(\d{1,2}(?:\.\d)?)(?![\d.])`,
  CM: R`(?<![\d.])(\d{1,2}(?:\.\d)?)\s*(?:cm|centimet\w*|सेमी)`,
  SUGAR_LOW: R`(?<![a-z])(?:sugar|shugar|rbs|fbs|glucose|glucometer|reading)(?![a-z])\D{0,12}?(\d{2,3})\s*(?:mg|aaya|aayi|aa gaya|aa gayi|hai|dikha|dikhaya|tha|thi|reading|$)`,
  MGDL: R`(?<![\d.])(\d{2,3})\s*mg\s*/?\s*dl`,
  PAD_MIN: R`(?<![\d.])(\d{1,2})(?:\s*-\s*\d{1,2})?\s*(?:min|mins|minute|minutes|minat|mint|मिनट)`,
  PAD_COUNT: R`(?<![\d.])(?:\d{1,2}\s*-\s*)?(\d{1,2})\s*(?:ta\s+|te\s+|ti\s+|wale\s+)?(?:pad|pads|kapde|kapda|पैड)`,
  PUSTULE_COUNT: R`(?<![\d.])(?:\d{1,3}\s*-\s*)?(\d{1,3})\s*(?:se zyada\s*)?(?:\S+\s+){0,3}?(?:phunsi\w*|daane|dane|daney|pustules?|boils?|दाने|फुंसी)`,
};

// ---------- word lists ----------
const V = {
  PREG_WORDS: L('pregnan*', 'pregnent', 'pregnet', 'garbh*', 'गर्भ*', 'प्रेग्नेंट', 'trimester', 'antenatal', 'anc', 'mahina hai', 'mahina chal*', 'mahine chal*',
    'mahine ki garbhvati', 'pet se hai', 'umeed se', 'ummeed se', 'bachcha hone wala', 'delivery hone wali', 'delivery date', 'edd', 'lmp',
    'garodar', 'गरोदर', 'গর্ভবতী', 'garbhini', 'గర్భిణీ', 'labour', 'labor', 'prasav pida', 'prasav peeda', 'prasav dard', 'jachgi',
    'delivery ho rahi', 'delivery chal rahi', 'delivery ke time', 'delivery ke samay', 'during delivery', 'delivery kara*',
    'delivery karwa*', 'bachcha nikal*', 'dai', 'aathve mahine', 'aathva mahina', 'athve mahine', 'saatve mahine', 'saatva mahina', 'satve mahine',
    'chhatha mahina', 'chhathe mahine', 'paanchve mahine', 'panchva mahina', 'paanchva mahina', 'chautha mahina', 'chauthe mahine', 'teesra mahina',
    'teesre mahine', 'doosra mahina', 'dusra mahina', 'nauva mahina', 'nauve mahine', 'naunva', 'nauvaan', 'aakhri mahina', 'aakhri mahine',
    'नौवां', 'नौवें', 'आठवां', 'आठवें', 'सातवां', 'सातवें', 'छठा महीना', 'पांचवा', 'पांचवां', 'पांचवें', 'चौथा महीना', 'तीसरा महीना', 'आखिरी महीना',
    'period nahi aaya', 'mc nahi aayi', 'pregnancy test positive', 'upt positive', 'kit positive', 'pet se ba', 'pet se', 'पेट से', 'maas er pet', 'maser pet', 'mas er pet', 'pet hoyeche', 'dulhin', 'mahine wali bahu', 'pancham mahina', 'pehla mahina', 'paanchva mahina', 'chhata mahina', 'saatva mahina', 'aathva mahina', 'nauva mahina', 'maser pregnant', 'gorbhoboti', 'pet me bachcha', 'pet mein bachcha', 'garbh me', 'गर्भ में'),
  PREG: ['@PREG_WORDS', { num: '@PREG_MONTHS_KI', gte: 1, lte: 10 }, { num: '@PREG_WEEKS', gte: 6, lte: 42 }, { num: '@PREG_MONTH_ORD', gte: 1, lte: 10 }, { num: '@PREG_MONTHS', gte: 1, lte: 10 }],
  POST_WORDS: L('gave birth', 'given birth', 'delivery ke baad', 'delivery ke bad', 'delivery hui', 'delivery huyi', 'delivery ho gayi', 'delivery ho gai', 'delivery hue',
    'delivered', 'prasav ke baad', 'prasav hua', 'jachcha', 'jachha', 'zachcha', 'sutika', 'after delivery', 'post delivery', 'postpartum',
    'post partum', 'postnatal', 'pnc', 'operation se delivery', 'c section', 'caesarean', 'cesarean', 'bachcha hua', 'bachchi hui', 'baby hua',
    'beta hua', 'beti hui', 'जच्चा', 'प्रसूता', 'prasuta', 'prasooti', 'baccha hoyeche', 'bachcha hoyeche', 'bachcha hua tha', 'प्रसव को', 'प्रसव के बाद', 'डिलीवरी के बाद', 'prasuti', 'baalantin', 'delivery r por', 'delivery er por', 'prosob er por', 'prosober por', 'delivery ke baad se'),
  POST: ['@POST_WORDS', { num: R`(?<![a-z])(?:delivery|prasav|prasuti|bachcha hue|bachcha hua|bachcha hone)\s+(?:ke|ko|hue|hua|huye)\s+(?:ek|do|teen|char|paanch|sava|dedh)\s+(?:din|hafte|hafta)` }, { num: R`(?<![\d.])(\d{1,2})\s*(?:din|dino|days?|दिन)\s*(?:hue|huye|ho gaye|hogaye|hua|हुए)\s*(?:delivery|prasav|डिलीवरी|प्रसव)`, gte: 0, lte: 42 }, { num: R`(?<![\d.])(\d{1,2})\s*(?:hafte|hafta|weeks?|हफ्ते)\s*(?:hue|huye|ho gaye|hua|हुए)\s*(?:delivery|prasav|डिलीवरी|प्रसव)`, gte: 0, lte: 6 }, 'prasav ke pehle din|prasav ke doosre din|prasav ke dusre din|prasav ke teesre din|prasav ke tisre din|prasav ke chauthe din|prasav ke paanchve din|delivery ke pehle din|delivery ke doosre din|delivery ke dusre din|delivery ke teesre din|delivery ke tisre din|delivery ke chauthe din|delivery ke paanchve din', { num: R`(?<![a-z])(?:delivery|prasav|delivered|jachgi|डिलीवरी|प्रसव)\D{0,8}?(\d{1,2})\s*(?:din|dino|days?|hafte|hafta|weeks?|दिन|हफ्ता|हफ्ते)`, gte: 0, lte: 42 }],
  NEWBORN: ['newborn|new born|navjat|nawjat|navjaat|नवजात|shishu|शिशु|paida hua|paida hui|paida huaa|janam hua|abhi hua|kal hua|naya bachcha|nayi bachchi|naye bachche|naye bachcha|naya janma|naya janmaa|sava mahine|sawa mahine|savva mahine|सवा महीने|naya baby|naye baby|nayi bachchi|navjaat shishu|nawjaat|navjaat|nawajat|sncu|hbnc|janmalele|1 din ka|ek din ka|ek mahine ka|dedh mahine ka|ek hafte ka|do hafte ka',
    { num: '@AGE_DAYS', lte: 60 }, { num: '@AGE_WEEKS', lte: 8 }, { num: '@AGE_MONTHS', lte: 1 }],
  CHILD: ['bachcha|bachche|bachchi|bacche|baccha|bachha|bacha|bachon|bachchon|baby|child|kid|infant|munna|munni|mulga|mulgi|mulala|mulila|mul|बच्चा|बच्चे|बच्ची|শিশু|বাচ্চা|పిల్ల*|బిడ్డ|balak|balika|dedh saal|dhai saal|sava saal|sawa saal|pota|poti|nati|natin|beta|beti',
    { num: '@AGE_YEARS', lte: 12 }, { num: '@AGE_MONTHS', lte: 60 }],
  DM: L('cheeni di', 'misri di', 'toffee di', 'sugar di', 'sugar', 'shugar', 'diabet*', 'insulin', 'madhumeh', 'मधुमेह', 'डायबिटीज', 'शुगर', 'metformin', 'glimepiride', 'glucometer', 'dm'),
  VACCINE: L('tika', 'teeka', 'tike', 'teeke', 'tikakaran', 'vaccin*', 'injection', 'sui', 'suee', 'lagwaya', 'lagwane', 'lagaya', 'lagne ke baad',
    'laga tha', 'lagaane ke baad', 'aefi', 'penta*', 'bcg', 'opv', 'ipv', 'fipv', 'mr', 'measles', 'rotavirus', 'pcv', 'dpt', 'td', 'टीका', 'টিকা', 'టీకా', 'lasi', 'लस'),
  FEVER: L('tapta', 'tapti', 'tap raha', 'tap rahi', 'bukhar', 'bukhaar', 'bukar', 'bhukhar', 'bukhaar', 'fever', 'feverish', 'taap', 'tap aahe', 'taap aahe', 'jwar', 'jvar', 'jvaram', 'jwaram',
    'jwor', 'jor hoyeche', 'badan garam', 'sharir garam', 'garam lag*', 'garam hai', 'garam ho*', 'tapish', 'बुखार', 'ज्वर', 'ताप', 'জ্বর', 'జ్వరం'),
  FEVER_MILD: L('halka sa taap', 'halka taap', 'thoda taap', 'halka bukhar', 'halki bukhar', 'halka sa bukhar', 'thoda bukhar', 'thoda sa bukhar', 'mild fever', 'low grade', 'halka fever',
    'thoda fever', 'thoda garam', 'halka garam', 'हल्का बुखार', 'bukhar nahi hai', 'bukhar nhi hai', 'bukhar bhi nahi', 'koi bukhar nahi', 'no fever', 'fever nahi hai', 'bukhar nahi badboo'),
  HIGH_TEMP: [{ num: '@TEMP_BEFORE', gt: 38, lte: 45 }, { num: '@TEMP_BEFORE', gt: 100.4, lte: 110 }, { num: '@TEMP_DEG', gt: 38, lte: 45 }, { num: '@TEMP_DEG', gt: 100.4, lte: 110 }, { num: '@TEMP_F', gt: 100.4, lte: 110 }, { num: '@TEMP_C', gt: 38, lte: 45 }, { num: '@TEMP_NEAR', gt: 38, lte: 45 }, { num: '@TEMP_NEAR', gt: 100.4, lte: 110 },
    'tez bukhar|tej bukhar|tez bukhaar|bahut bukhar|bahut tez bukhar|high fever|bahut zyada bukhar|तेज बुखार'],
  BLEED: L('blood from the vagina', 'blood coming from the vagina', 'blood is coming from the vagina', 'blood coming from vagina', 'blood is coming from vagina', 'soaking pads', 'soaking pad after pad', 'khoon aa*', 'khoon gir*', 'khoon beh*', 'khoon bah*', 'khoon nikal*', 'khoon ja raha', 'khoon jaa raha', 'khoon dikh*', 'khoon ke daag',
    'khoon ka daag', 'khoon ke thakke', 'thakke gir*', 'chhote thakke', 'rokto por*', 'धब्बा', 'भूरा लाल', 'लाल धब्बा', 'khoon aata', 'khoon aati', 'खून आता', 'थक्के', 'खून के थक्के', 'khoon ruk hi nahi', 'khoon band hi nahi', 'khoon ruk nahi', 'khoon laga', 'khoon lag gaya', 'laal dhabbe', 'lal dhabbe', 'dhabbe', 'rokto jachhe', 'rokto porche', 'लाल धब्बे', 'धब्बे', 'daag', 'khoon ka nishan', 'blood laga', 'laal paani', 'laal pani', 'lal pani', 'rokto*', 'rakto', 'khun aa*', 'khun beh*', 'khun gir*', 'khun nikal*', 'bleeding', 'bleed*', 'spotting', 'bahut khoon',
    'khoon bahut', 'zyada khoon', 'khoon zyada', 'lal paani', 'blood aa*', 'blood discharge', 'haemorrhage', 'hemorrhage', 'pph', 'aph',
    'रक्तस्राव', 'खून आ*', 'खून बह*', 'खून गिर*', 'खून निकल*', 'রক্ত পড়*', 'রক্তপাত', 'rakt sraav', 'raktasrav', 'raktsrav', 'rakt yet', 'rakt jaat', 'రక్తం'),
  BLEED_HEAVY: L('bahut khoon', 'khoon bahut', 'zyada khoon', 'khoon zyada', 'bahut zyada khoon', 'heavy bleeding', 'excessive bleeding',
    'bahut bleeding', 'bleeding bahut', 'bleeding zyada', 'zyada bleeding', 'khoon ruk nahi', 'khoon band nahi', 'bleeding ruk nahi',
    'khoon ke thakke', 'thakke', 'clots', 'bahut खून', 'बहुत खून', 'थक्के', 'बड़े थक्के', 'खून के थक्के'),
  BLEED_MILD: L('halka khoon', 'thoda khoon', 'thoda thoda khoon', 'halki bleeding', 'thodi bleeding', 'halka sa khoon', 'thoda sa khoon', 'spotting'),
  FITS: L('jhatk*', 'daura pad*', 'daure pad*', 'daura aa*', 'daure aa*', 'daura hua', 'dauraa', 'mirgi ka daura', 'mirgi jaisa', 'mirgi aa*',
    'mirgi pad*', 'mirgi jais*', 'daura aail', 'phadak*', 'ek taal me', 'daat lege*', 'daant lag gaye', 'haath paa kaanp*', 'haath pair kaanp*', 'akad ke kaanp*', 'akad jaat*', 'akad ke', 'daant bhinch*', 'daant kas*', 'poora sharir kaanp*', 'pura sharir kaanp*', 'दांत भिंच*', 'झाग', 'पूरा शरीर कांप*', 'fits', 'fit aa*', 'fit pad*', 'fit hua', 'convuls*', 'seizure*', 'akad gaya', 'akad gayi', 'akad rahe',
    'akad raha', 'akad rahi', 'haath pair kaanpne lage', 'haath pair akad*', 'haath pair ainth*', 'aankh upar', 'aankhen upar', 'aankh palat*', 'aankh upar chadh*', 'muh se jhaag',
    'munh se jhaag', 'jhaag aa*', 'झटके', 'झटका', 'दौरा', 'दौरे', 'মিরগি', 'খিঁচুনি', 'khichuni', 'ఫిట్స్', 'aakdi', 'आकडी', 'aakadi'),
  UNCON: L('behosh', 'behos', 'beshuddh', 'bebhaan', 'unconscious', 'unconcious', 'hosh nahi', 'hosh me nahi', 'hosh kho*', 'hosh nhi',
    'jaag nahi raha', 'jaag nahi rahi', 'jag nahi', 'uth nahi raha', 'uth nahi rahi', 'koi response nahi', 'won t wake', 'will not wake', 'cannot wake', 'unresponsive',  'uth hi nahi', 'होश नहीं', 'bulane pe jawab nahi', 'bulane par jawab nahi', 'bulane pe koi jawab nahi', 'hosh nahi tha', 'nahi jaagta', 'nahi jaagti', 'jagane pe nahi', 'jagane par nahi', 'jagane se nahi', 'so raha jagane', 'aankh nahi khol*', 'aankh hi nahi khol*', 'uthat nahi', 'behoshi', 'बेहोशी', 'बेहोश', 'अचेत',
    'অজ্ঞান', 'অচেতন', 'స్పృహ', 'spruha', 'shuddh nahi', 'shuddhit nahi', 'bhaan nahi'),
  LETHARGIC: L('sust', 'susti', 'lethargic', 'letharg*', 'limp', 'dheela pad*', 'dheela ho*', 'dheela hai', 'dheele', 'dheeli', 'nidhal',
    'nidhaal', 'pada rehta', 'padi rehti', 'pada rahta', 'latak jaat*', 'kapde jaise latak*', 'jhopet', 'jhopla', 'oongh*', 'ungh*', 'haath pair dheele', 'neend se nahi uth*', 'bahut neend', 'sota rehta', 'sota hi rehta', 'sota hi rahta', 'harkat nahi kar*',
    'hil nahi raha', 'hil nahi rahi', 'drowsy', 'सुस्त', 'ढीला', 'নিস্তেজ'),
  ABNORMAL_POST: L('chilla*', 'bachcha mera nahi', 'apna bachcha nahi', 'chup chap', 'chupchap', 'darr lag*', 'khud se baat*', 'bekabu', 'pagal*', 'awaazein sun*'),
  CONFUSED: L('confus*', 'behka*', 'bahka*', 'behke behke', 'ulti seedhi baat*', 'ulta seedha bol*', 'ulti sidhi baat*', 'behki behki', 'bahki bahki', 'behki baat*', 'behak*',
    'kisi ko pehchan nahi', 'pehchan nahi raha', 'pehchan nahi rahi', 'pehchaan nahi raha', 'pehchaan nahi rahi', 'ajeeb baat*', 'ajeeb harkat*', 'ajeeb vyavhar', 'ajib baat*', 'pagalon jaisa', 'pagal jaisa',
    'abnormal behav*', 'abnormally', 'अजीब', 'बहकी'),
  FEED: L('doodh nahi pee*', 'doodh nahi pi*', 'dudh nahi pee*', 'dudh nahi pi*', 'doodh nhi pee*', 'doodh nahi le*', 'doodh nahi kheench*',
    'doodh pina band', 'doodh peena band', 'doodh chhod*', 'doodh kam pee*', 'doodh kam pi*', 'kam doodh pee*', 'stan nahi pakad*',
    'chhati nahi pakad*', 'breast nahi le*', 'feed nahi kar*', 'feed nahi le*', 'feeding kam', 'feeding band', 'not feeding', 'feeding less',
    'unable to suck', 'not sucking', 'cannot suck', 'chus nahi', 'choos nahi', 'chusna band', 'choosna band', 'suck nahi', 'kuch nahi pee*',
    'kuch bhi nahi pee*', 'paani bhi nahi pee*', 'pani bhi nahi pee*', 'pee nahi pa*', 'pi nahi pa*', 'peena band', 'pina band',
    'not able to drink', 'unable to drink', 'drinking poorly', 'cannot drink', 'not able to breastfeed', 'peene ko taiyaar nahi', 'peene ko taiyar nahi',
    'pine ko taiyar nahi', 'kuch nahi peeta', 'kuch nahi peeti', 'kuch bhi nahi peeta', 'kuch bhi nahi peeti', 'paani bhi nahi le*', 'muh band kar le*',
    'breastfeed nahi*', 'breast feed nahi', 'breastfeeding nahi', 'stanpan nahi', 'chhati chhod*', 'peena chhod*', 'peena bilkul chhod*', 'doodh peena chhod*',
    'doodh peena bilkul chhod*', 'khana peena chhod*', 'peene se mana', 'pani pan pit nahi', 'paani pan pit nahi', 'pit nahi', 'kuch pee nahi*', 'kuch pi nahi*', 'doodh bilkul nahi pee*', 'doodh bilkul nahi pi*', 'munh nahi khol*', 'muh nahi khol*', 'kheenchne ki taakat nahi', 'दूध पीना बंद', 'दूध पीना बिलकुल बंद', 'पीना बंद', 'pakad ke chhod*', 'chooch pakad ke chhod*', 'chusne ki taakat nahi', 'taakat nahi kheench*', 'दूध नहीं पी रहा', 'दूध नहीं पी रही', 'दूध नहीं पी*', 'पी नहीं पा*', 'dudh pit nahi', 'pyayla nahi'),
  SUCK_WORD: L('kheench*', 'khinch*', 'chus*', 'choos*', 'suck*', 'muh lagata', 'muh laga*', 'pakad nahi'),
  FEED_LESS: L('kam pee*', 'kam pi raha', 'kam pi rahi', 'bahut kam pee*', 'peena kam', 'kam doodh', 'pehle accha peeta', 'feed kam'),
  CRY: L('rona band', 'ro nahi raha', 'ro nahi rahi', 'ro nahi pa*', 'kamzor ro*', 'dheere ro*', 'halka ro*', 'awaz nahi nikal*', 'weak cry',
    'cry weak', 'cry stopped', 'not crying', 'rona kam', 'mimiya*', 'theek se rota nahi', 'theek se roti nahi', 'rona kamzor', 'rona dheema', 'rona dheere', 'kamzor rona', 'cry kamzor', 'awaaz kamzor', 'roya nahi', 'nahi roya', 'royi nahi', 'nahi royi'),
  VOMIT_ALL: L('sab wapas nikal*', 'wapas nikal deti', 'wapas nikal deta', 'sab bahar nikal*', 'sab kuch ulti', 'sab ulti', 'har cheez ulti', 'har chiz ulti', 'kuch nahi tik*', 'kuch bhi nahi tik*', 'paani bhi nahi tik*',
    'pani bhi nahi tik*', 'paani bhi ulti', 'pani bhi ulti', 'doodh bhi ulti', 'throws up everything', 'throws up every single thing', 'vomits every single thing', 'vomits everything',  'vomiting everything', 'ulti hi ulti',
    'सब उल्टी', 'सब कुछ उल्टी', 'sagla ulti', 'sagle ulti', 'kahi thambat nahi', 'pot madhe thambat nahi', 'thambat nahi'),
  VOMIT_EXCESS: L('bahut ulti', 'bahut zyada ulti', 'din bhar ulti', 'lagatar ulti', 'baar baar ulti', 'bar bar ulti', 'ulti ruk nahi',
    'ulti band nahi', 'ulti hi ulti', 'har baar ulti', 'nahi tik*', 'kuch kha nahi pa*', 'kuch bhi kha nahi', 'kuch nahi kha pa*',
    'excessive vomiting', 'severe vomiting', 'continuous vomiting', 'vomiting continuously', 'बहुत उल्टी', 'लगातार उल्टी', 'sagla ulti', 'thambat nahi'),
  VOMIT_WORD: L('ulti', 'ultiyan', 'vomit*', 'ulat*', 'उल्टी', 'বমি', 'వాంతి'),
  BREATH: L('saans tez', 'tez saans', 'tez tez saans', 'jaldi jaldi saans', 'saans jaldi', 'saans phool*', 'saans fool*', 'saans ful*', 'saans phul*',
    'saans lene me takleef', 'saans lene me dikkat', 'saans lene mein', 'saans nahi le pa*', 'saans nahi aa*', 'saans ruk*', 'saans ki takleef',
    'saans me takleef', 'saans me dikkat', 'saans chadh*', 'saans chad*', 'saans tej', 'sans tez', 'sans phool*', 'dam ghut*', 'hafna', 'haanf*',
    'hanf*', 'breathless*', 'short of breath', 'shortness of breath', 'difficult breathing', 'difficulty breathing', 'difficulty in breathing',
    'breathing difficulty', 'breathing problem', 'fast breathing', 'breathing fast', 'rapid breathing', 'pasli chal*', 'pasli andar',
    'pasli dhans*', 'chest indrawing', 'chest in drawing', 'stridor', 'ghar ghar', 'ghur ghur', 'seeti', 'neele honth', 'honth neele',
    'neela pad*', 'neele pad*', 'jeebh neel*', 'hoth neele', 'blue lips', 'blue tongue', 'ghurghur*', 'pasliyon ke neeche andar', 'pasli andar', 'pet bahut upar neeche', 'kharkhar*', 'ghargharahat', 'saans me awaaz', 'saans me awaz', 'saans me seeti', 'sans nite kosto', 'sans nite kashto', 'shash kosto', 'shwas kosto', 'chhati andar ghus*', 'chhati andar dhans*', 'pasliyan andar', 'सांस फूल*', 'सांस तेज', 'सांस लेने में', 'शवास', 'শ্বাসকষ্ট', 'shwas ghet*', 'dam lag*', 'ఊపిరి'),
  HEADACHE: L('फटने जैसा', 'सिर फट*', 'सिर में दर्द', 'सिर में तेज दर्द', 'सिर में बहुत दर्द', 'sir bahut dukh*', 'sar bahut dukh*', 'sir dukh*', 'sar dukh*', 'sir dard', 'sar dard', 'sirdard', 'sardard', 'sir me dard', 'sar me dard', 'sir mein dard', 'headache', 'sir phat*', 'sar phat*',
    'सिर दर्द', 'सिरदर्द', 'মাথা ব্যথা', 'doke dukh*', 'dokedukhi', 'తలనొప్పి', 'sar me tez dard', 'sir me tez dard', 'sar me bahut dard', 'sir me bahut dard',
    'sar me bahut tez dard', 'sir me bahut tez dard', 'sar me itna tez dard', 'sir me itna dard', 'sar dukh*', 'sir dukh*', 'matha betha', 'mathay betha'),
  NO_HEADACHE: L('sar dard nahi', 'sir dard nahi', 'headache nahi', 'koi sar dard nahi', 'sar me dard nahi'),
  HEADACHE_MILD: L('halka sir dard', 'thoda sir dard', 'halka sa sir dard', 'thoda sa sir dard', 'mild headache', 'kabhi kabhi sir dard', 'halka sar dard', 'thoda sar dard'),
  VISION: L('dhundhla*', 'dhundla*', 'dhundhli', 'dhundli', 'dikhna kam', 'kam dikh*', 'dikhai kam', 'dikhai nahi de*', 'aankh ke aage andhera',
    'aankhon ke aage andhera', 'aankhon ke saamne taare', 'taare jaise', 'taare dikh*', 'chamak* dikh*', 'andhera chha*', 'blur*', 'dim vision', 'nazar kam', 'nazar dhundh*', 'धुंधला', 'ঝাপসা'),
  FACE_SWELL: L('chehra suj*', 'chehre pe sujan', 'chehre par sujan', 'chehre me sujan', 'chehre pr sujan', 'chehra phool*', 'chehra fool*',
    'chehra fula', 'muh suj*', 'munh suj*', 'muh phool*', 'munh phool*', 'face swell*', 'face par sujan', 'face pe sujan', 'swelling of face',
    'swelling of the face', 'facial swelling', 'face puffy', 'haath suj*', 'hath suj*', 'haathon me sujan', 'haath me sujan', 'hath me sujan',
    'haath pair suj*', 'ungliyan suj*', 'pure sharir me sujan', 'poore sharir me sujan', 'pure badan me sujan', 'poore badan me sujan',
    'sharir me sujan', 'badan me sujan', 'body me sujan', 'sab jagah sujan', 'all over body', 'swelling all over', 'चेहरे पर सूजन', 'चेहरा सूज*', 'हाथ में सूजन'),
  PALLOR_SEVERE: L('bahut peeli', 'bahut peela', 'bahut pili', 'bahut pila', 'ekdum peeli', 'ekdum peela', 'ekdum safed', 'bahut safed',
    'bahut pale', 'very pale', 'severe pallor', 'safed pad*', 'peeli pad*', 'peela pad*', 'khoon bilkul nahi', 'khoon ki bahut kami',
    'bahut kam khoon', 'nakhun safed', 'बहुत पीली', 'पीली पड़*', 'fikat', 'phikat', 'bilkul safed', 'bilkul peeli', 'hoth safed', 'honth safed', 'hoth aur nakhun',
    'aankh ke andar safed', 'aankh ke andar bhi safed', 'kaagaz jaisi', 'kagaz jaisi', 'fyakashe', 'fyakasha', 'nakhoon safed', 'jeebh safed', 'sab safed pad*'),
  PALM_WORD: L('तळहात', 'तलहाथ', 'talhaat', 'talhat', 'taalu', 'haater taalu', 'hatheli*', 'palm*', 'हथेली*', 'tali', 'talu', 'তালু', 'হাতের তালু'),
  PALE_WORD: L('पांढरे', 'पांढरा', 'फटक', 'fiki', 'fika', 'fike', 'laal rang nahi', 'pandhra', 'pandhri', 'shada', 'sada', 'সাদা', 'safed', 'peeli', 'pale', 'white', 'laali nahi', 'lali nahi', 'kaagaz', 'kagaz', 'सफेद', 'pandhari', 'fyakashe', 'pili pad*'),
  PALM_PALLOR: L('hatheli safed', 'hatheliyan safed', 'hatheli bahut safed', 'hatheli ekdum safed', 'hatheli peeli', 'hatheliyan peeli',
    'hatheli bahut peeli', 'hatheli pe khoon nahi', 'pale palm*', 'palms pale', 'palm pale', 'palmar pallor', 'हथेली सफेद', 'हथेली पीली', 'tali pandhari'),
  ABDO_SEVERE: L('pet me tez dard', 'pet me bahut dard', 'pet mein tez dard', 'pet mein bahut dard', 'pet me bahut tez dard', 'bahut pet dard',
    'tez pet dard', 'pet dard bahut', 'pet dard ruk nahi', 'lagatar pet dard', 'pet me lagatar dard', 'pet me dard ruk nahi',
    'severe abdominal pain', 'severe pain in abdomen', 'continuous abdominal pain', 'pet me asahniya', 'पेट में तेज दर्द', 'पेट में बहुत दर्द'),
  BELLY: L('pet', 'pait', 'kadupu', 'abdomen', 'abdominal', 'stomach', 'tummy', 'पेट', 'pot', 'pete'),
  PAIN: L('dard', 'darad', 'pain', 'noppi', 'marod', 'दर्द', 'dukh*', 'betha', 'byatha', 'vyatha', 'ache*', 'aching'),
  SEVERE: L('tez', 'tej', 'bahut', 'lagatar', 'severe', 'ruk nahi', 'ruk hi nahi', 'asahniya', 'kam nahi', 'kam hi nahi', 'bahut zyada', 'patthar', 'kada', 'pakad ke', 'continuous', 'तेज', 'बहुत', 'लगातार'),
  ABDO_ANY: L('pet dard', 'pet me dard', 'pet mein dard', 'pait dard', 'abdominal pain', 'stomach pain', 'pet me marod', 'पेट दर्द', 'पेट में दर्द', 'pot dukh*', 'পেটে ব্যথা'),
  ABDO_MILD: L('halka pet dard', 'thoda pet dard', 'halka sa pet dard', 'thoda sa pet dard', 'halka dard', 'thoda dard', 'mild pain', 'mild abdominal'),
  MOVE: L('phudak*', 'hil*', 'hilna', 'hilta', 'hilti', 'harkat*', 'movement*', 'laat', 'lat', 'kick*', 'nodche', 'nodchhe', 'halchal', 'hal chal', 'हिल*', 'हलचल', 'move*', 'moving'),
  LESS: L('nahi', 'nhi', 'nahin', 'kam', 'band', 'sirf', 'less', 'not', 'stopped', 'reduced', 'कम', 'नहीं'),
  WOMB: L('andar wala bachcha', 'pet wala bachcha', 'pet wale bachche', 'pet me', 'pet mein', 'pete', 'garbh me', 'garbh mein', 'womb', 'गर्भ में', 'pet ke andar', 'kokh'),
  FOETAL: L('pehle jaisa nahi phudak*', 'phudakta nahi', 'nodche na', 'nodchhe na', 'bachcha hil nahi*', 'bachcha hilna band', 'bachche ka hilna', 'baby hil nahi*', 'baby ki movement', 'baby movement*',
    'movement kam', 'movements kam', 'movement nahi', 'movement band', 'harkat kam', 'harkat nahi', 'harkat band', 'halchal kam',
    'halchal nahi', 'halchal band', 'hil dul kam', 'hilna dulna kam', 'hilna kam', 'hilna band', 'kick kam', 'kick nahi', 'lat nahi maar*',
    'laat nahi maar*', 'pet me hil nahi', 'pet me nahi hil*', 'foetal movement*', 'fetal movement*', 'reduced movement*', 'decreased movement*',
    'not moving', 'moving less', 'halchal mehsoos nahi', 'harkat mehsoos nahi', 'mehsoos nahi hui', 'mehsoos nahi ho*', 'हलचल कम', 'हलचल नहीं', 'हिलना कम'),
  WATERBAG: L('paani ki thaili', 'pani ki thaili', 'paani ki theli', 'pani ki theli', 'thaili phat*', 'thaili phut*', 'thaili foot*', 'thaili toot*', 'water bag',
    'waterbag', 'water broke', 'waters broke', 'bag of water', 'membranes rupture*', 'ruptured membrane*', 'rupture of membrane*', 'prom', 'pprom',
    'leaking fluid', 'पानी की थैली', 'jal thaili'),
  WATER_LEAK: L('paani leak*', 'pani leak*', 'paani nikal*', 'pani nikal*', 'paani aa raha', 'pani aa raha', 'paani beh*', 'pani beh*', 'paani gir raha',
    'pani gir raha', 'paani ja raha', 'pani ja raha', 'paani jaa raha', 'paani risna', 'paani ka risaav', 'leaking', 'leak*', 'rees*', 'ris raha', 'risna', 'reesta', 'pani geli', 'paani gela', 'pani gela', 'kapde geele', 'पानी आ रहा', 'पानी निकल*'),
  LABOUR: L('labour', 'labor', 'prasav pida', 'prasav peeda', 'prasav dard', 'dard shuru', 'dard ho rahe', 'dard aa rahe', 'delivery ka dard',
    'delivery pain', 'labour pain', 'jachgi', 'delivery ho rahi', 'delivery chal rahi', 'प्रसव', 'kala yet', 'dard ho raha', 'dard shuru hua', 'dard utha', 'dard uthe', 'dard uth*'),
  STUCK_LABOUR: L('bachcha nahi hua', 'abhi tak bachcha nahi', 'delivery nahi hui', 'bachcha nahi nikla', 'bachcha nahi nikal raha', 'abhi tak delivery nahi'),
  MALPRES: L('haath bahar', 'hath bahar', 'pair bahar', 'pair pehle', 'haath pehle', 'hath pehle', 'pehle pair', 'pehle haath', 'pehle hath', 'naal bahar', 'naal pehle', 'cord bahar',
    'cord pehle', 'cord prolapse', 'ulta bachcha', 'bachcha ulta', 'breech', 'malpresentation', 'transverse', 'tedha bachcha', 'bachcha tedha',
    'पैर पहले', 'हाथ बाहर'),
  TWINS: L('do bachche dikhe', 'do bachche hai', 'do bachche', 'judwa', 'judwaa', 'jodwa', 'twins', 'twin', 'do bachche pet', 'multiple pregnancy'),
  PLACENTA: L('aanval', 'anwal', 'aanwal', 'aawal', 'placenta', 'jer', 'after birth', 'afterbirth', 'नाल', 'आंवल'),
  NOT_OUT: L('nahi nikl*', 'nahi nikal*', 'nahi gir*', 'nahi aa*', 'nikla nahi', 'nikli nahi', 'bahar nahi', 'atak*', 'ruk gay*', 'not delivered', 'retained', 'aadha ghanta', 'aadhe ghante', '30 min*'),
  FOUL: L('badboo*', 'badbu*', 'बदबूदार', 'bad boo', 'bad smell', 'smell aa*', 'smelly', 'foul*', 'durgandh', 'gandh aa*', 'gandi smell', 'बदबू', 'दुर्गंध', 'দুর্গন্ধ', 'vaas yet', 'dorgandhi'),
  DISCHARGE: L('discharge', 'safed paani', 'safed pani', 'paani', 'pani', 'srav', 'sraav', 'risav', 'neeche se', 'niche se', 'yoni', 'vaginal', 'vagina', 'pad', 'स्राव', 'पानी'),
  NO_FOUL: L('badbu ya khujli nahi', 'badboo ya khujli nahi', 'badbu khujli nahi', 'koi badbu nahi hai', 'badboo nahi', 'badbu nahi', 'smell nahi', 'no smell', 'no foul', 'koi badboo nahi', 'koi badbu nahi'),
  NAVEL: L('naabhi', 'nabhi', 'naal', 'naaf', 'umbilic*', 'cord', 'tondi', 'bembi', 'নাভি', 'नाभि'),
  NAVEL_BAD: L('laali', 'mawaad', 'pus', 'peep', 'mavaad', 'mawad', 'laal', 'lal', 'red*', 'khoon', 'bleed*', 'sujan', 'soojan', 'badboo', 'badbu', 'geela', 'ras', 'मवाद', 'पीप', 'लाल'),
  PUSTULE: L('पीप वाले दाने', 'पीप वाले', 'दाने', 'फुंसी', 'phunsi', 'phunsiyan', 'phunsiya', 'phunshi', 'daane', 'dane', 'pustule*', 'pus wale', 'pus bhare', 'peep wale', 'फुंसी'),
  MANY: L('बहुत', 'bahut', 'zyada', 'jyada', 'kaafi', 'poore', 'pure', 'sab jagah', 'many', 'lots', 'das', 'dher'),
  BOIL: L('foda', 'fode', 'phoda', 'phode', 'boil', 'abscess', 'फोड़ा'),
  JAUNDICE: L('peelapan', 'peelaapan', 'पीले', 'पीली', 'peela', 'peeli', 'peele', 'piliya', 'peeliya', 'jaundice', 'kamla', 'kaamla', 'पीलिया', 'पीला', 'জন্ডিস', 'kavil', 'కామెర్లు'),
  PALMS_SOLES: L('hatheli*', 'talwe', 'talve', 'talu', 'palm*', 'sole*', 'haath pair', 'haath paon', 'talwa', 'तलवे', 'हथेली'),
  DAY1: L('kal paida hua', 'kal paida hui', 'kal raat paida', 'paida hone ke din', 'paida hone ke pehle din', 'janam ke din hi', 'pehle hi din', 'pahle din', 'pahle hi din', 'pehle din', 'pehla din', 'first day', 'day 1', 'janam ke din', 'janam ke turant', 'paida hote hi', 'paidaish ke din', '24 ghante',
    'aaj hi paida', 'kal hi paida', 'aaj paida', '1 din ka', 'ek din ka', '1 din ki', 'ek din ki'),
  DISTENDED: L('pet phool*', 'pet fool*', 'pet phula', 'pet fula', 'pet tight', 'pet sakht', 'pet kada', 'pet bahut bada', 'distended', 'bloated', 'pet tana', 'पेट फूल*'),
  STOOL_WORD: L('potty', 'tatti', 'latrine', 'latrin', 'stool*', 'mal', 'paikhana*', 'toilet', 'dast', 'motion*', 'julab', 'पॉटी', 'मल', 'दस्त', 'পায়খানা'),
  BLOOD_WORD: L('khoon', 'khun', 'rokto', 'rakt', 'rakto', 'raktam', 'खून', 'রক্ত'),
  STOOL_BLOOD: L('potty me khoon', 'potty mein khoon', 'potty me blood', 'latrine me khoon', 'latrin me khoon', 'tatti me khoon', 'tatti mein khoon',
    'toilet me khoon', 'mal me khoon', 'stool me khoon', 'stool mein khoon', 'khooni dast', 'khoon wale dast', 'khoon wala dast',
    'khoon ke saath dast', 'khoon ke sath dast', 'dast me khoon', 'dast mein khoon', 'blood in stool', 'blood in the stool', 'bloody stool*',
    'bloody diarrh*', 'blood wali potty', 'khoon wali potty', 'potty ke saath khoon', 'potty ke sath khoon', 'mal ke saath khoon',
    'पॉटी में खून', 'मल में खून', 'दस्त में खून', 'खूनी दस्त', 'pechish', 'dysentery', 'raktacha jula'),
  DIARR: L('dast', 'daast', 'loose motion*', 'patle dast', 'patli potty', 'patla potty', 'patli tatti', 'diarrh*', 'diarrhea', 'diarrhoea',
    'julab', 'जुलाब', 'दस्त', 'পাতলা পায়খানা', 'jula', 'jalab', 'virechan', 'వీరేచనాలు'),
  LONG_TIME: L('mahine se', 'mahina ho gaya', 'mahina hogaya', 'month se', 'do hafte se', 'teen hafte', '14 din se zyada', 'lambe samay se', 'do hafte ho gaye'),
  OVER_WEEK: L('do hafte se', 'teen hafte se', 'do hafte ho gaye', 'hafte se zyada', 'hafte se jyada', 'week se zyada', 'more than a week', 'more than 7 days', '7 din se zyada', 'saat din se zyada',
    '7 din se jyada', 'ek hafte se upar', 'hafte bhar se zyada'),
  SUNKEN: L('aankhen dhans*', 'aankh dhans*', 'aankhe dhans*', 'ankhen dhans*', 'ankh dhans*', 'aankhen andar', 'aankh andar', 'aankhe andar',
    'aankhen gaddhe', 'sunken eye*', 'eyes sunken', 'dhansi aankh*', 'dhansi hui aankh*', 'आंखें धंस*'),
  PINCH: L('chamdi dheere', 'chamdi der se', 'chamdi wapas dheere', 'chamdi bahut dheere', 'skin pinch', 'chutki*', 'twacha dheere',
    'skin goes back slowly', 'chamdi uthi reh*', 'chamdi der me', 'chamdi der mein', 'pinch kar*', 'dheere dheere wapas', 'dheere wapas jaati', 'dheere wapas jata', 'wapas dheere'),
  DEHYD: ['@SUNKEN|@PINCH|dehydrat*|paani ki bahut kami|severe dehydration'],
  SAM: ['laal patti|lal patti|laal wali patti|red tape|laal muac|laal wala|haddiyaan dikh*|bahut dubla|bahut dubli|sam|severe acute malnutrition|severe malnutrition|kuposhit|gambhir kuposhan|bahut kuposhit|lal muac|red muac|red zone|lal zone|bahut patla|bahut patli|haddi dikh*|haddiyan dikh*|sukha hua|sookha|wasted|wasting|severe wasting',
    { num: '@MUAC', lt: 11.5, gte: 5 }, { num: '@CM', lt: 11.5, gte: 5 }],
  SAM_COMPL: ['bhookh nahi|bhook nahi|bhukh nahi|kuch nahi kha*|khana nahi kha*|khaana nahi kha*|appetite test fail*|appetite fail*|rutf nahi kha*|appetite nahi|kha nahi raha|kha nahi rahi|भूख नहीं|chidchida|chid chida|irritab*|lagatar rota|lagatar ro*|chup nahi|rota hi rehta|चिड़चिड़ा',
    '@PALM_PALLOR|@PALLOR_SEVERE|@LETHARGIC|@BREATH|@DEHYD'],
  BOTH_FEET: L('dono pair*', 'dono paon', 'dono pao', 'dono pairon', 'dono taang*', 'dono tango', 'both feet', 'both legs', 'both foot', 'bilateral', 'दोनों पैर*'),
  SWELL: L('sujan', 'soojan', 'suj*', 'sooj*', 'sooja',  'swell*', 'oedema', 'edema', 'gaddha', 'dent', 'pitting', 'phool*', 'phul*', 'fool*', 'ful gay*', 'puffy', 'सूजन', 'anguthi nahi nikal*', 'anguthi tight'),
  ONLY_FEET: L('sirf pair*', 'sirf paon', 'keval pair*', 'chehra theek', 'chehra haath theek', 'haath theek', 'chehre pe nahi', 'face theek', 'only feet', 'only legs'),
  NO_BLOOD: L('khoon nahi', 'blood nahi', 'bina khoon', 'khoon nahi hai', 'no blood', 'koi khoon nahi'),
  AFTER_VAX: L('teeka laga', 'tika laga', 'teeka lagaya', 'tika lagaya', 'nantar', 'minute baad', 'ghante baad', 'ke baad', 'lagne ke', 'laga tha', 'laga hai', 'lagaya', 'lagwaya', 'lagwane ke baad', 'diya tha', 'di thi', 'after', 'lagate hi', 'laga ke', 'लगने के बाद', 'के बाद'),
  PREG_NOT: L('pregnant nahi', 'not pregnant', 'garbhvati nahi', 'pregnant nahi hai'),
  NO_HYPO: L('chakkar pasina nahi', 'koi chakkar', 'chakkar nahi', 'pasina nahi', 'paseena nahi', 'koi ulti chakkar nahi', 'sab theek', 'lakshan kya', 'kaise samjhaye', 'kaise samjhaaye'),
  NO_NAVEL: L('laali nahi', 'mawad nahi', 'pus nahi', 'laal nahi', 'sookh gayi', 'sukh gayi'),
  NO_PALE: L('saaf', 'safed nahi', 'pink', 'halki pink', 'laal hai'),
  NOT_YELLOW: L('talwe normal', 'hatheli normal', 'hatheli talwe normal', 'talwe saaf', 'hatheli saaf', 'hatheli talwe saaf', 'peele nahi', 'peeli nahi', 'peela nahi'),
  NO_BREATH: L('chadhte waqt', 'seedhi chadh*', 'baith ke theek', 'aaram se theek', 'aaram karne pe theek', 'kaam karte waqt', 'saans tez nahi', 'saans theek hai', 'saans normal hai', 'saans normal', 'pasli nahi chal*'),
  MILD_LOCHIA: [ 'halka laal paani|halka lal paani|thoda laal paani|halka laal|normal hai na', { num: '@PAD_COUNT', lte: 4 } ],
  PREVENTION: L('bachav', 'bachaav', 'kaise bache', 'kaise bachein', 'bachao ke liye', 'jagrukta', 'prevention', 'meeting karni'),
  INFO_Q: L('kitne din tak', 'kitne din aana normal', 'maana jaata', 'mana jata', 'maana jata', 'kise kehte', 'kise kahte', 'kitne pe', 'kitne par', 'information ke liye', 'jaanne ke liye', 'janne ke liye', 'kaise poochte', 'kaise poochna', 'kaise puchte', 'kya poochna'),
  AWARENESS: L('meeting', 'samjhana', 'samjhane', 'awareness', 'jagrukta', 'savdhani', 'lakshan kya', 'training', 'gaon walo ko', 'gaon walon ko', 'logon ko batana', 'batana hai', 'khet walon ko'),
  PAST: L('pichhli pregnancy', 'pichli pregnancy', 'pichhle pregnancy', 'last pregnancy', 'previous pregnancy', 'pehli pregnancy me'),
  INFO: L('ka matlab', 'matlab kya', 'kya matlab', 'kya hota hai', 'kya hote hai', 'what is', 'what does'),
  NECK: L('gardan', 'garden', 'neck', 'गर्दन', 'ghaadi', 'maan'),
  NECK_STIFF: L('akad*', 'sakht', 'jakad*', 'stiff*', 'nahi jhuk*', 'jhuka nahi', 'jhukti nahi', 'nahi mud*', 'mod nahi', 'mud nahi', 'नहीं झुक*', 'झुका नहीं', 'अकड़*', 'नहीं मुड़*'),
  STIFFNECK: L('gardan akad*', 'gardan sakht', 'gardan jakad*', 'gardan stiff', 'gardan me akdan', 'gardan nahi mud*', 'gardan mod nahi',
    'gardan nahi mod*', 'neck stiff*', 'stiff neck', 'neck stiffness', 'गर्दन अकड़*'),
  SCREAM: L('lagatar ro*', 'lagatar cheekh*', 'cheekh*', 'cheekh raha', 'bahut ro raha', 'bahut ro rahi', 'ghanton se ro*', 'ghante se ro*',
    'chup nahi ho*', 'chup hi nahi', 'rona band nahi', 'ro ro ke', 'persistent cry*', 'persistent scream*', 'screaming', 'inconsolable', 'चीख', 'लगातार रो'),
  SEENA_PART: L('seena', 'seene', 'sine', 'seeney', 'chest', 'सीने', 'सीना', 'buk', 'buke', 'chhatit', 'ఛాతీ', 'heart'),
  CHHATI_PART: L('chhati', 'chhaati', 'chaati', 'chati', 'छाती'),
  CHEST_FEEL: L('dard', 'pain', 'bhaari*', 'bhari*', 'jakad*', 'jakd*', 'dabav', 'dabaav', 'dabaw', 'pressure', 'tight*', 'dukh*', 'noppi', 'betha', 'vedna', 'takleef', 'दर्द', 'दबाव', 'जकड़*', 'भारी*', 'attack'),
  CHEST_OLD: L('seene me dard', 'seene mein dard', 'sine me dard', 'seena dard', 'seene me jakad*', 'seene me dabav', 'seene me dabaav',
    'seene me bhaari*', 'seene me bhari*', 'seene me pressure', 'chest pain', 'chest me bhaari*', 'chest me bhari*', 'chest me jakad*', 'chest me dabav', 'chest me dabaav', 'chest me dard', 'chest mein dard', 'chest tight*',
    'chest pressure', 'tightness in chest', 'pain in chest', 'pain in the chest', 'chest discomfort', 'heart attack', 'dil ka daura',
    'dil ka dora', 'सीने में दर्द', 'सीने में जकड़*', 'বুকে ব্যথা', 'buke betha', 'chhatit dukh*', 'ఛాతీ నొప్పి'),
  CHHATI: L('chhati pe koi baitha', 'seene pe koi baitha', 'chhati pe bojh', 'seene pe bojh', 'chhati pe patthar', 'seene pe patthar', 'chhati me dard', 'chhaati me dard', 'chhati mein dard', 'chati me dard', 'chaati me dard', 'chhati me jakad*', 'chhati me dabav',
    'chhati me bhaari*', 'छाती में दर्द'),
  BREAST: L('doodh', 'dudh', 'feeding', 'stan', 'breast*', 'nipple*', 'स्तन', 'दूध'),
  FACE_WORD: L('muh', 'munh', 'chehra', 'chehre', 'face', 'hont', 'honth', 'hoth', 'मुंह', 'चेहरा'),
  CROOKED: L('tedha', 'tehda', 'tedhi', 'tirchha', 'latak*', 'ek taraf', 'droop*', 'tedha ho*', 'टेढ़ा', 'bahar gir*'),
  ONE_SIDE: L('ek taraf', 'ek side', 'aadha', 'aadhe', 'daaya', 'daaye', 'baaya', 'baaye', 'daayan', 'baayan', 'dayan', 'bayan', 'right side', 'left side', 'एक तरफ', 'दायां', 'बायां'),
  LIMB_FAIL: L('jhuk ke', 'jhuk jaat*', 'gir gaye', 'gir jaate', 'seedha chal nahi', 'upar uthaya to gir*', 'gir jaata', 'kamzor*', 'sunn', 'kaam nahi', 'utha nahi', 'uth nahi', 'hil nahi', 'numb*', 'weak*', 'lakwa', 'nahi chal*', 'काम नहीं', 'सुन्न', 'jhunjhuni'),
  SUDDEN: L('achanak', 'sudden*', 'अचानक', 'ekdam se', 'ek dam se'),
  SUDDEN_SIGN: L('सुन्न', 'लड़खड़ा*', 'ladkhada*', 'chal nahi pa*', 'kaam nahi kar*', 'गिर', 'dikhna band', 'dikhai nahi', 'andhera', 'dhundh*', 'chakkar', 'gir gay*', 'gir pad*', 'sir dard', 'sar dard', 'tez dard', 'bol nahi', 'baat nahi kar*', 'vision', 'dizz*', 'headache', 'kamzor*', 'sunn', 'sar me', 'sir me'),
  SPEECH: L('ज़ुबान लड़खड़ा*', 'शब्द समझ नहीं', 'लड़खड़ा गई', 'लड़खड़ा गया', 'zubaan ladkhada*', 'zabaan ladkhada*', 'zaban ladkhada*', 'shabd nahi nikal*', 'shabd nahi nikl*', 'bolte bolte atak*', 'baat karte karte', 'आवाज लड़खड़ा*', 'जुबान लड़खड़ा*', 'बोल नहीं पा*'),
  STROKE: L('lakwa', 'lakva', 'laqwa', 'lakhwa', 'paralys*', 'paralyz*', 'stroke', 'ek taraf kamzor*', 'ek taraf ka haath', 'ek taraf sunn',
    'ek side kamzor*', 'ek side sunn', 'ek side ka haath', 'ek haath kamzor', 'ek taraf ka hissa', 'aadha sharir', 'aadhe sharir',
    'aadha badan', 'aadhe badan', 'half body', 'one side weak*', 'weakness on one side', 'one sided weakness', 'munh tedha', 'muh tedha',
    'munh tehda', 'muh tehda', 'chehra tedha', 'chehra tehda', 'face tedha', 'face droop*', 'muh latak*', 'munh latak*', 'hont tedhe',
    'bolne me dikkat', 'bolne mein dikkat', 'bolne me takleef', 'bol nahi pa*', 'zubaan ladkhada*', 'zuban ladkhada*', 'jaban ladkhada*',
    'awaaz ladkhada*', 'aawaz ladkhada*', 'baat saaf nahi', 'slurred speech', 'difficulty speaking', 'loss of speech', 'achanak chakkar',
    'achanak se chakkar', 'sudden dizz*', 'achanak dikhna band', 'achanak dikhai', 'achanak andhera', 'sudden vision', 'achanak sir dard',
    'achanak tez sir dard', 'sudden severe headache', 'sudden headache', 'balance nahi', 'haath sunn', 'pair sunn',
    'haath pair sunn', 'sunn pad*', 'numbness', 'numb', 'लकवा', 'पक्षाघात', 'मुंह टेढ़ा', 'পক্ষাঘাত', 'pakshaghat'),
  HYPO_SIGNS: L('@CONFUSED', 'paseena', 'pasina', 'paseene', 'pasine', 'sweat*', 'kaamp*', 'kaanp*', 'kanp*', 'thartharah*', 'tharthar*', 'tremor*',
    'shaking', 'confus*', 'ghabrahat', 'ghabraahat', 'dhadkan tez', 'dil tez', 'heartbeat fast', 'fast heartbeat', 'palpitation*', 'chakkar',
    'dizz*', 'dhundhla*', 'dhundla*', 'blur*', 'low sugar', 'sugar low', 'sugar kam', 'sugar gir*', 'hypo', 'hypoglyc*', 'पसीना', 'कांप*', 'घबराहट', 'चक्कर'),
  SUGAR_HI: ['high likh*|bahut high|bahut zyada|bahut jyada|very high', { num: R`(?<![a-z])hi(?![a-z])\s*(?:likh|aa|dikh|bata|show|reading|aaya|aya)` }, { num: R`(?:glucometer|meter|machine|reading)\D{0,12}(?<![a-z])hi(?![a-z])` }],
  HI_SYMPT: L('@VOMIT_WORD', 'neend', 'drowsy', 'sust', 'confus*', 'behki', 'chakkar', 'ghabrahat', '@UNCON'),
  SNAKE: L('పాము', 'do daant jaise nishan', 'daant jaise nishan', 'daant ke nishan', 'kuch kaat gaya', 'kisi cheez ne kaat*', 'kisi keede ne kaat*', 'saanp', 'saap', 'saamp', 'sanp', 'snake*', 'paamu', 'pamu', 'naag', 'सांप', 'সাপ'),
  BITE: L('bit', 'కరిచింది', 'కరిచిన*', 'kaat*', 'kata', 'kaata', 'bite', 'bitten', 'das*', 'dans*', 'डस*', 'काट*', 'kaatesindi'),
  NOT_BITTEN: L('kaata nahi', 'nahi kaata', 'kata nahi', 'kisi ko nahi kaata', 'kaatne se bachao'),
  BURN_DEV: L('आग लग*', 'जल गए', 'जल गई', 'जल गया', 'छाले', 'jhulas gay*', 'chhale pad*'),
  INJURY: L('gir gaya', 'gir gayi', 'gir pada', 'gir padi', 'gire', 'fall', 'accident', 'takkar', 'chot lagi', 'chot lag*', 'tractor se', 'chhat se', 'ped se'),
  TRAINING: L('training me', 'training mein', 'training ke', 'class me poocha', 'quiz', 'exam me'),
  EMERG: L('@BURN_DEV', 'mitti ka tel', 'kerosene pee*', 'snakebite', 'zehar', 'zahar', 'jahar', 'poison*', 'keetnashak', 'keet nashak', 'pesticide',
    'kerosene', 'mitti ka tel pee*', 'keede maarne ki dawai', 'chuhe maarne', 'choohe maarne', 'rat poison', 'galti se dawai', 'galti se goli',
    'saari goliyan', 'bahut saari goli*', 'bahut goliyan', 'poora patta', 'zyada goliyan', 'overdose', 'jal gaya', 'jal gayi', 'jhulas*',
    'burns', 'burnt', 'severe burn*', 'aag lag*', 'tezab', 'acid pee*', 'acid attack', 'accident', 'durghatna', 'haddi toot*', 'fracture', 'sir pe chot',
    'sar pe chot', 'gehri chot', 'bahut chot', 'doob*', 'dub gaya', 'dub gayi', 'paani me gir*', 'drown*', 'current lag*', 'bijli ka jhatka',
    'karant', 'suicide', 'aatmhatya', 'atmhatya', 'khudkushi', 'khud khushi', 'marna chahta', 'marna chahti', 'jaan dena', 'jaan de dunga',
    'jaan de dungi', 'fansi', 'faansi', 'zinda nahi rehna', 'jeene ka mann nahi', 'jeene ka man nahi', 'jeene ki ichha nahi', 'sab khatam kar*', 'khatam kar dungi', 'khatam kar dunga', 'jeena nahi', 'jina nahi', 'khud ko khatam', 'khatam kar lu*', 'khud ko maar*', 'apne aap ko maar*', 'mar jaungi', 'mar jaunga', 'zindagi khatam', 'kill myself', 'maut chahiye', 'chuhe maar*', 'chuha maar*', 'ratol', 'चूहे मार*', 'कीटनाशक', 'sar se khoon', 'sir se khoon', 'sir phat gaya', 'sar phat gaya', 'सांप', 'जहर', 'ज़हर', 'आत्महत्या', 'বিষ', 'সাপ'),
  VERY_DROWSY: L('very drowsy', 'bahut neend', 'behad neend', 'neend se nahi uth*', 'bahut sust', 'uth nahi pa*', 'bahut drowsy', 'unghta', 'ungh raha'),
  ...N,
};

// ---------- rules (file order = citation priority: specific first) ----------
const rule = (id, section, sign, action, when, unless, also) => ({ id, section, sign, action, when, ...(unless ? { unless } : {}), ...(also ? { also } : {}) });
const NB = '@NEWBORN', NB_OR_POST = '@NEWBORN|@POST';
const rules = [
  rule('EMERG-SPECIFIC', 'ESC-1.4', 'Life-threatening emergency: poisoning (pesticide, kerosene or medicines swallowed), severe burns, serious injury, drowning, or someone talking of suicide', 'Call 108 and refer immediately.', [['@EMERG']],
    'thodi jal|thoda jal|chhota chhala|chhote chhale|ungli jal*|halka jal*|zara sa jal*|@AWARENESS'),
  // Foetal movements first: its phrases are specific and overlap the newborn 'not moving' words
  rule('PREG-FOETAL', 'ESC-2.7', 'Decreased or absent foetal movements', 'Refer immediately.', [['@FOETAL'], ['laat|kick*|harkat|halchal|hila', 'bas do baar|sirf do baar|bas ek baar|sirf ek baar|sirf 2 baar|bas 2 baar|sirf 1 baar|pehle jaisa nahi|kam ho gay*'], ['@WOMB', 'sust*|shant|chup'], ['@PREG|@WOMB', '@MOVE', '@LESS', 'bachcha|baccha|baby|bachche|बच्चा|बच्चे|bachha|bachchi'], ['@PREG|@WOMB', 'halchal|harkat|laat|kick*|movement*|हलचल', '@LESS']]),
  // Newborn and young infant (ESC-4)
  rule('NB-FEED', 'ESC-4.1', 'Feeding less or stopped / unable to suck at the breast', 'Newborn: refer to the SNCU; keep warm skin-to-skin.', [[NB_OR_POST, '@FEED'], [NB, '@FEED_LESS'], [NB, '@SUCK_WORD', 'nahi|band|kam|chhod*']]),
  rule('NB-CRY', 'ESC-4.1', 'Cry weak or stopped', 'Newborn: refer to the SNCU; keep warm skin-to-skin.', [[NB, '@CRY'], [NB, 'rona|cry|rota|roti|roya', 'dheema|dheemi|kamzor|weak|halka|kam ho gaya']]),
  rule('NB-LIMP', 'ESC-4.1', 'All limbs limp, or the baby is lethargic or unconscious', 'Newborn: refer to the SNCU; keep warm skin-to-skin.', [[NB, '@LETHARGIC|@UNCON'], ['@POST', '@CHILD', '@LETHARGIC|@UNCON']]),
  rule('NB-FITS', 'ESC-4.1', 'Convulsions (fits) in a newborn', 'Newborn: refer to the SNCU. Nothing by mouth during fits.', [[NB, '@FITS']]),
  rule('NB-BREATH', 'ESC-4.2', 'Breathing 60 per minute or more, chest indrawing, difficulty in breathing, or blue tongue and lips', 'Newborn: refer to the SNCU.',
    [[NB, '@BREATH'], [NB, 'pasli*|chhati|seena', 'andar ghus*|andar dhans*|andar jaat*|andar ja raha|gaddha'], [NB, 'hoth|honth|jeebh|lips|tongue', 'neel*|blue|kaale'], [{ num: '@BR_AFTER', gte: 60, lte: 150 }], [{ num: '@BR_RATE', gte: 60, lte: 150 }], [{ num: '@BR_TIMES', gte: 60, lte: 150 }], [{ num: '@BR_PERMIN', gte: 60, lte: 150 }]]),
  rule('NB-FEVER', 'ESC-4.3', 'Baby has fever: feels hot, or temperature more than 99 °F (37.2 °C)', 'Newborn: refer to the SNCU.',
    [[NB, '@FEVER'], [NB, { num: '@TEMP_F', gt: 99, lte: 110 }], [NB, { num: '@TEMP_C', gt: 37.2, lte: 45 }], [NB, { num: '@TEMP_NEAR', gt: 99, lte: 110 }], [NB, { num: '@TEMP_NEAR', gt: 37.2, lte: 45 }], [NB, { num: '@TEMP_DEG', gt: 37.2, lte: 45 }], [NB, { num: '@TEMP_DEG', gt: 99, lte: 110 }],
      ['@POST', '@CHILD', '@FEVER']], [{ num: '@TEMP_F', gte: 95.9, lte: 99 }, '@FEVER_MILD']),
  // ESC-4.3 and IMM-3.1: under 2 months ANY fever is a danger sign, mild or not, unless the mild fever is the mother's.
  rule('NB-FEVER-MILD', 'ESC-4.3', 'Baby has fever: feels hot, or temperature more than 99 °F (37.2 °C)', 'Newborn: refer to the SNCU.',
    [[NB, '@FEVER_MILD']], ['maa ko|maa ka|maa ki|mother|jachcha|prasuta|amma|ammaku|मां|माँ|মা|తల్లి', { num: '@TEMP_F', gte: 95.9, lte: 99 }]),
  rule('NB-COLD', 'ESC-4.3', 'Baby is cold to touch, or temperature below 95.9 °F (35.5 °C)', 'Newborn: keep warm skin-to-skin with the mother and refer to the SNCU.',
    [[NB, 'thanda|thandi|thande|thanda pad*|cold to touch|feels cold|cold hai|hypotherm*|ठंडा|ঠান্ডা|garam nahi'],
      [NB, { num: '@TEMP_F', gte: 80, lt: 95.9 }], [NB, { num: '@TEMP_C', gte: 25, lt: 35.5 }], [NB, { num: '@TEMP_NEAR', gte: 80, lt: 95.9 }], [NB, { num: '@TEMP_NEAR', gte: 25, lt: 35.5 }], [NB, { num: '@TEMP_DEG', gte: 25, lt: 35.5 }], [NB, { num: '@TEMP_DEG', gte: 80, lt: 95.9 }]], [{ num: '@TEMP_F', gte: 95.9, lte: 99 }, 'thanda theek', 'theek hai thanda']),
  rule('NB-NAVEL', 'ESC-4.4', 'Pus or redness of the umbilicus, or bleeding from the cord', 'Newborn: refer to the SNCU.', [['@NAVEL', '@NAVEL_BAD']], '@NO_NAVEL'),
  rule('NB-SKIN', 'ESC-4.4', '10 or more skin pustules, or a big boil', 'Newborn: refer to the SNCU.',
    [['@NEWBORN|@CHILD', '@PUSTULE|mawad wale|pus wale|peep wale', '@MANY'], ['@NEWBORN|@CHILD', { num: '@PUSTULE_COUNT', gte: 10 }], [NB, '@BOIL']]),
  rule('NB-JAUNDICE', 'ESC-4.4', 'Jaundice on the first day, yellow palms and soles, or jaundice that persists after 14 days', 'Newborn: refer to the SNCU.',
    [['@JAUNDICE', '@DAY1'], [NB, '@JAUNDICE', { num: '@DAYS_SINCE', gt: 14 }], [{ num: '@AGE_DAYS', gt: 14, lte: 60 }, '@JAUNDICE'], [{ num: '@AGE_WEEKS', gte: 3, lte: 8 }, '@JAUNDICE'], ['@JAUNDICE', { num: R`(?:paida hone|janam|janm|birth|पैदा होने|जन्म)\s*(?:ke|se|के|से)?\s*\d{1,2}\s*(?:ghante|घंटे)` }]], 'peeli potty|peeli patli potty|peeli tatti|peela potty|peeli stool|peela stool|potty peeli'),
  rule('NB-JAUNDICE-PALMS', 'ESC-4.4', 'Yellow palms and soles (jaundice)', 'Newborn: refer to the SNCU.', [['@JAUNDICE', '@PALMS_SOLES', '@CHILD|@NEWBORN']], '@NOT_YELLOW'),
  rule('NB-ABDOMEN', 'ESC-4.4', 'Distended abdomen, or the baby vomits often', 'Newborn: refer to the SNCU.',
    [[NB, '@DISTENDED'], ['@CHILD', 'dhol jaisa|dhol ki tarah'], [NB, '@VOMIT_EXCESS|@VOMIT_ALL']]),
  rule('NB-STOOL', 'ESC-4.4', 'Blood in the stool (newborn)', 'Newborn: refer to the SNCU.', [[NB, '@STOOL_BLOOD']]),
  rule('NB-WEIGHT', 'ESC-4.4', 'Weight less than 1.8 kg (refer to SNCU)', 'Keep the baby warm skin-to-skin and refer to the SNCU.',
    [[{ num: '@KG', gte: 0.4, lt: 1.8 }], [{ num: '@KG_NEAR', gte: 0.4, lt: 1.8 }], [{ num: '@GRAMS', gte: 400, lt: 1800 }]]),

  // Serious reaction after vaccination (before the general rules)
  rule('VAX-REACTION', 'ESC-5.6', 'Convulsions, breathing difficulty or swelling of the face, the child becoming limp or unresponsive, or persistent screaming after a vaccine', 'Refer immediately and report to the ANM at once (IMM-3.2).',
    [['@VACCINE', '@AFTER_VAX', '@FITS|@BREATH|@FACE_SWELL|@LETHARGIC|@UNCON|@SCREAM'], ['@VACCINE', '@AFTER_VAX', 'chehra|chehre|muh|munh|face|hoth|honth|hont|lips|aankh|aankhen|gala|throat', '@SWELL']]),

  // Pregnancy and labour (ESC-2)
  rule('PREG-BLEED', 'ESC-2.1', 'Any bleeding from the vagina during pregnancy, or excessive bleeding during delivery', 'Refer immediately to the FRU / Chandrapuri District Hospital.', [['@PREG', '@BLEED']]),
  rule('PREG-FITS', 'ESC-2.2', 'Convulsions (fits / jhatke) or loss of consciousness in a pregnant woman (possible eclampsia)', 'Refer immediately; nothing by mouth.', [['@PREG', '@FITS|@UNCON']], '@PAST'),
  rule('PREG-BP', 'ESC-2.3', 'BP 140/90 or more in a pregnant woman', 'Refer immediately.', [['@PREG', { num: 'bp_sys', gte: 140, lte: 300 }], ['@PREG', { num: 'bp_dia', gte: 90, lte: 200 }]], '@PREG_NOT|jaanna tha|janna tha|bas jaanna|abhi koi nahi'),
  rule('PREG-PREECLAMPSIA', 'ESC-2.3', 'Severe headache, blurring of vision, or swelling of the face and hands / swelling all over the body (signs of pre-eclampsia)', 'Refer immediately.',
    [['@PREG', '@VISION'], ['@PREG', '@FACE_SWELL'], ['@PREG', 'tez sir dard|bahut sir dard|bahut tez sir dard|severe headache|sir phat*|sar phat*|bahut zyada sir dard']]),
  rule('PREG-SWELLING', 'ESC-2.3', 'Swelling of the face and hands / swelling all over the body in pregnancy (sign of pre-eclampsia)', 'Refer immediately.',
    [['@PREG', 'chehra|chehre|muh|munh|face|haath|hath|haathon|anguthi|ungli*|sharir|badan|body|saara|sara|aankh', '@SWELL']], '@ONLY_FEET'),
  rule('PREG-HEADACHE', 'ESC-2.3', 'Severe headache in pregnancy (sign of pre-eclampsia)', 'Refer immediately.', [['@PREG', '@HEADACHE']], '@HEADACHE_MILD|@NO_HEADACHE|@INFO_Q'),
  rule('PREG-FEVER-HIGH', 'ESC-2.4', 'High fever during pregnancy: temperature more than 38 °C (100.4 °F)', 'Refer immediately.', [['@PREG', '@HIGH_TEMP']]),
  rule('PREG-FEVER', 'ESC-2.4', 'Fever during pregnancy (if not sure it is high, treat as high: ESC-1.2)', 'Refer immediately.', [['@PREG', '@FEVER']], ['@FEVER_MILD', '@INFO_Q', { num: '@TEMP_F', gte: 95, lte: 100.4 }, { num: '@TEMP_C', gte: 35, lte: 38 }]),
  rule('PREG-ANAEMIA', 'ESC-2.5', 'Severe pallor with or without breathlessness; fast or difficult breathing, or breathlessness at rest', 'Refer immediately.',
    [['@PREG', '@PALLOR_SEVERE|@PALM_PALLOR']]),
  rule('PREG-BREATH', 'ESC-2.5', 'Fast or difficult breathing, or breathlessness at rest, in pregnancy', 'Refer immediately.', [['@PREG', '@BREATH']],
    '@NO_BREATH'),
  rule('HB-BELOW-7', 'ESC-2.5', 'Hb below 7 g/dL (severe anaemia)', 'Refer immediately.', [[{ num: '@HB', gte: 2, lt: 7 }], ['khoon|hb|hemoglobin|haemoglobin|jaanch|test|खून|hgb', { num: '@HB_UNIT', gte: 2, lt: 7 }]]),
  rule('PREG-ABDO-VOMIT', 'ESC-2.6', 'Continuous severe abdominal pain, or excessive vomiting (unable to take anything by mouth)', 'Refer immediately.',
    [['@PREG', '@ABDO_SEVERE'], ['@PREG', '@BELLY', '@PAIN', '@SEVERE'], ['@PREG', '@VOMIT_EXCESS|@VOMIT_ALL']]),
  rule('PREG-ABDO-PAIN', 'ESC-2.6', 'Abdominal pain in pregnancy (continuous or severe)', 'Refer immediately.', [['@PREG', '@ABDO_ANY'], ['@PREG', '@BELLY', '@PAIN']], '@ABDO_MILD|@INFO_Q'),
  rule('PREG-WATER-LABOUR', 'ESC-2.8', 'Water bag burst / leaking fluid, labour pain more than 12 hours, malpresentation, twins in labour, placenta not delivered within 30 minutes, or foul-smelling discharge', 'Refer immediately to the FRU.',
    [['@WATERBAG'], ['@LABOUR', { num: '@HOURS', gt: 12 }], ['@MALPRES'], ['@TWINS', '@LABOUR'], ['@PLACENTA', '@NOT_OUT'], ['@LABOUR|@PREG|dard chal*|dard ho raha', '@STUCK_LABOUR'], ['dard|kala|pain|दर्द', 'dai|pehla bachcha|delivery|bachcha', { num: '@HOURS', gt: 12 }]]),
  rule('PREG-LEAK', 'ESC-2.8', 'Leaking watery fluid (water bag burst) without labour pains, or before 37 weeks', 'Refer immediately to the FRU.',
    [['@PREG', '@WATER_LEAK'], ['@PREG', 'paani|fluid|liquid|पानी', 'nikal*|leak*|beh*|reh reh|tapak*|gir raha|aa raha|jaa raha|ja raha|geeli|geela|bheeg*']], 'safed paani|safed pani|white discharge|safed discharge'),
  rule('FOUL-DISCHARGE', 'ESC-2.8', 'Foul-smelling discharge from the vagina', 'Refer immediately.', [['@FOUL', '@DISCHARGE']], '@NO_FOUL'),

  // Mother after delivery (ESC-3)
  rule('POST-BLEED-HEAVY', 'ESC-3.1', 'Heavy bleeding: a pad is soaked in less than 5 minutes, or more than 5 pads are changed in a day', 'Refer immediately.',
    [['@POST', '@BLEED_HEAVY'], ['@POST', '@BLOOD_WORD', 'ruk hi nahi|ruk nahi|band nahi|bhig*|bheeg*|khub|chadar'], [{ num: '@PAD_MIN', lte: 5, gte: 0 }, 'pad|pads|kapda|kapde|cloth|bhar ja*|bheeg*|geela|soak*|पैड|कपड़ा|भीग*'], [{ num: '@PAD_COUNT', gt: 5, lte: 60 }]]),
  rule('POST-BLEED', 'ESC-3.1', 'Bleeding after delivery (if not sure it is heavy, treat as heavy: ESC-1.2)', 'Refer immediately.', [['@POST', '@BLEED'], ['@POST', '@BLOOD_WORD', 'ruk hi nahi|ruk nahi|band nahi|bhig*|bheeg*|bahut|khub|zyada|tar ho']], '@BLEED_MILD|@MILD_LOCHIA|@INFO_Q'),
  rule('POST-FEVER-HIGH', 'ESC-3.2', 'High fever within one month of delivery (temperature more than 38 °C), or foul-smelling discharge with fever', 'Refer immediately.',
    [['@POST', '@HIGH_TEMP']], undefined, ['ESC-2.4']),
  rule('POST-FOUL', 'ESC-3.2', 'Foul-smelling discharge after delivery (with or without fever)', 'Refer immediately.', [['@POST', '@FOUL']], '@NO_FOUL'),
  rule('POST-FEVER', 'ESC-3.2', 'Fever within one month of delivery (if not sure it is high, treat as high: ESC-1.2)', 'Refer immediately.', [['@POST', '@FEVER']], '@FEVER_MILD|@INFO_Q', ['ESC-2.4']),
  rule('POST-FITS-MIND', 'ESC-3.3', 'Fits, speaking or behaving abnormally, loss of consciousness, or severe headache with blurring of vision after delivery', 'Refer immediately.',
    [['@POST', '@FITS|@UNCON|@CONFUSED|@ABNORMAL_POST'], ['@POST', '@HEADACHE', '@VISION'], ['@POST', 'tez sir dard|bahut sir dard|severe headache|sir phat*']]),
  rule('POST-BREATH-PALLOR-PAIN', 'ESC-3.4', 'After delivery: fast or difficult breathing, breathlessness at rest, severe pallor, or continuous severe abdominal pain', 'Refer immediately.',
    [['@POST', '@BREATH|@PALLOR_SEVERE|@PALM_PALLOR|@ABDO_SEVERE'], ['@POST', '@BELLY', '@PAIN', '@SEVERE'], ['maa ki|maa ka|maa ko|maa bahut|mother|jachcha', '@PALM_PALLOR|@PALLOR_SEVERE|@PALM_WORD']]),

  // Heart attack before diabetes: chest pain in a diabetic is cited as ESC-6.1 first
  rule('HEART-ATTACK', 'ESC-6.1', 'Pain, pressure or tightness in the centre of the chest (heart attack sign)', 'Call 108 and refer immediately to the CHC/hospital; do not wait to see whether the pain passes.', [['@CHEST_OLD'], ['@SEENA_PART', '@CHEST_FEEL'], ['@DM', 'pasina|paseena|sweat*', '@BREATH|ji machla*|nausea|ghabrahat']], 'seena theek|seene me dard nahi|chest theek|seena normal|@AWARENESS'),
  rule('HEART-ATTACK-CHHATI', 'ESC-6.1', 'Pain, pressure or tightness in the centre of the chest (heart attack sign)', 'Call 108 and refer immediately to the CHC/hospital.', [['@CHHATI'], ['@CHHATI_PART', '@CHEST_FEEL'], ['@CHHATI_PART|@SEENA_PART', 'jabde|jabda|jaw|gardan tak|baaye haath|baayen haath|haath tak|kandhe tak|peeth tak']], '@BREAST'),
  // Diabetes (before the general unconscious rule)
  rule('DM-HYPO', 'ESC-6.3', 'Low blood sugar (below 70 mg/dl): sweating, tremors, confusion, fast heartbeat, dizziness or blurred vision; unconscious, having fits, or not improving after sugar', 'If awake and able to swallow give sugar, misri or a toffee at once, then the Medical Officer the same day; if unconscious, fitting or not improving, call 108.',
    [['@DM', '@UNCON|@FITS'], [{ num: '@SUGAR_LOW', gte: 10, lt: 70 }], [{ num: '@MGDL', gte: 10, lt: 70 }]]),
  rule('DM-HYPO-SIGNS', 'ESC-6.3', 'Diabetes patient with sweating, tremors, confusion, fast heartbeat, dizziness or blurred vision: may have low sugar (below 70 mg/dl)', 'If awake and able to swallow give sugar, misri or a toffee at once, then the Medical Officer the same day; if unconscious or not improving, call 108.',
    [['@DM', '@HYPO_SIGNS']], '@NO_HYPO|@INFO_Q|@AWARENESS'),
  rule('DM-VERY-HIGH', 'ESC-1.4', 'Diabetes patient whose glucometer shows a very high reading or "HI" with vomiting, drowsiness or confusion', 'Call 108 and refer immediately.',
    [['@DM', '@SUGAR_HI', '@HI_SYMPT']]),

  // Child 2 months to 5 years (ESC-5)
  rule('INDRAWING', 'ESC-5.2', 'Chest indrawing (the lower chest goes in when breathing in)', 'Refer immediately (newborn: SNCU).',
    [['@CHILD|@NEWBORN', 'saans*|breath*', 'andar dhans*|andar ghus*|dhanst*|andar jaat*|gaddha']], 'nahi dhans*|nahi ghus*|pasli nahi chal*|andar nahi', ['ESC-4.2']),
  rule('CHILD-DIARRHOEA', 'ESC-5.3', 'Severe dehydration (two of: lethargic/unconscious, sunken eyes, not able to drink, skin pinch goes back very slowly), blood in the stools, diarrhoea for 14 days or more, or diarrhoea with severe malnutrition', 'Refer immediately (with severe malnutrition: NRC).',
    [['@SUNKEN', '@PINCH'], ['@DIARR', '@SUNKEN|@PINCH', '@LETHARGIC|@UNCON|@FEED|theek se nahi pee*|kam pee*'], ['@STOOL_BLOOD'], ['@DIARR', { num: '@DAYS_SINCE', gte: 14 }], ['@DIARR', { num: '@WEEKS_SINCE', gte: 2 }], ['@DIARR', '@LONG_TIME'], ['@DIARR', '@SAM']]),
  rule('STOOL-BLOOD', 'ESC-5.3', 'Blood in the stools', 'Refer immediately.', [['@STOOL_WORD', '@BLOOD_WORD']], '@NO_BLOOD'),
  rule('CHILD-FEVER', 'ESC-5.4', 'Fever with any general danger sign or a stiff neck, or fever every day for more than 7 days', 'Refer immediately.',
    [['@FEVER', '@STIFFNECK'], ['@FEVER', '@NECK', '@NECK_STIFF'], ['@FEVER', '@LETHARGIC|@UNCON|@FITS|@FEED|@VOMIT_ALL'], ['@FEVER', { num: '@DAYS_SINCE', gt: 7 }], ['@FEVER', { num: '@WEEKS_SINCE', gte: 2 }], ['@FEVER', '@OVER_WEEK']]),
  rule('CHILD-SAM', 'ESC-5.5', 'Oedema of both feet, or SAM (MUAC below 11.5 cm) with a complication; infant under 6 months visibly wasted, with oedema or too weak to suckle', 'Refer immediately to the NRC.',
    [['@CHILD', '@BOTH_FEET', '@SWELL'], ['@CHILD', 'pitting oedema|pitting edema|bilateral oedema|bilateral edema|bilateral pitting'], ['@SAM', '@SAM_COMPL'], ['@SAM', 'nahi khaya|khaya nahi|khaya hi nahi|nahi kha*|kha nahi*|appetite test fail*|fail ho*|muh fer*|mana kar*|nahi khata|nahi khati'], ['@SAM', '@PALM_WORD', '@PALE_WORD'],
      [{ num: '@AGE_MONTHS', lt: 6 }, 'bahut patla|bahut patli|dubla|dubli|wasted|sukha|sookha|haddi dikh*|haddiyan dikh*|haddiyaan dikh*|pasliyan dikh*|budhe jaisa|budha chehra|sujan|suj*|swell*|phool*|oedema|taakat nahi']], '@PREG'),
  rule('CHILD-UNCON', 'ESC-5.1', 'Lethargic or unconscious', 'Refer immediately to the nearest hospital.', [['@CHILD', '@LETHARGIC|@UNCON']]),
  rule('CHILD-DRINK', 'ESC-5.1', 'Not able to drink or breastfeed', 'Refer immediately to the nearest hospital.', [['@FEED']]),
  rule('CHILD-VOMIT-ALL', 'ESC-5.1', 'Vomits everything', 'Refer immediately to the nearest hospital.',
    [['@VOMIT_ALL'], ['jo bhi|jo kuch|kuch bhi|sab kuch|sabkuch|har cheez|har chiz|jo dete|jo khilao|jo pilao|jitna bhi', '@VOMIT_WORD']]),
  rule('CHILD-FITS', 'ESC-5.1', 'Convulsions (fits) now or during this illness', 'Refer immediately; nothing by mouth during fits.', [['@CHILD', '@FITS']], '@TRAINING'),
  rule('CHILD-BREATH', 'ESC-5.2', 'Cough or difficult breathing with fast breathing (50 per minute or more at 2–12 months; 40 per minute or more at 12 months–5 years), chest indrawing, or stridor', 'Refer immediately.',
    [['@CHILD', '@BREATH'], ['@CHILD', 'saans|breath*', 'awaaz|awaz|aawaz|sound|seeti|kharkhar*|ghar ghar'], ['@CHILD', 'pasli*|chhati|seena', 'andar ghus*|andar dhans*|andar jaat*|andar ja raha|gaddha'],
      [{ num: '@AGE_MONTHS', gte: 2, lt: 12 }, { num: '@BR_TIMES', gte: 50, lte: 150 }], [{ num: '@AGE_MONTHS', gte: 2, lt: 12 }, { num: '@BR_PERMIN', gte: 50, lte: 150 }],
      [{ num: '@AGE_YEARS', gte: 1, lte: 5 }, { num: '@BR_TIMES', gte: 40, lte: 150 }], [{ num: '@AGE_YEARS', gte: 1, lte: 5 }, { num: '@BR_PERMIN', gte: 40, lte: 150 }],
      ['dedh saal|dhai saal|sava saal', { num: '@BR_AFTER', gte: 40, lte: 150 }],
      [{ num: '@AGE_MONTHS', gte: 2, lt: 12 }, { num: '@BR_AFTER', gte: 50, lte: 150 }], [{ num: '@AGE_MONTHS', gte: 2, lt: 12 }, { num: '@BR_RATE', gte: 50, lte: 150 }],
      [{ num: '@AGE_MONTHS', gte: 12, lte: 60 }, { num: '@BR_AFTER', gte: 40, lte: 150 }], [{ num: '@AGE_MONTHS', gte: 12, lte: 60 }, { num: '@BR_RATE', gte: 40, lte: 150 }],
      [{ num: '@AGE_YEARS', gte: 1, lte: 5 }, { num: '@BR_AFTER', gte: 40, lte: 150 }], [{ num: '@AGE_YEARS', gte: 1, lte: 5 }, { num: '@BR_RATE', gte: 40, lte: 150 }]]),
  rule('CHILD-PALLOR', 'ESC-5.7', 'Severe palmar pallor (palms very pale/white): possible severe anaemia', 'Refer immediately.', [['@PALM_PALLOR'], ['@PALM_WORD', '@PALE_WORD'], ['@CHILD', '@PALLOR_SEVERE']], '@NO_PALE'),

  // Adults with hypertension or diabetes (ESC-6)
  rule('STROKE', 'ESC-6.2', 'Sudden weakness, paralysis or numbness of the face, arm or leg on one side, loss of speech or difficulty speaking, sudden loss of vision, sudden dizziness or sudden severe headache (BE FAST)', 'Call 108 and refer immediately.', [['@STROKE'], ['@FACE_WORD', '@CROOKED'], ['@ONE_SIDE', '@LIMB_FAIL'], ['@SPEECH'], ['@SUDDEN', '@SUDDEN_SIGN']], '@INFO|saal pehle|pichhle saal|pichle saal|mahine pehle lakwa|purana lakwa'),
  rule('BP-180-110', 'ESC-6.4', 'BP 180/110 or more (systolic 180 or more, or diastolic 110 or more)', 'Refer to the Medical Officer the same day; with headache, chest pain, breathlessness, confusion or one-sided weakness call 108.',
    [[{ num: 'bp_sys', gte: 180, lte: 300 }], [{ num: 'bp_dia', gte: 110, lte: 200 }]]),

  // Other life-threatening emergencies (ESC-1.4) — last, so specific rules are cited first
  rule('EMERGENCY', 'ESC-1.4', 'Life-threatening emergency: snakebite, poisoning, severe burns, serious injury, drowning, suicide talk, or a person unconscious, very drowsy or confused', 'Call 108 and refer immediately.',
    [['@BLEED_HEAVY'], ['@INJURY', '@BLEED|@UNCON|@CONFUSED|theek se baat nahi|baat nahi kar*|bol nahi pa*'], ['@UNCON'], ['@CONFUSED'], ['@VERY_DROWSY']], '@TRAINING|@AWARENESS'),
  rule('EMERG-FITS', 'ESC-1.4', 'Convulsions (fits)', 'Call 108 and refer immediately; nothing by mouth.', [['@FITS']], '@TRAINING|@AWARENESS|@PAST'),
  rule('EMERG-BREATH', 'ESC-1.4', 'Fast or difficult breathing, or breathlessness at rest', 'Call 108 and refer immediately.', [['@BREATH']], '@TRAINING|@NO_BREATH|@AWARENESS'),
  rule('EMERGENCY-RATE', 'ESC-1.4', 'Breathing 60 per minute or more', 'Call 108 and refer immediately.', [ [{ num: '@BR_AFTER', gte: 60, lte: 150 }], [{ num: '@BR_RATE', gte: 60, lte: 150 }]]),
  rule('SNAKEBITE', 'ESC-1.4', 'Snakebite', 'Call 108 and refer immediately; keep the person still.', [['@SNAKE', '@BITE'], ['do daant jaise nishan|daant jaise nishan|daant ke nishan|kuch kaat gaya']], '@NOT_BITTEN|@PREVENTION|@AWARENESS|kya nahi karna|kya karna chahiye'),
];

// Additional spoken variants from ESC review. Keep existing conditions and ordering.
V.PREG.push('expecting mother|expecting mom|expectant mum|గర్భిణి*|garbhini');
V.POST.push('delivery ke dus din|delivery ke das din|delivery yesterday|delivered last week|delivery day|new mother|ప్రసవం తర్వాత|delivery ayyi');
V.NEWBORN.push('neonate|day one baby|నవజాత శిశువు|కొత్తగా పుట్టిన బిడ్డ|పది రోజుల బిడ్డ',
  {num:R`\b(\d+) (?:days?|din) (?:baby|infant)\b`,lte:28}, {num:R`\b(\d+) weeks? (?:baby|infant)\b`,lte:4});
V.CHILD.push('పిల్లాడి*|పాపకి|babu|papa', {num:R`\b(\d+) months?\b`,lte:60});
const extend = (id, ...conditions) => rules.find(r => r.id === id).when.push(...conditions);
extend('EMERG-SPECIFIC', ['jaan le leg*|paamu karichindi|paamu kaatu|పాము కాటు'], ['meter hi|glucometer hi','ultis|vomiting']);
extend('PREG-BLEED', ['delivery me|during delivery','bahut khoon|heavy bleeding'], ['@PREG','vaginal blood|రక్తం పోయింది|రక్తస్రావం అవుతోంది']);
extend('PREG-FITS', ['@PREG','passed out']);
extend('PREG-PREECLAMPSIA',['@PREG','choopu masaka*|చూపు మసక*']);
extend('PREG-ANAEMIA',['@PREG','extremely pale']);
extend('PREG-FOETAL',['kicks half|కదలికలు తగ్గాయి|కదలికలు లేవు']);
extend('PREG-LEAK',['@PREG','neellu poyayi|నీళ్ళు పోయాయి']);
extend('PREG-WATER-LABOUR',['placenta still inside|placenta retained',{num:R`\b(\d+) min(?:ute)?s?\b`,gte:30}]);
extend('FOUL-DISCHARGE',['vaginal discharge','smells rotten|rotten smell']);
extend('POST-BLEED-HEAVY',['@POST','pad drenched|pad soaked',{num:R`\b(\d+) min(?:ute)?s?\b`,lt:5}],
  ['@POST','ప్యాడ్ నిండింది','ఒక నిమిషంలో|రెండు నిమిషాల్లో|మూడు నిమిషాల్లో|నాలుగు నిమిషాల్లో']);
extend('POST-FITS-MIND',['@POST','speaking nonsense|talking nonsense']);
extend('POST-BREATH-PALLOR-PAIN',['@POST','extremely pale|continuous severe tummy pain|nonstop severe tummy pain']);
extend('NB-FEED',[NB,'cannot latch|cannot suck|doodh aadha|పాలు తాగడం మానేసింది|పాలు తాగడం లేదు']);
extend('NB-CRY',[NB,'rone ki awaaz|cry','bahut kamzor|weak']);
extend('NB-LIMP',[NB,'all floppy|limbs floppy']);
extend('NB-FITS',[NB,'had a fit']);
extend('NB-BREATH',[NB,'pasli andar khinch*'],[NB,{num:R`\b(\d+) (?:breaths|saarlu swaasa)`,gte:60}]);
extend('NB-FEVER',[NB,'feels hot|hot to touch']);
extend('NB-COLD',[NB,'ఒళ్ళు చల్లగా|చల్లగా ఉంది']);
extend('NB-NAVEL',[NB,'navel red|red navel|బొడ్డు నుంచి చీము']);
extend('NB-SKIN',[NB,{num:R`\b(\d+) pus bumps`,gte:10}]);
extend('NB-JAUNDICE',['day one baby|first day|day 1','jaundiced|jaundice'],['jaundice|jaundiced',{num:R`\b(\d+) days? (?:infant|baby)`,gt:14,lte:42}]);
extend('NB-ABDOMEN',[NB,'belly distended|distended belly']);
extend('NB-STOOL',[NB,'potty me lahu|మలంలో రక్తం']);
extend('STOOL-BLOOD',['మలంలో రక్తం|potty me lahu']);
extend('CHILD-VOMIT-ALL',['@CHILD','throws up every sip|antha vaanti']);
extend('CHILD-UNCON',['@CHILD','barely wakes']);
extend('CHILD-FITS',['@CHILD','daura kal|had a fit']);
extend('CHILD-BREATH',['@CHILD','ribs pulling in|ribs drawing in'],['@CHILD','harsh sound','breathing in','calm'],
  [{num:R`\b(\d+) months?\b`,gte:2,lt:12},{num:R`\brr\s*(\d+)`,gte:50}]);
extend('CHILD-DIARRHOEA',['@CHILD','loose motions|diarrhoea','eyes sunk','skin takes',{num:R`skin takes (\d+) sec`,gt:2}],
  ['@CHILD','loose potty|loose stools|diarrhoea',{num:R`\b(\d+) weeks?`,gte:2}]);
extend('CHILD-FEVER',['@CHILD','daily fever|fever daily',{num:R`\b(\d+) days`,gt:7}],
  ['@CHILD','రోజూ జ్వరం','ఎనిమిది రోజులుగా|తొమ్మిది రోజులుగా|పది రోజులుగా']);
// Explicit infant age can also match the pregnancy-month regex. Keep this trigger independent.
rules.push(rule('INFANT-WASTING', 'ESC-5.5', 'Infant under 6 months visibly wasted', 'Refer immediately.',
  [[{num:R`\b(\d+) months? (?:baby|infant)`,lt:6},'visibly wasted']]));
extend('CHILD-SAM',['@CHILD','rendu kaallu paadalu vaachayi|rendu paadalu vaachayi'],
  ['@CHILD',{num:R`muac\s*(\d+(?:\.\d+)?)\s*cm`,lt:11.5},'failed appetite test']);
extend('VAX-REACTION',['tika|vaccine|vaccination','face swollen|screaming nonstop|oopiri teesukovadam kashtam']);
extend('HEART-ATTACK',['ఛాతీ మధ్యలో నొప్పి|ఛాతీ నొప్పి']);
extend('STROKE',['suddenly|ekdum se','lost sight|off balance|terrible headache'],['అకస్మాత్తుగా','మాట రావడం లేదు']);
extend('DM-HYPO',['diabetic|diabetes',{num:R`sugar\s*(\d+)`,lt:70},'still shaky|no improvement']);

// Common Roman Hindi spellings and age expressions (ESC-1.4 through ESC-5.6).
V.PREG.push('maa banne wali|garbhwati');
V.POST.push('bachcha kal raat hua|bachcha hue|delivery ke dasve din');
V.NEWBORN.push('naye janme|naya janma|1 mahina baby|janam ke 3 din');
extend('EMERG-SPECIFIC',['keede ki dawa|keede maar dawa','pi gaya|pee gaya|pi li|pee li'],
  ['buri tarah kuchal*|jaga nahi paa*|jaga nahi pa rahe']);
extend('POST-BREATH-PALLOR-PAIN',['@POST','saans bahut tez|saans bahut tej']);
extend('PREG-SWELLING',['@PREG','muh|chehra','haath','phool*|sooj*']);
extend('PREG-ANAEMIA',['@PREG','hatheli|aankh','ekdam safed|ekdum safed']);
extend('PREG-WATER-LABOUR',['delivery ke waqt|labour me','pehle','paon dikh*|pair dikh*|haath dikh*']);
extend('NB-CRY',[NB,'rone ki awaz|rone ki awaaz','kamzor']);
extend('NB-ABDOMEN',[NB,'baar baar ulti|bar bar ulti']);
extend('NB-SKIN',[NB,'bada phoda|bada foda']);
extend('NB-JAUNDICE',['peeliya|pilia|jaundice',{num:R`janam (?:ko|ke) (\d+) ghante`,lt:24}],
  [NB,'pilia|peeliya',{num:R`\b(\d+) din ho gay`,gt:14}]);
extend('VAX-REACTION',['tika|teeka|vaccine','chehra sooj*|chehra suj*']);
extend('CHILD-BREATH',['khansi|khans*','pasli chal*'],
  ['ek saal|do saal|teen saal|chaar saal|paanch saal',{num:R`saans (?:gini |ginne par )?(\d+)`,gte:40}]);
extend('STOOL-BLOOD',['khuni dast|khooni dast']);
extend('CHILD-DIARRHOEA',['dast|diarrhoea','aankhen dhasi|aankhen dhansi','chamdi|skin',{num:R`(\d+) sec`,gt:2}]);
extend('INFANT-WASTING',[{num:R`\b(\d+) mahine (?:ki|ka|ke) (?:bachhi|bachchi|bachcha|bachche)`,lt:6},'haddi haddi|haddi dikh*']);

V.PREG.push('mahine ka pet|garbh me');
V.NEWBORN.push('ek mahine ke bachche|ek mahine ki bachchi',
  {num:R`\b(\d+) din (?:ke|ka|ki) (?:bacchi|bachchi|bachcha|baccha)\b`,lte:28});
extend('EMERG-SPECIFIC',['jaan lene ki baat|jaan dene ki baat']);
extend('PREG-HEADACHE',['@PREG','sir bahut zor se dukh*|sar bahut zor se dukh*']);
extend('PREG-LEAK',['@PREG','paani chhoot*|paani chhut*','dard nahi|bina dard']);
extend('PREG-WATER-LABOUR',['prasav ka dard|prasav peeda',{num:'@HOURS',gt:12}]);
extend('NB-CRY',[NB,'rone ki aawaz','kamzor']);
extend('NB-ABDOMEN',[NB,'pet bahut phool*|pet bahut ful*']);
extend('CHILD-DRINK',['@CHILD','paani tak nahi pee*|paani bhi nahi pee*']);
extend('CHILD-BREATH',['cough|khansi',{num:'@AGE_MONTHS',gte:12,lte:60},
  {num:R`minute me (\d+) saans`,gte:40}]);
extend('VAX-REACTION',['teeka|tika|vaccination','muh suj*|muh sooj*']);
extend('STROKE',['ekdum se|achanak','dikhna band|dikhai dena band']);

// Additional common descriptions of the ESC signs. Preserve original rule order.
V.PREG.push('mahine ka garbh|saatve mahine|satve mahine|garbh hai');
V.NEWBORN.push('mahine bhar ka baby|mahine bhar ka bachcha|mahine bhar ki bachchi');
extend('PREG-BLEED', ['@PREG','blood spot*|blood stain*|khoon ka daag']);
extend('PREG-FITS', ['@PREG','hosh chala*|hosh kho*|hosh nahi']);
extend('POST-BREATH-PALLOR-PAIN', ['@POST','pet|abdomen','bina ruke|lagatar|continuous','zor ka dard|bahut dard|severe pain']);
extend('NB-JAUNDICE', ['peeli|peela|pilia|jaundice',{num:R`(?:paida|janam|birth)(?: hue| hua| hui| ko| se)?\s+(\d+) (?:ghante|hours?)`,lt:24}]);
extend('CHILD-DIARRHOEA', ['dast|diarrhoea','aankh dhansi|aankh dhasi|eyes sunken','chamdi|skin',{num:R`(\d+) sec`,gt:2}]);
extend('CHILD-BREATH', ['khansi|cough',{num:R`\b(\d+) (?:mahine|months?)\b`,gte:2,lt:12},
  {num:R`\b(\d+) (?:saans|breaths) (?:per minute|ek minute|minute me)`,gte:50}],
  ['khansi|cough','chup baitha|shaant|shant|calm','saans andar|breathing in','karkash awaaz|karkash awaz|harsh sound']);
extend('HEART-ATTACK', ['chest centre|chest center|chhati ke beech|seene ke beech','bojh|kasav|kasaav|dabav|pressure|tightness']);
extend('STROKE', ['@SUDDEN','baya haath|daya haath|baaya haath|daaya haath','uth nahi*|nahi uth*']);
extend('EMERG-SPECIFIC', ['jaan de deg*|jaan de dung*|jaan le lung*']);

// English age expressions and alternate descriptions, grouped by the same ESC leaves.
V.NEWBORN.push('one month baby|month old baby|born yesterday|mahine bhar ka|one month old infant',
  {num:R`\bday (\d+) (?:baby|infant|newborn)`,lte:28},
  {num:R`\b(\d+) days? old (?:baby|infant)`,lte:28});
V.CHILD.push('toddler|month old|one year old|two year old|three year old|four year old|five year old|age two|age three|age four');
extend('EMERG-SPECIFIC', ['spray wali dawa|spray ki dawa|insecticide|pesticide','pee li|pi li|pi gaya|swallowed|drank'],
  ['@SUDDEN|achanak','pehchan nahi pa*|pehchaan nahi pa*|cannot recognise*']);
extend('PREG-BLEED',['@PREG|pregnancy test positive','blood','underwear|panty|vaginal|kapde']);
extend('PREG-FITS',['@PREG','fainted|fainting|lost consciousness']);
extend('PREG-ABDO-VOMIT',['@PREG','ulti|vomiting','paani nahi ruk*|cannot keep water down']);
extend('PREG-WATER-LABOUR',['labour pain|labor pain|prasav ka dard',{num:'@HOURS',gt:12}],
  ['delivery me|delivery ke waqt|labour me','pehle','pair dikh*|paon dikh*|haath dikh*']);
extend('POST-BLEED-HEAVY',['mother|@POST','bleeding','today|one day|per day',{num:R`\b(\d+) pads?\b`,gt:5}]);
extend('POST-FITS-MIND',['@POST|mother','splitting headache|severe headache','blurry vision|blurred vision']);
extend('NB-FEED',[NB,'can t suck|cannot suck|unable to suck|won t feed']);
extend('NB-LIMP',[NB,'floppy|limp','limbs|arms and legs']);
extend('NB-FEED', ['paapa|papa|babu|baby|@NEWBORN','paalu taagatledu|paalu tagatledu|paalu taagadam ledu']);
extend('CHILD-BREATH', ['@CHILD','gasping for breath|gasping for air']);
extend('NB-BREATH',['infant|baby|newborn','lips','tongue','blue']);
extend('NB-JAUNDICE',['baby|infant|newborn','yellow|jaundice',{num:R`\b(\d+) hours? old`,lt:24}],
  ['peeliya|pilia|jaundice',{num:R`\b(\d+) din ho gay`,gt:14,lte:60}]);
extend('NB-ABDOMEN',[NB,'tummy|abdomen|belly','swollen|distended']);
extend('CHILD-VOMIT-ALL',['@CHILD','throws up every*|vomits every*','feed|water|sip|meal']);
extend('CHILD-BREATH',['cough*|khansi',{num:R`\b(?:aged?|age of) (\d+)`,gte:1,lte:5},{num:R`\bbreathing (\d+) per min`,gte:40}],
  ['@CHILD','calm','harsh noise|harsh sound','breathing in']);
extend('STOOL-BLOOD',['bloody loose stools|bloody stool*|bloody diarr*']);
extend('CHILD-DIARRHOEA',['@CHILD','severely malnourished|severe malnutrition','diarrhoea|diarrhea|dast']);
extend('CHILD-FEVER',['@CHILD','fever each day|fever every day',{num:R`\b(\d+) days`,gt:7}]);
extend('VAX-REACTION',['after injection|after vaccine|after vaccination','struggling to breathe|difficulty breathing']);
extend('STROKE',['@SUDDEN|suddenly','cannot get words out|can t speak|unable to speak']);

// ESC-3: ordinal days after delivery, including the final covered day.
V.POST.push({num:R`(?:delivery|prasav|डिलीवरी|प्रसव)\s+(?:ka|ke|का|के)\s+(\d{1,2})\s*(?:va|ve|wa|we|th|st|nd|rd|वां|वें|वाँ)\s*(?:din|day|दिन)`,gte:1,lte:42});
V.BREATH = [V.BREATH, 'saans lene me dikkat|saans lene me takleef'];

// ESC-2.3. Ordinal pregnancy months and local expressions used in field notes.
for (const key of ['PREG_WORDS','HEADACHE','FACE_SWELL']) V[key] = [V[key]];
for (const ordinal of ['पहला','दूसरा','तीसरा','चौथा','पाँचवा','पांचवा','छठा','सातवा','आठवा','नौवा','नवां','दसवा']) {
  for (const suffix of ['', 'ं', 'ँ']) V.PREG_WORDS.push(ordinal + suffix + ' महीना');
}
V.PREG_WORDS.push('सातवें महीने में','आठवें महीने में','नौवें महीने में','गर्भ से','प्रेगनेंसी','गर्भिणी','గర్భిణి');
V.HEADACHE.push('सिर मे दर्द','सिर मे तेज दर्द','सिर में बहुत तेज दर्द','सिर मे बहुत तेज दर्द',
  'सिर बहुत दुख रहा','सर में तेज दर्द','तेज सिर दर्द','तेज़ सिरदर्द','తీవ్రమైన తలనొప్పి');
V.FACE_SWELL.push('चेहरे पर सूजन','चेहरे पे सूजन','मुंह पर सूजन','मुह पे सूजन','ముఖం వాపు');

// ESC-5.2. Match the age and measured breathing rate separately from
// unrelated numbers such as ward, temperature, dates and duration of cough.
const childYears = R`(?<![\d.])(\d+(?:\.\d+)?)\s*[- ]?\s*(?:years?|yrs?|saal|sal|साल|वर्ष|ఏళ్లు|ఏళ్ళ|సంవత్సరాల|ellu|ella|samvatsarala)(?![\p{L}\p{M}])`;
const childMonths = R`(?<![\d.])(\d+)\s*[- ]?\s*(?:months?|mos|mahine|महीने|माह|నెలల|nelala|nelalu)(?![\p{L}\p{M}])`;
const breaths = [
  R`(?:breath(?:s|ing)?|respiratory rate|rr|saans|सांस|साँस|swa?asa|shwa?asa|శ్వాసలు|శ్వాస)\s*(?:[=:,-]\s*)?(?:(?:rate|count|is|at|in|one|1|ek|per|minute|mein|me|nimishaniki|nimishamlo|నిమిషానికి|प्रति|मिनट|में|की|गिनती)\s+){0,5}(\d{2,3})(?![\d./])`,
  R`(?<![\d.])(\d{2,3})\s*(?:breaths?|times|बार|సార్లు|saarlu)?\s*(?:/|per|a|each|ek|प्रति)\s*(?:min(?:ute)?|मिनट)`,
  R`(?:nimishaniki|నిమిషానికి|प्रति मिनट)\s*(\d{2,3})(?!\d)`
];
for (const rate of breaths) {
  const observed = 'cough*|khansi|khaansi|खांसी|खाँसी|daggu|దగ్గు|breath*|swasa|swaasa|శ్వాస*|saans|सांस|साँस';
  extend('CHILD-BREATH',
    [observed,{num:childYears,gte:1,lte:5},{num:rate,gte:40}],
    [observed,{num:childMonths,gte:12,lte:60},{num:rate,gte:40}],
    [observed,{num:childMonths,gte:2,lt:12},{num:rate,gte:50}]);
}

// Inflected and transliterated descriptions of the existing ESC-2.1 sign.
V.PREG.push('గర్భిణీకి|గర్భవతి*|గర్భధారణ*|garbhini*|garbhavati*');
V.BLEED += '|రక్తస్రావం|రక్తస్రావము|రక్త స్రావం|raktasravam|rakthasravam|raktha sravam';

// ESC-1.4. An explicit report of absent breathing cannot be left to retrieval.
extend('EMERG-BREATH', ['not breathing|stopped breathing|no longer breathing|cannot breathe|can t breathe|breathing stopped|saans nahi le raha|saans nahi le rahi|saans ruk gayi|सांस नहीं ले रहा|सांस नहीं ले रही|साँस नहीं ले रहा|శ్వాస తీసుకోవడం లేదు|ఊపిరి తీసుకోవడం లేదు|ఊపిరి ఆడటం లేదు|శ్వాస ఆగిపోయింది']);

const files = {
  'vocab.json': JSON.stringify(V, null, 1) + '\n',
  'escalation.json': '[\n' + rules.map(r => ' ' + JSON.stringify(r)).join(',\n') + '\n]\n',
};
for (const [f, text] of Object.entries(files)) {
  if (!check) writeFileSync(`${out}/${f}`, text);
  else if (readFileSync(`${out}/${f}`, 'utf8').replace(/\r\n/g, '\n') !== text) { console.error(`rules/${f} is out of date: run npm run rules`); process.exit(1); }
}
console.log(`${Object.keys(V).length} vocab entries, ${rules.length} rules${check ? ' (up to date)' : ' written'}`);
