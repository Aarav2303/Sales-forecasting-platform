import { useEffect, useRef, useState } from "react";
import api from "../api/client";
import { fetchHubSpotImportRuns } from "../api/crmActivityApi";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import "./WorkspaceChrome.css";

const icons = {
  moon:"M20 15a8 8 0 0 1-11-11 8.5 8.5 0 1 0 11 11z",
  mobile:"M8 2h8a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2z M10 18h4",
  collapse:"M14 6l-6 6 6 6 M20 4v16",
  sun:"M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M19 5l-1.5 1.5m-11 11L5 19M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0z",
  report:"M6 3h9l4 4v14H6z M14 3v5h5M9 12h7m-7 4h7",
  bell:"M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 20a2 2 0 0 0 4 0",
  dashboard:"M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
  forecast:"M3 17l6-6 4 4 7-8 M15 7h5v5",
  strategy:"M12 3a6 6 0 0 0-3 11v3h6v-3a6 6 0 0 0-3-11z M10 21h4",
  leads:"M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2 M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0z",
  outreach:"M3 5h18v14H3z M3 6l9 7 9-7",
  conversations:"M20 4H4v13h5l3 3 3-3h5z M8 9h8 M8 13h6",
  hubspot:"M5 12h4m6 0h4 M9 8h6v8H9z M3 10h2v4H3z M19 10h2v4h-2z",
  activity:"M3 12h4l3-7 4 14 3-7h4",
  search:"M16 10a6 6 0 1 1-12 0 6 6 0 0 1 12 0z M15 15l5 5",
};
function Icon({name}) {
  return <svg className="ws-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={icons[name]}/></svg>;
}
const groups=[
  {name:"Overview", links:[["/Dashboard/","Dashboard","dashboard"],["/sales-prediction","Forecast","forecast"],["/strategic-info","Insights","strategy"]]},
  {name:"Sales tools",links:[["/deals","Deals","forecast"],["/Leads/","Leads","leads"],["/outreach/","Outreach","outreach"],["/conversations","Conversations","conversations"]]},
  {name:"Integrations",links:[["/settings","Settings","hubspot"],["/crm-activity","CRM Activity","activity"]]},
];
// Remember the selected pipeline source when visiting other workspace pages.
function routePipelineSource(path) {
  const route=path.toLowerCase().replace(/\/$/,"");
  if (route==="/dashboard/demo"||route==="/deals/demo") return "demo";
  if (route==="/dashboard"||route==="/deals") return "workspace";
  return null;
}
export function usePipelineSource(email) {
  const location=useLocation(), navigate=useNavigate();
  const modeKey="sales-pipeline-source:"+email;
  const routeSource=routePipelineSource(location.pathname);
  const [savedSource,setSavedSource]=useState("workspace");
  useEffect(()=>{
    if(!email)return;
    if(routeSource) {
      setSavedSource(routeSource);
      try {sessionStorage.setItem(modeKey,routeSource);}catch{}
    } else {
      try {setSavedSource(sessionStorage.getItem(modeKey)==="demo"?"demo":"workspace");}catch{}
    }
  },[routeSource,modeKey,email]);
  const source=routeSource||savedSource;
  function selectSource(next) {
    if(next===source)return;
    setSavedSource(next);
    try {sessionStorage.setItem(modeKey,next);}catch{}
    if(routeSource) {
      const deals=location.pathname.toLowerCase().startsWith("/deals");
      navigate(next==="demo"?(deals?"/deals/demo":"/dashboard/demo"):(deals?"/deals":"/Dashboard/"));
    }
  }
  return {source,selectSource};
}

