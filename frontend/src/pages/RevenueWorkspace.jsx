import {useEffect, useRef, useState} from "react";
import {Link, useSearchParams} from "react-router-dom";
import api from "../api/client";
import {currencies, money, overdueDays, quarterMetrics, stages, today} from "./dealMetrics";
import {DEFAULT_STAGE_PROBABILITIES, isOpenDeal, quarterRange} from "./pipelineScenario";
import "./RevenueWorkspace.css";

function usePipeline(demo=false) {
  const [data,setData] = useState(null);
  const [error,setError] = useState("");
  const [revision,setRevision] = useState(0);
  useEffect(() => {
    const abort = new AbortController();
    const request=demo?fetch("/fp20-demo.local.json",{signal:abort.signal}).then(async response=>{
      if (!response.ok) throw new Error("Missing local sample");
      const payload=await response.json();
      if (!Array.isArray(payload.deals)||!payload.referenceDate) throw new Error("Invalid sample");
      return {data:payload};
    }):api.get("/pipeline/", {signal:abort.signal});
    request.then(({data})=>{
      if (!abort.signal.aborted) { setData(data); setError(""); }
    }).catch(()=>{if (!abort.signal.aborted) setError(demo?"FP20 sample not prepared. Run scripts/prepare_fp20_demo.py locally.":"Could not load workspace deals.");});
    return ()=>abort.abort();
  },[revision,demo]);
  return {data, error, refresh:()=>setRevision(n=>n+1)};
}

function LoadState({error,refresh}) {
  return error ? <p role="alert">{error} <button className="button-secondary" onClick={refresh}>Retry</button></p> : <p role="status">Loading workspace…</p>;
}

export function Deals() {
  const {data,error,refresh} = usePipeline();
  const [params] = useSearchParams();
  const [busy,setBusy] = useState(false);
  const [warning,setWarning] = useState("");
  const [newStage,setNewStage] = useState(stages[0]);
  const selected=params.get("deal");
  const lastSelected=useRef(null);
  const restoreFocus=useRef(null);
  const accountInput=useRef(null);
  const [saveStatus,setSaveStatus]=useState("");
  useEffect(()=>{
    if (!data) return;
    if (restoreFocus.current) {
      const {id,source}=restoreFocus.current;
      restoreFocus.current=null;
      if (document.activeElement===source || document.activeElement===document.body) {
        if (id) document.getElementById("deal-"+id)?.querySelector("select")?.focus();
        else accountInput.current?.focus();
      }
    } else if (selected && selected!==lastSelected.current) {
      document.getElementById("deal-"+selected)?.focus();
    }
    lastSelected.current=selected;
  },[data,selected]);
  async function change(request, form, move) {
    const source=document.activeElement;
    setBusy(true); setWarning(""); setSaveStatus("Saving deal.");
    try {
      await request();
      if (form) {form.reset();setNewStage(stages[0]);}
      if (form || move) restoreFocus.current={id:move,source};
      refresh();
      setSaveStatus("Deal saved.");
    }
    catch { setWarning("Could not save the deal. Check the values and retry."); setSaveStatus(""); }
    finally { setBusy(false); }
  }
  function add(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = Object.fromEntries(new FormData(form));
    change(()=>api.post("/pipeline/deals",fields),form);
  }
  return <main className="workspace-page revenue"><header className="revenue-row"><h1>Deals</h1></header>
    <form className="surface deal-form" onSubmit={add}>
      <label className="deal-account">Account<input ref={accountInput} required name="company" maxLength={160}/></label>
      <label>Value<input required name="amount" type="number" min="0" step=".01"/></label>
      <label>Currency<select name="currency">{currencies.map(c=><option key={c}>{c}</option>)}</select></label>
      <label>Expected close<input required type="date" name="expected"/></label>
      <label>Stage<select name="stage" value={newStage} onChange={e=>setNewStage(e.target.value)}>{stages.map(s=><option key={s}>{s}</option>)}</select></label>
      {!isOpenDeal({stage:newStage}) && <label>Actual close<input name="actual" type="date" required defaultValue={today()} max={today()}/></label>}
      <button className="button-primary" disabled={busy || !data}>Add deal</button>
    </form>
    {warning && <p role="alert">{warning}</p>}
    <p className="sr-only" role="status">{saveStatus}</p>
    {error || !data ? <LoadState {...{error,refresh}}/> : <>
    {!data.deals.length && <p className="surface deal-empty">No deals yet. Add an account, value, close date and stage above to start your pipeline.</p>}
    <div className="deal-board" role="region" aria-label="Deals by stage" tabIndex={0}>{stages.map(stage=>{
      const rows=data.deals.filter(d=>d.stage===stage);
      return <section key={stage}><ColumnHeader title={stage} rows={rows}/><div className="deal-column-body" tabIndex={0} role="region" aria-label={stage+" deals"}>{rows.map(d=><article key={d.id} id={"deal-"+d.id} tabIndex={-1} className="surface" data-selected={String(d.id)===selected}>
        <DealCardInfo deal={d} referenceDate={today()}/>
        <label>Stage<select aria-disabled={busy} value={stage} aria-label={"Stage for "+d.company} onChange={e=>{
          if (busy) return;
          const stage=e.target.value; change(()=>api.patch("/pipeline/deals/"+d.id,{stage}),null,d.id);
        }}>{stages.map(s=><option key={s}>{s}</option>)}</select></label>
      </article>)}</div></section>;
    })}</div></>}</main>;
}

