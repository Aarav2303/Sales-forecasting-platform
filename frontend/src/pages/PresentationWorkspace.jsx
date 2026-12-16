import { mavenDemoOpportunities } from "./mavenDemoOpportunities";
import CsvForecastInput from "./CsvForecastInput";
import PipelineForecast from "./PipelineForecast";
import ScenarioLab, { capacityGap } from "./ScenarioLab";
import { labelMonth } from "./salesCsv";
import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import "./PresentationWorkspace.css";
import { API_BASE } from "../api/baseUrl";

const sampleHistory = [84,90,89,97,101,105].map((units,i)=>({period:2026*12+6+i,units}));
const headline = {dashboard:"Dashboard", prediction:"Sales Prediction", strategy:"Strategic Info"};
const integer = new Intl.NumberFormat("en-US");

function forecast(history,n) {
  const first = history[0], last = history.at(-1);
  const slope = (last.units - first.units) / (last.period-first.period);
  return Array.from({length:n},(_,i)=>({period:last.period+i+1,units:Math.max(0,Math.round(last.units+slope*(i+1)))}));
}



function useLeads(enabled, revision) {
  const [state,setState] = useState({status:"loading", leads:[]});
  useEffect(()=>{
    if (!enabled) return;
    const controller = new AbortController();
    let active = true;
    const load = async () => {
      const res = await fetch(API_BASE + "/leads/", {signal:controller.signal});
      if (!res.ok) throw new Error("Lead request failed");
      const leads = await res.json();
      if (!Array.isArray(leads)) throw new Error("Unexpected lead response");
      if (active) setState({status:"ready",leads});
    };
    load().catch(()=> {if (active) setState({status:"error", leads:[]});});
    return ()=>{active=false;controller.abort();};
  },[enabled,revision]);
  return [state,setState];
}

function Metric({label,value,note}) {
  return <article className="surface pres-card pres-metric"><span>{label}</span><strong>{value}</strong><small>{note}</small></article>;
}

function DashboardCharts({leads, visible, statuses, filter, setFilter, normalized, isMaven, onDrill}) {
  const [company, setCompany] = useState(null);
  const colors = ["var(--chart-mint)", "var(--chart-forest)", "var(--chart-sea)", "var(--chart-sage)", "var(--chart-ink)"];
  const statusRows = statuses.map((name,i)=>({name, count:leads.filter(l=>normalized(l)===name).length, color:colors[i % colors.length]}));
  const amounts = new Map();
  for (const lead of visible) {
    const name = lead.company_name?.trim();
    if (!name) continue;
    const key = name.toLowerCase();
    const current = amounts.get(key) ?? {key,name,count:0};
    current.count += 1;
    amounts.set(key,current);
  }
  const top = [...amounts.values()].sort((a,b)=>b.count-a.count || a.name.localeCompare(b.name)).slice(0,6);
  const activeCompany = top.find(item=>item.key===company);
  const max = top[0]?.count || 1;
  let offset = 0;
  return <div className="pres-charts">
    <section className="surface pres-card" aria-labelledby="pres-donut-title">
      <h2 id="pres-donut-title">{isMaven ? "Deal Stage Distribution" : "Lead Status Distribution"}</h2>
      <p>Select a category to filter the dashboard and company chart.</p>
      {!leads.length ? <p className="pres-chart-empty">No categories to display yet.</p> : <div className="pres-donut-layout">
        <div className="pres-donut">
          <svg viewBox="0 0 120 120" aria-hidden="true">
            <circle cx="60" cy="60" r="46" fill="none" stroke="var(--line)" strokeWidth="15"/>
            {statusRows.map(({name,count,color})=>{
              const share = 100 * count / leads.length;
              const from = offset;
              offset += share;
              return <circle key={name} cx="60" cy="60" r="46" fill="none" style={{stroke:color}} strokeWidth="15" pathLength="100" strokeDasharray={share+" "+(100-share)} strokeDashoffset={-from} transform="rotate(-90 60 60)" opacity={filter==="all" || filter===name ? 1 : .28}/>;
            })}
          </svg>
          <div className="pres-donut-text"><strong>{visible.length}</strong><span>{isMaven ? (filter==="all"?"Opportunities":"Filtered deals") : (filter==="all"?"Total leads":"Filtered leads")}</span></div>
        </div>
        <div className="pres-legend" aria-label="Filter by lead status">
          {statusRows.map(({name,count,color})=><button key={name} type="button" aria-pressed={filter===name} onClick={()=>{setCompany(null);setFilter(filter===name?"all":name);onDrill?.(filter===name?null:{kind:"status",value:name});}}><span className="pres-dot" style={{background:color}}/><span className="pres-status-name">{name}</span><strong>{count} <small>({Math.round(100*count/leads.length)}%)</small></strong></button>)}
          {filter!=="all" && <button className="pres-reset" type="button" onClick={()=>{setCompany(null);setFilter("all");}}>Clear status filter</button>}
        </div>
      </div>}
    </section>
    <section className="surface pres-card" aria-labelledby="pres-companies-title">
      <h2 id="pres-companies-title">{isMaven ? "Opportunities by Company" : "Leads by Company"}</h2>
      <p>{filter==="all"?"Top companies by record count.":"Top companies for the selected status."}</p>
      {!top.length ? <p className="pres-chart-empty">No company data for this selection.</p> : <ul className="pres-company-chart">
        {top.map(({key,name,count})=><li key={key}><button type="button" className="pres-company" aria-pressed={company===key} aria-label={name+": "+count+" "+(isMaven?(count===1?"opportunity":"opportunities"):(count===1?"lead":"leads"))} onClick={()=>setCompany(company===key?null:key)}>
          <span className="pres-company-name">{name}</span><span className="pres-company-track" aria-hidden="true"><span style={{width:100*count/max+"%"}}/></span><strong>{count}</strong>
        </button></li>)}
      </ul>}
      {activeCompany && <p className="pres-chart-detail" role="status"><strong>{activeCompany.name}</strong> accounts for {Math.round(activeCompany.count*100/visible.length)}% of the records in this view.</p>}
    </section>
    {isMaven&&<section className="surface pres-card" aria-labelledby="pres-industry-title"><h2 id="pres-industry-title">Industry segments</h2><p>Select an industry to inspect its matching opportunities.</p><div className="pres-legend">{[...new Set(visible.map(lead=>lead.industry).filter(Boolean))].sort().map(industry=><button key={industry} type="button" onClick={()=>onDrill?.({kind:"industry",value:industry})}><span className="pres-dot"/><span className="pres-status-name">{industry}</span><strong>{visible.filter(lead=>lead.industry===industry).length}</strong></button>)}</div></section>}
  </div>;
}



