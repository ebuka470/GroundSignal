import { createClient } from "npm:@supabase/supabase-js@2";
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS"};
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,"Content-Type":"application/json"}});
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(req.method!=="POST")return json({error:"Method not allowed"},405);
 try{
  const url=Deno.env.get("SUPABASE_URL")!;const anon=Deno.env.get("SUPABASE_ANON_KEY")??Deno.env.get("SUPABASE_PUBLISHABLE_KEY")!;const service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const authHeader=req.headers.get("Authorization")??"";const token=authHeader.replace(/^Bearer\s+/i,"");if(!token||token===authHeader)return json({error:"Authentication required"},401);
  const userClient=createClient(url,anon,{global:{headers:{Authorization:authHeader}},auth:{persistSession:false}});const {data:userData,error:userError}=await userClient.auth.getUser(token);
  if(userError||!userData.user)return json({error:"Invalid session"},401);
  const user=userData.user;const db=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});const body=await req.json();const action=String(body.action??"");
  if(action==="join_demo"){
   const {data:org,error:orgError}=await db.from("organizations").select("id,name").eq("is_demo",true).limit(1).maybeSingle();if(orgError||!org)return json({error:"The demo workspace is not available."},404);
   const {data:existing}=await db.from("memberships").select("role").eq("organization_id",org.id).eq("user_id",user.id).maybeSingle();const role=existing?.role??"investigator";
   if(!existing){const {error}=await db.from("memberships").insert({organization_id:org.id,user_id:user.id,role});if(error)return json({error:error.message},500);}
   return json({ok:true,organization_id:org.id,organization_name:org.name,role,simulated:true});
  }
  if(user.app_metadata?.platform_role!=="admin")return json({error:"Platform administrator access required."},403);
  if(action==="list_requests"){
   const {data,error}=await db.from("organization_access_requests").select("id,user_id,organization_name,organization_type,state,contact_role,message,status,created_at").eq("status","pending").order("created_at",{ascending:true});if(error)return json({error:error.message},500);
   const requests=await Promise.all((data??[]).map(async(r)=>{const {data:account}=await db.auth.admin.getUserById(r.user_id);return {...r,email:account.user?.email??"Email unavailable"};}));return json({requests});
  }
  if(action==="review_request"){
   const requestId=String(body.request_id??"");const decision=String(body.decision??"");if(!requestId||!["approved","declined"].includes(decision))return json({error:"A request ID and approved/declined decision are required."},400);
   const {data:request,error:requestError}=await db.from("organization_access_requests").select("*").eq("id",requestId).eq("status","pending").maybeSingle();if(requestError||!request)return json({error:"Pending access request not found."},404);
   if(decision==="declined"){const {error}=await db.from("organization_access_requests").update({status:"declined",reviewed_at:new Date().toISOString()}).eq("id",requestId);if(error)return json({error:error.message},500);return json({ok:true,status:"declined"});}
   const {data:org,error:orgError}=await db.from("organizations").insert({name:request.organization_name,organization_type:request.organization_type,state:request.state,verification_status:"unverified",is_demo:false}).select("id").single();
   if(orgError||!org)return json({error:orgError?.message??"Could not create organisation."},500);
   const {error:memberError}=await db.from("memberships").insert({organization_id:org.id,user_id:request.user_id,role:"administrator"});if(memberError){await db.from("organizations").delete().eq("id",org.id);return json({error:memberError.message},500);}
   const {error:updateError}=await db.from("organization_access_requests").update({status:"approved",reviewed_at:new Date().toISOString()}).eq("id",requestId);if(updateError)return json({error:updateError.message,organization_created:true},500);
   return json({ok:true,status:"approved",organization_id:org.id});
  }
  return json({error:"Unknown action."},400);
 }catch(error){return json({error:error instanceof Error?error.message:"Unexpected server error."},500);}
});