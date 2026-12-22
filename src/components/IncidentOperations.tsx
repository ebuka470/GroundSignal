import { useCallback, useEffect, useMemo, useState } from "react";
import { CalendarClock, ClipboardCheck, Plus, RotateCcw, Save } from "lucide-react";
import { supabase } from "../lib/supabase";

type EvidenceOption = { id: string; title: string; reportDetails?: Record<string, string> };
type Assignment = {
  id: string; team_name: string | null; instructions: string | null; status: string;
  due_at: string | null; assigned_to: string | null; completed_at: string | null; created_at: string;
};
type Intervention = {
  id: string; assignment_id: string | null; intervention_type: string; status: string;
  description: string; evidence_observation_id: string | null; started_at: string | null;
  completed_at: string | null; created_at: string;
};

type Props = {
  incidentId: string;
  investigationId: string;
  organizationId: string;
  category: string;
  isDemo: boolean;
  canEdit: boolean;
  userId: string;
  evidence: EvidenceOption[];
};

const drainageFields = [
  { key: "obstruction_type", label: "Visible obstruction", options: ["Mixed refuse", "Silt or sediment", "Vegetation", "Structural damage", "Not established"] },
  { key: "flow_condition", label: "Observed flow condition", options: ["Appears blocked", "Restricted flow", "Visible flow", "Not observed"] },
  { key: "water_presence", label: "Visible water", options: ["Standing water visible", "No standing water visible", "Not established"] },
  { key: "access_condition", label: "Inspection access", options: ["Accessible from public area", "Restricted access", "Not established"] }
];
const dumpingFields = [
  { key: "waste_type", label: "Visible waste type", options: ["Mixed household waste", "Construction debris", "Organic waste", "Bulky items", "Not established"] },
  { key: "site_context", label: "Site context", options: ["Roadside", "Open space", "Drainage edge", "Waterfront", "Other / unclear"] },
  { key: "collection_state", label: "Collection status", options: ["Not assessed", "Removal requested", "Partially cleared", "Reported clear", "Not established"] }
];
const interventionLabels: Record<string, string> = {
  drainage_inspection: "Drainage inspection",
  drainage_clearance: "Drainage clearance",
  waste_collection: "Waste collection",
  site_inspection: "Site inspection",
  other: "Other intervention"
};
const statusLabels: Record<string, string> = {
  assigned: "Assigned", in_progress: "In progress", completed: "Completed", cancelled: "Cancelled",
  planned: "Planned", unsuccessful: "Unsuccessful"
};

