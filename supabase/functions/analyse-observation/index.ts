import { createClient } from "npm:@supabase/supabase-js@2";
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS"};
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,"Content-Type":"application/json"}});
function toBase64(bytes:Uint8Array){let binary="";const step=0x8000;for(let i=0;i<bytes.length;i+=step)binary+=String.fromCharCode(...bytes.subarray(i,i+step));return btoa(binary);}
function tokenSet(value:string){return new Set(value.toLowerCase().replace(/[^a-z0-9 ]/g," ").split(/\s+/).filter(x=>x.length>3));}
function jaccard(a:string,b:string){const aa=tokenSet(a),bb=tokenSet(b);if(!aa.size||!bb.size)return 0;let common=0;for(const x of aa)if(bb.has(x))common++;return common/new Set([...aa,...bb]).size;}
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});if(req.method!=="POST")return json({error:"Method not allowed"},405);
 try{
  const url=Deno.env.get("SUPABASE_URL")!;const anon=Deno.env.get("SUPABASE_ANON_KEY")??Deno.env.get("SUPABASE_PUBLISHABLE_KEY")!;const service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const authHeader=req.headers.get("Authorization")??"";const token=authHeader.replace(/^Bearer\s+/i,"");if(!token||token===authHeader)return json({error:"Authentication required"},401);
  const userClient=createClient(url,anon,{global:{headers:{Authorization:authHeader}},auth:{persistSession:false}});const {data:authData,error:authError}=await userClient.auth.getUser(token);if(authError||!authData.user)return json({error:"Invalid session"},401);
  const {observation_id}=await req.json();if(!observation_id||typeof observation_id!=="string")return json({error:"observation_id is required"},400);
  const db=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data:observation,error:obsError}=await db.from("observations").select("id,reporter_id,title,description,category,report_details,location_label,state,lga,created_at").eq("id",observation_id).eq("reporter_id",authData.user.id).maybeSingle();
  if(obsError||!observation)return json({error:"Observation not found or not owned by this account."},404);
  const apiKey=Deno.env.get("GEMINI_API_KEY");if(!apiKey)return json({error:"AI analysis is not configured yet. Add GEMINI_API_KEY to Supabase Edge Function secrets; your report is safely stored."},503);
  const {data:mediaRows,error:mediaError}=await db.from("observation_media").select("storage_path,media_type").eq("observation_id",observation.id);if(mediaError)return json({error:mediaError.message},500);
  const parts:any[]=[{text:"Assess this community environmental observation. Treat the description as unverified. Do not infer precise location, identify people, infer contaminants, or claim the incident is verified. Return JSON only with keys observed_details, suggested_category (flooding, blocked_drainage, waste_dumping, erosion, water_pollution, damaged_infrastructure, unclear), visible_severity (low, moderate, high, unclear), confidence_label (low, moderate, high), supporting_cues (array), limitations (array), human_review_required (always true). Severity describes visible evidence only, not forecast danger. Title: "+observation.title+". Description: "+observation.description+". Reporter category: "+observation.category+". User-provided structured details (unverified; do not describe these as visually confirmed): "+JSON.stringify(observation.report_details??{})+". Entered location: "+(observation.location_label??"not provided")+", "+(observation.state??"not provided")+". "}];
  let imageCount=0;for(const media of (mediaRows??[]).slice(0,3)){const {data:file,error}=await db.storage.from("observation-evidence").download(media.storage_path);if(error||!file)continue;parts.push({inline_data:{mime_type:media.media_type||"image/jpeg",data:toBase64(new Uint8Array(await file.arrayBuffer()))}});imageCount++;}
  const response=await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key="+encodeURIComponent(apiKey),{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({contents:[{role:"user",parts}],generationConfig:{responseMimeType:"application/json"}})});
  const raw=await response.json();if(!response.ok)return json({error:raw?.error?.message??"Gemini request failed."},502);
  const responseText=raw?.candidates?.[0]?.content?.parts?.map((p:any)=>p.text??"").join("")??"";let analysis:any;try{analysis=JSON.parse(responseText);}catch{return json({error:"The AI provider returned an unreadable response."},502);}
  analysis.human_review_required=true;analysis.image_count=imageCount;analysis.is_ai_assisted=true;
  const allowed=["flooding","blocked_drainage","waste_dumping","erosion","water_pollution","damaged_infrastructure"];
  const suggested=allowed.includes(analysis.suggested_category)?analysis.suggested_category:observation.category;
  const now=Date.now();const ageHours=Math.max(0,(now-new Date(observation.created_at).getTime())/3600000);
  const severityScore=({high:80,moderate:55,low:30,unclear:40} as Record<string,number>)[String(analysis.visible_severity).toLowerCase()]??40;
  const evidenceScore=imageCount>=2?100:imageCount===1?75:25;
  const recencyScore=ageHours<=24?100:ageHours<=168?75:ageHours<=720?50:25;
  const {data:samePlaceReports}=await db.from("observations").select("reporter_id").eq("is_demo",false).eq("state",observation.state??"").eq("category",suggested).eq("location_label",observation.location_label??"").gte("created_at",new Date(now-30*24*3600000).toISOString());
  const independentReporters=new Set((samePlaceReports??[]).map((r:any)=>r.reporter_id).filter(Boolean)).size;
  const corroborationScore=independentReporters<=1?0:independentReporters===2?50:independentReporters===3?75:100;
  const partsScore={
   visible_severity:{score:severityScore,weight:0.35,contribution:severityScore*0.35,basis:"AI-described visible severity; advisory, not calibrated"},
   evidence_completeness:{score:evidenceScore,weight:0.25,contribution:evidenceScore*0.25,basis:imageCount+" image(s) attached"},
   recency:{score:recencyScore,weight:0.20,contribution:recencyScore*0.20,basis:Math.round(ageHours)+" hours since submission"},
   independent_corroboration:{score:corroborationScore,weight:0.20,contribution:corroborationScore*0.20,basis:Math.max(0,independentReporters-1)+" additional distinct reporter(s) at the same entered location"}
  };
  const priorityScore=Math.round(Object.values(partsScore).reduce((sum:any,p:any)=>sum+p.contribution,0));
  analysis.priority_score=priorityScore;analysis.priority_breakdown=partsScore;
  const {data:candidates}=await db.from("incidents").select("id,title,summary,location_label,state,category,created_at").eq("is_demo",false).eq("state",observation.state??"").eq("category",suggested).in("publication_status",["pending_review","published"]).order("created_at",{ascending:false}).limit(50);
  const sourceText=[observation.title,observation.description,analysis.observed_details??""].join(" ");
  const scored=(candidates??[]).map((candidate:any)=>{
   const exactLocation=(candidate.location_label??"").trim().toLowerCase()===(observation.location_label??"").trim().toLowerCase();
   const ageDays=Math.max(0,(now-new Date(candidate.created_at).getTime())/86400000);
   const timeScore=ageDays<=7?1:ageDays<=30?0.6:0.2;
   const contentScore=jaccard(sourceText,[candidate.title,candidate.summary??""].join(" "));
   const locationScore=exactLocation?1:0;
   const score=0.50*locationScore+0.25*timeScore+0.25*contentScore;
   return {candidate,score,components:{same_entered_location:locationScore,recentness:timeScore,text_overlap:contentScore}};
  }).sort((a,b)=>b.score-a.score);
  const best=scored[0];const matched=best&&best.score>=0.72;
  let incidentId:string;let correlation:any;
  if(matched){
   incidentId=best.candidate.id;correlation={method:"location_category_time_text",match_index:Number(best.score.toFixed(3)),components:best.components,threshold:0.72,explanation:"Candidate link proposed using exact entered location, same state/category, recency and text overlap."};
   const {error}=await db.from("incidents").update({priority_score:priorityScore,priority_breakdown:partsScore,updated_at:new Date().toISOString()}).eq("id",incidentId);if(error)return json({error:error.message},500);
  }else{
   const {data:created,error}=await db.from("incidents").insert({
    title:"Unverified observation cluster · "+(observation.location_label||observation.state||"Nigeria"),
    summary:"Candidate incident created from one community observation and AI-assisted analysis. This is not verified. Human review is required. AI description: "+String(analysis.observed_details??"").slice(0,700),
    category:suggested,location_label:observation.location_label,state:observation.state,visibility:"public",publication_status:"pending_review",status:"open",is_demo:false,priority_score:priorityScore,priority_breakdown:partsScore
   }).select("id").single();
   if(error||!created)return json({error:error?.message??"Could not create review candidate."},500);
   incidentId=created.id;correlation={method:"new_candidate",match_index:null,explanation:"No sufficiently similar same-state/category incident met the conservative matching threshold."};
  }
  const {error:linkError}=await db.from("incident_observations").upsert({
   incident_id:incidentId,observation_id:observation.id,match_score:matched?Number(best.score.toFixed(3)):null,
   match_reason:{...correlation,automated:true,human_review_required:true,not_a_probability:true},relationship_status:"proposed"
  },{onConflict:"incident_id,observation_id"});
  if(linkError)return json({error:linkError.message},500);
  const {error:saveError}=await db.from("ai_analyses").insert({observation_id:observation.id,provider:"Google Gemini",model:"gemini-3.5-flash-lite",result:analysis,limitations:analysis.limitations??[],requires_human_review:true});
  if(saveError)return json({error:saveError.message},500);
  return json({ok:true,analysis,incident_id:incidentId,correlation,priority_score:priorityScore,priority_breakdown:partsScore,image_count:imageCount});
 }catch(error){return json({error:error instanceof Error?error.message:"Unexpected server error."},500);}
});