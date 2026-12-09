import React,{useEffect,useRef,useState} from "react";
import {Video,PhoneOff,ShieldCheck,ExternalLink,Mic,MonitorUp,MessageCircle,Hand,LockKeyhole,Info} from "lucide-react";

export default function JitsiMeeting({meeting,onClose,userName}){
 const mountRef=useRef(null),apiRef=useRef(null),[status,setStatus]=useState("Preparing room"),[error,setError]=useState(""),[joined,setJoined]=useState(false);
 useEffect(()=>{
  let disposed=false;
  const domain=String(meeting.domain||"meet.jit.si").replace(/^https?:\/\//i,"").replace(/\/$/,"");
  const start=()=>{
   if(disposed||!mountRef.current||!window.JitsiMeetExternalAPI)return;
   try{
    setStatus("Connecting");
    const api=new window.JitsiMeetExternalAPI(domain,{
     roomName:meeting.roomName,parentNode:mountRef.current,width:"100%",height:"100%",jwt:meeting.jwt||undefined,
     userInfo:{displayName:userName||"Acedia participant"},
     configOverwrite:{prejoinConfig:{enabled:true},startWithAudioMuted:true,startWithVideoMuted:true,disableDeepLinking:true,enableWelcomePage:false,enableClosePage:false,disableThirdPartyRequests:true},
     interfaceConfigOverwrite:{MOBILE_APP_PROMO:false,SHOW_JITSI_WATERMARK:true,TOOLBAR_BUTTONS:["security","microphone","camera","desktop","chat","raisehand","tileview","hangup"]},
     lang:"en"
    });
    apiRef.current=api;
    api.addEventListener("videoConferenceJoined",()=>{setJoined(true);setStatus("In the meeting")});
    api.addEventListener("videoConferenceLeft",()=>{setJoined(false);setStatus("Meeting ended")});
    api.addEventListener("readyToClose",onClose);
    api.addEventListener("errorOccurred",event=>{setError(event?.message||"The meeting encountered a connection problem.");setStatus("Connection issue")});
   }catch(e){setError(e.message||"Unable to open the meeting.");setStatus("Unable to connect")}
  };
  const failed=()=>{if(!disposed){setError("The video service could not be reached. Check your connection and try again.");setStatus("Service unavailable")}};
  const existing=document.querySelector('script[data-acedia-jitsi="true"]');
  if(window.JitsiMeetExternalAPI){start();}
  else if(existing){existing.addEventListener("load",start,{once:true});existing.addEventListener("error",failed,{once:true});}
  else{const script=document.createElement("script");script.src=`https://${domain}/external_api.js`;script.async=true;script.dataset.acediaJitsi="true";script.onload=start;script.onerror=failed;document.head.appendChild(script);}
  return()=>{disposed=true;try{apiRef.current?.dispose()}catch{}apiRef.current=null;};
 },[meeting.domain,meeting.roomName,meeting.jwt,userName,onClose]);
 const leave=()=>{try{apiRef.current?.executeCommand("hangup")}catch{}onClose()};
 return <div className="et-meeting-overlay" role="dialog" aria-modal="true" aria-label="Acedia live meeting">
  <header className="et-meeting-top">
   <div className="et-meeting-brand"><span className="et-meeting-brand-mark"><Video size={19}/></span><div><b>Acedia Live</b><small>{meeting.title||"Live study session"}</small></div></div>
   <div className="et-meeting-top-meta"><span className={`et-meeting-status ${joined?"is-live":""}`}><i/>{status}</span><span className="et-meeting-secure"><ShieldCheck size={14}/> Private room</span></div>
   <button className="et-meeting-close" onClick={leave}><PhoneOff size={16}/> Leave meeting</button>
  </header>
  {meeting.demoMode&&<div className="et-meeting-demo-warning"><Info size={15}/><span><b>Test meeting environment</b> This room uses the public Jitsi test service. Configure a secured Jitsi server or Jitsi as a Service before using real school meetings.</span></div>}
  {meeting.warning&&<div className="et-meeting-demo-warning"><Info size={15}/><span>{meeting.warning}</span></div>}
  {error&&<div className="et-meeting-error"><span>{error}</span><a href={`https://${meeting.domain||"meet.jit.si"}/${encodeURIComponent(meeting.roomName)}`} target="_blank" rel="noreferrer">Open meeting separately <ExternalLink size={13}/></a></div>}
  <main className="et-meeting-stage-wrap">
   <div className="et-meeting-stage-head"><div><span className="et-meeting-eyebrow">VIRTUAL CLASSROOM</span><h2>{meeting.title||"Live study session"}</h2><p>Join the conversation, collaborate and learn together.</p></div><span className="et-meeting-room-tag"><LockKeyhole size={13}/> {meeting.roomName}</span></div>
   <div className={`et-meeting-frame ${joined?"has-joined":""}`} ref={mountRef}>
    {!joined&&<div className="et-meeting-loading"><span className="et-meeting-loading-icon"><Video size={25}/></span><b>{error?"We couldn't connect":"Getting your meeting ready"}</b><span>{error||"Your camera and microphone start off. You can turn them on when you're ready."}</span><div className="et-meeting-loading-dots"><i/><i/><i/></div></div>}
   </div>
   <div className="et-meeting-stage-note"><ShieldCheck size={15}/><span>Keep your camera and microphone off until you're ready. Be respectful and use the chat for relevant learning discussions.</span></div>
  </main>
  <footer className="et-meeting-footer"><span><Mic size={15}/> Microphone starts muted</span><span><Video size={15}/> Camera starts off</span><span><MonitorUp size={15}/> Share your screen when appropriate</span><span><MessageCircle size={15}/> Meeting chat</span><span><Hand size={15}/> Raise your hand</span></footer>
 </div>;
}