const sampleCompanies = [
  ["Brightline Labs", [4, 3, 1]],
  ["Cobalt Systems", [2, 2, 3]],
  ["Northstar Analytics", [3, 1, 1]],
  ["Aster Logistics", [1, 2, 1]],
  ["Riverbend Retail", [2, 0, 1]],
  ["Evergreen Works", [1, 1, 1]],
];
const sampleStatuses = ["new", "contacted", "interested"];
const sampleLeads = sampleCompanies.flatMap(([company, counts]) =>
  counts.flatMap((count, index) =>
    Array.from({length:count}, () => ({company_name:company, status:sampleStatuses[index]}))
  )
);
const sampleFirst = import.meta.env.DEV && API_BASE.endsWith("/demo-api");


function SalesSnapshot({dataset}) {
  const history = dataset?.history ?? sampleHistory;
  const latest = history.at(-1);
  const total = history.reduce((sum,row)=>sum+row.units,0);
  return <section className="surface pres-card pres-sales-snapshot" aria-labelledby="sales-snapshot-title">
    <div className="pres-snapshot-head">
      <div><h2 id="sales-snapshot-title">Sales Snapshot</h2><p>{dataset ? <>Source: <strong>{dataset.name}</strong></> : "Built-in sample sales history. Upload a CSV in Sales Prediction to use your own data."}</p></div>
      <span className="count-label">{dataset?"Uploaded data":"Sample data"}</span>
    </div>
    <div className="pres-grid pres-snapshot-metrics">
      <Metric label="Total units sold" value={integer.format(total)} note={history.length+" months in this dataset"}/>
      <Metric label="Latest month" value={integer.format(latest.units)} note={labelMonth(latest.period,true)+" units sold"}/>
    </div>
    <p>Historical units sold · most recent {Math.min(6,history.length)} months</p>
    <ForecastChart history={history} rows={[]} isUploaded={Boolean(dataset)}/>
  </section>;
}