function ColumnHeader({title,rows}) {
  const totals=new Map();
  for(const row of rows) totals.set(row.currency,(totals.get(row.currency)||0)+Number(row.amount));
  return <header className="deal-column-header"><h2>{title} <small>{rows.length}</small></h2>
    <small className="deal-column-total">{totals.size?[...totals].map(([currency,total])=>money(total,currency)).join(" / "):"No deals"}</small>
  </header>;
}
function DealCardInfo({deal,referenceDate}) {
  const days=overdueDays(deal,referenceDate);
  return <><strong>{deal.company}</strong><p className="deal-value">{money(deal.amount,deal.currency)}</p>
    <small className="deal-date">{deal.actual?(deal.source_status?"Converted":"Closed"):"Expected"} {deal.actual||deal.expected}</small>
    {days>0&&<span className="deal-tag risk-tag">{days} {days===1?"day":"days"} overdue</span>}
    {deal.source_status==="Churned Customer"&&<span className="deal-tag">Churned customer</span>}
    {deal.source_status==="Customer"&&<span className="deal-tag">Customer</span>}
  </>;
}
function RevenueChart({months,quarter,format,demo=false}) {
  const start=(Number(quarter.at(-1))-1)*3;
  const peak=Math.max(1,...months.flatMap(m=>[m.actual+m.weighted,m.atRisk]));
  return <section className="surface forecast-chart"><h2>Forecast by month</h2>
    <p>{demo?"Historical converted potential value + weighted open opportunities not overdue. Not invoiced revenue.":"Closed-won value + weighted non-overdue open deals."} At-risk weighted value is shown separately and excluded from forecast.</p>
    <div className="bar-legend"><span>{demo?"Converted value":"Closed won"}</span><span>Weighted open</span><span>At risk (excluded)</span></div>
    {months.map((m,i)=><div className="month-row" key={i}>
      <strong>{new Date(2000,start+i,1).toLocaleString(undefined,{month:"short"})}</strong>
      <div><div className="revenue-track" aria-hidden="true"><i style={{width:100*m.actual/peak+"%"}}/><i style={{width:100*m.weighted/peak+"%"}}/></div>
      <small className="month-forecast-label"><strong>{format(m.actual+m.weighted)}</strong> forecast · {format(m.actual)} {demo?"converted":"won"} + {format(m.weighted)} weighted</small>
      {m.atRisk>0&&<div className="month-risk"><div className="month-risk-track" aria-hidden="true"><i style={{width:100*m.atRisk/peak+"%"}}/></div><small>{format(m.atRisk)} at risk (excluded)</small></div>}</div>
    </div>)}
  </section>;
}

