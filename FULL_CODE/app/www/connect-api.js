// Optional coordination transport. No requests are made by the clinical engine.
const endpoints = new Set(['connect_snapshot','connect_create','connect_action','connect_availability','connect_family','connect_admin_staff','connect_admin_route','connect_push_register','connect_push_remove']);
export async function connectRPC(cfg, transport, session, name, params = {}) {
  if (!endpoints.has(name) || !session?.uid || !session.access) throw Error('Sign in required');
  const url = new URL(cfg?.url);
  if (url.protocol !== 'https:' || !/^[a-z0-9-]+\.supabase\.co$/.test(url.hostname) || url.port || url.username || url.password || url.pathname !== '/' || url.search || url.hash) throw Error('Service not configured');
  const result = await transport(new URL('/rest/v1/rpc/'+name,url), {
    method:'POST', headers:{apikey:cfg.anonKey,Authorization:'Bearer '+session.access,'Content-Type':'application/json'},body:JSON.stringify(params)
  });
  if (!result.ok) {
    const e = Error(result.status === 401 ? 'Session expired. Open your account and sign in again.' :
      result.status === 404 ? 'ASHA Connect database migration is not installed.' :
      'Request rejected or service unavailable. No delivery confirmed.');
    e.status=result.status; throw e;
  }
  return result.json().catch(()=>null);
}
export function requestParams({id,village,kind,note='',contact='',landmark='',lat=null,lon=null,day=null}) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id) || !/^[a-z0-9-]{1,48}$/.test(village) || !['sos','visit','referral'].includes(kind)) throw Error('Choose a configured village and request type.');
  if (note.length>300 || landmark.length>120 || (contact && !/^\+?[0-9]{7,15}$/.test(contact))) throw Error('Check the request fields.');
  if ((lat===null)!==(lon===null) || (lat!==null && (!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>90||Math.abs(lon)>180))) throw Error('Invalid location.');
  if (day && !/^\d{4}-\d{2}-\d{2}$/.test(day)) throw Error('Invalid date.');
  return {p_id:id,p_village:village,p_kind:kind,p_note:note,p_contact:contact,p_landmark:landmark,p_lat:lat,p_lon:lon,p_day:day||null};
}
export const statusLabel = {
  unassigned:'No responder assigned',routed:'Routed · awaiting acknowledgement',acknowledged:'Acknowledged by responder',
  arranged:'Assistance arranged (reported by worker)',closed:'Closed by worker',cancelled:'Cancelled by requester',created:'Created'
};
export const pendingLabel = 'Saved on this device · delivery NOT confirmed';
export function actionOptions(row) {
  const opts=[];
  if(row.mine && ['unassigned','routed','acknowledged','arranged'].includes(row.status)) opts.push(['cancel','Cancel request']);
  if(row.assigned) {
    if(row.status==='routed') opts.push(['acknowledge','Acknowledge']);
    if(['routed','acknowledged'].includes(row.status)) opts.push(['forward','Forward to backup']);
    if(row.status==='acknowledged') opts.push(['arrange','Mark assistance arranged']);
    if(['acknowledged','arranged'].includes(row.status)) opts.push(['close','Close request']);
  }
  return opts;
}


// At most one drain per account generation. Re-read the queue before each send,
// preserve request IDs on retry, and never silently submit old urgent requests.
export function createOutboxDrainer({get,send,remove,active,online,now=Date.now,limit=5}) {
  let running=null;
  return function drain(){
    if(running)return running;
    running=(async()=>{
      let sent=0;
      const items=[...get()].sort((a,b)=>Number(a.p_kind==='visit')-Number(b.p_kind==='visit')||a.savedAt-b.savedAt);
      for(const candidate of items){
        if(sent>=limit||!active()||!online())break;
        const row=get().find(x=>x.p_id===candidate.p_id);
        if(!row||row.p_kind!=='visit'&&now()-row.savedAt>600000)continue;
        const {savedAt,...params}=row;
        const id=await send(params);
        if(!active())break;
        if(id!==row.p_id)throw Error('No confirmation from server.');
        remove(id);sent++;
      }
      return sent;
    })().finally(()=>{running=null;});
    return running;
  };
}
export function pollDelay(failures,worker,random=Math.random) {
  return Math.min(60000,(worker?8000:15000)*2**Math.min(4,failures)) + Math.floor(random()*1500);
}
