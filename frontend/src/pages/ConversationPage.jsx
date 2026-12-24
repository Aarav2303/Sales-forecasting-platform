import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import api from "../api/client";
import CrmSyncStatusPanel from "../components/crm/CrmSyncStatusPanel";
import RecentActivityTimeline from "../components/crm/RecentActivityTimeline";
import MeetingSummary from "../components/MeetingSummary";
import { fetchCrmStatus, triggerCrmSync } from "../api/crmApi";

function ConversationDetails({lead}) {
  const [crmData,setCrmData]=useState(null);
  const [loading,setLoading]=useState(true);
  const [syncing,setSyncing]=useState(false);
  const [error,setError]=useState("");
  useEffect(()=>{
    let active=true;
    fetchCrmStatus(lead.id).then(data=>{if(active)setCrmData(data);}).catch(()=>{if(active)setError("Could not load CRM simulation status.");}).finally(()=>{if(active)setLoading(false);});
    return ()=>{active=false;};
  },[lead.id]);
  async function handleSync(label=null) {
    if(syncing||loading||!crmData)return;
    setSyncing(true);setError("");
    try {
      const payload={crm_platform:"Local simulation",detail:"Recorded local CRM workflow simulation; no external CRM write.",...(label?{sync_status:label}:{})};
      setCrmData(await triggerCrmSync(lead.id,payload));
    } catch {setError("Could not record the local sync simulation.");}
    finally {setSyncing(false);}
  }
  return <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start conversation-cards">
    <div className="lg:col-span-2 min-w-0"><MeetingSummary key={lead.id} leadId={lead.id} contactName={lead.contact_person}/></div>
    <div className="min-w-0 space-y-6">
      <CrmSyncStatusPanel leadId={lead.id} companyName={lead.company_name}
        lastSyncedAt={crmData?.last_synced_at} syncStatuses={crmData?.sync_statuses||[]} syncing={syncing||loading} onSyncAll={()=>handleSync()} onSyncSingle={handleSync} available={Boolean(crmData)}/>
      <RecentActivityTimeline activities={crmData?.recent_activity||[]} loading={loading} error={error}/>
    </div>
  </div>;
}
export default function ConversationsPage() {
  const {leadId}=useParams();
  const navigate=useNavigate();
  const [leads,setLeads]=useState([]);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState("");
  useEffect(()=>{
    const abort=new AbortController();
    api.get("/leads/",{signal:abort.signal}).then(({data})=>{
      if(!abort.signal.aborted)setLeads(Array.isArray(data)?data:[]);
    }).catch(()=>{if(!abort.signal.aborted)setError("Could not load workspace leads.");}).finally(()=>{if(!abort.signal.aborted)setLoading(false);});
    return ()=>abort.abort();
  },[]);
  const lead=leads.find(l=>String(l.id)===String(leadId));
  return <main className="workspace-page conversation-page">
    <header className="page-heading conversation-heading"><div><h1>Conversations</h1><p>Summarize meetings and review the local CRM workflow.</p></div>
      <label>Select lead<select disabled={loading||Boolean(error)} value={lead?.id||""} onChange={e=>navigate(e.target.value?"/conversations/"+e.target.value:"/conversations")}>
        <option value="">Choose a workspace lead</option>{[...leads].sort((a,b)=>String(a.company_name).localeCompare(String(b.company_name))).map(l=><option key={l.id} value={l.id}>{l.company_name}{l.contact_person?" — "+l.contact_person:""}</option>)}
      </select></label>
    </header>
    {loading?<p role="status">Loading workspace leads.</p>:error?<p role="alert">{error}</p>:lead?<ConversationDetails key={lead.id} lead={lead}/>:<section className="surface conversation-empty"><h2>Choose a lead to get started</h2><p>{leadId?"That lead is unavailable in your workspace. ":""}Select a lead above to load its meeting summary and CRM simulation status.</p><Link className="button-secondary" to="/Leads/">Open leads</Link></section>}
  </main>;
}
