import test from 'node:test';
import assert from 'node:assert/strict';
import { readings } from '../core/readings.js';

test('values typed in a question are read back', () => {
  assert.deepEqual(readings('32 hafte ki hai, BP 150 by 100 aaya, sir dard hai'), ['BP 150/100', '32 weeks']);
  assert.deepEqual(readings('bachche ko 102 F bukhar, 2 mahine ka, 62 saans'), ['102 °F', '2 months', '62 breaths/min']);
  assert.deepEqual(readings('Hb 7.5 hai, 8 months pregnant'), ['8 months', 'Hb 7.5 g/dL']);
  assert.deepEqual(readings('5 din ka bachcha, 1.8 kg, temperature 35.2'), ['35.2 °C', '5 days', '1.8 kg']);
  assert.deepEqual(readings('MUAC 11.2 cm, sugar 240'), ['MUAC 11.2 cm', 'sugar 240 mg/dL']);
  assert.deepEqual(readings('३२ हफ्ते, BP १६०/११०'), ['BP 160/110', '32 weeks']);
  assert.deepEqual(readings('8 मही ने'), []);
  assert.deepEqual(readings('chautha ANC kab hota hai?'), []);
});
