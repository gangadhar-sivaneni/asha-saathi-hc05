// Optional worker push dispatcher. Deploy to Supabase; invoke via a private cron secret.
// No patient details or location are sent to Firebase.
const enc = new TextEncoder();
const b64 = (data: Uint8Array) => btoa(String.fromCharCode(...data)).replace(/=/g,"").replace(/\+/g,"-").replace(/\//g,"_");
const b64json = (x: unknown) => b64(enc.encode(JSON.stringify(x)));
async function googleToken(sa: {client_email:string;private_key:string}) {
  const now=Math.floor(Date.now()/1000);
  const content=b64json({alg:"RS256",typ:"JWT"})+"."+b64json({iss:sa.client_email,scope:"https://www.googleapis.com/auth/firebase.messaging",aud:"https://oauth2.googleapis.com/token",iat:now,exp:now+3600});
  const pk=Uint8Array.from(atob(sa.private_key.replace(/-----[^-]+-----|\s/g,"")),x=>x.charCodeAt(0));
  const key=await crypto.subtle.importKey("pkcs8",pk,{name:"RSASSA-PKCS1-v1_5",hash:"SHA-256"},false,["sign"]);
  const sig=b64(new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5",key,enc.encode(content))));
  const res=await fetch("https://oauth2.googleapis.com/token",{signal:AbortSignal.timeout(12000),method:"POST",body:new URLSearchParams({grant_type:"urn:ietf:params:oauth:grant-type:jwt-bearer",assertion:content+"."+sig})});
  if(!res.ok)throw Error("FCM authentication unavailable");
  return (await res.json()).access_token as string;
}
Deno.serve(async req=>{
  const secret=Deno.env.get("CONNECT_CRON_SECRET");
  if(req.method!=="POST"||!secret||req.headers.get("x-connect-secret")!==secret)return new Response("Forbidden",{status:403});
  const url=Deno.env.get("SUPABASE_URL"),key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"),raw=Deno.env.get("FCM_SERVICE_ACCOUNT_JSON");
  if(!url||!key||!raw)return new Response("Notifications not configured",{status:503});
  const rpc=async(name:string,body:unknown)=>{
    const r=await fetch(url+"/rest/v1/rpc/"+name,{signal:AbortSignal.timeout(12000),method:"POST",headers:{apikey:key,Authorization:"Bearer "+key,"Content-Type":"application/json"},body:JSON.stringify(body)});
    if(!r.ok)throw Error("Database operation failed");
    return r.json().catch(()=>null);
  };
  try{
    const sa=JSON.parse(raw), access=await googleToken(sa);
    if(!/^[a-z0-9-]+$/.test(sa.project_id)||!access)throw Error("Invalid FCM project");
    const jobs=await rpc("connect_push_claim",{})??[];
    let accepted=0;
    const send=async(job:{token:string;event_seq:number})=>{
      try{
      const r=await fetch("https://fcm.googleapis.com/v1/projects/"+sa.project_id+"/messages:send",{signal:AbortSignal.timeout(12000),method:"POST",headers:{Authorization:"Bearer "+access,"Content-Type":"application/json"},body:JSON.stringify({message:{token:job.token,notification:{title:"ASHA Saathi",body:"A training assistance request awaits review. Open the app."},android:{priority:"high",ttl:"120s",notification:{tag:"asha-connect"}}}})});
      if(r.ok){accepted++;await rpc("connect_push_result",{p_event:job.event_seq,p_token:job.token,p_result:"accepted"});}
      else {const error=await r.json().catch(()=>null);if(error?.error?.details?.some((d:{errorCode?:string})=>d.errorCode==="UNREGISTERED"))await rpc("connect_push_result",{p_event:job.event_seq,p_token:job.token,p_result:"invalid_token"});}
      }catch{ /* Keep the job unconfirmed; database lease permits bounded retry. */ }
    };
    for(let i=0;i<jobs.length;i+=5)await Promise.all(jobs.slice(i,i+5).map(send));
    return Response.json({attempted:jobs.length,accepted});
  }catch{return new Response("Dispatcher unavailable; no delivery guaranteed",{status:503});}
});
