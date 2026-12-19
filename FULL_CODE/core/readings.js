// Values a worker typed in the question (BP, temperature, weeks, age, Hb, MUAC, breathing, weight, sugar),
// shown back on the result card so the answer is read against her own numbers. Display only: never decides anything.
const DIGITS = { '०': 0, '१': 1, '२': 2, '३': 3, '४': 4, '५': 5, '६': 6, '७': 7, '८': 8, '९': 9,
  '౦': 0, '౧': 1, '౨': 2, '౩': 3, '౪': 4, '౫': 5, '౬': 6, '౭': 7, '౮': 8, '౯': 9 };
const PATTERNS = [
  ['bp', /\b(?:bp\s*[:=-]?\s*)?(\d{2,3})\s*(?:\/|by|over|par|upon)\s*(\d{2,3})\b/, m => +m[1] >= 60 && +m[1] <= 260 && +m[2] >= 30 && +m[2] < +m[1] ? `BP ${m[1]}/${m[2]}` : null],
  ['temp', /\b(\d{2,3}(?:\.\d)?)\s*(?:°|deg(?:ree)?s?)?\s*(f|c|fahrenheit|celsius)\b|(?:bukhar|bukhaar|fever|temp(?:erature)?|jwaram|jvaram)\D{0,12}(\d{2,3}(?:\.\d)?)/,
    m => { const v = +(m[1] ?? m[3]), unit = m[2] ? m[2][0].toUpperCase() : v > 45 ? 'F' : 'C';
      return (unit === 'F' && v >= 90 && v <= 110) || (unit === 'C' && v >= 32 && v <= 43) ? `${v} °${unit}` : null; }],
  ['weeks', /\b(\d{1,2})\s*(?:weeks?|wks?|hafte|hafta|haftey|saptah|vaaralu|varalu|వారాలు|हफ्ते|हफ़्ते|हफ्ता|सप्ताह)(?![a-z])/, m => +m[1] <= 45 ? `${m[1]} weeks` : null],
  ['days', /\b(\d{1,3})\s*(?:days?|din|dino|rojulu|రోజుల|రోజులు|दिन)(?![a-z])(?:\s*(?:old|ka|ki|ke|ka bachcha|baby|ki bachchi))?/, m => `${m[1]} days`],
  ['months', /\b(\d{1,2})\s*(?:months?|mahine|mahina|mahiney|mahinon|nelalu|నెలల|నెలలు|महीने|महीना)(?![a-z])/, m => +m[1] <= 60 ? `${m[1]} months` : null],
  ['hb', /\b(?:hb|haemoglobin|hemoglobin|khoon)\s*[:=-]?\s*(\d{1,2}(?:\.\d)?)\b/, m => +m[1] >= 2 && +m[1] <= 20 ? `Hb ${m[1]} g/dL` : null],
  ['muac', /\bmuac\s*[:=-]?\s*(\d{1,2}(?:\.\d)?)\s*(?:cm)?\b/, m => `MUAC ${m[1]} cm`],
  ['breaths', /\b(\d{2,3})\s*(?:breaths?|saans|swas|\/\s*min(?:ute)?|per\s*min(?:ute)?)\b/, m => `${m[1]} breaths/min`],
  ['weight', /\b(\d{1,3}(?:\.\d{1,2})?)\s*(?:kg|kilo|kilogram)s?\b/, m => `${m[1]} kg`],
  ['sugar', /\b(?:sugar|rbs|glucose)\s*[:=-]?\s*(\d{2,3})\b/, m => `sugar ${m[1]} mg/dL`],
];
export function readings(text = '') {
  const s = String(text).toLowerCase().replace(/[०-९౦-౯]/g, d => DIGITS[d]);
  const out = [];
  for (const [, re, show] of PATTERNS) { const m = re.exec(s), v = m && show(m); if (v && !out.includes(v)) out.push(v); }
  return out;
}