export default function Navbar({pipelineSource,collapsed,onToggleCollapsed}) {
  const demo=pipelineSource==="demo";
  const navigationGroups=groups.map(group=>({...group,links:group.links.map(([to,label,icon])=>{
    if (!demo) return [to,label,icon];
    if (to==="/Dashboard/") return ["/dashboard/demo","Dashboard",icon];
    if (to==="/deals") return ["/deals/demo","Deals",icon];
    return [to,label,icon];
  })}));
  const [mobileMenuOpen,setMobileMenuOpen]=useState(false);
  const mobileMenuButton=useRef(null);
  function closeMobileMenu() {
    if (!mobileMenuOpen) return;
    setMobileMenuOpen(false);
    mobileMenuButton.current?.focus();
  }
  return <aside className="navbar ws-sidebar" data-mobile-menu-open={mobileMenuOpen}><div className="navbar-inner">
    <div className="ws-brand-row"><Link className="brand ws-brand" to="/"><span className="ws-brand-mark" aria-hidden="true"><Icon name="forecast"/></span><span>Sales Forecasting<small>WORKSPACE</small></span></Link><button className="ws-sidebar-toggle" type="button" aria-label={collapsed?"Expand sidebar":"Collapse sidebar"} title={collapsed?"Expand sidebar":"Collapse sidebar"} aria-pressed={collapsed} onClick={onToggleCollapsed}><Icon name="collapse"/></button><button ref={mobileMenuButton} className="ws-mobile-menu" type="button" aria-controls="workspace-navigation" aria-expanded={mobileMenuOpen} onClick={()=>setMobileMenuOpen(v=>!v)}>{mobileMenuOpen?"Close menu":"Menu"}</button></div>
    <nav id="workspace-navigation" className="nav-links" aria-label="Main navigation" onKeyDown={e=>{if(e.key==="Escape")closeMobileMenu();}}>{navigationGroups.map(group=><div className="ws-nav-group" key={group.name}><span className="ws-nav-label">{group.name}</span>{group.links.map(([to,label,icon])=><NavLink key={to} end={to==="/crm"} to={to} onClick={closeMobileMenu}><Icon name={icon}/><span>{label}</span></NavLink>)}</div>)}</nav>
  </div></aside>;
}
function SearchBox({query,target}) {
  const navigate=useNavigate();
  function submit(e) {
    e.preventDefault();
    const q=String(new FormData(e.currentTarget).get("q")??"").trim();
    navigate({pathname:target,search:q?"?"+new URLSearchParams({q}):""});
  }
  return <form role="search" className="ws-search" onSubmit={submit}><Icon name="search"/>
    <input type="search" name="q" maxLength={100} defaultValue={query} placeholder="Search leads or companies" aria-label="Search leads or companies"/>
    <button type="submit">Search</button>
    {query&&<Link className="ws-clear" to={target} aria-label="Clear search">Clear</Link>}
  </form>;
}
function Panel({icon,label,children,onOpen}) {
  return <details className="ws-action" name="workspace-actions" onToggle={e=>{if(e.currentTarget.open)onOpen?.();}} onKeyDown={e=>{if(e.key==="Escape"){e.currentTarget.open=false;e.currentTarget.querySelector("summary")?.focus();}}}>
    <summary className="ws-icon-button" title={label} aria-label={label}><Icon name={icon}/></summary>
    <div className="ws-action-panel"><h2>{label}</h2>{children}</div>
  </details>;
}
function ReportAction() {
  const [status,setStatus]=useState("");
  async function download() {
    setStatus("Preparing report…");
    try {
      const {data}=await api.get("/leads/");
      if(!Array.isArray(data))throw new Error();
      const counts=new Map();
      for(const lead of data){
        const s=String(lead.status ?? "unknown").trim()||"unknown";
        counts.set(s,(counts.get(s)??0)+1);
      }
      const quote=s=>'"'+(/^[=+\-@\t\r\n]/.test(s)?"'":"")+s.replaceAll('"','""')+'"';
      const content=["status,lead_count",...[...counts].sort(([a],[b])=>a.localeCompare(b)).map(([label,n])=>quote(label)+","+n)].join("\r\n");
      const url=URL.createObjectURL(new Blob([content],{type:"text/csv;charset=utf-8"}));
      const link=document.createElement("a");link.href=url;link.download="crm-leads-by-status.csv";link.click();
      window.setTimeout(()=>URL.revokeObjectURL(url),3000);
      setStatus("Report downloaded.");
    } catch {setStatus("Could not load the connected CRM report.");}
  }
  return <Panel icon="report" label="Reports"><p>Download a count by stage from Connected CRM. No contact details are included.</p>
    <button className="button-primary" type="button" disabled={status==="Preparing report…"} onClick={download}>Download lead summary CSV</button>
    <Link to="/strategic-info">Open Insights</Link>{status&&<p role="status">{status}</p>}
  </Panel>;
}
function NotificationAction() {
  const [state,setState]=useState({kind:"idle",rows:[]});
  const pending=useRef(false);
  async function refresh() {
    if(pending.current)return;
    pending.current=true;
    setState(s=>({kind:"loading",rows:s.rows}));
    try {
      const rows=await fetchHubSpotImportRuns({limit:3});
      if(!Array.isArray(rows))throw new Error();
      setState({kind:"ready",rows:rows.slice(0,3)});
    } catch {setState({kind:"error",rows:[]});}
    finally {pending.current=false;}
  }
  return <Panel icon="bell" label="Notifications" onOpen={refresh}>
    <p>Recent HubSpot imports</p>
    {state.kind==="loading"&&<p role="status">Checking recent activity…</p>}
    {state.kind==="error"&&<p role="alert">Could not load activity.</p>}
    {state.kind==="ready"&&!state.rows.length&&<p>No imports recorded yet.</p>}
    {state.kind==="ready"&&state.rows.length>0&&<ul className="ws-activity-list">{state.rows.map(row=><li key={row.id}><strong>{row.created} added · {row.updated} updated</strong><small>{row.synced_at ? new Date(row.synced_at).toLocaleString() : "Time unavailable"}</small></li>)}</ul>}
    <Link to="/crm-activity">Open CRM Activity</Link>
  </Panel>;
}