// The challenge snapshot is kept outside the authenticated CRUD API.
function DemoSource({data}) {
  return <details className="demo-source"><summary><span className="about-data-link">About this data</span><small>As of {data.referenceDate}</small></summary>
    <div className="surface"><strong>FP20 Analytics Challenge 17: historical practice dataset</strong>
    <p>{data.deals.length.toLocaleString()} of {data.sourceRows.toLocaleString()} source rows mapped to dated converted customers or open opportunities. Dates unchanged; reference date {data.referenceDate} (latest observed acquisition/conversion, not a verified export date). Values represent potential deal value, not invoiced or recurring revenue. USD is assumed from the dollar label. Customer and Churned Customer both identify past conversions with an actual close date: churn means they later stopped using the product, not that they never converted. No dated losses or targets supplied. Stale open entries may include opportunities that were lost but never marked closed. Stage weights are assumptions; overdue weighted values are excluded from forecast. No demo records are saved or synced to HubSpot.</p>
    <a className="demo-source-link" href="https://www.zoomcharts.com/en/microsoft-power-bi-custom-visuals/challenges/fp20-analytics-july-2024" target="_blank" rel="noopener noreferrer">Source and challenge documentation (opens in new tab)</a></div>
  </details>;
}

export function DemoDeals() {
  const {data,error,refresh}=usePipeline(true);
  const [params,setParams]=useSearchParams();
  const selected=params.get("deal");
  const defaultQuarter=data?quarterRange(data.referenceDate).id:"";
  const quarter=params.get("quarter")||defaultQuarter;
  const onlyOverdue=params.get("overdue")==="1";
  const onlyScheduled=!onlyOverdue&&params.get("schedule")==="1";
  const stageFilter=params.get("stage")||"";
  const available=new Set((data?.deals??[]).map(d=>quarterRange(d.actual||d.expected).id));
  if(quarter)available.add(quarter);
  const rows=(data?.deals??[]).filter(d=>quarterRange(d.actual||d.expected).id===quarter&&(!stageFilter||d.stage===stageFilter)&&(!onlyOverdue||overdueDays(d,data.referenceDate)>0)&&(!onlyScheduled||(isOpenDeal(d)&&overdueDays(d,data.referenceDate)===0)));
  function updateFilters(next) {
    const updated=new URLSearchParams(params);
    for(const [key,value] of Object.entries(next)) value?updated.set(key,value):updated.delete(key);
    updated.delete("deal");setParams(updated);
  }
  useEffect(()=>{if(data&&selected)document.getElementById("sample-"+selected)?.focus();},[data,selected]);
  return <main className="workspace-page revenue demo-board-page">
    <header className="revenue-row deal-board-toolbar"><h1>Deals</h1>
      {data&&<><label>Quarter<select value={quarter} onChange={e=>updateFilters({quarter:e.target.value})}>{[...available].sort().map(q=><option key={q}>{q}</option>)}</select></label>
      <label>Deal timing<select value={onlyOverdue?"overdue":onlyScheduled?"schedule":"all"} onChange={e=>updateFilters({overdue:e.target.value==="overdue"?"1":"",schedule:e.target.value==="schedule"?"1":""})}><option value="all">All deals</option><option value="overdue">Overdue only</option><option value="schedule">On schedule only</option></select></label>
      {stageFilter&&<button className="button-secondary" onClick={()=>updateFilters({stage:""})}>Clear stage filter</button>}</>}
    </header>
    {error||!data?<LoadState {...{error,refresh}}/>:<>
      <DemoSource data={data}/>
      <p className="deal-board-caption">{rows.length} {onlyOverdue?"overdue opportunities":onlyScheduled?"on-schedule open opportunities":"deal records"} · {quarter} · Potential deal value (USD), not invoiced revenue.</p>
      <div className="deal-board demo-deal-board" role="region" aria-label="Read-only demo deals by stage">{["Prospecting","Qualified","Proposal","Won"].filter(stage=>!stageFilter||stageFilter===stage).map(stage=>{
        const matches=rows.filter(d=>d.stage===stage);
        const ordered=[...matches].sort((a,b)=>Number(b.id===selected)-Number(a.id===selected)||Number(a.source_status==="Churned Customer")-Number(b.source_status==="Churned Customer")||(a.actual||a.expected).localeCompare(b.actual||b.expected));
        const title=stage==="Won"?"Converted":stage;
        return <section key={stage}><ColumnHeader title={title} rows={matches}/><div className="deal-column-body" tabIndex={0} role="region" aria-label={title+" deals"}>
          {ordered.map(d=><article key={d.id} id={"sample-"+d.id} tabIndex={-1} className="surface" data-selected={d.id===selected}><DealCardInfo deal={d} referenceDate={data.referenceDate}/></article>)}
          {!matches.length&&<p>No matching deals.</p>}
        </div></section>;
      })}</div>
    </>}
  </main>;
}