function Dashboard({dataset}) {
  const [searchParams] = useSearchParams();
  const query = searchParams.get("q")?.trim().toLowerCase() ?? "";
  const [revision,refresh] = useState(0);
  const [source,setSource] = useState(sampleFirst ? "maven" : "crm");
  const [filter,setFilter] = useState("all");
  const [sector,setSector] = useState("all");
  const [drill,setDrill] = useState(null);
  const isMaven = source === "maven";
  const isSample = source !== "crm";
  const [state,setState] = useLeads(!isSample,revision);
  const {leads,status} = isSample ? {leads:isMaven ? mavenDemoOpportunities : sampleLeads,status:"ready"} : state;
  const normalized = l => String(l.status || "unknown").trim().toLowerCase() || "unknown";
  const sectors = isMaven ? [...new Set(leads.map(l=>l.industry))].sort() : [];
  const inSector = isMaven && sector!=="all" ? leads.filter(l=>l.industry===sector) : leads;
  const scoped = query ? inSector.filter(lead=>[lead.company_name,lead.contact_person,lead.email,lead.industry].some(value=>String(value??"").toLowerCase().includes(query))) : inSector;
  const statuses = [...new Set(scoped.map(normalized))].sort();
  const activeFilter = statuses.includes(filter) ? filter : "all";
  const visible = activeFilter === "all" ? scoped : scoped.filter(l=>normalized(l)===activeFilter);
  const companies = new Set(visible.map(l=>l.company_name?.trim().toLowerCase()).filter(Boolean));
  const count = name => visible.filter(l=>normalized(l)===name).length;

  function changeSource(value) {
    setSource(value);setFilter("all");setSector("all");setDrill(null);
    setState({status:"loading",leads:[]});refresh(v=>v+1);
  }
  const retry = ()=>{setState({status:"loading",leads:[]});setFilter("all");refresh(v=>v+1);};
  return <>
    <div className="pres-tools">
      <label>Data source <select value={source} onChange={e=>changeSource(e.target.value)}><option value="crm">Connected CRM</option><option value="maven">Maven B2B demo</option><option value="sample">Original sample leads</option></select></label>
      {isMaven&&<label>Sector <select value={sector} onChange={e=>{setSector(e.target.value);setFilter("all");}}><option value="all">All sectors</option>{sectors.map(s=><option key={s}>{s}</option>)}</select></label>}
      <label>{isMaven?"Deal stage":"Status"} <select value={activeFilter} onChange={e=>setFilter(e.target.value)}><option value="all">All stages</option>{statuses.map(s=><option key={s}>{s}</option>)}</select></label>
      {isSample ? <span className="count-label">{isMaven?"Demo data · 150 opportunities":"Sample data · 30 synthetic leads"}</span> : <button type="button" className="button-secondary" onClick={retry}>Refresh leads</button>}
    </div>
    {query&&<p className="count-label" role="status">Search: {query} · {visible.length} matches</p>}
    {isMaven&&<p className="surface pres-card">Adapted from <a className="font-semibold underline text-accent-ink" href="https://mavenanalytics.io/data-playground/crm-sales-opportunities" target="_blank" rel="noreferrer">Maven Analytics: CRM Sales Opportunities</a>. This fictional demo uses a balanced subset of Won, Lost, and Engaging deals. These are opportunities, not contacts, and are not synced to HubSpot.</p>}
    {status==="loading" && <p role="status" className="surface pres-card">Loading leads…</p>}
    {status==="error" && <p role="alert" className="surface pres-card">Couldn’t load leads. Check that the API is running, then select Refresh leads.</p>}
    {status==="ready" && <>
      <div className="pres-grid">
        <Metric label={isMaven?"Total opportunities":"Total leads"} value={visible.length} note={isMaven?"Maven B2B demo subset":isSample?"Synthetic demonstration records":"From the connected lead database"}/>
        <Metric label="Companies" value={companies.size} note="Unique company names"/>
        <Metric label={isMaven?"Engaging":"Contacted"} value={count(isMaven?"engaging":"contacted")} note={isMaven?"Deals in progress":"Leads marked contacted"}/>
        <Metric label={isMaven?"Won":"Interested"} value={count(isMaven?"won":"interested")} note={isMaven?"Closed-won deals":"Leads marked interested"}/>
      </div>
      <DashboardCharts key={revision+":"+sector} leads={scoped} visible={visible} statuses={statuses} filter={activeFilter} setFilter={setFilter} normalized={normalized} isMaven={isMaven} onDrill={setDrill}/>
      {drill&&<aside className="surface pres-card pres-drill" aria-label="Matching records"><div className="pres-snapshot-head"><div><span className="scenario-kicker">CHART DRILL-DOWN</span><h2>{drill.value}</h2><p>Matching records under the active dashboard filters.</p></div><button className="button-secondary" type="button" onClick={()=>setDrill(null)}>Close</button></div><ul>{visible.filter(lead=>drill.kind==="status"?normalized(lead)===drill.value:lead.industry===drill.value).slice(0,12).map((lead,index)=><li key={lead.id??lead.email??index}><strong>{lead.company_name||"Unnamed company"}</strong><span>{lead.contact_person||lead.email||"Record details unavailable"}</span></li>)}</ul></aside>}
    </>}
    <SalesSnapshot dataset={dataset}/>
    <div className="pres-tools"><Link className="button-primary" to="/sales-prediction">Open Sales Prediction →</Link><Link className="button-secondary" to="/Leads/">Open CRM lead directory</Link></div>
  </>;
}