export default function IncidentOperations({ incidentId, investigationId, organizationId, category, isDemo, canEdit, userId, evidence }: Props) {
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [interventions, setInterventions] = useState<Intervention[]>([]);
  const [workflowDetails, setWorkflowDetails] = useState<Record<string, any>>({});
  const [detailFields, setDetailFields] = useState<Record<string, string>>({});
  const [teamName, setTeamName] = useState("");
  const [instructions, setInstructions] = useState("");
  const [dueAt, setDueAt] = useState("");
  const [assignToMe, setAssignToMe] = useState(true);
  const [interventionType, setInterventionType] = useState(category === "blocked_drainage" ? "drainage_inspection" : category === "waste_dumping" ? "waste_collection" : "site_inspection");
  const [interventionDescription, setInterventionDescription] = useState("");
  const [interventionAssignment, setInterventionAssignment] = useState("");
  const [interventionEvidence, setInterventionEvidence] = useState("");
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [recurrenceNote, setRecurrenceNote] = useState("");

  const fields = useMemo(() => category === "blocked_drainage" ? drainageFields : category === "waste_dumping" ? dumpingFields : [], [category]);

  const load = useCallback(async () => {
    if (!supabase) return;
    const [assignmentResult, interventionResult, incidentResult] = await Promise.all([
      supabase.from("incident_assignments").select("id,team_name,instructions,status,due_at,assigned_to,completed_at,created_at").eq("incident_id", incidentId).eq("organization_id", organizationId).order("created_at", { ascending: false }),
      supabase.from("incident_interventions").select("id,assignment_id,intervention_type,status,description,evidence_observation_id,started_at,completed_at,created_at").eq("incident_id", incidentId).eq("organization_id", organizationId).order("created_at", { ascending: false }),
      supabase.from("incidents").select("workflow_details").eq("id", incidentId).single()
    ]);
    if (assignmentResult.error) setFeedback(assignmentResult.error.message);
    else setAssignments((assignmentResult.data || []) as Assignment[]);
    if (interventionResult.error) setFeedback(interventionResult.error.message);
    else setInterventions((interventionResult.data || []) as Intervention[]);
    if (incidentResult.error) setFeedback(incidentResult.error.message);
    else {
      const details = (incidentResult.data?.workflow_details || {}) as Record<string, any>;
      setWorkflowDetails(details);
      setDetailFields(details.fields || {});
    }
  }, [incidentId, organizationId]);

  useEffect(() => { void load(); }, [load]);

  const recordEvent = async (eventType: string, details: Record<string, unknown>) => {
    if (!supabase) return;
    const { error } = await supabase.from("incident_events").insert({
      incident_id: incidentId, actor_id: userId, event_type: eventType, details: { ...details, simulated: isDemo }
    });
    if (error) setFeedback("Saved, but the activity event could not be recorded: " + error.message);
  };

  const saveDetails = async () => {
    if (!supabase || !canEdit || saving) return;
    setSaving(true); setFeedback("");
    const next = {
      version: 1,
      workflow_key: category === "blocked_drainage" ? "drainage_maintenance" : category === "waste_dumping" ? "waste_removal" : "environmental_site_review",
      fields: detailFields,
      updated_at: new Date().toISOString()
    };
    const { error } = await supabase.from("incidents").update({ workflow_details: next }).eq("id", incidentId);
    if (error) setFeedback("Unable to save case details: " + error.message);
    else {
      setWorkflowDetails(next);
      await recordEvent("category_details_updated", { workflow_key: next.workflow_key });
      setFeedback("Category-specific case details saved.");
    }
    setSaving(false);
  };

  const createAssignment = async () => {
    if (!supabase || !canEdit || !teamName.trim() || saving) return;
    setSaving(true); setFeedback("");
    const { data, error } = await supabase.from("incident_assignments").insert({
      incident_id: incidentId, investigation_id: investigationId, organization_id: organizationId,
      team_name: teamName.trim(), instructions: instructions.trim() || null,
      due_at: dueAt ? new Date(dueAt).toISOString() : null,
      assigned_to: assignToMe ? userId : null, assigned_by: userId, is_demo: isDemo
    }).select("id,team_name,instructions,status,due_at,assigned_to,completed_at,created_at").single();
    if (error) setFeedback("Unable to create assignment: " + error.message);
    else {
      setAssignments(current => [data as Assignment, ...current]);
      await recordEvent("field_assignment_created", { assignment_id: data.id, team_name: teamName.trim(), assigned_to: assignToMe ? userId : null });
      setTeamName(""); setInstructions(""); setDueAt("");
      setFeedback("Field assignment created and recorded in the incident history.");
    }
    setSaving(false);
  };

  const updateAssignment = async (assignment: Assignment, status: string) => {
    if (!supabase || !canEdit || saving) return;
    setSaving(true); setFeedback("");
    const completedAt = status === "completed" ? new Date().toISOString() : null;
    const { error } = await supabase.from("incident_assignments").update({ status, completed_at: completedAt, updated_at: new Date().toISOString() }).eq("id", assignment.id);
    if (error) setFeedback("Unable to update assignment: " + error.message);
    else {
      await recordEvent("field_assignment_status_changed", { assignment_id: assignment.id, status, team_name: assignment.team_name });
      setFeedback("Assignment status updated.");
      await load();
    }
    setSaving(false);
  };

  const createIntervention = async () => {
    if (!supabase || !canEdit || !interventionDescription.trim() || saving) return;
    setSaving(true); setFeedback("");
    const now = new Date().toISOString();
    const status = "planned";
    const { data, error } = await supabase.from("incident_interventions").insert({
      incident_id: incidentId, investigation_id: investigationId, organization_id: organizationId,
      assignment_id: interventionAssignment || null, intervention_type: interventionType, status,
      description: interventionDescription.trim(), evidence_observation_id: interventionEvidence || null,
      recorded_by: userId, is_demo: isDemo
    }).select("id,assignment_id,intervention_type,status,description,evidence_observation_id,started_at,completed_at,created_at").single();
    if (error) setFeedback("Unable to record intervention: " + error.message);
    else {
      setInterventions(current => [data as Intervention, ...current]);
      await recordEvent("intervention_recorded", { intervention_id: data.id, intervention_type: interventionType, status, recorded_at: now });
      setInterventionDescription(""); setInterventionEvidence("");
      setFeedback("Intervention recorded. Update its status as work progresses.");
    }
    setSaving(false);
  };

  const updateIntervention = async (intervention: Intervention, status: string) => {
    if (!supabase || !canEdit || saving) return;
    setSaving(true); setFeedback("");
    const now = new Date().toISOString();
    const { error } = await supabase.from("incident_interventions").update({
      status, started_at: status === "in_progress" ? (intervention.started_at || now) : intervention.started_at,
      completed_at: status === "completed" ? now : null, updated_at: now
    }).eq("id", intervention.id);
    if (error) setFeedback("Unable to update intervention: " + error.message);
    else {
      await recordEvent("intervention_status_changed", { intervention_id: intervention.id, intervention_type: intervention.intervention_type, status });
      setFeedback("Intervention status updated.");
      await load();
    }
    setSaving(false);
  };

  const flagRecurrence = async () => {
    if (!supabase || !canEdit || !recurrenceNote.trim() || saving) return;
    setSaving(true); setFeedback("");
    const { error } = await supabase.from("investigations").update({ investigation_status: "in_progress", updated_at: new Date().toISOString() }).eq("id", investigationId);
    if (error) setFeedback("Unable to reopen this investigation: " + error.message);
    else {
      await recordEvent("possible_recurrence_flagged", { note: recurrenceNote.trim(), requires_fresh_observation: true });
      setRecurrenceNote("");
      setFeedback("Possible recurrence recorded. Request or attach fresh community evidence before treating the condition as confirmed.");
    }
    setSaving(false);
  };

  const typeOptions = category === "blocked_drainage"
    ? ["drainage_inspection", "drainage_clearance", "site_inspection", "other"]
    : category === "waste_dumping"
      ? ["waste_collection", "site_inspection", "other"]
      : ["site_inspection", "other"];

  return <section className="ops-panel">
    <div className="ops-heading"><div><span className="eyebrow">OPERATIONAL WORKFLOW</span><h4>Assignment & intervention</h4><p>Record who is responsible, what work is planned and what evidence supports completion.</p></div><span className="ops-record-count">{assignments.length} assignments · {interventions.length} interventions</span></div>

    <div className="ops-subpanel ops-reported"><div className="ops-subheading"><div><span className="eyebrow">COMMUNITY INTAKE</span><h5>Reporter-provided details</h5></div></div>{evidence.some(item => Object.keys(item.reportDetails || {}).length > 0) ? evidence.filter(item => Object.keys(item.reportDetails || {}).length > 0).map(item => <div className="ops-reported-record" key={item.id}><b>{item.title}</b><dl>{Object.entries(item.reportDetails || {}).map(([key,value]) => <div key={key}><dt>{key.replaceAll("_"," ")}</dt><dd>{value}</dd></div>)}</dl></div>) : <p className="ops-empty">No structured category-specific details were submitted with the linked observations.</p>}<p className="ops-disclaimer">These are unverified details supplied by reporters. They are not AI-confirmed visual findings.</p></div>\n\n    {fields.length > 0 && <div className="ops-subpanel">
      <div className="ops-subheading"><div><span className="eyebrow">CATEGORY-SPECIFIC INTAKE</span><h5>{category === "blocked_drainage" ? "Drainage maintenance details" : "Waste-removal details"}</h5></div>{workflowDetails.updated_at && <small>Updated {new Date(workflowDetails.updated_at).toLocaleDateString()}</small>}</div>
      <div className="ops-fields">
        {fields.map(field => <label className="ops-field" key={field.key}>{field.label}<select value={detailFields[field.key] || field.options[field.options.length - 1]} onChange={e => setDetailFields(current => ({ ...current, [field.key]: e.target.value }))} disabled={!canEdit}>{field.options.map(option => <option key={option}>{option}</option>)}</select></label>)}
      </div>
      {canEdit && <button className="button button-outline ops-save" onClick={() => void saveDetails()} disabled={saving}><Save size={15}/> Save case details</button>}
      <p className="ops-disclaimer">These fields record what has been observed or reviewed. They do not establish engineering condition, causation or legal responsibility.</p>
    </div>}

    <div className="ops-subpanel">
      <div className="ops-subheading"><div><span className="eyebrow">RESPONSIBILITY</span><h5>Field assignments</h5></div><span className="ops-count">{assignments.filter(a => ["assigned", "in_progress"].includes(a.status)).length} active</span></div>
      {canEdit && <div className="ops-form">
        <label className="ops-field">Responsible team<input value={teamName} onChange={e => setTeamName(e.target.value)} placeholder={category === "blocked_drainage" ? "e.g. Drainage maintenance team" : "e.g. Waste collection team"}/></label>
        <label className="ops-field">Due date (optional)<input type="datetime-local" value={dueAt} onChange={e => setDueAt(e.target.value)}/></label>
        <label className="ops-field ops-wide">Work instructions<textarea rows={2} value={instructions} onChange={e => setInstructions(e.target.value)} placeholder="Describe the inspection or work expected. Avoid assumptions about what the field team will find."/></label>
        <label className="ops-check"><input type="checkbox" checked={assignToMe} onChange={e => setAssignToMe(e.target.checked)}/> Assign responsibility to my account as well</label>
        <button className="button button-primary" disabled={saving || !teamName.trim()} onClick={() => void createAssignment()}><Plus size={15}/> Create field assignment</button>
      </div>}
      <div className="ops-record-list">
        {assignments.length === 0 ? <p className="ops-empty">No field assignments recorded yet.</p> : assignments.map(assignment => <article className="ops-record" key={assignment.id}>
          <div className="ops-record-top"><b>{assignment.team_name || "Assigned investigator"}</b><span className={"ops-status ops-" + assignment.status}>{statusLabels[assignment.status] || assignment.status}</span></div>
          <p>{assignment.instructions || "No additional instructions recorded."}</p>
          <small><CalendarClock size={13}/> {assignment.due_at ? "Due " + new Date(assignment.due_at).toLocaleString() : "No due date"} · {assignment.assigned_to === userId ? "Assigned to you" : assignment.assigned_to ? "Assigned to organisation member" : "Team assignment"}</small>
          {canEdit && !["completed", "cancelled"].includes(assignment.status) && <div className="ops-inline-actions">{assignment.status === "assigned" && <button onClick={() => void updateAssignment(assignment, "in_progress")} disabled={saving}>Start work</button>}<button onClick={() => void updateAssignment(assignment, "completed")} disabled={saving}>Mark complete</button><button onClick={() => void updateAssignment(assignment, "cancelled")} disabled={saving}>Cancel</button></div>}
        </article>)}
      </div>
    </div>

    <div className="ops-subpanel">
      <div className="ops-subheading"><div><span className="eyebrow">FIELD RECORD</span><h5>Interventions & outcomes</h5></div><span className="ops-count">{interventions.filter(i => i.status === "completed").length} completed</span></div>
      {canEdit && <div className="ops-form">
        <label className="ops-field">Intervention type<select value={interventionType} onChange={e => setInterventionType(e.target.value)}>{typeOptions.map(type => <option key={type} value={type}>{interventionLabels[type]}</option>)}</select></label>
        <label className="ops-field">Related assignment<select value={interventionAssignment} onChange={e => setInterventionAssignment(e.target.value)}><option value="">No linked assignment</option>{assignments.map(a => <option key={a.id} value={a.id}>{a.team_name || "Assignment"} · {statusLabels[a.status] || a.status}</option>)}</select></label>
        <label className="ops-field ops-wide">What was done or observed?<textarea rows={3} value={interventionDescription} onChange={e => setInterventionDescription(e.target.value)} placeholder="Record the action taken, what was observed and what remains uncertain."/></label>
        <label className="ops-field ops-wide">Supporting observation (optional)<select value={interventionEvidence} onChange={e => setInterventionEvidence(e.target.value)}><option value="">No linked observation</option>{evidence.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}</select></label>
        <button className="button button-primary" disabled={saving || !interventionDescription.trim()} onClick={() => void createIntervention()}><ClipboardCheck size={15}/> Record intervention</button>
      </div>}
      <div className="ops-record-list">
        {interventions.length === 0 ? <p className="ops-empty">No intervention records yet. Completion should be recorded with supporting evidence where available.</p> : interventions.map(intervention => <article className="ops-record" key={intervention.id}>
          <div className="ops-record-top"><b>{interventionLabels[intervention.intervention_type] || intervention.intervention_type}</b><span className={"ops-status ops-" + intervention.status}>{statusLabels[intervention.status] || intervention.status}</span></div>
          <p>{intervention.description}</p>
          <small>{new Date(intervention.created_at).toLocaleString()}{intervention.completed_at ? " · Completed " + new Date(intervention.completed_at).toLocaleString() : ""}{intervention.evidence_observation_id ? " · Supporting observation linked" : " · No supporting observation linked"}</small>
          {canEdit && !["completed", "unsuccessful"].includes(intervention.status) && <div className="ops-inline-actions">{intervention.status === "planned" && <button onClick={() => void updateIntervention(intervention, "in_progress")} disabled={saving}>Start</button>}<button onClick={() => void updateIntervention(intervention, "completed")} disabled={saving}>Mark completed</button><button onClick={() => void updateIntervention(intervention, "unsuccessful")} disabled={saving}>Unsuccessful</button></div>}
        </article>)}
      </div>
    </div>

    <div className="ops-subpanel ops-recurrence">
      <div className="ops-subheading"><div><span className="eyebrow">AFTER INTERVENTION</span><h5>Recurrence monitoring</h5></div><RotateCcw size={17}/></div>
      <p>Use this when new information suggests the condition may have returned or the intervention may not have held. This records a review event; it does not create a new community observation.</p>
      {canEdit && <div className="ops-form"><label className="ops-field ops-wide">Why should this case be reviewed again?<textarea rows={2} value={recurrenceNote} onChange={e => setRecurrenceNote(e.target.value)} placeholder="Describe the new information and what evidence is still needed."/></label><button className="button button-outline" disabled={saving || !recurrenceNote.trim()} onClick={() => void flagRecurrence()}><RotateCcw size={15}/> Flag possible recurrence</button></div>}
    </div>
    {feedback && <div className="ops-feedback" role="status">{feedback}</div>}
  </section>;
}
