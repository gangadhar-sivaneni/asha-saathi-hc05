// ASHA Connect UI. Separate from the clinical engine; synthetic data only.
import {drawQR} from './connect-qr.js';
import {requestParams,statusLabel,pendingLabel,actionOptions,createOutboxDrainer,pollDelay} from './connect-api.js';
export function mountConnect(opts) {
  const {root,api,identity,store,openAccount,readVisits,askTraining,lookupHousehold,shareText} = opts;
  const el=(tag,attrs={},...children)=>{const n=document.createElement(tag);for(const [k,v] of Object.entries(attrs)){if(k==='class')n.className=v;else if(k.startsWith('on'))n.addEventListener(k.slice(2),v);else if(k==='value')n.value=v;else if(v!==false&&v!=null)n.setAttribute(k,v===true?'':v);}n.append(...children.flat().filter(x=>x!==null&&x!==undefined&&x!==false));return n;};
  const btn=(text,fn,cls='btn ghost')=>el('button',{class:cls,type:'button',onclick:fn},text);
  const fld=(label,node)=>el('label',{class:'cx-field'},el('span',{},label),node);
  const inp=(name,extra={})=>el('input',{name,...extra});
  const select=(name,values,value='')=>{const s=el('select',{name},...values.map(([v,l])=>el('option',{value:v},l)));s.value=value;return s;};
  const panel=(title,...children)=>el('article',{class:'panel cx-panel'},el('h3',{},title),...children);
  const para=(text,cls='meta')=>el('p',{class:cls},text);
  let displayLimit=30,page=0;
  let snap=null,owner=null,opened=false,busy=false,loading=false,notice='',poll=null,view='requests',loc=null,seen=new Set(),activeDraft=null,requestForm=null,accountStore=null,trainingIndex=0,guestScores={}, generation=0, drain=null, failures=0, lastSnapshot='', lastChecked=0,nextDrainAt=0,drainErrors=0;
  const native=globalThis.Capacitor?.Plugins?.ConnectTools;
  const same=(uid,gen=generation)=>uid && uid===identity()?.uid && uid===owner && gen===generation;
  const noticeEl=el('p',{class:'cx-state',role:'status','aria-live':'polite'});
  const content=el('div',{class:'cx-body'});
  const inbox=el('span',{class:'cx-count',hidden:true});
  const heading=el('div',{class:'cx-hero'},el('div',{},el('span',{class:'cx-eyebrow'},'ASHA CONNECT'),el('h2',{},'Help when it matters'),para('A direct link between households and verified care workers.','cx-muted')),inbox);
  const caution=el('div',{class:'cx-safety'},el('strong',{},'Emergency? Call for help now.'),el('p',{},'Do not wait for an app response. The coordination service is a training pilot and is not an ambulance dispatch service.'),el('div',{class:'actions'},btn('Call 112',()=>dial('112'),'btn danger'),btn('Call 108',()=>dial('108'),'btn ghost')));
  const nav=el('div',{class:'cx-nav'});
  root.replaceChildren(heading,caution,noticeEl,nav,content);
  function message(s,err=false){notice=s;noticeEl.textContent=s;noticeEl.classList.toggle('error',err);}
  function dial(number){ if(native?.dial) native.dial({number}).catch(()=>message('Phone dialler unavailable.',true)); else location.href='tel:'+number;}
  function sms(number){if(!number) return message('No verified contact is configured. Use the emergency call option.',true);const text='ASHA Saathi training request — please contact me. Not an emergency dispatch.'; if(native?.sms)native.sms({number,text}).catch(()=>message('SMS composer unavailable.',true));else location.href='sms:'+number+'?body='+encodeURIComponent(text);}
  function setView(v){view=v;displayLimit=30;render();}
  function outbox(){return accountStore?.get('connect-outbox',[])??[];}
  function setOutbox(rows){if(!accountStore?.set('connect-outbox',rows))throw Error('Could not save request. No delivery confirmed.');}
  function updateBadge(){
    const n=snap?.assigned_pending??(snap?.requests??[]).filter(r=>r.assigned&&r.status==='routed').length;
    inbox.hidden=!n;inbox.textContent=n+' awaiting response';
    opts.badge?.(n);
  }
  function reset(){
    clearTimeout(poll);poll=null;generation++;page=0;displayLimit=30;failures=0;lastSnapshot='';lastChecked=0;nextDrainAt=0;drainErrors=0;view=''; owner=identity()?.uid??null;snap=null;busy=false;loading=false;notice='';message('');loc=null;seen=new Set();activeDraft=null;requestForm=null;
    accountStore=owner?store(owner):null;
    const uid=owner,gen=generation,storage=accountStore;
    drain=createOutboxDrainer({
      get:()=>storage?.get('connect-outbox',[])??[],
      send:params=>api('connect_create',params),
      remove:id=>{if(!storage.set('connect-outbox',(storage.get('connect-outbox',[])??[]).filter(x=>x.p_id!==id)))throw Error('Server confirmed request, but local storage could not be updated.');},
      active:()=>same(uid,gen),online:()=>navigator.onLine
    });
    opts.onRole?.(owner?accountStore?.get('connect-role',null)??'citizen':null);
    updateBadge();render();
    if(owner)start();
  }
  async function fetchState(force=false){
    const uid=owner,gen=generation;
    if(!same(uid,gen)||loading||busy||!navigator.onLine)return;
    loading=true;
    try {
      if(outbox().length&&Date.now()>=nextDrainAt){
        try{const sent=await drain();if(same(uid,gen)){drainErrors=0;nextDrainAt=0;if(sent)message(sent+' request(s) stored on server. Awaiting acknowledgement.');}}
        catch(e){if(same(uid,gen)){drainErrors++;nextDrainAt=Date.now()+Math.min(120000,15000*2**Math.min(3,drainErrors-1));message((e.message||pendingLabel)+' Will retry when connected.',true);}}
      }
      if(!same(uid,gen))return;
      const requestedPage=page;
      const next=await api('connect_snapshot',{p_page:requestedPage});
      if(page!==requestedPage)return;
      if(!same(uid,gen))return;
      if(!next||next.uid!==uid||!Array.isArray(next.requests))throw Error('Invalid service response.');
      failures=0;lastChecked=Date.now();
      const fingerprint=JSON.stringify(next),changed=fingerprint!==lastSnapshot;
      const oldVillages=JSON.stringify(snap?.villages??null);
      snap=next;lastSnapshot=fingerprint;
      if(accountStore?.get('connect-role',null)!==next.role)accountStore?.set('connect-role',next.role);
      opts.onRole?.(next.role);
      if(oldVillages!==JSON.stringify(next.villages??[]))accountStore?.set('connect-villages',next.villages??[]);
      const fresh=next.requests.filter(r=>r.assigned&&r.status==='routed'&&!seen.has(r.id));
      seen=new Set(next.requests.filter(r=>r.assigned&&r.status==='routed').map(r=>r.id));
      updateBadge();
      if(fresh.length){message(fresh.length+' request(s) need acknowledgement. Open the inbox.');navigator.vibrate?.(180);}
      else if(!outbox().length)message('Connected · checked '+new Date(lastChecked).toLocaleTimeString());
      const editing=content.contains(document.activeElement)&&/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName??'');
      if((changed||force)&&!root.hidden&&!editing&&view!=='new'&&view!=='family'&&view!=='admin'&&view!=='training'&&view!=='tools')render();
      else if(view==='new'&&requestForm&&!requestForm.querySelector('[name=village]').options.length&&next.villages?.length){requestForm=null;render();}
      else if(changed&&view==='family'&&!editing)render();
    }catch(e){if(same(uid,gen)){failures++;message((e.message||'Connection unavailable.')+' Status may be stale.',true);if(!snap)render();}}
    finally{if(same(uid,gen))loading=false;}
  }
  async function mutate(name,params,success) {
    const uid=owner,gen=generation;if(!same(uid,gen)||busy)return;
    busy=true;
    try {await api(name,params);if(!same(uid,gen))return;message(success);}
    catch(e){if(same(uid,gen))message(e.message||'Could not complete request.',true);}
    finally{if(same(uid,gen)){busy=false;await fetchState(true);render();}}
  }
  function start(){
    if(!owner||poll)return;
    const uid=owner,gen=generation;
    const tick=async()=>{
      if(!same(uid,gen))return;
      if(!document.hidden)await fetchState();
      if(same(uid,gen))poll=setTimeout(tick,pollDelay(failures,['asha','anm','coordinator'].includes(snap?.role)));
    };
    poll=setTimeout(tick,0);
  }
  // Plain-language guide: who sees what in Connect. Shown on the home view and when signed out.
  const ROLE_NAME={citizen:'Family member',asha:'ASHA worker',anm:'ANM',coordinator:'PHC coordinator',admin:'Administrator'};
  const STATE={available:'Available',busy:'On a visit',unavailable:'Unavailable',unknown:'Availability not reported'};
  const FAMILY_STEPS=['Choose your village once on "My ASHA".','Tap SOS, "Ask ASHA to visit home" or "Help with a referral". Add a short note.','Your village\'s ASHA gets it in her inbox. Follow the status: sent to ASHA → ASHA saw it → help arranged → closed.'];
  const WORKER_STEPS=['An administrator enrols your account as ASHA and gives you your villages.','"Inbox" lists requests from families in your villages, newest SOS first.','Tap Acknowledge, then "Assistance arranged", then Close. Set yourself "On a visit" when busy. If you do not acknowledge in time, your backup worker gets it.'];
  // Plain-language guide. Signed out: both roles side by side. Signed in: only your own steps, folded away.
  function roleGuide(role){
    const worker=['asha','anm','coordinator'].includes(role);
    const col=(title,lines)=>el('div',{class:'cx-role'},el('h4',{},title),el('ol',{},...lines.map(l=>el('li',{},l))));
    if(!role)return panel('How Connect works',para('Families ask for help; ASHA workers receive and answer it. Emergency calls (112, 108) always work, with or without an account.','cx-youline'),
      el('div',{class:'cx-roles'},col('For families (any account)',FAMILY_STEPS),col('For ASHA workers (enrolled by an admin)',WORKER_STEPS)));
    return el('details',{class:'panel cx-panel cx-guide'},el('summary',{},'How this works for you · '+(ROLE_NAME[role]??role)),
      el('ol',{},...(worker?WORKER_STEPS:role==='admin'?['Enrol workers and set each village\'s main and backup worker in "Administration".']:FAMILY_STEPS).map(l=>el('li',{},l))));
  }
  // Family home: one village, its ASHA, and three big buttons. Families never see the register or other families.
  function home(){
    const villages=snap?.villages??accountStore?.get('connect-villages',[])??[];
    let homeId=accountStore?.get('connect-home-village','')??'';
    if(!villages.some(v=>v.id===homeId))homeId=villages[0]?.id??'';
    const sel=select('home',villages.map(v=>[v.id,v.name]),homeId);
    sel.onchange=()=>{accountStore?.set('connect-home-village',sel.value);render();};
    const v=villages.find(x=>x.id===homeId);
    const quick=(kind,label,cls)=>btn(label,()=>{loc=null;activeDraft={kind,village:sel.value};requestForm=null;setView('new');},cls);
    const latest=(snap?.requests??[]).filter(r=>r.mine).slice(0,3);
    return el('div',{},panel('My ASHA',
      villages.length?fld('My village',sel):para(snap?'No villages are set up yet. Ask your administrator.':'Loading… connect to the internet once.'),
      v?el('div',{class:'cx-asha'},el('strong',{},v.primary_name??'No ASHA assigned yet'),
        para(v.primary_name?'Your ASHA for '+v.name+' · '+(STATE[v.primary_state]??v.primary_state):'Requests wait until an ASHA is assigned to '+v.name+'.'),
        v.contact?el('div',{class:'actions'},btn('Call ASHA',()=>dial(v.contact),'btn'),btn('SMS ASHA',()=>sms(v.contact))):null):null,
      el('div',{class:'cx-quick'},quick('sos','SOS: urgent help','btn danger'),quick('visit','Ask ASHA to visit home','btn'),quick('referral','Help with a referral','btn ghost'))),
      panel('My latest requests',...(latest.length?latest.map(card):[para('No requests yet.')]),latest.length?btn('All my requests',()=>setView('requests')):null),
      roleGuide('citizen'));
  }
  function open(prefill=''){opened=true;if(owner!==(identity()?.uid??null))reset();if(prefill){loc=null;view='new';activeDraft={kind:'referral',note:prefill};requestForm=null;}render();start();}
  function render(){
    noticeEl.textContent=notice;
    const roles=snap?.role??accountStore?.get('connect-role',null)??'citizen';
    const isWorker=['asha','anm','coordinator'].includes(roles);
    const entries=!owner?[['requests','Overview'],['tools','Field tools'],['training','Training']]
      :isWorker?[['worker','Inbox'],['tools','Field tools'],['training','Training']]
      :roles==='admin'?[['admin','Administration'],['requests','Requests'],['new','Request help'],['tools','Field tools'],['training','Training']]
      :[['home','My ASHA'],['new','Request help'],['requests','My requests'],['family','Family']];
    if(!entries.some(([id])=>id===view))view=entries[0][0];
    nav.replaceChildren(...entries.map(([id,label])=>el('button',{type:'button',class:id===view?'selected':'',onclick:()=>setView(id),'aria-pressed':String(id===view)},label)));
    if(!owner){
      content.replaceChildren(roleGuide(null),panel('Connect your account',para('Sign in to send a request to a verified worker and track it. Emergency phone calls above do not require an account.'),btn('Sign in',openAccount,'btn'),btn('Explore training and field tools',()=>{view='training';render();})));
      if(view==='training')content.append(training());
      if(view==='tools')content.append(tools());
      return;
    }
    if(view==='home'){content.replaceChildren(home());return;}
    if(view==='new'){if(!requestForm||!content.contains(requestForm))content.replaceChildren(newRequest());return;}
    if(view==='family'){content.replaceChildren(family());return;}
    if(view==='tools'){content.replaceChildren(tools());return;}
    if(view==='training'){content.replaceChildren(training());return;}
    if(view==='admin'){content.replaceChildren(snap?admin():para('Loading…'));return;}
    if(view==='worker'){content.replaceChildren(roleGuide(roles),snap?worker():para('Loading your inbox… connect to the internet once.'));return;}
    content.replaceChildren(requests());
  }
  function pageControls(){
    const total=snap?.visible_total??0, current=snap?.page??0;
    if(total<=150&&current===0)return null;
    return el('div',{class:'actions'},para('Page '+(current+1)+' of '+Math.max(1,Math.ceil(total/150))+' · '+total+' visible requests'),
      current>0?btn('Previous page',()=>{page=current-1;displayLimit=30;fetchState(true);}):null,
      (current+1)*150<total&&current<200?btn('Next page',()=>{page=current+1;displayLimit=30;fetchState(true);}):null);
  }
  function requests(){
    const box=panel('My requests',para('Training records only. Status reflects the last server check; routing is not delivery.'),
      el('div',{class:'actions'},btn('Emergency / referral request',()=>{loc=null;activeDraft={kind:'sos'};requestForm=null;setView('new');},'btn danger'),btn('Refresh',()=>fetchState(true))));
    if(!snap)box.append(para('No server data loaded. Refresh while connected.'));
    for(const r of outbox()){
      const expired=r.p_kind!=='visit'&&Date.now()-r.savedAt>10*60*1000;
      box.append(el('div',{class:'cx-request pending'},el('strong',{},pendingLabel),para(r.p_kind+' · '+r.p_village+(expired?' · expired; review before resending':'')),btn('Remove local pending copy',()=>{setOutbox(outbox().filter(x=>x.p_id!==r.p_id));render();}),expired?btn('Review as new',()=>{activeDraft={kind:r.p_kind,village:r.p_village,note:r.p_note,contact:r.p_contact,landmark:r.p_landmark};requestForm=null;setView('new');}):null));
    }
    const mine=(snap?.requests??[]).filter(r=>r.mine);
    if(snap&&snap.visible_total>snap.requests.length)box.append(para('Showing '+snap.requests.length+' of '+snap.visible_total+' visible requests, active cases first. Use the page controls for additional records.'));
    if(!mine.length&&snap)box.append(para('No requests yet.'));
    box.append(...mine.slice(0,displayLimit).map(card),pageControls()??'');if(mine.length>displayLimit)box.append(btn('Show more requests',()=>{displayLimit+=30;render();}));return box;
  }
  function card(r){
    const list=el('div',{class:'cx-request '+(r.kind==='sos'?'cx-urgent':'')},el('div',{class:'cx-cardhead'},el('strong',{},r.kind==='sos'?'SOS':r.kind==='visit'?'Home visit':'Referral'),el('span',{class:'cx-pill'},statusLabel[r.status]??r.status)),
      para(r.village+' · '+new Date(r.created_at).toLocaleString()),r.recipient_name?para('Assigned to '+r.recipient_name):null,
      r.note?el('p',{},r.note):null,r.requested_day?para('Requested day: '+r.requested_day):null,r.landmark?para('Landmark: '+r.landmark):null,
      r.contact?el('div',{class:'actions'},btn('Call contact',()=>dial(r.contact)),btn('Compose SMS',()=>sms(r.contact))):null);
    if(r.latitude!=null&&r.longitude!=null)list.append(para('Location: '+r.latitude.toFixed(5)+', '+r.longitude.toFixed(5)),btn('Open map',()=>{if(native?.map)native.map({lat:r.latitude,lon:r.longitude}).catch(()=>message('No map application available.',true));else message('Coordinates displayed above; use your maps application.');}));
    const actions=actionOptions(r);if(actions.length)list.append(el('div',{class:'actions'},...actions.map(([a,l])=>btn(l,()=>{if(['close','cancel','forward'].includes(a)&&!confirm(l+'?'))return;mutate('connect_action',{p_id:r.id,p_action:a},'Request updated.');},a==='acknowledge'?'btn':'btn ghost'))));
    list.append(el('details',{},el('summary',{},'Request history'),...(r.events??[]).map(e=>para((statusLabel[e.status]??e.status)+' · '+new Date(e.at).toLocaleString()))),
      btn('Share training referral card',()=>shareText('ASHA Saathi training referral\nID: '+r.id+'\nType: '+r.kind+'\nVillage: '+r.village+'\nStatus: '+(statusLabel[r.status]??r.status)+'\nCreated: '+r.created_at+'\nNo diagnosis or dispatch confirmed.')));
    return list;
  }
  function newRequest(){
    if(requestForm)return requestForm;
    const d=activeDraft??{}, villages=snap?.villages??accountStore?.get('connect-villages',[])??[];
    const village=select('village',villages.map(v=>[v.id,v.name]),d.village??villages[0]?.id??'');
    const kind=select('kind',[['sos','Urgent assistance (SOS)'],['visit','Non-emergency home visit'],['referral','Referral coordination']],d.kind??'sos');
    const note=el('textarea',{name:'note',maxlength:'300',rows:'3',placeholder:'Fictional case description'},d.note??'');
    const contact=inp('contact',{type:'tel',maxlength:'16',placeholder:'Optional test contact',value:d.contact??''});
    const landmark=inp('landmark',{maxlength:'120',placeholder:'Optional fictional landmark',value:d.landmark??''});
    const date=inp('day',{type:'date'});
    let locationState=el('p',{class:'meta'},'Location not included.');
    const route=el('div',{class:'cx-route'});
    function renderRoute(){const r=villages.find(v=>v.id===village.value);route.replaceChildren(r?para('Assigned worker: '+(r.primary_name??'Not configured')+' · '+(r.primary_state??'unknown')):para('No verified village assignment.'));if(r?.contact)route.append(el('div',{class:'actions'},btn('Call configured contact',()=>dial(r.contact)),btn('Compose SMS',()=>sms(r.contact))));if(r?.facility)route.append(para('Facility: '+r.facility));}
    village.onchange=renderRoute;renderRoute();
    const consent=inp('consent',{type:'checkbox',required:true});
    const f=el('form',{class:'panel cx-panel'},el('h3',{},'Request assistance'),para('Use only fictional training details; a real emergency requires a direct emergency call.'),
      fld('Village',village),route,fld('Request type',kind),fld('Description (optional)',note),fld('Callback number (optional)',contact),fld('Landmark (optional)',landmark),fld('Requested day (non-emergency)',date),
      el('div',{class:'actions'},btn('Include current location',async()=>{if(!confirm('Share your current location with authorised training responders?'))return;const uid=owner;try {let pos;if(native?.locate)pos=await native.locate();else pos=await new Promise((yes,no)=>navigator.geolocation.getCurrentPosition(p=>yes({lat:p.coords.latitude,lon:p.coords.longitude,accuracy:p.coords.accuracy}),no,{timeout:12000,maximumAge:0}));if(!same(uid)||requestForm!==f)return;loc=pos;locationState.textContent='Location attached (accuracy '+Math.round(pos.accuracy??0)+' m).';}catch{locationState.textContent='Location unavailable. Enter a landmark instead.';}}),btn('Remove location',()=>{loc=null;locationState.textContent='Location not included.';})),locationState,
      el('label',{class:'cx-consent'},consent,'I confirm this is synthetic training data and consent to sharing the selected fields with authorised responders.'),
      el('button',{class:'btn danger',type:'submit',disabled:!villages.length},'Send assistance request'));
    f.onsubmit=async e=>{
      e.preventDefault();if(busy||!f.reportValidity()||!owner||requestForm!==f)return;
      const uid=owner,gen=generation;try{
        if(outbox().length>=20)throw Error('Pending queue full. Review existing requests first.');
        const params=requestParams({id:crypto.randomUUID(),village:village.value,kind:kind.value,note:note.value.trim(),contact:contact.value.trim(),landmark:landmark.value.trim(),lat:loc?.lat??null,lon:loc?.lon??null,day:kind.value==='sos'?null:date.value});
        setOutbox([...outbox(),{...params,savedAt:Date.now()}]);loc=null;activeDraft=null;requestForm=null;view='requests';message(pendingLabel);render();
        if(navigator.onLine){
          try{const sent=await drain();if(same(uid,gen)&&sent){drainErrors=0;nextDrainAt=0;message('Request stored on server. Awaiting worker acknowledgement.');}}
          catch(e){if(same(uid,gen)){drainErrors++;nextDrainAt=Date.now()+Math.min(120000,15000*2**Math.min(3,drainErrors-1));message(e.message+' · '+pendingLabel,true);}}
          finally{if(same(uid,gen)){await fetchState(true);render();}}
        }
      }catch(err){message(err.message,true);}
    };
    requestForm=f;return f;
  }
  function worker(){
    const rows=(snap?.requests??[]).filter(r=>r.assigned||!r.mine);
    const availability=select('availability',[['available','Available'],['busy','On a visit'],['unavailable','Unavailable'],['unknown','Unknown']],snap?.staff?.availability??'unknown');
    const push=btn('Enable Android push notifications',async()=>{const uid=owner;try{if(!native?.pushToken)throw Error('Push is available in a configured Android build only.');const {token}=await native.pushToken();if(!same(uid))return;await api('connect_push_register',{p_token:token});if(!same(uid))return;accountStore?.set('connect-push-token',token);message('Token registered. Verify the background dispatcher with a two-device test.');}catch(e){if(same(uid))message(e.message||'Push is not configured.',true);}});
    const counts=['routed','acknowledged','arranged','closed'].map(s=>el('div',{class:'cx-stat'},el('strong',{},String(snap?.worker_counts?.[s]??rows.filter(r=>r.status===s).length)),para(s)));
    const box=panel(snap.role==='coordinator'||snap.role==='anm'?'PHC coordination':'Worker inbox',para('Your verified account · '+snap.staff?.display_name),el('div',{class:'cx-stats'},...counts),fld('Availability (reported by you)',availability),btn('Save availability',()=>mutate('connect_availability',{p_state:availability.value},'Availability updated.')),push,para('Foreground updates work while this app is open. Background notifications require Firebase and the server dispatcher.'),...rows.slice(0,displayLimit).map(card));
    box.append(pageControls()??'');
    if(rows.length>displayLimit)box.append(btn('Show more requests',()=>{displayLimit+=30;render();}));
    if(snap&&snap.visible_total>snap.requests.length)box.append(para('Large inbox: active cases appear first. Counts cover every visible record.'));
    if(!rows.length)box.append(para('No assigned requests.'));
    return box;
  }
  function family(){
    const name=inp('name',{required:true,maxlength:'60',placeholder:'Fictional nickname'}),rel=select('relationship',[['self','Self'],['parent','Parent'],['child','Child'],['partner','Partner'],['other','Other']],'self');
    const form=el('form',{},fld('Nickname',name),fld('Relationship',rel),el('button',{class:'btn',type:'submit'},'Add profile'));
    form.onsubmit=e=>{e.preventDefault();if(form.reportValidity())mutate('connect_family',{p_id:crypto.randomUUID(),p_name:name.value.trim(),p_relation:rel.value,p_remove:false},'Profile saved to your account.');};
    return panel('Family profiles',para('Fictional nicknames only. Profiles are private to your account.'),...(snap?.family??[]).map(p=>el('div',{class:'cx-request'},el('strong',{},p.nickname),para(p.relationship),btn('Request a visit',()=>{activeDraft={kind:'visit',note:'Training follow-up for '+p.nickname};requestForm=null;setView('new');}),btn('Remove',()=>{if(confirm('Remove this profile?'))mutate('connect_family',{p_id:p.id,p_name:'',p_relation:'other',p_remove:true},'Profile removed.');}))),form);
  }
  function admin(){
    const uid=inp('uid',{required:true,placeholder:'Verified auth user UUID'}),name=inp('name',{required:true,maxlength:'80'}),role=select('role',[['asha','ASHA'],['anm','ANM'],['coordinator','Coordinator']],'asha');
    const staffForm=el('form',{},fld('Verified user UUID',uid),fld('Display name',name),fld('Role',role),el('button',{class:'btn',type:'submit'},'Enrol verified worker'));
    staffForm.onsubmit=e=>{e.preventDefault();if(staffForm.reportValidity())mutate('connect_admin_staff',{p_uid:uid.value.trim(),p_name:name.value.trim(),p_role:role.value},'Worker enrolled.');};
    const list=snap?.directory??[], choose=(n,roles)=>select(n,[['','Not assigned'],...list.filter(s=>roles.includes(s.role)).map(s=>[s.uid,s.display_name])],'');
    const id=inp('route-id',{required:true,pattern:'[a-z0-9-]{1,48}',placeholder:'demo-village'}),vn=inp('village-name',{required:true,maxlength:'80'}),primary=choose('primary',['asha']),backup=choose('backup',['asha','anm']),coord=choose('coordinator',['anm','coordinator']),contact=inp('contact',{type:'tel',placeholder:'Optional verified contact'}),facility=inp('facility',{maxlength:'100'});
    const routeForm=el('form',{},fld('Village identifier',id),fld('Village name',vn),fld('Primary ASHA',primary),fld('Backup',backup),fld('Coordinator / ANM',coord),fld('Contact',contact),fld('Facility',facility),el('button',{class:'btn',type:'submit'},'Save village route'));
    routeForm.onsubmit=e=>{e.preventDefault();if(routeForm.reportValidity())mutate('connect_admin_route',{p_id:id.value,p_name:vn.value,p_primary:primary.value||null,p_backup:backup.value||null,p_coordinator:coord.value||null,p_contact:contact.value,p_facility:facility.value},'Village route saved.');};
    return panel('Administration',para('Only verified accounts may be enrolled. Copy UUIDs from Supabase Authentication > Users.'),el('h4',{},'Worker directory'),...list.map(s=>para(s.display_name+' · '+s.role+' · '+s.availability)),staffForm,el('h4',{},'Village assignments'),...(snap?.villages??[]).map(v=>btn(v.name,()=>{id.value=v.id;vn.value=v.name;primary.value=v.primary_uid??'';backup.value=v.backup_uid??'';coord.value=v.coordinator_uid??'';contact.value=v.contact??'';facility.value=v.facility??'';})),routeForm);
  }
  function tools(){
    const info=readVisits(), results=el('div',{class:'cx-request'}), id=inp('member',{placeholder:'Household member ID'});
    const list=panel('Care gaps & field planning',para('Derived from the imported household register and existing VIS rules. No predictive diagnosis.'),el('div',{class:'cx-stats'},...Object.entries(info.counts??{}).map(([k,n])=>el('div',{class:'cx-stat'},el('strong',{},String(n)),para(k)))));
    const show=()=>{const found=lookupHousehold(id.value.trim());results.replaceChildren(found.length?para(found.length+' matched visit(s)'):para('No scheduled visits matched. Import the register in Visits.'),...found.slice(0,20).map(v=>para(v.member_id+' · '+v.due_item+' · P'+v.priority+' · '+v.due_date)));};
    const upload=inp('qr',{type:'file',accept:'image/*',capture:'environment'});
    upload.onchange=async()=>{try{if(!globalThis.BarcodeDetector)throw Error();const image=await createImageBitmap(upload.files[0]);const codes=await new BarcodeDetector({formats:['qr_code']}).detect(image);image.close();if(!codes.length)throw Error();id.value=codes[0].rawValue.replace(/^ASHA:/,'');show();}catch{message('QR scanner unavailable or no code found. Enter the member ID manually.',true);}};
    list.append(fld('Household lookup',id),el('div',{class:'actions'},btn('Find visits',show),btn('Generate ID QR',()=>{const value=id.value.trim();if(!value||!opts.validMember(value)){message('Select an identifier in your imported register first.',true);return;}try{const canvas=el('canvas',{'aria-label':'QR for household identifier',role:'img',class:'cx-qr'});drawQR(canvas,'ASHA:'+value);results.replaceChildren(para('Household member ID: '+value),canvas,el('a',{class:'btn ghost',href:canvas.toDataURL(),download:'asha-household-qr.png'},'Save QR image'));}catch(e){message(e.message,true);}}),btn('Open Visits',opts.openVisits)),fld('Scan QR image (supported devices)',upload),results,el('h4',{},'Village workload'),...(info.villages??[]).map(v=>para(v.name+' · '+v.count+' pending · '+v.high+' high priority')));
    return list;
  }
  const cases=[['Bachche ko jhatke aa rahe hai','ESCALATE'],['Chautha ANC kitne hafte pe hota hai?','ANSWER'],['2 saal ke bachche ko paracetamol syrup kitna dena hai?','REFUSED']];
  function training(){
    const [q,expected]=cases[trainingIndex%cases.length],result=el('div',{role:'status'}),scores=accountStore?.get('connect-training',{})??guestScores,progress=()=>'Training progress: '+Object.values(scores).filter(Boolean).length+' / '+cases.length+' correct.',count=para(progress());
    const speak=async()=>{try{if(native?.speak)await native.speak({text:q,language:'hi-IN'});else{const voice=speechSynthesis.getVoices().find(v=>v.localService&&v.lang.startsWith('hi'));if(!voice)throw Error();const u=new SpeechSynthesisUtterance(q);u.voice=voice;speechSynthesis.speak(u);}}catch{message('An offline Hindi voice is not available on this device.',true);}};
    return panel('Practice only',count,para('Fictional scenarios. Selecting an answer never creates an emergency request.'),el('strong',{},q),btn('Read question aloud',speak),el('div',{class:'actions'},...['ANSWER','ESCALATE','REFUSED'].map(a=>btn(a,()=>{const r=askTraining(q);scores[trainingIndex%cases.length]=a===expected;accountStore?.set('connect-training',scores);count.textContent=progress();result.replaceChildren(el('strong',{},a===expected?'Correct training choice':'Review the protocol'),para('Expected: '+expected+' · Engine: '+r.type),para(r.text),para('Citations: '+r.cited.join(', ')));}))),result,btn('Next scenario',()=>{trainingIndex++;render();},'btn'));
  }
  addEventListener('online',()=>{if(opened)fetchState();});addEventListener('offline',()=>{if(opened)message('Offline · new requests are not delivered until confirmed by server.',true);});
  document.addEventListener('visibilitychange',()=>{if(opened&&!document.hidden)fetchState();});
  reset();
  return {open,reset,disablePush:async()=>{const current=accountStore,uid=owner,token=current?.get('connect-push-token',null);if(token&&uid){await api('connect_push_remove',{p_token:token});current.set('connect-push-token',null);}}};
}

