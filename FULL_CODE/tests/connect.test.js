import test from 'node:test';
import assert from 'node:assert/strict';
import {connectRPC,requestParams,actionOptions,pendingLabel} from '../app/www/connect-api.js';
import {qrMatrix} from '../app/www/connect-qr.js';
const cfg={url:'https://demo.supabase.co',anonKey:'public-key'},session={uid:'u',access:'jwt'};
const id='f4824133-e7e2-4f38-a5ea-fc3c0e1156a0';
test('Connect sends only authorised RPC paths and identity token, not user ID overrides',async()=>{
  let called=0;const transport=async(url,init)=>{called++;assert.equal(url.pathname,'/rest/v1/rpc/connect_create');assert.equal(init.headers.Authorization,'Bearer jwt');assert.equal(JSON.parse(init.body).p_id,id);return Response.json(id);};
  const row=requestParams({id,village:'demo-village',kind:'sos',note:'training',lat:17.1,lon:78.2});
  assert.equal(await connectRPC(cfg,transport,session,'connect_create',row),id);
  await assert.rejects(connectRPC(cfg,transport,session,'users',{}));
  await assert.rejects(connectRPC({...cfg,url:'https://example.org'},transport,session,'connect_create',row));
  await assert.rejects(connectRPC(cfg,transport,null,'connect_create',row));assert.equal(called,1);
});
test('Connect rejects invalid location, contact and type; pending never claims delivery',()=>{
  const base={id,village:'demo',kind:'visit'};
  for(const extra of [{lat:90.1,lon:10},{lat:1},{contact:'javascript:foo'},{kind:'diagnosis'},{village:'../'}])assert.throws(()=>requestParams({...base,...extra}));
  assert.match(pendingLabel,/NOT confirmed/);
  assert.equal(requestParams(base).p_lat,null);
});
test('Connect actions require assignment and permitted transitions in presentation',()=>{
  assert.deepEqual(actionOptions({mine:true,status:'routed'}),[['cancel','Cancel request']]);
  assert.equal(actionOptions({assigned:false,status:'routed'}).length,0);
  assert.deepEqual(actionOptions({assigned:true,status:'routed'}).map(a=>a[0]),['acknowledge','forward']);
  assert.deepEqual(actionOptions({assigned:true,status:'acknowledged'}).map(a=>a[0]),['forward','arrange','close']);
  assert.equal(actionOptions({assigned:true,mine:true,status:'closed'}).length,0);
});
test('Connect errors disclose migration failure and do not confirm delivery',async()=>{
  await assert.rejects(connectRPC(cfg,async()=>new Response('',{status:404}),session,'connect_snapshot'),/migration/);
  await assert.rejects(connectRPC(cfg,async()=>new Response('',{status:403}),session,'connect_snapshot'),/No delivery confirmed/);
});
test('QR emits valid version-2 geometry, byte-mode payload and Reed-Solomon check symbols',()=>{
  const text='ASHA:M001',m=qrMatrix(text);
  assert.equal(m.length,25);assert(m.every(row=>row.length===25));
  const reserved=(x,y)=>(x<=8&&y<=8)||(x>=17&&y<=8)||(x<=8&&y>=17)||x===6||y===6||(x>=16&&x<=20&&y>=16&&y<=20);
  const bits=[];let up=true;
  for(let right=24;right>0;right-=2){if(right===6)right=5;for(let i=0;i<25;i++){const y=up?24-i:i;for(let d=0;d<2;d++){const x=right-d;if(!reserved(x,y))bits.push(Number(m[y][x]!==((x+y)%2===0)));}}up=!up;}
  assert.equal(bits.length,359);
  const read=(start,n)=>bits.slice(start,start+n).reduce((a,b)=>a*2+b,0);
  assert.equal(read(0,4),4);assert.equal(read(4,8),text.length);
  assert.equal(String.fromCharCode(...Array.from({length:text.length},(_,i)=>read(12+i*8,8))),text);
  const cw=Array.from({length:44},(_,i)=>read(i*8,8));
  const mult=(x,y)=>{let v=0;while(y){if(y&1)v^=x;x=(x<<1)^((x&128)?285:0);y>>=1;}return v;};
  let root=1;for(let i=0;i<10;i++){let syndrome=0;for(const c of cw)syndrome=mult(syndrome,root)^c;assert.equal(syndrome,0);root=mult(root,2);}
  assert.throws(()=>qrMatrix('x'.repeat(33)));
});

test('peak retried drains coalesce, prioritise SOS, preserve ids, and cap sends',async()=>{
  const {createOutboxDrainer}=await import('../app/www/connect-api.js');
  let queue=Array.from({length:20},(_,i)=>({p_id:String(i),p_kind:i===19?'sos':'visit',savedAt:1000+i})),calls=[],inflight=0,peak=0;
  const drain=createOutboxDrainer({get:()=>queue,send:async row=>{inflight++;peak=Math.max(peak,inflight);calls.push(row.p_id);await new Promise(r=>setTimeout(r,1));inflight--;return row.p_id;},remove:id=>queue=queue.filter(x=>x.p_id!==id),active:()=>true,online:()=>true,now:()=>5000});
  const runs=await Promise.all(Array.from({length:500},()=>drain()));
  assert(runs.every(x=>x===5));assert.equal(peak,1);assert.equal(calls.length,5);assert.equal(calls[0],'19');assert.equal(queue.length,15);
  while(queue.length)await drain();
  assert.equal(new Set(calls).size,20);
});
test('queue never sends expired SOS or removed requests, and keeps unconfirmed records for retry',async()=>{
  const {createOutboxDrainer}=await import('../app/www/connect-api.js');
  let queue=[{p_id:'expired',p_kind:'sos',savedAt:1},{p_id:'current',p_kind:'sos',savedAt:999999},{p_id:'removed',p_kind:'visit',savedAt:999999}],calls=[],online=true,active=true,fail=true;
  const drain=createOutboxDrainer({get:()=>queue,send:async row=>{calls.push(row.p_id);if(fail)throw Error('network');queue=queue.filter(x=>x.p_id!=='removed');return row.p_id;},remove:id=>queue=queue.filter(x=>x.p_id!==id),active:()=>active,online:()=>online,now:()=>1000000});
  await assert.rejects(drain(),/network/);assert.equal(queue.length,3);fail=false;online=false;assert.equal(await drain(),0);online=true;assert.equal(await drain(),1);assert.deepEqual(calls,['current','current']);assert.deepEqual(queue.map(x=>x.p_id),['expired']);active=false;assert.equal(await drain(),0);
});
test('polling jitter and failure backoff stay bounded',async()=>{
  const {pollDelay}=await import('../app/www/connect-api.js');
  assert.equal(pollDelay(0,true,()=>0),8000);assert.equal(pollDelay(0,false,()=>0),15000);assert.equal(pollDelay(3,true,()=>0),60000);
  assert(pollDelay(20,false,()=>0.999)<61500);
});
