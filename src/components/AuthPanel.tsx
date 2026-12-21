import { useState } from "react";
import type { FormEvent } from "react";
import { ArrowRight, LockKeyhole, Mail, UserRound, ShieldCheck } from "lucide-react";
import { supabase } from "../lib/supabase";
import type { User } from "@supabase/supabase-js";

export default function AuthPanel({ user, onSignOut }: { user: User | null; onSignOut: () => void }) {
  const [mode,setMode]=useState<"signin"|"signup">("signin");
  const [name,setName]=useState("");
  const [email,setEmail]=useState("");
  const [password,setPassword]=useState("");
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  const [error,setError]=useState("");
  const submit=async(e:FormEvent)=>{
    e.preventDefault(); if(!supabase||busy)return; setBusy(true);setError("");setMessage("");
    try {
      if(mode==="signup"){
        const {data,error}=await supabase.auth.signUp({email:email.trim(),password,options:{data:{display_name:name.trim()}}});
        if(error)throw error;
        setMessage(data.session?"Account created. You're signed in.":"Account created. Check your email to confirm your address, then sign in.");
      } else {
        const {error}=await supabase.auth.signInWithPassword({email:email.trim(),password});
        if(error)throw error;
        setMessage("Signed in successfully.");
      }
    } catch(e){setError(e instanceof Error?e.message:"Authentication failed. Please try again.");}
    finally{setBusy(false);}
  };
  if(user) return <div className="panel account-panel">
    <div className="account-avatar">{(user.user_metadata?.display_name||user.email||"G").slice(0,1).toUpperCase()}</div>
    <div><div className="eyebrow">SIGNED-IN ACCOUNT</div><h2>{user.user_metadata?.display_name||"GroundSignal contributor"}</h2><p>{user.email}</p></div>
    <div className="account-security"><ShieldCheck size={18}/><span><b>Registered account</b><small>Your personal reports can sync through your GroundSignal account.</small></span></div>
    <button className="button button-outline" onClick={onSignOut}>Sign out</button>
  </div>;
  return <div className="auth-layout">
    <div className="panel auth-panel">
      <div className="auth-symbol"><LockKeyhole size={22}/></div>
      <div className="eyebrow">GROUND SIGNAL ACCOUNT</div>
      <h2>{mode==="signin"?"Welcome back.":"Join the network."}</h2>
      <p>{mode==="signin"?"Sign in to view your reports and access your organisation workspace.":"Create an account to keep your reports connected to you across devices."}</p>
      <form onSubmit={submit}>
        {mode==="signup"&&<label>Display name<div className="auth-input"><UserRound size={16}/><input required minLength={2} value={name} onChange={e=>setName(e.target.value)} placeholder="Your name"/></div></label>}
        <label>Email address<div className="auth-input"><Mail size={16}/><input required type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@example.com"/></div></label>
        <label>Password<div className="auth-input"><LockKeyhole size={16}/><input required minLength={8} type="password" autoComplete={mode==="signup"?"new-password":"current-password"} value={password} onChange={e=>setPassword(e.target.value)} placeholder="At least 8 characters"/></div></label>
        <button className="button button-primary auth-submit" disabled={busy}>{busy?"Please wait…":mode==="signin"?"Sign in":"Create account"} <ArrowRight size={16}/></button>
      </form>
      {error&&<p className="form-error" role="alert">{error}</p>}{message&&<p className="auth-message" role="status">{message}</p>}
      <div className="auth-switch">{mode==="signin"?"New to GroundSignal?":"Already registered?"} <button onClick={()=>{setMode(mode==="signin"?"signup":"signin");setMessage("");setError("");}}>{mode==="signin"?"Create an account":"Sign in"}</button></div>
      {!supabase&&<p className="form-error">Supabase is not configured. Accounts are unavailable in demo mode.</p>}
    </div>
    <aside className="auth-side"><ShieldCheck size={25}/><h3>Your reports. Your account. Your community.</h3><p>Registered contributors can access their report history from another device. One-time reports can still be submitted without creating an account.</p></aside>
  </div>;
}
