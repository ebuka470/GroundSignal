import { createClient } from "@supabase/supabase-js";
import type { Category, Observation } from "../types";

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;

export const supabase = url && key ? createClient(url, key) : null;
export const isDemoMode = !supabase;

export async function submitObservation(item: Observation, evidence?: File, reporterId: string | null = null, followupCode?: string): Promise<{ id: string; warning?: string }> {
  if (followupCode?.trim() && !reporterId) throw new Error("Sign in before submitting a requested follow-up observation.");
  if (evidence && !["image/jpeg","image/png","image/webp"].includes(evidence.type)) throw new Error("Only JPG, PNG and WebP photos are supported.");
  if (evidence && evidence.size > 10 * 1024 * 1024) throw new Error("Photos must be 10 MB or smaller.");
  // Guest reports stay local to this browser; only signed-in reports are sent to Supabase.
  if (!reporterId || !supabase) return { id: item.id };
  const id = crypto.randomUUID();
  const categoryMap: Record<Category, string> = {
    "Flooding": "flooding",
    "Blocked drainage": "blocked_drainage",
    "Waste dumping": "waste_dumping",
    "Erosion": "erosion",
    "Water pollution": "water_pollution",
    "Damaged infrastructure": "damaged_infrastructure"
  };
  const { error } = await supabase.from("observations").insert({
    id, reporter_id: reporterId, title: item.title, description: item.description,
    category: categoryMap[item.category], location_label: item.location,
    report_details: item.reportDetails ?? {},
    state: item.state, status: "submitted", source: "community"
  });
  if (error) throw new Error(error.message);
  let warning: string | undefined;
  if (evidence) {
    const extension = evidence.type === "image/png" ? "png" : evidence.type === "image/webp" ? "webp" : "jpg";
    const path = `observations/${id}/${crypto.randomUUID()}.${extension}`;
    const upload = await supabase.storage.from("observation-evidence").upload(path, evidence, {
      contentType: evidence.type, upsert: false
    });
    if (upload.error) {
      warning = "Report saved, but the photo upload failed.";
    } else {
      const media = await supabase.from("observation_media").insert({
        observation_id: id, storage_path: path, media_type: evidence.type
      });
      if (media.error) warning = "Report and photo uploaded, but the evidence link needs attention.";
    }
  }
  if (followupCode?.trim() && reporterId) {
    const linked = await supabase.rpc("fulfil_incident_followup", {
      p_request_code: followupCode.trim(),
      p_observation_id: id
    });
    if (linked.error) {
      warning = [warning, "Observation saved, but it could not be attached to that follow-up request: " + linked.error.message].filter(Boolean).join(" ");
    }
  } else if (evidence && reporterId) {
    const ai = await supabase.functions.invoke("analyse-observation", { body: { observation_id: id } });
    if (ai.error) {
      let detail = ai.error.message;
      const context = (ai.error as typeof ai.error & { context?: unknown }).context;
      if (context instanceof Response) {
        try {
          const payload = await context.clone().json();
          if (typeof payload?.error === "string" && payload.error.trim()) detail = payload.error;
          else if (typeof payload?.message === "string" && payload.message.trim()) detail = payload.message;
        } catch {
          // Keep the SDK error when the function response is not JSON.
        }
      }
      warning = [warning, "AI analysis did not complete: " + detail].filter(Boolean).join(" ");
    }
  }
  return { id, warning };
}
