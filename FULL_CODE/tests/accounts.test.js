import test from 'node:test';
import assert from 'node:assert/strict';
import { beginAuth, completeAuth, digest, mergeProgress, progressKey, downloadProgress,
  updatePassword, logout, upload } from '../core/sync.js';

const cfg={url:'https://test.supabase.co',anonKey:'x'.repeat(30)};
const redirect='org.zenith.hc05://auth/callback';
const reply=body=>({ok:true,status:200,json:async()=>body});
const token={access_token:'a',refresh_token:'r',user:{id:'alice',email:'a@example.org'}};
test('Google PKCE binds a one-device verifier to an allowed callback',async()=>{
  const {url,flow}=await beginAuth(cfg,async()=>reply({external:{google:true}}),redirect);
  const params=new URL(url).searchParams;
  assert.equal(params.get('redirect_to'),redirect);
  assert.equal(params.get('code_challenge'),await digest(flow.verifier));
  assert.ok(!url.includes(flow.verifier));
  await assert.rejects(completeAuth(cfg,()=>assert.fail(),flow,'other://auth/callback?code=123'));
  const s=await completeAuth(cfg,async (path,init)=>{
    assert.deepEqual(JSON.parse(init.body),{auth_code:'123',code_verifier:flow.verifier});
    return reply(token);
  },flow,redirect+'?code=123');
  assert.equal(s.uid,'alice');
  await assert.rejects(beginAuth(cfg,async()=>reply({external:{google:false}}),redirect),{code:'googleOff'});
});
test('recovery requests a challenge, then updates only the recovered session',async()=>{
  const {flow}=await beginAuth(cfg,async(path,init)=>{
    assert.match(path,/recover/);
    assert.equal(JSON.parse(init.body).code_challenge_method,'s256');
    return reply({});
  },redirect,'a@example.org');
  assert.ok(flow.recovery);
  const s=await completeAuth(cfg,async()=>reply(token),flow,redirect+'?code=123');
  await updatePassword(cfg,async(path,init)=>{
    assert.equal(init.method,'PUT');
    assert.equal(init.headers.Authorization,'Bearer a');
    return reply({});
  },s,'test-password');
  await logout(cfg,async(path)=>{assert.match(path,/scope=local/);return reply({});},s);
});
test('profile-scoped progress is paginated, retry safe, and honours undo',async()=>{
  const s={uid:'alice',access:'a',expires:1e15};
  const row={id:'1',user_id:'alice',source:'csv-1',member_id:'A',detail:'2026-11-12',
    time:'2026-11-12T09:00:00Z',kind:'visit_done',item:'x'};
  const undo={...row,id:'2',time:'2026-11-12T09:01:00Z',kind:'visit_undone'};
  const result=await downloadProgress(cfg,async path=>{
    const p=new URL(path).searchParams;
    assert.equal(p.get('user_id'),'eq.alice');
    return reply(p.get('offset')==='0'?Array(250).fill(row):[undo]);
  },s,row.source);
  assert.equal(mergeProgress({},[...result,row])[progressKey(row)].kind,'visit_undone');
  await assert.rejects(downloadProgress(cfg,async()=>reply([{...row,user_id:'bob'}]),s,row.source));
  await upload(cfg,async (path,init)=>{
    assert.ok(!init.body.includes('hidden-name'));
    return reply({});
  },s,[{...row,name:'hidden-name'}]);
});