function readDemoTargets() {
  try {return JSON.parse(sessionStorage.getItem("fp20-demo-targets")||"{}")||{};}catch{return {};}
}
export function RevenueDashboard({demo=false}) {
  const {data,error,refresh}=usePipeline(demo);
  const [params,setParams]=useSearchParams();
  const [context,setContext]=useState(null);
  const [contextError,setContextError]=useState(false);
  const [attempt,retry]=useState(0);
  const quarter=params.get("quarter")||quarterRange(demo&&data?.referenceDate?data.referenceDate:today()).id;
  const [currency,setCurrency]=useState("USD");
  const [stage,setStage]=useState("");
  const [saving,setSaving]=useState(false);
  const [message,setMessage]=useState("");
  const [targetOpen,setTargetOpen]=useState(false);
  const [demoTargets,setDemoTargets]=useState(readDemoTargets);
  const targetInputRef=useRef(null);
  useEffect(()=>{if(targetOpen)targetInputRef.current?.focus();},[targetOpen]);
  useEffect(()=>{
    if (demo) return;
    const abort=new AbortController(), config={signal:abort.signal};
    Promise.all([api.get("/leads/",config),api.get("/followups/recommendations",config)]).then(([leads,actions])=>{
      if (!abort.signal.aborted) {setContext({leads:leads.data,actions:actions.data.recommendations});setContextError(false);}
    }).catch(()=>{if (!abort.signal.aborted) setContextError(true);});
    return ()=>abort.abort();
  },[attempt,demo]);
  const deals=data?.deals??[];
  const quarters=new Set([quarter,...(data?.targets??[]).map(t=>t.quarter)]);
  for (const d of deals) quarters.add(quarterRange(d.actual||d.expected).id);
  const year=Number(today().slice(0,4));
  if (!demo) for(let y=year-1;y<=year+1;y++) for(let q=1;q<=4;q++) quarters.add(y+"-Q"+q);
  const referenceDate=demo?data?.referenceDate:today();
  const metrics=quarterMetrics(deals,quarter,currency,stage,referenceDate);
  const targetKey=quarter+":"+currency;
  const target=demo?demoTargets[targetKey]:data?.targets?.find(t=>t.quarter===quarter && t.currency===currency)?.amount;
  const fmt=n=>money(n,currency);
  const headlineMoney=n=>new Intl.NumberFormat(undefined,{style:"currency",currency,minimumFractionDigits:0,maximumFractionDigits:0}).format(n);
  const shareOverdue=metrics.open>0?Math.round(100*metrics.overdueGross/metrics.open):0;
  const quarterParts=/^(\d{4})-Q([1-4])$/.exec(quarter);
  const closeBy=quarterParts?new Date(Date.UTC(Number(quarterParts[1]),Number(quarterParts[2])*3,0)).toLocaleDateString("en-GB",{day:"numeric",month:"long",timeZone:"UTC"}):"quarter end";
  const gap=target===undefined||target===null?null:Number(target)-metrics.forecast;
  async function save(event) {
    event.preventDefault();
    const amount=Number(new FormData(event.currentTarget).get("amount"));
    if(!Number.isFinite(amount)||amount<0)return;
    setSaving(true);setMessage("");
    try {
      if(demo) {
        const next={...demoTargets,[targetKey]:amount};setDemoTargets(next);
        try {sessionStorage.setItem("fp20-demo-targets",JSON.stringify(next));}catch{}
        setMessage("Practice target saved for this browser session.");
      } else {await api.put("/pipeline/targets/"+quarter,{currency,amount});refresh();setMessage("Target saved.");}
      setTargetOpen(false);
    } catch {setMessage("Could not save target. Please retry.");} finally {setSaving(false);}
  }
  const overdue=deals.filter(d=>referenceDate&&d.currency===currency&&(!stage||d.stage===stage)&&overdueDays(d,referenceDate)>0&&quarterRange(d.expected).id===quarter).sort((a,b)=>Number(b.amount)-Number(a.amount)||a.expected.localeCompare(b.expected));
  const scheduled=deals.filter(d=>referenceDate&&d.currency===currency&&(!stage||d.stage===stage)&&isOpenDeal(d)&&overdueDays(d,referenceDate)===0&&quarterRange(d.expected).id===quarter).sort((a,b)=>Number(b.amount)-Number(a.amount)||a.expected.localeCompare(b.expected));
  const scheduledGross=scheduled.reduce((total,d)=>total+Number(d.amount),0);
  const actions=context?.actions??[];
  const demoBoard=(extra={})=>"/deals/demo?"+new URLSearchParams({quarter,...(stage?{stage}:{}),...extra});
  const shownStages=stages.filter(s=>!demo||["Prospecting","Qualified","Proposal","Won"].includes(s));
  return <main className="workspace-page revenue"><header className="revenue-row"><h1>Dashboard</h1>
    <label>Stage<select value={stage} onChange={e=>setStage(e.target.value)}><option value="">All stages</option>{shownStages.map(s=><option key={s} value={s}>{demo&&s==="Won"?"Converted":s}</option>)}</select></label>
    <label>Quarter<select value={quarter} onChange={e=>{setParams({quarter:e.target.value});setMessage("");setTargetOpen(false);}}>{[...quarters].sort().map(q=><option key={q}>{q}</option>)}</select></label>
    <label>Currency<select value={currency} onChange={e=>{setCurrency(e.target.value);setMessage("");setTargetOpen(false);}}>{(demo?["USD"]:currencies).map(c=><option key={c}>{c}</option>)}</select></label>
    <Link className="button-primary" to={demo?demoBoard():"/Leads/#add-lead-title"}>{demo?"Deals board":"+ Add lead"}</Link></header>
    {demo&&data&&<DemoSource data={data}/>}
    {error || !data ? <LoadState {...{error,refresh}}/> :
    <><div className="revenue-kpis" aria-live="polite">
      <article className="surface"><small>{demo?"Indicative forecast":"Pipeline forecast"}</small><strong>{headlineMoney(metrics.forecast)}</strong><small>Excludes overdue weighted value</small></article>
      <article className="surface"><small>Gap to target</small><strong>{stage?"All stages only":gap===null?"Not set":gap===0?"On target":gap<0?headlineMoney(-gap)+" above":headlineMoney(gap)+" short"}</strong>
        <button className="button-secondary target-button" aria-expanded={targetOpen} aria-controls={targetOpen?"quarterly-target":undefined} onClick={()=>setTargetOpen(v=>!v)}>{target===undefined||target===null?"Set target":"Edit target"}</button></article>
      <article className="surface"><small>Open pipeline (gross)</small><strong>{headlineMoney(metrics.open)}</strong><small className={metrics.overdueGross>0?"kpi-risk":undefined}>{headlineMoney(metrics.overdueGross)} overdue ({shareOverdue}% of gross)</small></article>
      <article className="surface"><small>{demo?"Converted value":"Closed-won value"}</small><strong>{headlineMoney(metrics.converted)}</strong><small>{metrics.wonCount} {demo?"historical conversions":"won deals"}</small>{demo&&metrics.churnedCount>0&&<small>{metrics.churnedCount} later churned · {headlineMoney(metrics.churnedValue)}</small>}</article>
    </div>
    {targetOpen&&<section className="surface target-settings" id="quarterly-target"><h2>{demo?"Practice target":"Quarterly target"} · {quarter} · {currency}</h2><p>{demo?"Set your own illustrative target for comparison only. The source did not supply targets.":"Set a target for the whole quarter and currency."}</p><form key={targetKey} onSubmit={save}><label>Target ({currency})<input ref={targetInputRef} name="amount" type="number" min="0" step=".01" required defaultValue={target??""}/></label><button className="button-primary" disabled={saving}>Save target</button><button className="button-secondary" type="button" onClick={()=>setTargetOpen(false)}>Cancel</button></form></section>}{message&&<p role="status">{message}</p>}
    <div className="pipeline-weights"><strong>Stage weights (assumptions):</strong>{shownStages.filter(s=>s.toLowerCase() in DEFAULT_STAGE_PROBABILITIES).map(s=><span key={s}>{s} {DEFAULT_STAGE_PROBABILITIES[s.toLowerCase()]}%</span>)}<small>Not trained probabilities.</small></div>
    <div className="revenue-grid revenue-priorities">
    <section className="surface today-actions" id="today-actions" aria-labelledby="today-actions-title">
      <h2 id="today-actions-title">{demo?"Overdue opportunities":"Overdue deals"} <span className="action-count">{metrics.overdueCount} of {metrics.openCount} open</span></h2><small>{quarter} · {demo?"As of "+referenceDate:"As of today"} · {stage||"All stages"} · {currency}</small>
      <p className="risk-summary">{fmt(metrics.atRisk)} weighted at risk (excluded)</p>
      {!overdue.length&&<p>No overdue deals in this selection.</p>}
      <ul className="action-list overdue-list">{overdue.slice(0,5).map(d=><li key={d.id}><Link to={demo?demoBoard({overdue:"1",deal:d.id}):"/deals?deal="+d.id}>{d.company}</Link><small>{fmt(d.amount)} · {overdueDays(d,referenceDate)} days overdue</small></li>)}</ul>
      {demo&&overdue.length>0&&<Link to={demoBoard({overdue:"1"})}>View all {overdue.length} overdue opportunities</Link>}{!demo&&overdue.length>5&&<Link to="/deals">Open Deals board for more</Link>}
      {!demo&&<><h3>Today's follow-ups (all leads)</h3>{contextError?<LoadState error="Could not load follow-ups." refresh={()=>retry(n=>n+1)}/>:!context?<p role="status">Loading follow-ups.</p>:!actions.length?<p>No pending follow-ups.</p>:<ul className="action-list">{actions.map(a=><li key={a.id}><Link to={a.category==="overdue_action_item"?"/conversations/"+a.lead_id:"/outreach/"+a.lead_id}>{a.company_name}</Link><small>{a.next_action}</small></li>)}</ul>}</>}
    </section><RevenueChart months={metrics.months} quarter={quarter} format={fmt} demo={demo}/></div>
    <div className="revenue-grid">
      <section className="surface"><h2>Gross pipeline by stage</h2>{metrics.pipeline.size?stages.filter(s=>metrics.pipeline.has(s)).map(s=><p className="rank-row" key={s}><span>{s}</span><strong>{fmt(metrics.pipeline.get(s))}</strong></p>):<p>No open deals match these filters.</p>}<Link to={demo?demoBoard():"/deals"}>Open Deals board</Link></section>
      <section className="surface schedule-panel"><h2>Closing by {closeBy}</h2><p className="schedule-summary"><strong>{scheduled.length} on-schedule open {scheduled.length===1?"deal":"deals"}</strong> · {fmt(scheduledGross)} gross</p>
        <p>Expected close in {quarter}, not overdue as of {referenceDate||"the reference date"}.</p>
        {scheduled.length?<ul className="action-list overdue-list">{scheduled.slice(0,5).map(d=><li key={d.id}><Link to={demo?demoBoard({schedule:"1",deal:d.id}):"/deals?deal="+d.id}>{d.company}</Link><small>{fmt(d.amount)} · Expected {d.expected}</small></li>)}</ul>:<p>No open deals remain on schedule in this selection.</p>}
        {scheduled.length>0&&<Link to={demo?demoBoard({schedule:"1"}):"/deals"}>{demo?"View all "+scheduled.length+" on-schedule deals":"Open Deals board"}</Link>}
      </section></div></>}
  </main>;
}