export function WorkspaceTopbar({email,darkMode,onToggleTheme,onSignOut,signingOut,pipelineSource,onPipelineSource}) {
  const location=useLocation();
  const current=location.pathname.toLowerCase().replace(/\/$/,"");
  const target="/Leads/";
  const query=(current==="/dashboard"||current==="/leads") ? new URLSearchParams(location.search).get("q")??"" : "";
  const label=email.split("@")[0].replace(/[._-]+/g," ").trim() || "Signed in";
  const initials=label.split(/\s+/).slice(0,2).map(w=>w[0]).join("").toUpperCase();
  return <header className="ws-topbar">
    <SearchBox key={location.pathname+location.search} query={query} target={target}/>
    {routePipelineSource(location.pathname)&&<div className="ws-source-switch" role="group" aria-label="Dashboard and Deals data source"><span className="ws-source-label">Pipeline data</span>
      <button type="button" aria-pressed={pipelineSource==="demo"} onClick={()=>onPipelineSource("demo")}>Demo data</button>
      <button type="button" aria-pressed={pipelineSource==="workspace"} onClick={()=>onPipelineSource("workspace")}>My data</button>
    </div>}
    <div className="ws-account-tools">
      <button className="ws-icon-button" type="button" aria-pressed={darkMode} aria-label={darkMode?"Switch to light mode":"Switch to dark mode"} title={darkMode?"Switch to light mode":"Switch to dark mode"} onClick={onToggleTheme}><Icon name={darkMode?"sun":"moon"}/></button>
      <ReportAction/>
      <NotificationAction/>
      <details className="ws-action" name="workspace-actions"><summary className="ws-avatar" aria-label={"Account menu for "+email}>{initials}</summary><div className="ws-action-panel"><strong>{email}</strong><button className="button-secondary" type="button" disabled={signingOut} onClick={onSignOut}>{signingOut?"Signing out…":"Sign out"}</button></div></details>
    </div>
  </header>;
}