function ForecastChart({history, rows, isUploaded, capacity = null}) {
  const recent = history.slice(-6);
  const values = [...recent,...rows];
  const peak = Math.max(1,capacity ?? 0,...values.map(r=>r.units));
  const magnitude = 10 ** Math.floor(Math.log10(peak / 4));
  const step = Math.max(1,Math.ceil((peak / 4) / magnitude) * magnitude);
  const upper = step * 4;
  const coord = (entry,i)=>[58+(i*610/Math.max(1,values.length-1)),220-(entry.units/upper)*176];
  const line = (arr,start) => arr.map((entry,i)=>coord(entry,i+start).join(",")).join(" ");
  const compact = new Intl.NumberFormat("en",{notation:"compact",maximumFractionDigits:1});
  return <div className="pres-chart"><svg viewBox="0 0 720 258" role="img" aria-label={(isUploaded?"Uploaded":"Sample")+(rows.length?" historical and projected sales units":" historical sales units")}>
    {[0,step,2*step,3*step,upper].map(v=><g key={v}><line x1="58" x2="675" y1={coord({units:v},0)[1]} y2={coord({units:v},0)[1]} stroke="var(--line)"/><text x="8" y={coord({units:v},0)[1]+4} fill="var(--text-muted)" fontSize="13">{compact.format(v)}</text></g>)}
    <polyline points={line(recent,0)} fill="none" stroke="var(--text-muted)" strokeWidth="3"/>
    {rows.length>0&&<polyline points={line([recent.at(-1),...rows],recent.length-1)} fill="none" stroke="var(--pres-chart)" strokeWidth="3" strokeDasharray="7 5"/>}
    {capacity !== null && rows.length > 0 && <line x1={coord(recent.at(-1),recent.length-1)[0]} x2={coord(rows.at(-1),values.length-1)[0]} y1={coord({units:capacity},0)[1]} y2={coord({units:capacity},0)[1]} stroke="#249eb7" strokeWidth="2.5"/>}
    {values.map((v,i)=><g key={v.period}><title>{labelMonth(v.period,true)}: {integer.format(v.units)} units</title><circle cx={coord(v,i)[0]} cy={coord(v,i)[1]} r="4" fill={i<recent.length?"var(--text-muted)":"var(--pres-chart)"}/><text x={coord(v,i)[0]} y="244" textAnchor="middle" fill="var(--text-muted)" fontSize="13">{labelMonth(v.period)}</text></g>)}
  </svg></div>;
}

function horizonFromUrl() {
  const requested = Number(new URLSearchParams(window.location.search).get("horizon"));
  return [1,3,6].includes(requested)?requested:6;
}

function scenarioFromUrl() {
  const raw = new URLSearchParams(window.location.search).get("capacity");
  if (raw === null || !/^\d+$/.test(raw)) return null;
  const value = Number(raw);
  return Number.isSafeInteger(value) ? value : null;
}

