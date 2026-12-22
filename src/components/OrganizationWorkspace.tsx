import { useCallback, useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import { Search, Activity, ArrowRight, BadgeCheck, Building2, CheckCircle2, ClipboardList, FileSearch, MapPin, RefreshCw, ShieldAlert, Inbox, Sparkles } from "lucide-react";
import type { User } from "@supabase/supabase-js";
import { supabase } from "../lib/supabase";
import IncidentOperations from "./IncidentOperations";

type Incident = { id:string; title:string; summary:string|null; category:string; location_label:string|null; state:string|null; status:string; priority_score:number|null; created_at:string; publication_status:string; is_demo:boolean; priority_breakdown?:Record<string,{score:number;weight:number;contribution:number;basis:string}>; };
type WorkItem = { id:string; organization_id:string; assignee_id:string|null; investigation_status:string; internal_notes:string|null; incident:Incident|null; is_demo:boolean; };
type AccessRequest = { id:string; user_id:string; organization_name:string; organization_type:string; state:string; contact_role:string|null; message:string|null; created_at:string; email?:string; };
const labels:Record<string,string>={blocked_drainage:"Blocked drainage",flooding:"Flooding",waste_dumping:"Waste dumping",erosion:"Erosion",water_pollution:"Water pollution",damaged_infrastructure:"Damaged infrastructure"};
const states=["Abia","Adamawa","Akwa Ibom","Anambra","Bauchi","Bayelsa","Benue","Borno","Cross River","Delta","Ebonyi","Edo","Ekiti","Enugu","FCT","Gombe","Imo","Jigawa","Kaduna","Kano","Katsina","Kebbi","Kogi","Kwara","Lagos","Nasarawa","Niger","Ogun","Ondo","Osun","Oyo","Plateau","Rivers","Sokoto","Taraba","Yobe","Zamfara"];
export default function OrganizationWorkspace({user}:{user:User|null}) {
 const [items,setItems]=useState<WorkItem[]>([]);
 const [available,setAvailable]=useState<Incident[]>([]);
 const [orgName,setOrgName]=useState("Organisation workspace");
 const [orgId,setOrgId]=useState<string|null>(null);
 const [memberships,setMemberships]=useState<any[]>([]);
 const [activeOrgId,setActiveOrgId]=useState<string>("");
 const [real,setReal]=useState(false);
 const [isDemo,setIsDemo]=useState(false);
 const [role,setRole]=useState<string|null>(null);
 const [canEdit,setCanEdit]=useState(false);
 const [loading,setLoading]=useState(false);
 const [joining,setJoining]=useState(false);
 const [selected,setSelected]=useState<WorkItem|null>(null);
 const [workspaceView,setWorkspaceView]=useState<"overview"|"investigations"|"intake">("overview");
 const [queueQuery,setQueueQuery]=useState("");
 const [stateFilter,setStateFilter]=useState("All cities");
 const [categoryFilter,setCategoryFilter]=useState("All workflows");
 const [evidence,setEvidence]=useState<any[]>([]);
 const [events,setEvents]=useState<any[]>([]);
 const [followupRequests,setFollowupRequests]=useState<any[]>([]);
 const [followupPrompt,setFollowupPrompt]=useState("Please share a current observation of this location. Describe what has changed since the earlier report and include a photo if it is safe to do so.");
 const [creatingFollowup,setCreatingFollowup]=useState(false);
 const [notes,setNotes]=useState("");
 const [feedback,setFeedback]=useState("");
 const [requestName,setRequestName]=useState("");
 const [requestType,setRequestType]=useState("Environmental NGO");
 const [requestState,setRequestState]=useState("Delta");
 const [requestRole,setRequestRole]=useState("");
 const [requestMsg,setRequestMsg]=useState("");
 const [myRequests,setMyRequests]=useState<any[]>([]);
 const [adminRequests,setAdminRequests]=useState<AccessRequest[]>([]);
 const [adminLoading,setAdminLoading]=useState(false);
 const isAdmin=user?.app_metadata?.platform_role==="admin";

 const load=useCallback(async()=>{
  if(!supabase||!user)return;
  setLoading(true);
  try {
   const {data:members,error:memberError}=await supabase.from("memberships").select("organization_id,role,organizations(id,name,is_demo)").eq("user_id",user.id);
   if(memberError)throw memberError;
   const availableMemberships=(members||[]).map((m:any)=>{const org=Array.isArray(m.organizations)?m.organizations[0]:m.organizations;return {...m,organization:org};}).filter((m:any)=>m.organization?.id);
   setMemberships(availableMemberships);
   const preferred=availableMemberships.find((m:any)=>m.organization_id===activeOrgId)
    || availableMemberships.find((m:any)=>!m.organization?.is_demo)
    || availableMemberships[0];
   const first=preferred as any;
   if(first&&first.organization_id!==activeOrgId)setActiveOrgId(first.organization_id);
   const {data:requests}=await supabase.from("organization_access_requests").select("id,organization_name,organization_type,state,status,created_at,reviewed_at").eq("user_id",user.id).order("created_at",{ascending:false});
   setMyRequests(requests||[]);
   if(!first){
    setReal(false);setIsDemo(false);setCanEdit(false);setRole(null);setOrgId(null);setItems([]);setAvailable([]);setSelected(null);
    return;
   }
   const currentOrg=first.organization || (Array.isArray(first.organizations)?first.organizations[0]:first.organizations);
   setOrgId(first.organization_id);setOrgName(currentOrg?.name||"Organisation workspace");setIsDemo(Boolean(currentOrg?.is_demo));setRole(first.role||null);setCanEdit(["administrator","investigator"].includes(first.role));
   const {data,error}=await supabase.from("investigations").select("id,organization_id,assignee_id,investigation_status,internal_notes,is_demo,incident:incidents(id,title,summary,category,location_label,state,status,priority_score,priority_breakdown,created_at,publication_status,is_demo)").eq("organization_id",first.organization_id).order("updated_at",{ascending:false});
   if(error)throw error;
   const loaded=(data||[]).map((row:any)=>({...row,incident:Array.isArray(row.incident)?row.incident[0]:row.incident})) as WorkItem[];
   setItems(loaded);
   const assignedIds=new Set(loaded.map(x=>x.incident?.id).filter(Boolean));
   const {data:candidates,error:candidateError}=await supabase.from("incidents").select("id,title,summary,category,location_label,state,status,priority_score,priority_breakdown,created_at,publication_status,is_demo").eq("visibility","public").eq("is_demo",Boolean(currentOrg?.is_demo)).in("publication_status",["published","pending_review"]).order("created_at",{ascending:false}).limit(100);
   if(candidateError)throw candidateError;
   setAvailable((candidates||[]).filter((x:any)=>!assignedIds.has(x.id)) as Incident[]);
   setReal(true);
  } catch(e) {
   setFeedback(e instanceof Error?e.message:"Unable to load organisation workspace.");
   setReal(false);
  } finally {setLoading(false);}
 },[user?.id,activeOrgId]);

 useEffect(()=>{void load();},[load]);

 useEffect(()=>{
  let active=true;
  const incidentId=selected?.incident?.id;
  if(!incidentId||!real||!supabase){setEvidence([]);setEvents([]);setFollowupRequests([]);return;}
  (async()=>{
   const {data,error}=await supabase!.from("incident_observations").select("match_score,match_reason,relationship_status,observation:observations(id,title,description,location_label,state,lga,status,created_at,reporter_id,report_details,observation_media(id,storage_path,media_type))").eq("incident_id",incidentId);
   if(error){if(active)setFeedback(error.message);return;}
   const rows=await Promise.all((data||[]).map(async(row:any)=>{
    const obs=Array.isArray(row.observation)?row.observation[0]:row.observation;
    if(!obs)return null;
    const media=await Promise.all((obs.observation_media||[]).map(async(m:any)=>{
     const {data:signed}=await supabase!.storage.from("observation-evidence").createSignedUrl(m.storage_path,900);
     return {url:signed?.signedUrl||"",type:m.media_type||"image"};
    }));
    const {data:analyses}=await supabase!.from("ai_analyses").select("provider,model,result,created_at").eq("observation_id",obs.id).order("created_at",{ascending:false}).limit(1);
    return {...obs,match_score:row.match_score,match_reason:row.match_reason,relationship_status:row.relationship_status,media,analysis:analyses?.[0]||null};
   }));
   const {data:eventRows}=await supabase!.from("incident_events").select("event_type,details,created_at,actor_id").eq("incident_id",incidentId).order("created_at",{ascending:false}).limit(12);
   const {data:requestRows}=await supabase!.from("incident_followup_requests").select("id,request_code,prompt,status,created_at,fulfilled_at,fulfilled_observation_id").eq("incident_id",incidentId).order("created_at",{ascending:false}).limit(10);
   if(active){setEvidence(rows.filter(Boolean));setEvents(eventRows||[]);setFollowupRequests(requestRows||[]);}
  })();
  return()=>{active=false;};
 },[selected?.incident?.id,real]);

 const filteredItems=useMemo(()=>items.filter(item=>(stateFilter==="All cities"||item.incident?.state===stateFilter)&&(categoryFilter==="All workflows"||item.incident?.category===categoryFilter)&&[item.incident?.title,item.incident?.location_label,item.incident?.state,item.incident?.category].filter(Boolean).join(" ").toLowerCase().includes(queueQuery.toLowerCase())),[items,queueQuery,stateFilter,categoryFilter]);
 const filteredAvailable=useMemo(()=>available.filter(item=>(stateFilter==="All cities"||item.state===stateFilter)&&(categoryFilter==="All workflows"||item.category===categoryFilter)),[available,stateFilter,categoryFilter]);
 const stats=useMemo(()=>({open:items.filter(x=>["open","in_progress"].includes(x.investigation_status)).length,review:available.filter(x=>x.publication_status==="pending_review").length,monitoring:items.filter(x=>x.investigation_status==="monitoring").length,closed:items.filter(x=>x.investigation_status==="resolved").length}),[items,available]);

 const memory=useMemo(()=>{
  const dates=evidence.map((item:any)=>new Date(item.created_at)).filter((date:Date)=>Number.isFinite(date.getTime())).sort((a:Date,b:Date)=>a.getTime()-b.getTime());
  const reporters=new Set(evidence.map((item:any)=>item.reporter_id).filter(Boolean));
  const first=dates[0]||null;
  const latest=dates[dates.length-1]||null;
  const ageDays=latest?Math.floor((Date.now()-latest.getTime())/86400000):null;
  const gaps:{title:string;detail:string}[]=[];
  if(reporters.size===0) gaps.push({title:"Reporter independence is unknown",detail:"The linked records do not contain enough reporter identity information to establish independent corroboration."});
  else if(reporters.size===1) gaps.push({title:"Independent corroboration needed",detail:"Only one distinct reporter is identifiable in the linked evidence. A separate observation would strengthen this case."});
  if(ageDays===null||ageDays>30) gaps.push({title:"Current condition is unknown",detail:ageDays===null?"No dated observation is linked yet.":"The latest linked observation is more than 30 days old. Request a fresh field check."});
  if(!evidence.some((item:any)=>item.media?.some((media:any)=>Boolean(media.url)))) gaps.push({title:"Visual evidence is missing",detail:"No accessible photo is linked to this incident. A current, safely captured image could help assess the condition."});
  if(!evidence.some((item:any)=>item.analysis?.result)) gaps.push({title:"AI assessment is unavailable",detail:"No completed AI analysis is attached. This is an information gap, not evidence that the incident is absent."});
  return {first,latest,reporters:reporters.size,ageDays,gaps};
 },[evidence]);

 const joinDemo=async()=>{
  if(!supabase||joining)return;setJoining(true);setFeedback("");
  const {error}=await supabase.functions.invoke("organisation-access",{body:{action:"join_demo"}});
  if(error)setFeedback(error.message);else setFeedback("Read/write access to the synthetic demo workspace is ready.");
  setJoining(false);await load();
 };

 const save=async(item:WorkItem,status:string)=>{
  if(!supabase||!real||!canEdit)return;
  const {error}=await supabase.from("investigations").update({investigation_status:status,internal_notes:notes.trim()||item.internal_notes,updated_at:new Date().toISOString()}).eq("id",item.id);
  if(error){setFeedback(error.message);return;}
  if(item.incident?.id){
   const event=await supabase.from("incident_events").insert({incident_id:item.incident.id,actor_id:user?.id,event_type:"investigation_status_changed",details:{investigation_status:status,notes_updated:Boolean(notes.trim()),simulated:item.is_demo}});
   setFeedback(event.error?"Investigation updated, but its activity event could not be recorded.":"Investigation status and activity history updated.");
  }
  setSelected(null);await load();
 };
 const assignToMe=async(item:WorkItem)=>{
  if(!supabase||!real||!canEdit)return;
  const {error}=await supabase.from("investigations").update({assignee_id:user?.id,updated_at:new Date().toISOString()}).eq("id",item.id);
  if(error){setFeedback(error.message);return;}
  if(item.incident?.id)await supabase.from("incident_events").insert({incident_id:item.incident.id,actor_id:user?.id,event_type:"investigation_assigned",details:{assignee_id:user?.id,simulated:item.is_demo}});
  setFeedback("Investigation assigned to your account.");setSelected(null);await load();
 };
 const createFollowupRequest=async()=>{
  if(!supabase||!selected?.incident?.id||!orgId||!canEdit||creatingFollowup)return;
  setCreatingFollowup(true);setFeedback("");
  const {data,error}=await supabase.from("incident_followup_requests").insert({
   incident_id:selected.incident.id,organization_id:orgId,requested_by:user?.id,
   prompt:followupPrompt.trim()||"Please share a current observation of this location and describe what has changed.",
   is_demo:selected.is_demo
  }).select("id,request_code,prompt,status,created_at,fulfilled_at,fulfilled_observation_id").single();
  if(error){setFeedback("Unable to create follow-up request: "+error.message);setCreatingFollowup(false);return;}
  setFollowupRequests(current=>[data,...current]);
  const event=await supabase.from("incident_events").insert({incident_id:selected.incident.id,actor_id:user?.id,event_type:"followup_requested",details:{request_id:data.id,simulated:selected.is_demo}});
  setFeedback(event.error?"Follow-up request created, but its activity event could not be recorded.":"Follow-up request created. Share its code with a signed-in resident.");
  setCreatingFollowup(false);
 };
 const claimIncident=async(incident:Incident)=>{
  if(!supabase||!orgId||!canEdit)return;
  const {error}=await supabase.from("investigations").insert({incident_id:incident.id,organization_id:orgId,investigation_status:"open",internal_notes:"Investigation opened from the organisation incident intake queue.",is_demo:incident.is_demo});
  if(error){setFeedback(error.message);return;}
  await supabase.from("incident_events").insert({incident_id:incident.id,actor_id:user?.id,event_type:"investigation_opened",details:{organization_id:orgId,simulated:incident.is_demo}});
  setFeedback("Incident added to your organisation's investigation queue.");
  setSelected(null);await load();
 };
 const submitRequest=async(e:FormEvent)=>{
  e.preventDefault();if(!supabase||!user)return;setFeedback("");
  const {error}=await supabase.from("organization_access_requests").insert({user_id:user.id,organization_name:requestName.trim(),organization_type:requestType,state:requestState,contact_role:requestRole.trim()||null,message:requestMsg.trim()||null});
  if(error){setFeedback(error.message);return;}
  setFeedback("Access request submitted. It remains pending until a platform administrator reviews it.");
  setRequestName("");setRequestMsg("");setRequestRole("");await load();
 };
 const loadAdminRequests=async()=>{
  if(!supabase||!isAdmin)return;setAdminLoading(true);
  const {data,error}=await supabase.functions.invoke("organisation-access",{body:{action:"list_requests"}});
  if(error)setFeedback(error.message);else setAdminRequests(data?.requests||[]);
  setAdminLoading(false);
 };
 useEffect(()=>{if(isAdmin)void loadAdminRequests();},[isAdmin]);
 const reviewRequest=async(requestId:string,decision:"approved"|"declined")=>{
  if(!supabase)return;
  const {error}=await supabase.functions.invoke("organisation-access",{body:{action:"review_request",request_id:requestId,decision}});
  if(error)setFeedback(error.message);else setFeedback(decision==="approved"?"Organisation approved and administrator membership created.":"Access request declined.");
  await loadAdminRequests();
 };

 return <div className="org-workspace">
  <div className="page-heading"><div><div className="eyebrow">FIELD RESPONSE WORKSPACE</div><h1>Incident response</h1><p>Coordinate waste incident review, field assignments, interventions and follow-up across your operating area.</p></div><div className="org-heading-actions">{memberships.length>1&&<label className="org-switcher-label">WORKSPACE<select className="org-workspace-select" aria-label="Switch organisation workspace" value={activeOrgId||orgId||""} onChange={e=>{setSelected(null);setFeedback("");setActiveOrgId(e.target.value);}}>{memberships.map((m:any)=><option key={m.organization_id} value={m.organization_id}>{m.organization?.name||"Organisation"}{m.organization?.is_demo?" · Demo":" · Live"}</option>)}</select></label>}<span className={real?(isDemo?"sample-tag":"connected-tag"):"sample-tag"}>{real?(isDemo?"SIMULATED DEMO WORKSPACE":"CONNECTED WORKSPACE"):"ACCESS NOT CONNECTED"}</span><button className="icon-btn" onClick={()=>void load()} aria-label="Refresh"><RefreshCw size={17}/></button></div></div>

  {real&&<div className="org-banner"><div className="org-banner-icon"><Building2 size={22}/></div><div><small>ACTIVE ORGANISATION</small><b>{orgName}</b><span>{isDemo?"Synthetic training workspace · changes affect demo records only.":`Private investigations · ${role||"member"} access.`}</span></div><BadgeCheck size={20}/></div>}

  {real&&<div className="org-stats">
   <div className="org-stat"><span><ClipboardList size={17}/>Active investigations</span><b>{stats.open}</b><small>Open or in progress</small></div>
   <div className="org-stat"><span><FileSearch size={17}/>Awaiting review</span><b>{stats.review}</b><small>Needs review and assignment</small></div>
   <div className="org-stat"><span><Activity size={17}/>Monitoring</span><b>{stats.monitoring}</b><small>Follow-up required</small></div>
   <div className="org-stat"><span><CheckCircle2 size={17}/>Resolved</span><b>{stats.closed}</b><small>Demo or organisation records</small></div>
  </div>}

  {real&&<nav className="workspace-tabs" aria-label="Organisation workspace sections"><button className={workspaceView==="overview"?"workspace-tab active":"workspace-tab"} onClick={()=>{setWorkspaceView("overview");setSelected(null);}}><Activity size={16}/> Overview</button><button className={workspaceView==="intake"?"workspace-tab active":"workspace-tab"} onClick={()=>{setWorkspaceView("intake");setSelected(null);}}><Inbox size={16}/> Incident intake <span>{available.length}</span></button><button className={workspaceView==="investigations"?"workspace-tab active":"workspace-tab"} onClick={()=>{setWorkspaceView("investigations");setSelected(null);}}><ClipboardList size={16}/> Investigations <span>{items.length}</span></button></nav>}

  {real&&isDemo&&<section className="panel demo-stories"><div className="panel-head"><div><span className="eyebrow">CURATED SYNTHETIC WALKTHROUGHS</span><h3>Two operational case stories</h3><p>The national sample map is a cold-start and QA harness. Open either case to follow a complete maintenance workflow.</p></div><span className="sample-tag">NOT LIVE INCIDENTS</span></div><div className="demo-story-grid">{items.filter(item=>item.incident?.category==="blocked_drainage"&&item.incident?.state==="Enugu").slice(0,1).map(item=><button className="demo-story-card" key={item.id} onClick={()=>{setWorkspaceView("investigations");setSelected(item);setNotes(item.internal_notes||"");}}><span className="demo-story-kicker">DRAINAGE MAINTENANCE · ENUGU</span><b>{item.incident?.title}</b><p>Inspect the evidence, review a prior maintenance intervention and examine a simulated recurrence.</p><span>Open drainage case <ArrowRight size={14}/></span></button>)}{items.filter(item=>item.incident?.category==="waste_dumping"&&item.incident?.state==="Rivers").slice(0,1).map(item=><button className="demo-story-card" key={item.id} onClick={()=>{setWorkspaceView("investigations");setSelected(item);setNotes(item.internal_notes||"");}}><span className="demo-story-kicker">WASTE REMOVAL · PORT HARCOURT</span><b>{item.incident?.title}</b><p>Review a collection assignment, its completion record and the simulated follow-up evidence.</p><span>Open waste case <ArrowRight size={14}/></span></button>)}</div><p className="demo-story-note">All case events and follow-up observations are synthetic. They demonstrate application behaviour, not real environmental conditions or completed public works.</p></section>}

  {real&&workspaceView==="overview"&&<section className="org-overview">
   <div className="panel org-overview-intro"><div><span className="eyebrow">OPERATIONS AT A GLANCE</span><h3>What needs attention?</h3><p>Start with incoming incidents awaiting review, then continue active investigations and record field activity.</p></div><button className="button button-primary" onClick={()=>setWorkspaceView("intake")}>Review incoming incidents <ArrowRight size={15}/></button></div>
   <div className="org-overview-grid">
    <section className="panel org-overview-list"><div className="panel-head"><div><h3>Incoming incidents</h3><p>{stats.review} awaiting human review</p></div><button className="text-button" onClick={()=>setWorkspaceView("intake")}>Open intake <ArrowRight size={14}/></button></div>
     {available.filter(x=>x.publication_status==="pending_review").slice(0,4).length===0?<div className="org-empty">No incidents are currently marked as awaiting review.</div>:available.filter(x=>x.publication_status==="pending_review").slice(0,4).map(incident=><button className="org-incident" key={incident.id} onClick={()=>setWorkspaceView("intake")}><div className="org-incident-top"><span className="org-id">{incident.is_demo?"SIMULATED DATA":"COMMUNITY INCIDENT"}</span><span className="org-priority priority-medium">Pending review</span></div><b>{incident.title}</b><p>{incident.location_label||"Location pending"}, {incident.state||"Nigeria"} · {labels[incident.category]||incident.category}</p></button>)}
    </section>
    <section className="panel org-overview-list"><div className="panel-head"><div><h3>Active investigations</h3><p>{stats.open} open or in progress</p></div><button className="text-button" onClick={()=>setWorkspaceView("investigations")}>Open queue <ArrowRight size={14}/></button></div>
     {items.filter(x=>["open","in_progress","monitoring"].includes(x.investigation_status)).slice(0,4).length===0?<div className="org-empty">No active investigations in this workspace.</div>:items.filter(x=>["open","in_progress","monitoring"].includes(x.investigation_status)).slice(0,4).map(item=><button className="org-incident" key={item.id} onClick={()=>{setWorkspaceView("investigations");setSelected(item);setNotes(item.internal_notes||"");}}><div className="org-incident-top"><span className="org-id">{item.is_demo?"SIMULATED · ":""}{item.incident?.id?.slice(0,8)||"INCIDENT"}</span><em className={"investigation-state state-"+item.investigation_status}>{item.investigation_status.replaceAll("_"," ")}</em></div><b>{item.incident?.title||"Incident record"}</b><p>{item.incident?.location_label||"Location pending"}, {item.incident?.state||"Nigeria"} · {labels[item.incident?.category||""]||item.incident?.category}</p></button>)}
    </section>
   </div>
   <p className="org-overview-note"><ShieldAlert size={15}/> “Awaiting review” counts only incident candidates whose publication status is pending_review. It does not represent all new observations or prove that a report has been independently verified.</p>
  </section>}
  {real&&workspaceView==="investigations"&&<div className="org-content">
   <section className="panel org-queue"><div className="panel-head"><div><h3>Investigation queue</h3><p>{items.length} records · latest updates first</p></div><span className="queue-indicator"><i/>{loading?"Refreshing":"Connected"}</span></div><label className="queue-search"><Search size={16}/><input value={queueQuery} onChange={e=>setQueueQuery(e.target.value)} placeholder="Search incidents, locations or categories" aria-label="Search investigations"/></label>
    <div className="org-filter-row"><label>City / state<select value={stateFilter} onChange={e=>setStateFilter(e.target.value)}><option>All cities</option>{states.map(s=><option key={s}>{s}</option>)}</select></label><label>Workflow<select value={categoryFilter} onChange={e=>setCategoryFilter(e.target.value)}><option>All workflows</option>{Object.entries(labels).map(([key,value])=><option key={key} value={key}>{value}</option>)}</select></label></div>
    {filteredItems.length===0?<div className="org-empty">{items.length===0?"No investigations have been opened by this organisation yet.":"No investigations match this search."}</div>:filteredItems.map(item=><button key={item.id} className={"org-incident "+(selected?.id===item.id?"selected":"")} onClick={()=>{setSelected(item);setNotes(item.internal_notes||"");}}>
     <div className="org-incident-top"><span className="org-id">{item.is_demo?"SIMULATED · ":""}{item.incident?.id?.slice(0,8)||"INCIDENT"}</span><span className={"org-priority "+((item.incident?.priority_score||0)>=75?"priority-high":"priority-medium")}>{item.incident?.priority_score??"—"} priority</span></div>
     <b>{item.incident?.title||"Incident record"}</b><p>{item.incident?.summary||"No incident summary provided."}</p>
     <div className="org-incident-meta"><span><MapPin size={13}/>{item.incident?.location_label||"Location pending"}, {item.incident?.state||"Nigeria"}</span><span>{labels[item.incident?.category||""]||item.incident?.category}</span><em className={"investigation-state state-"+item.investigation_status}>{item.investigation_status.replaceAll("_"," ")}</em></div>
    </button>)}
   </section>
   <aside className={"panel org-detail "+(selected?"org-detail-open":"")}>
    {selected?<><div className="casefile-top"><button type="button" className="button button-outline casefile-back" onClick={()=>setSelected(null)}>← Back to queue</button><span className="eyebrow">CASE FILE · {selected.incident?.id.slice(0,8)}</span></div><div className="eyebrow">INVESTIGATION DETAIL</div><h3>{selected.incident?.title}</h3><p className="org-detail-summary">{selected.incident?.summary||"No incident summary has been provided."}</p><div className="casefile-meta"><span><small>LOCATION</small><b>{selected.incident?.location_label||"Location pending"} · {selected.incident?.state||"Nigeria"}</b></span><span><small>CATEGORY</small><b>{labels[selected.incident?.category||""]||selected.incident?.category}</b></span><span><small>FIRST LOGGED</small><b>{new Date(selected.incident?.created_at||Date.now()).toLocaleDateString()}</b></span></div><div className="detail-pair"><span>Priority score</span><b>{selected.incident?.priority_score??"Not scored"}</b></div>{selected.incident?.priority_breakdown&&Object.keys(selected.incident.priority_breakdown).length>0?<div className="priority-breakdown"><h4>Priority components</h4>{Object.entries(selected.incident.priority_breakdown).map(([key,value])=><div className="priority-component" key={key}><span><b>{key.replaceAll("_"," ")}</b><small>{value.basis}</small></span><em>{value.score}/100 · {Math.round(value.weight*100)}%</em></div>)}<p>Prototype triage index, not a calibrated probability, hazard forecast or official risk rating.</p></div>:<p className="priority-disclaimer">Priority is illustrative for this sample record. Live triage components appear after the AI pipeline is configured.</p>}<div className="detail-pair"><span>Publication</span><b>{selected.incident?.publication_status?.replaceAll("_"," ")}</b></div><div className="detail-pair"><span>Current status</span><b>{selected.investigation_status.replaceAll("_"," ")}</b></div>
<IncidentOperations incidentId={selected.incident?.id||""} investigationId={selected.id} organizationId={orgId||selected.organization_id} category={selected.incident?.category||""} isDemo={Boolean(selected.is_demo)} canEdit={canEdit} userId={user?.id||""} evidence={evidence.map((item:any)=>({id:item.id,title:item.title,reportDetails:item.report_details||{}}))}/>
     <section className="environmental-memory">
      <div className="memory-heading"><span className="eyebrow">ENVIRONMENTAL MEMORY</span><span className="memory-count">{evidence.length} linked observation{evidence.length===1?"":"s"}</span></div>
      <h4>What do we know over time?</h4>
      <div className="memory-facts">
       <div><small>First recorded</small><b>{memory.first?memory.first.toLocaleDateString():"Not established"}</b></div>
       <div><small>Latest observation</small><b>{memory.latest?memory.latest.toLocaleDateString():"No dated evidence"}</b></div>
       <div><small>Identifiable reporters</small><b>{memory.reporters>0?memory.reporters:"Unknown"}</b></div>
      </div>
      <div className="memory-gap-head"><b>Evidence gaps</b><span>{memory.gaps.length} to address</span></div>
      {memory.gaps.length===0?<p className="memory-complete">No obvious evidence gaps were detected by these basic checks. Human review is still required.</p>:<div className="memory-gap-list">{memory.gaps.map((gap,index)=><div className="memory-gap" key={gap.title}><span>{String(index+1).padStart(2,"0")}</span><div><b>{gap.title}</b><p>{gap.detail}</p></div></div>)}</div>}
      <p className="memory-method">These are transparent completeness checks based on linked records, dates and available media. They do not establish causation, severity or whether a hazard is present.</p>
     </section>
     <section className="followup-panel">
      <div className="followup-panel-head"><div><span className="eyebrow">CONTINUE THE RECORD</span><h4>Request a follow-up observation</h4></div><span className="followup-total">{followupRequests.filter((r:any)=>r.status==="open").length} open</span></div>
      <p>Ask someone to document the current condition. Their new observation will be attached to this incident without changing the original report.</p>
      {canEdit&&<><label className="followup-prompt-label">What should the resident check?<textarea rows={3} value={followupPrompt} onChange={e=>setFollowupPrompt(e.target.value)} maxLength={500}/></label><button className="button button-primary followup-create" disabled={creatingFollowup} onClick={()=>void createFollowupRequest()}>{creatingFollowup?"Creating request…":"Create follow-up request"} <ArrowRight size={15}/></button></>}
      <div className="followup-request-list">{followupRequests.length===0?<small>No follow-up requests yet.</small>:followupRequests.map((request:any)=><div className="followup-request" key={request.id}><div><b>{request.status==="fulfilled"?"Observation received":request.status==="cancelled"?"Request cancelled":"Awaiting observation"}</b><p>{request.prompt}</p><small>{new Date(request.created_at).toLocaleString()}</small></div>{request.status==="open"&&<div className="followup-code"><code>{request.request_code}</code><button type="button" className="text-button" onClick={()=>{void navigator.clipboard?.writeText(request.request_code);setFeedback("Follow-up code copied.");}}>Copy code</button></div>}</div>)}</div>
      <small className="followup-help">Share the code with a resident. They sign in, open Report an observation, enter the code, and submit their current evidence. Do not publish private or sensitive location details.</small>
     </section>
     <div className="evidence-review"><h4>Linked observations <span>{evidence.length}</span></h4>{evidence.length===0?<p>No linked observation evidence is available for this incident yet.</p>:evidence.map((ev:any)=><div className="evidence-item" key={ev.id}><b>{ev.title}</b><p>{ev.description}</p><small>{ev.location_label||"Location pending"}, {ev.state||"Nigeria"} · {ev.status} · {ev.relationship_status||"proposed"}</small>{ev.analysis&&<div className="ai-evidence"><b>AI-assisted review · {ev.analysis.model}</b><p>{ev.analysis.result?.observed_details||"No visual summary returned."}</p><small>Suggested category: {ev.analysis.result?.suggested_category||"Unclear"} · Visible severity: {ev.analysis.result?.visible_severity||"Unclear"} · Confidence: {ev.analysis.result?.confidence_label||"Unclear"}</small><p className="ai-limitations">{(ev.analysis.result?.limitations||[]).join(" · ")}</p></div>}{ev.media?.filter((m:any)=>m.url).map((m:any,i:number)=><img key={i} src={m.url} alt="Community-submitted supporting evidence"/>)}</div>)}</div>
     <div className="event-history"><h4>Activity history <span>{events.length}</span></h4>{events.length===0?<p>No activity has been recorded yet.</p>:events.map((event:any,index:number)=><div className="event-row" key={event.created_at+index}><i/><span><b>{String(event.event_type).replaceAll("_"," ")}</b><small>{new Date(event.created_at).toLocaleString()} · {event.details?.simulated?"Demo record":"Workspace activity"}</small></span></div>)}</div>
     <label className="org-notes-label">Investigation notes<textarea rows={4} value={notes} onChange={e=>setNotes(e.target.value)} placeholder="Record what has been checked, what remains uncertain, and the next action."/></label>
     {canEdit?<div className="org-actions"><button className="button button-primary" onClick={()=>void save(selected,"in_progress")}>Start / continue</button><button className="button button-outline" onClick={()=>void assignToMe(selected)}>Assign to me</button><button className="button button-outline" onClick={()=>void save(selected,"monitoring")}>Monitor</button><button className="button button-outline" onClick={()=>void save(selected,"resolved")}>Resolve</button></div>:<p className="demo-explainer">Your organisation role is view-only. Ask an administrator to grant investigator access.</p>}
    </>:<div className="org-detail-empty"><div><FileSearch size={24}/></div><h3>Select an investigation</h3><p>Open a queue item to inspect its linked reports, AI notes, evidence and activity context.</p></div>}
   </aside>
  </div>}

  {real&&workspaceView==="intake"&&<section className="panel org-available"><div className="panel-head"><div><h3><Inbox size={16}/> Incident intake</h3><p>{filteredAvailable.length} matching public or review-pending incidents not yet assigned to this organisation.</p></div><span className="queue-indicator">Multi-city intake</span></div>
   <div className="org-filter-row"><label>City / state<select value={stateFilter} onChange={e=>setStateFilter(e.target.value)}><option>All cities</option>{states.map(s=><option key={s}>{s}</option>)}</select></label><label>Workflow<select value={categoryFilter} onChange={e=>setCategoryFilter(e.target.value)}><option>All workflows</option>{Object.entries(labels).map(([key,value])=><option key={key} value={key}>{value}</option>)}</select></label></div>
   {filteredAvailable.length===0?<div className="org-empty">No unassigned incident candidates are available right now.</div>:<div className="available-grid">{filteredAvailable.map(incident=><article className="available-card" key={incident.id}><div className="org-incident-top"><span className="org-id">{incident.is_demo?"SIMULATED DATA":"COMMUNITY INCIDENT"}</span><span className={"org-priority "+(incident.publication_status==="pending_review"?"priority-medium":"priority-high")}>{incident.publication_status.replaceAll("_"," ")}</span></div><b>{incident.title}</b><p>{incident.summary}</p><div className="org-incident-meta"><span><MapPin size={13}/>{incident.location_label||"Location pending"}, {incident.state||"Nigeria"}</span><span>{labels[incident.category]||incident.category}</span></div>{canEdit&&<button className="button button-outline" onClick={()=>void claimIncident(incident)}>Open investigation <ArrowRight size={14}/></button>}</article>)}</div>}
  </section>}

  {!real&&<div className="panel demo-entry"><div className="demo-entry-icon"><Sparkles size={22}/></div><div><div className="eyebrow">NATIONAL DEMONSTRATION DATASET</div><h3>Explore the full investigation workflow</h3><p>Enter the shared read/write demo workspace to inspect 37 synthetic incident files, 74 linked sample observations and organisation workflows across Nigeria. Changes affect demo records only.</p></div><button className="button button-primary" disabled={joining} onClick={()=>void joinDemo()}>{joining?"Connecting…":"Enter demo workspace"} <ArrowRight size={15}/></button></div>}

  {(!real||isDemo)&&<div className="panel org-access-request"><div><div className="eyebrow">ORGANISATION ACCESS</div><h3>Request a real organisation workspace</h3><p>Submit your organisation for platform review. Approval creates an organisation and an administrator membership; demo access does not count as verification.</p></div><form onSubmit={submitRequest}>
    <label>Organisation name<input required value={requestName} onChange={e=>setRequestName(e.target.value)} placeholder="e.g. Delta State Environmental Network"/></label>
    <div className="two-fields"><label>Organisation type<select value={requestType} onChange={e=>setRequestType(e.target.value)}><option>Environmental NGO</option><option>Government agency</option><option>Research institution</option><option>Community organisation</option><option>Emergency response team</option></select></label><label>Primary state<select value={requestState} onChange={e=>setRequestState(e.target.value)}>{states.map(s=><option key={s}>{s}</option>)}</select></label></div>
    <label>Your role in the organisation<input value={requestRole} onChange={e=>setRequestRole(e.target.value)} placeholder="e.g. Programme coordinator"/></label>
    <label>Additional context<textarea rows={3} value={requestMsg} onChange={e=>setRequestMsg(e.target.value)} placeholder="Describe the organisation and why it needs investigation access."/></label><button className="button button-primary" disabled={!requestName.trim()}>Submit access request <ArrowRight size={15}/></button>
   </form></div>}

  {myRequests.length>0&&<section className="panel request-history"><div className="panel-head"><div><h3>Your organisation requests</h3><p>Approval is reviewed by a platform administrator.</p></div></div>{myRequests.map(r=><div className="request-row" key={r.id}><span><b>{r.organization_name}</b><small>{r.organization_type} · {r.state} · {new Date(r.created_at).toLocaleDateString()}</small></span><em className={"request-status request-"+r.status}>{r.status}</em></div>)}</section>}

  {isAdmin&&<section className="panel admin-requests"><div className="panel-head"><div><div className="eyebrow">PLATFORM ADMINISTRATION</div><h3>Organisation access approvals</h3><p>Only approve organisations after independent identity and mandate checks.</p></div><button className="icon-btn" onClick={()=>void loadAdminRequests()} aria-label="Refresh requests"><RefreshCw size={16}/></button></div>{adminLoading?<p>Loading requests…</p>:adminRequests.length===0?<div className="org-empty">No pending organisation requests.</div>:adminRequests.map(r=><div className="admin-request-row" key={r.id}><div><b>{r.organization_name}</b><small>{r.email} · {r.organization_type} · {r.state}</small><p>{r.contact_role||"Role not specified"}{r.message?" · "+r.message:""}</p></div><div className="org-actions"><button className="button button-primary" onClick={()=>void reviewRequest(r.id,"approved")}>Approve</button><button className="button button-outline" onClick={()=>void reviewRequest(r.id,"declined")}>Decline</button></div></div>)}</section>}

  {feedback&&<div className="save-notice" role="status">{feedback}</div>}
  <div className="org-footnote"><ShieldAlert size={15}/> Synthetic records are not real-world alerts or evidence. Live community reports remain unverified until human review. AI output is advisory and cannot verify an incident.</div>
 </div>;
}
