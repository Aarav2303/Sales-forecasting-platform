import {useEffect,useState} from "react";
import api from "../../api/client";

const ITEMS=[
  ["Contact Synced","Contact record","Prepare contact details for CRM"],
  ["Activity Logged","Activity log","Prepare engagement activity"],
  ["Deal Stage Updated","Deal stage","Prepare opportunity-stage update"],
  ["Task Created","Follow-up task","Prepare a follow-up task"],
];

export default function CrmSyncStatusPanel({leadId,companyName,lastSyncedAt,syncStatuses=[],syncing=false,onSyncAll,onSyncSingle,available=false}) {
  const [canWrite,setCanWrite]=useState(false);
  const [confirm,setConfirm]=useState(false);
  const [liveBusy,setLiveBusy]=useState(false);
  const [liveResult,setLiveResult]=useState("");
  const [liveError,setLiveError]=useState("");
  useEffect(()=>{
    let active=true;
    api.get("/crm/contact-capability").then(({data})=>{if(active)setCanWrite(data.can_write===true);}).catch(()=>{});
    return ()=>{active=false;};
  },[]);
  async function createContact(){
    if(liveBusy)return;
    setLiveBusy(true);setLiveError("");setLiveResult("");setConfirm(false);
    try{
      const {data}=await api.post(`/auth/hubspot/leads/${leadId}/contact`,{}, {headers:{"X-Sales-Workspace-Action":"create-hubspot-contact"}});
      setLiveResult("HubSpot confirmed contact creation (ID "+data.id+").");
    }catch(error){
      setLiveError(error?.response?.data?.detail||"HubSpot did not confirm contact creation. Check HubSpot before retrying.");
    }finally{setLiveBusy(false);}
  }
  const items=ITEMS.map(([key,label,detail])=>{
    const incoming=syncStatuses.find(s=>s.label===key);
    return {key,label,detail,recorded:Boolean(incoming?.is_simulated||incoming?.is_synced)};
  });
  const count=items.filter(i=>i.recorded).length;
  return <section className="crm-sync-status bg-surface border border-theme-line rounded-xl p-5 shadow-sm space-y-4">
    <div className="flex items-start justify-between gap-2"><div><h2 className="text-base font-semibold text-ink">CRM Sync Status</h2><p className="text-xs text-muted">{companyName}</p></div><span className="count-label">{count?count+" of 4 simulated":"Pending"}</span></div>
    {canWrite&&<div className="space-y-2 rounded-lg border border-theme-line p-3"><p className="text-sm font-semibold">Live HubSpot contact</p><p className="text-xs text-muted">Creates only this selected lead's contact in the connected HubSpot account. Existing contacts are not overwritten. The four workflow cards below remain local simulations.</p>{confirm?<div className="flex gap-2"><button type="button" className="button-primary" disabled={liveBusy} onClick={createContact}>Confirm create in HubSpot</button><button type="button" className="button-secondary" onClick={()=>setConfirm(false)}>Cancel</button></div>:<button type="button" className="button-secondary" disabled={liveBusy||Boolean(liveResult)} onClick={()=>setConfirm(true)}>{liveBusy?"Creating contact…":"Create lead contact in HubSpot"}</button>}{liveResult&&<p role="status" className="text-sm">{liveResult}</p>}{liveError&&<p role="alert" className="text-sm text-danger">{liveError}</p>}</div>}
    <p className="text-xs text-muted">Local simulation only. The four actions below record activity in the workspace database; they do not send data to an external CRM.</p>
    <button type="button" onClick={onSyncAll} disabled={syncing||!available} className="w-full py-2 px-4 rounded-lg text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-60 transition-colors cursor-pointer">{syncing?"Working…":"Run all CRM simulations"}</button>
    <ul className="space-y-2.5">{items.map(item=><li key={item.key} className="p-3 rounded-lg border border-theme-line bg-canvas/70 flex items-start justify-between gap-3"><div className="space-y-1"><div className="flex items-center gap-2 flex-wrap"><span className="text-sm font-semibold text-ink">{item.label}</span><span className="count-label">{item.recorded?"Simulated":"Pending"}</span></div><p className="text-xs text-muted">{item.recorded?"Local simulation recorded; no CRM write.":item.detail}</p></div>
      <button type="button" onClick={()=>onSyncSingle(item.key)} disabled={syncing||!available} className="text-xs font-medium text-accent-ink hover:underline shrink-0 cursor-pointer">Simulate</button></li>)}</ul>
    <p className="text-[11px] text-muted pt-1 border-t border-theme-line">{lastSyncedAt?"Last local simulation: "+new Date(lastSyncedAt).toLocaleString():"No simulation recorded yet. External CRM not synced here."}</p>
  </section>;
}