function Prediction({dataset,onDataset}) {
  const [horizon,setHorizon] = useState(horizonFromUrl);
  const [scenario,setScenario] = useState(scenarioFromUrl);
  const capacity = scenario ?? (dataset ? dataset.history.at(-1).units : 115);
  const history = dataset?.history ?? sampleHistory;
  const latest = history.at(-1);
  const rows = forecast(history,horizon);
  const total = rows.reduce((sum,r)=>sum+r.units,0);
  return <>
    <CsvForecastInput dataset={dataset} onDataset={onDataset}/>
    <PipelineForecast/>
    <div className="pres-tools"><label>Forecast horizon <select value={horizon} onChange={e=>setHorizon(Number(e.target.value))}>{[1,3,6].map(n=><option key={n} value={n}>{n} {n===1?"month":"months"}</option>)}</select></label><span className="count-label">{dataset?"Uploaded data":"Sample data"} · simple trend baseline</span></div>
    <div className="pres-grid" aria-live="polite"><Metric label="Projected units" value={integer.format(total)} note={"Total over the next "+horizon+" months"}/><Metric label="Last actual month" value={integer.format(latest.units)} note={labelMonth(latest.period,true)+" units"}/><Metric label="Final projected month" value={integer.format(rows.at(-1).units)} note={labelMonth(rows.at(-1).period,true)+" projected units"}/></div>
    <ScenarioLab rows={rows} onCapacity={setScenario} maxCapacity={Math.max(200,capacity,Math.ceil(Math.max(latest.units,...rows.map(row=>row.units))*1.5))} chart={<ForecastChart history={history} rows={rows} isUploaded={Boolean(dataset)} capacity={capacity}/>}/>
    <section className="surface pres-card"><h2>Historical units and forecast</h2><p>Solid: last six months of {dataset?"uploaded":"sample"} data · Dashed: trend extrapolation</p><details><summary>View forecast values</summary><ul>{rows.map(r=><li key={r.period}>{labelMonth(r.period,true)}: {integer.format(r.units)} units</li>)}</ul></details></section>
    <div className="pres-tools"><Link className="button-primary" to={"/strategic-info?horizon="+horizon+"&capacity="+capacity}>Open Strategic Info →</Link></div>
  </>;
}

function Strategy({dataset}) {
  const horizon = horizonFromUrl();
  const capacity = scenarioFromUrl();
  const history = dataset?.history ?? sampleHistory;
  const latest = history.at(-1);
  const rows = forecast(history,horizon);
  const last = rows.at(-1);
  const change = last.units - latest.units;
  const total = rows.reduce((sum,r)=>sum+r.units,0);
  const comparison = change===0?"the same as":integer.format(Math.abs(change))+" "+(change>0?"above":"below");
  return <>
    <div className="pres-tools"><span className="count-label">{dataset?"Uploaded data":"Sample data"} · {horizon}-month outlook</span></div>
    <div className="pres-grid">
      <article className="surface pres-card"><h2>Review capacity</h2><p>The baseline projects <strong>{integer.format(total)} units</strong> across the selected horizon. Compare that with available capacity before allocating inventory.</p></article>
      <article className="surface pres-card"><h2>Check whether the trend holds</h2><p>{labelMonth(last.period,true)} projects <strong>{integer.format(last.units)} units</strong>, {comparison} the last actual month. Compare the next actual month with the forecast before acting on the trend.</p></article>
    </div>
    {capacity !== null && <section className="surface pres-card"><h2>Capacity scenario</h2><p>Assumed monthly capacity: <strong>{integer.format(capacity)} units</strong>. {rows.some(row=>capacityGap(row,capacity)>0) ? "Plan for these projected monthly shortfalls before allocating inventory:" : "All projected months fit the assumed capacity."}</p>{rows.some(row=>capacityGap(row,capacity)>0) && <ul>{rows.filter(row=>capacityGap(row,capacity)>0).map(row=><li key={row.period}>{labelMonth(row.period,true)}: {integer.format(capacityGap(row,capacity))} units over capacity</li>)}</ul>}</section>}
    <section className="surface pres-card"><h2>What this does not show</h2><p>This is a trend baseline, not a trained model. It does not account for seasonality, promotions, or uncertainty.</p></section>
    <div className="pres-tools"><Link className="button-secondary" to={"/sales-prediction?horizon="+horizon+(capacity===null?"":"&capacity="+capacity)}>Back to Sales Prediction</Link></div>
  </>;
}



export default function PresentationWorkspace({view,dataset,onDataset}) {
  const intro = {dashboard:"See where your leads stand and move into the forecast.",prediction:"Explore how the projection changes with sales history and forecast horizon.",strategy:"Turn the forecast outlook into two concrete checks."};
  return <main className="workspace-page pres-workspace"><header className="page-heading pres-heading"><span>SALES WORKSPACE</span><h1>{headline[view]}</h1><p>{intro[view]}</p></header>{view==="dashboard"?<Dashboard dataset={dataset}/>:view==="prediction"?<Prediction dataset={dataset} onDataset={onDataset}/>:<Strategy dataset={dataset}/>}</main>;
}
