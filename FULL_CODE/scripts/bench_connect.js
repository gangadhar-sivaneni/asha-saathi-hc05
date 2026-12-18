// Local stress benchmark: no cloud calls, no real alerts. All records are synthetic.
import { performance } from 'node:perf_hooks';
import { load } from './lib.js';
import { visitList } from '../core/visits.js';
import { qrMatrix } from '../app/www/connect-qr.js';
import { createOutboxDrainer } from '../app/www/connect-api.js';
const data=load(), source=data.register, date='2026-10-26';
const measure=(label,fn)=>{const start=performance.now(),value=fn();return {label,ms:+(performance.now()-start).toFixed(2),result:value};};
const rows=Array.from({length:10},(_,i)=>source.map(r=>({...r,member_id:r.member_id+'-'+i,household_id:r.household_id+'-'+i}))).flat();
const timings=[];
timings.push(measure('original register',()=>visitList(source,data.vis,date).length));
timings.push(measure('10x synthetic register',()=>visitList(rows,data.vis,date).length));
timings.push(measure('1,000 household QR encodings',()=>{for(let i=0;i<1000;i++)qrMatrix('ASHA:BENCH-'+i);return 1000;}));
let queue=Array.from({length:200},(_,i)=>({p_id:'synthetic-'+i,p_kind:i%3?'visit':'sos',savedAt:Date.now()})),sent=new Set(),active=0,peak=0;
const drain=createOutboxDrainer({get:()=>queue,send:async row=>{active++;peak=Math.max(peak,active);await Promise.resolve();if(sent.has(row.p_id))throw Error('Duplicate');sent.add(row.p_id);active--;return row.p_id;},remove:id=>queue=queue.filter(r=>r.p_id!==id),active:()=>true,online:()=>true});
const start=performance.now();
while(queue.length)await Promise.all(Array.from({length:500},()=>drain()));
timings.push({label:'200 synthetic queued requests, 500 concurrent drain triggers per batch (in-memory transport)',ms:+(performance.now()-start).toFixed(2),result:sent.size,peakConcurrentSends:peak});
console.log(JSON.stringify({date:new Date().toISOString(),sourceRows:source.length,syntheticRows:rows.length,benchmarks:timings,peakRssMb:+(process.resourceUsage().maxRSS/1024).toFixed(2),note:'Local CPU and simulated transport only; not live Supabase or Android throughput.'},null,2));
