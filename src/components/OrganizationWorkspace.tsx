import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import { Activity, ArrowRight, BadgeCheck, Building2, CheckCircle2, ClipboardList, FileSearch, MapPin, RefreshCw, ShieldAlert } from "lucide-react";
import type { User } from "@supabase/supabase-js";
import { supabase } from "../lib/supabase";

type Incident = { id:string; title:string; summary:string; category:string; location_label:string; state:string; status:string; priority_score:number|null; created_at:string; publication_status:string };
type WorkItem = { id:string; organization_id:string; assignee_id:string|null; investigation_status:string; internal_notes:string|null; incident:Incident|null; organization?:{id:string;name:string;organization_type:string|null;state:string|null} };
const sample:WorkItem[]=[
 {id:"demo-1",organization_id:"demo",assignee_id:null,investigation_status:"open",internal_notes:"Check whether the obstruction is affecting water flow. Confirm with a field visit before classifying impact.",incident:{id:"GS-OPS-104",title:"Drainage obstruction reported near Effurun roundabout",summary:"Three separate community observations describe refuse accumulation around a drainage channel. Current evidence supports an obstruction report; downstream impact remains unconfirmed.",category:"blocked_drainage",location_label:"Effurun",state:"Delta",status:"open",priority_score:82,created_at:"2026-12-21T09:20:00Z",publication_status:"pending_review"}},
 {id:"demo-2",organization_id:"demo",assignee_id:null,investigation_status:"in_progress",internal_notes:"Awaiting a second independent source.",incident:{id:"GS-OPS-103",title:"Standing water along Warri-Sapele road",summary:"Reports indicate persistent standing water after rainfall. No verified cause or road-closure information.",category:"flooding",location_label:"Warri-Sapele Road",state:"Delta",status:"open",priority_score:74,created_at:"2026-12-20T15:10:00Z",publication_status:"published"}},
 {id:"demo-3",organization_id:"demo",assignee_id:null,investigation_status:"monitoring",internal_notes:"Community update received. Continue monitoring after the next rainfall.",incident:{id:"GS-OPS-099",title:"Refuse accumulation at residential junction",summary:"A visible refuse accumulation has been reported. Extent and responsible service provider have not been established.",category:"waste_dumping",location_label:"Asaba",state:"Delta",status:"monitoring",priority_score:56,created_at:"2026-12-18T11:45:00Z",publication_status:"published"}},
 {id:"demo-4",organization_id:"demo",assignee_id:null,investigation_status:"resolved",internal_notes:"Illustrative closure after a simulated follow-up.",incident:{id:"GS-OPS-091",title:"Erosion concern near a local waterway",summary:"Pilot example used to demonstrate a completed investigation record.",category:"erosion",location_label:"Yenagoa",state:"Bayelsa",status:"resolved",priority_score:41,created_at:"2026-12-15T08:05:00Z",publication_status:"published"}}
];
const labels:Record<string,string>={blocked_drainage:"Blocked drainage",flooding:"Flooding",waste_dumping:"Waste dumping",erosion:"Erosion",water_pollution:"Water pollution",damaged_infrastructure:"Damaged infrastructure"};
export default function OrganizationWorkspace({user}:{user:User|null}) {
 const [items,setItems]=useState<WorkItem[]>(sample); const [orgName,setOrgName]=useState("South-South Environmental Response Network");
 const [loading,setLoading]=useState(false); const [real,setReal]=useState(false); const [selected,setSelected]=useState<WorkItem|null>(null); const [evidence,setEvidence]=useState<any[]>([]); const [canEdit,setCanEdit]=useState(false); const [memberRole,setMemberRole]=useState<string|null>(null);
 const [notes,setNotes]=useState(""); const [requestName,setRequestName]=useState(""); const [requestType,setRequestType]=useState("Environmental NGO"); const [requestState,setRequestState]=useState("Delta"); const [requestMsg,setRequestMsg]=useState(""); const [feedback,setFeedback]=useState("");
 const load=async()=>{
  if(!supabase||!user)return;setLoading(true);
  try{
   const {data:members,error:memberError}=await supabase.from("memberships").select("organization_id,role,organizations(id,name,organization_type,state)").eq("user_id",user.id);
   if(memberError)throw memberError;
   const first=(members||[])[0] as any;
   if(!first){setReal(false);setCanEdit(false);setMemberRole(null);setItems(sample);return;}
   setOrgName(first.organizations?.name||"Organisation workspace");setMemberRole(first.role||null);setCanEdit(["administrator","investigator"].includes(first.role));
   const {data,error}=await supabase.from("investigations").select("id,organization_id,assignee_id,investigation_status,internal_notes,incident:incidents(id,title,summary,category,location_label,state,status,priority_score,created_at,publication_status)").eq("organization_id",first.organization_id).order("updated_at",{ascending:false});
   if(error)throw error;
   setItems((data||[]) as unknown as WorkItem[]);setReal(true);
  }catch(e){setFeedback(e instanceof Error?e.message:"Unable to load organisation investigations.");setReal(false);}
  finally{setLoading(false);}
 };
 useEffect(()=>{void load();},[user?.id]);
 useEffect(()=>{let active=true; const incidentId=selected?.incident?.id; if(!incidentId||!real||!supabase){setEvidence([]);return;} (async()=>{const {data,error}=await supabase!.from("incident_observations").select("match_score,relationship_status,observation:observations(id,title,description,location_label,state,status,created_at,observation_media(id,storage_path,media_type))").eq("incident_id",incidentId); if(error){if(active)setFeedback(error.message);return;} const rows=await Promise.all((data||[]).map(async(row:any)=>{const obs=Array.isArray(row.observation)?row.observation[0]:row.observation; const media=await Promise.all((obs?.observation_media||[]).map(async(m:any)=>{const {data:signed}=await supabase!.storage.from("observation-evidence").createSignedUrl(m.storage_path,900);return {url:signed?.signedUrl||"",type:m.media_type||"image"};})); return {...obs,match_score:row.match_score,relationship_status:row.relationship_status,media};})); if(active)setEvidence(rows);})(); return ()=>{active=false};},[selected?.incident?.id,real]);
 const stats=useMemo(()=>({open:items.filter(x=>["open","in_progress"].includes(x.investigation_status)).length,review:items.filter(x=>x.investigation_status==="open").length,monitoring:items.filter(x=>x.investigation_status==="monitoring").length,closed:items.filter(x=>x.investigation_status==="resolved").length}),[items]);
 const save=async(item:WorkItem,status:string)=>{
  if(!supabase||!real||!canEdit)return;
  const {error}=await supabase.from("investigations").update({investigation_status:status,internal_notes:notes.trim()||item.internal_notes,updated_at:new Date().toISOString()}).eq("id",item.id);
  if(error){setFeedback(error.message);return;}
  if(item.incident?.id){const event=await supabase.from("incident_events").insert({incident_id:item.incident.id,actor_id:user?.id,event_type:"investigation_status_changed",details:{investigation_status:status,notes_updated:Boolean(notes.trim())}}); if(event.error)setFeedback("Investigation updated, but the activity event could not be recorded.");else setFeedback("Investigation updated and activity recorded.");}
  else setFeedback("Investigation updated.");setSelected(null);await load();
 };
 const assignToMe=async(item:WorkItem)=>{if(!supabase||!real||!canEdit)return;const {error}=await supabase.from("investigations").update({assignee_id:user?.id,updated_at:new Date().toISOString()}).eq("id",item.id);if(error){setFeedback(error.message);return;}if(item.incident?.id)await supabase.from("incident_events").insert({incident_id:item.incident.id,actor_id:user?.id,event_type:"investigation_assigned",details:{assignee_id:user?.id}});setFeedback("Investigation assigned to your account.");setSelected(null);await load();};
 const request=async(e:FormEvent)=>{
  e.preventDefault();if(!supabase||!user)return;setFeedback("");
  const {error}=await supabase.from("organization_access_requests").insert({user_id:user.id,organization_name:requestName.trim(),organization_type:requestType,state:requestState,message:requestMsg.trim()||null});
  if(error){setFeedback(error.message);return;}setFeedback("Request submitted. Organisation access will remain restricted until reviewed and membership is granted.");
  setRequestName("");setRequestMsg("");
 };
 return <div className="org-workspace">
  <div className="page-heading"><div><div className="eyebrow">OPERATIONS WORKSPACE</div><h1>Investigations</h1><p>Review evidence, coordinate field assessment, and keep decisions traceable.</p></div><div className="org-heading-actions"><span className={real?"connected-tag":"sample-tag"}>{real?"CONNECTED WORKSPACE":"SIMULATED PILOT DATA"}</span><button className="icon-btn" onClick={()=>void load()} aria-label="Refresh"><RefreshCw size={17}/></button></div></div>
  <div className="org-banner"><div className="org-banner-icon"><Building2 size={22}/></div><div><small>ACTIVE ORGANISATION</small><b>{orgName}</b><span>{real?`Private investigations · ${memberRole||"member"} access.`:"Illustrative workspace preview · No organisation membership detected."}</span></div><BadgeCheck size={20}/></div>
  <div className="org-stats">
   <div className="org-stat"><span><ClipboardList size={17}/>Active investigations</span><b>{stats.open}</b><small>Open or in progress</small></div>
   <div className="org-stat"><span><FileSearch size={17}/>Awaiting review</span><b>{stats.review}</b><small>Needs investigator attention</small></div>
   <div className="org-stat"><span><Activity size={17}/>Monitoring</span><b>{stats.monitoring}</b><small>Follow-up required</small></div>
   <div className="org-stat"><span><CheckCircle2 size={17}/>Resolved</span><b>{stats.closed}</b><small>Closed investigation records</small></div>
  </div>
  <div className="org-content">
   <section className="panel org-queue"><div className="panel-head"><div><h3>Investigation queue</h3><p>{items.length} records · sorted by latest update</p></div><span className="queue-indicator"><i/> {loading?"Refreshing":"Queue view"}</span></div>
    {items.length===0?<div className="org-empty">No investigations have been assigned to this organisation yet.</div>:items.map(item=><button key={item.id} className={"org-incident "+(selected?.id===item.id?"selected":"")} onClick={()=>{setSelected(item);setNotes(item.internal_notes||"");}}>
     <div className="org-incident-top"><span className="org-id">{item.incident?.id||"INCIDENT"}</span><span className={"org-priority "+((item.incident?.priority_score||0)>=75?"priority-high":"priority-medium")}>{item.incident?.priority_score??"—"} priority</span></div>
     <b>{item.incident?.title||"Incident record"}</b><p>{item.incident?.summary||"No incident summary provided."}</p>
     <div className="org-incident-meta"><span><MapPin size={13}/>{item.incident?.location_label||"Location pending"}, {item.incident?.state||"Nigeria"}</span><span>{labels[item.incident?.category||""]||item.incident?.category}</span><em className={"investigation-state state-"+item.investigation_status}>{item.investigation_status.replaceAll("_"," ")}</em></div>
    </button>)}
   </section>
   <aside className="panel org-detail">
    {selected?<><div className="eyebrow">INVESTIGATION DETAIL</div><h3>{selected.incident?.title}</h3><p className="org-detail-summary">{selected.incident?.summary}</p><div className="detail-pair"><span>Priority score</span><b>{selected.incident?.priority_score??"Not scored"}</b></div><div className="detail-pair"><span>Publication</span><b>{selected.incident?.publication_status||"Internal"}</b></div><div className="detail-pair"><span>Current status</span><b>{selected.investigation_status.replaceAll("_"," ")}</b></div><div className="evidence-review"><h4>Linked observations <span>{evidence.length}</span></h4>{evidence.length===0?<p>No linked observation evidence is available for this incident yet.</p>:evidence.map((ev:any)=><div className="evidence-item" key={ev.id}><b>{ev.title}</b><p>{ev.description}</p><small>{ev.location_label||"Location pending"}, {ev.state||"Nigeria"} · {ev.status} · Match {ev.match_score==null?"not scored":Math.round(Number(ev.match_score)*100)+"%"}</small>{ev.media?.filter((m:any)=>m.url).map((m:any,i:number)=><img key={i} src={m.url} alt="Community-submitted supporting evidence"/>)}</div>)}</div><label className="org-notes-label">Investigation notes<textarea rows={5} value={notes} onChange={e=>setNotes(e.target.value)} placeholder="Record what has been checked, what remains uncertain, and the next action."/></label>
     {real&&canEdit?<div className="org-actions"><button className="button button-primary" onClick={()=>void save(selected,"in_progress")}>Start / continue</button><button className="button button-outline" onClick={()=>void assignToMe(selected)}>Assign to me</button><button className="button button-outline" onClick={()=>void save(selected,"monitoring")}>Monitor</button><button className="button button-outline" onClick={()=>void save(selected,"resolved")}>Resolve</button></div>:<p className="demo-explainer">{real?"Your organisation role is view-only. Ask an administrator to grant investigator access.":"Actions are disabled in the simulated preview. A verified organisation membership is required to write to live investigations."}</p>}
    </>:<div className="org-detail-empty"><div><FileSearch size={24}/></div><h3>Select an investigation</h3><p>Open a queue item to review its summary, priority context and investigation notes.</p></div>}
   </aside>
  </div>
  {!real&&<div className="panel org-access-request"><div><div className="eyebrow">ORGANISATION ACCESS</div><h3>Request an organisation workspace</h3><p>Register your organisation for review. Submitting a request does not grant access automatically.</p></div><form onSubmit={request}>
    <label>Organisation name<input required value={requestName} onChange={e=>setRequestName(e.target.value)} placeholder="e.g. Delta State Environmental Network"/></label>
    <div className="two-fields"><label>Organisation type<select value={requestType} onChange={e=>setRequestType(e.target.value)}><option>Environmental NGO</option><option>Government agency</option><option>Research institution</option><option>Community organisation</option><option>Emergency response team</option></select></label><label>Primary state<select value={requestState} onChange={e=>setRequestState(e.target.value)}>{["Abia","Akwa Ibom","Anambra","Bayelsa","Cross River","Delta","Edo","Imo","Lagos","Ogun","Ondo","Rivers"].map(s=><option key={s}>{s}</option>)}</select></label></div>
    <label>Additional context<textarea rows={3} value={requestMsg} onChange={e=>setRequestMsg(e.target.value)} placeholder="Tell us what your organisation does and why it needs access."/></label><button className="button button-primary" disabled={!requestName.trim()}>Submit access request <ArrowRight size={15}/></button>
   </form></div>}
  {feedback&&<div className="save-notice">{feedback}</div>}
  <div className="org-footnote"><ShieldAlert size={15}/> Simulated records are for interface testing only. Live investigations are visible only to authorised organisation members; AI output is advisory and does not verify an incident.</div>
 </div>;
}
