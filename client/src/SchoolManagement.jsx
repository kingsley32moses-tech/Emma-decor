import React from "react";
import {ArrowUpRight,Users,GraduationCap,School,CalendarDays,ClipboardCheck,Wallet,Boxes,BookOpen,MessageSquare,ChartNoAxesCombined,ShieldCheck,UserPlus,ClipboardList,Settings,Building2} from "lucide-react";
import "./school-management.css";

const areas=[
 {title:"Students & admissions",desc:"Register learners, maintain student records and organise class placement.",icon:Users,links:[["Student directory","Students"],["Admissions & records","Academic Administration"],["Classes & streams","Classes"]]},
 {title:"Staff & people",desc:"Manage the teaching team, school accounts and staff access.",icon:GraduationCap,links:[["Teacher directory","Teachers"],["Membership requests","Membership Requests"],["Roles & account settings","Settings"]]},
 {title:"Academic organisation",desc:"Coordinate teaching, assessment, timetables and academic performance.",icon:School,links:[["Academic administration","Academic Administration"],["Timetables & attendance","School Operations"],["Gradebook & examinations","Gradebook & Exams"],["Academic performance","Reports"]]},
 {title:"Daily school operations",desc:"Keep attendance, schedules and day-to-day school information organised.",icon:CalendarDays,links:[["Attendance register","School Operations"],["School calendar & events","School Events"],["School information centre","School Information Centre"]]},
 {title:"Finance & fees",desc:"Set fee plans, record payments received by the school and track expenses.",icon:Wallet,links:[["Fee accounts & collections","Finance"],["Expenses & budgets","Finance"],["Financial records","Finance"]]},
 {title:"Learning resources",desc:"Organise school learning materials and manage the library catalogue and loans.",icon:BookOpen,links:[["Learning materials","Learning Materials"],["Library catalogue & loans","Library Circulation"],["Learning activity","Submissions"]]},
 {title:"Communication & community",desc:"Keep families, learners and staff informed and connected.",icon:MessageSquare,links:[["School announcements","School Community"],["School events","School Events"],["Messages","Messages"]]},
 {title:"Reports & accountability",desc:"Review available academic reports and keep a record of administrative activity.",icon:ChartNoAxesCombined,links:[["School reports","Reports"],["Administrative audit log","Audit Log"],["Notifications","Notifications"]]},
 {title:"School profile & governance",desc:"Maintain the school's public information, workspace preferences and security controls.",icon:ShieldCheck,links:[["School profile","School Profile"],["Workspace settings","Settings"],["School subscription","Subscription"]]}
];
export default function SchoolManagement({stats={},people=[],classes=[],setPage}){
 const students=people.filter(p=>p.role==="student").length;
 const teachers=people.filter(p=>p.role==="teacher").length;
 return <div className="school-management-hub">
  <section className="sm-welcome"><div><span className="sm-eyebrow"><Building2 size={14}/> SCHOOL ADMINISTRATION</span><h2>Run your school from one organised workspace.</h2><p>Manage people, academic activities, daily operations, finances and school communication. Choose a management centre to open its dedicated tools.</p></div><div className="sm-welcome-mark"><School size={42}/></div></section>
  <div className="sm-overview-stats"><div><Users/><span>Students</span><strong>{stats.students??students}</strong></div><div><GraduationCap/><span>Teachers</span><strong>{stats.teachers??teachers}</strong></div><div><School/><span>Classes</span><strong>{stats.classes??classes.length}</strong></div><div><ClipboardList/><span>People records</span><strong>{people.length}</strong></div></div>
  <div className="sm-section-heading"><div><h3>Management centres</h3><p>Each centre opens the relevant existing workspace and tools.</p></div><span>{areas.length} areas</span></div>
  <div className="sm-area-grid">{areas.map(area=>{const Icon=area.icon;return <article className="sm-area-card" key={area.title}><div className="sm-area-icon"><Icon size={20}/></div><h3>{area.title}</h3><p>{area.desc}</p><div className="sm-area-links">{area.links.map(([label,page])=><button key={label} onClick={()=>setPage(page)}>{label}<ArrowUpRight size={14}/></button>)}</div></article>})}</div>
  <section className="sm-boundary-note"><ShieldCheck size={19}/><div><b>Clear responsibilities and reliable records</b><p>Management actions remain subject to the permissions of the signed-in school account. Finance records payments received by the school; Acedia does not process or hold school fee payments.</p></div></section>
 </div>;
}
