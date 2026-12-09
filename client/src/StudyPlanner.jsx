import React,{useEffect,useMemo,useState} from "react";
import {CalendarDays,Clock3,Plus,Trash2,BookOpen,ArrowUpRight} from "lucide-react";
import "./study-planner.css";

const DAYS=["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];

export default function StudyPlanner({api,materials=[],onOpenMaterial,onLibrary}){
 const [rows,setRows]=useState([]),[open,setOpen]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const [draft,setDraft]=useState({weekday:String(new Date().getDay()),subject:"",topic:"",startsAt:"16:00",endsAt:"17:00",resourceId:""});
 async function load(){try{setRows(await api("/study/schedule"));setError("")}catch(e){setError(e.message)}}
 useEffect(()=>{load()},[api]);
 const grouped=useMemo(()=>DAYS.map((day,i)=>({day,items:rows.filter(x=>Number(x.weekday)===i)})),[rows]);
 async function save(e){e.preventDefault();setBusy(true);setError("");try{const item=await api("/study/schedule",{method:"POST",body:JSON.stringify({...draft,weekday:Number(draft.weekday),resourceId:draft.resourceId||null})});setRows(v=>[...v,item].sort((a,b)=>Number(a.weekday)-Number(b.weekday)||String(a.starts_at).localeCompare(String(b.starts_at))));setDraft(v=>({...v,subject:"",topic:"",resourceId:""}));setOpen(false)}catch(e){setError(e.message)}finally{setBusy(false)}}
 async function remove(id){if(!window.confirm("Remove this personal study session from your timetable?"))return;try{await api(`/study/schedule/${id}`,{method:"DELETE"});setRows(v=>v.filter(x=>x.id!==id))}catch(e){setError(e.message)}}
 return <section className="study-planner panel">
  <div className="study-planner-head"><div><span className="sr-kicker"><CalendarDays size={14}/> YOUR PERSONAL STUDY CALENDAR</span><h3>Build your weekly study routine</h3><p>Choose the subjects you want to study and decide when each session fits your week.</p></div><button className="primary" type="button" onClick={()=>setOpen(v=>!v)}><Plus size={15}/>{open?"Close planner":"Add study time"}</button></div>
  {error&&<div className="alert">{error}</div>}
  {open&&<form className="study-planner-form" onSubmit={save}>
   <label className="field"><span>Study day</span><select value={draft.weekday} onChange={e=>setDraft(v=>({...v,weekday:e.target.value}))}>{DAYS.map((d,i)=><option value={i} key={d}>{d}</option>)}</select></label>
   <label className="field"><span>Subject</span><input required maxLength="100" value={draft.subject} onChange={e=>setDraft(v=>({...v,subject:e.target.value}))} placeholder="e.g. Biology"/></label>
   <label className="field"><span>Topic (optional)</span><input maxLength="180" value={draft.topic} onChange={e=>setDraft(v=>({...v,topic:e.target.value}))} placeholder="e.g. Cell structure"/></label>
   <label className="field"><span>Start time</span><input required type="time" value={draft.startsAt} onChange={e=>setDraft(v=>({...v,startsAt:e.target.value}))}/></label>
   <label className="field"><span>End time</span><input required type="time" value={draft.endsAt} onChange={e=>setDraft(v=>({...v,endsAt:e.target.value}))}/></label>
   <label className="field study-planner-resource"><span>Link a learning resource (optional)</span><select value={draft.resourceId} onChange={e=>setDraft(v=>({...v,resourceId:e.target.value}))}><option value="">Choose later in Study Room</option>{materials.map(m=><option key={m.id} value={m.id}>{m.subject} · {m.title}</option>)}</select></label>
   <div className="study-planner-form-actions"><button type="button" className="secondary" onClick={()=>setOpen(false)}>Cancel</button><button className="primary" disabled={busy}>{busy?"Saving…":"Save to my calendar"}</button></div>
  </form>}
  <div className="study-week-grid">{grouped.map(({day,items})=><article className={`study-day-card ${items.length?"has-study":"is-empty"}`} key={day}><div className="study-day-head"><b>{day}</b><span>{items.length} session{items.length===1?"":"s"}</span></div>{items.length?items.map(x=><div className="study-calendar-event" key={x.id}><div className="study-event-time"><Clock3 size={12}/>{String(x.starts_at).slice(0,5)}–{String(x.ends_at).slice(0,5)}</div><b>{x.subject}</b>{x.topic&&<small>{x.topic}</small>}<div className="study-event-actions">{x.resource_id?<button type="button" onClick={()=>{const m=materials.find(v=>Number(v.id)===Number(x.resource_id));if(m)onOpenMaterial(m);else onLibrary()}}>Start studying <ArrowUpRight size={12}/></button>:<button type="button" onClick={onLibrary}>Choose resource <ArrowUpRight size={12}/></button>}<button type="button" className="study-event-remove" onClick={()=>remove(x.id)} aria-label={`Remove ${x.subject} session`}><Trash2 size={13}/></button></div></div>):<div className="study-day-empty">No study planned</div>}</article>)}</div>
  {!rows.length&&!open&&<div className="study-planner-empty"><BookOpen size={19}/><span>Your calendar is ready. Add your first subject and choose when you want to study.</span></div>}
 </section>;
}
