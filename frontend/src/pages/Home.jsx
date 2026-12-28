import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, ArrowUpRight, ChartSpline, ContactRound, Mail, Plug, ShieldCheck } from "lucide-react";
import "./Home.css";

const steps = [
  { name: "Forecast", icon: ChartSpline, title: "Check the quarter",
    detail: "Model a delay without editing deals. Northstar’s $20,000 proposal at 60% puts $12,000 of weighted pipeline in play." },
  { name: "Qualify", icon: ContactRound, title: "Review the lead",
    detail: "Rule-based scores explain lead priority. Northstar has a named contact and a proposal, but the approval date is still open." },
  { name: "Draft", icon: Mail, title: "Ask for a date",
    detail: "Use a stage-aware draft to clarify timing with Mira. Review and edit the message before sending it yourself." },
];

function Forecast({ delayed, onChange }) {
  const line = delayed ? "L370 63 L440 55" : "L370 39 L440 15";
  return <>
    <p>Q2 weighted pipeline</p>
    <strong className="sg-total">{delayed ? "$72,000" : "$84,000"}</strong>
    <svg viewBox="0 0 460 150" role="img" aria-label="Cumulative weighted pipeline rises through April, May and June">
      <defs>
        <linearGradient id="sg-fill" x2="0" y2="1">
          <stop stopColor="#48efac" stopOpacity=".4"/>
          <stop offset="1" stopColor="#48efac" stopOpacity="0"/>
        </linearGradient>
      </defs>
      <path stroke="#ffffff20" strokeDasharray="4 5" d="M10 15H450 M10 55H450 M10 95H450 M10 135H450"/>
      <path fill="url(#sg-fill)" d={`M18 132 L85 115 L151 110 L222 78 L300 72 ${line} V140 H18Z`}/>
      <path className="sg-line" fill="none" stroke="#56ffc1" strokeWidth="3" pathLength="1"
        d={`M18 132 L85 115 L151 110 L222 78 L300 72 ${line}`}/>
      <circle cx="440" cy={delayed ? 55 : 15} r="6" fill="#62ffc1" stroke="#fff" strokeWidth="2"/>
    </svg>
    <div className="sg-row"><span>Apr</span><span>May</span><span>Jun</span></div>
    <label><input type="checkbox" checked={delayed} onChange={onChange}/> Move Northstar to Q3</label>
  </>;
}

function Lead() {
  return <>
    <p>Lead qualification · Proposal</p>
    <h3>Mira Shah</h3>
    <p>Northstar Analytics</p>
    <dl>
      {[["Email", "mira@example.com"], ["Deal value", "$20,000"], ["Approval date", "Unknown"]].map(([key,value]) =>
        <div key={key} className="sg-row"><dt>{key}</dt><dd>{value}</dd></div>)}
    </dl>
    <b>Next step · Confirm timing</b>
  </>;
}

function Draft() {
  return <>
    <p>Follow-up draft · Unsent</p>
    <h3>Northstar proposal</h3>
    <p>To Mira Shah · mira@example.com</p>
    <label htmlFor="sg-message">Edit this sample locally</label>
    <textarea id="sg-message" rows={5} defaultValue={"Hi Mira,\n\nWhen do you expect to review the proposal? I’d be happy to walk through any questions before then."}/>
  </>;
}

export default function Home() {
  const [step, setStep] = useState(0);
  const [delayed, setDelayed] = useState(false);
  const controls = useRef([]);
  function explore(index) {
    setStep(index);
    controls.current[index].focus({ preventScroll: true });
    document.getElementById("sg-tour").scrollIntoView({ block: "center" });
  }

  return <div className="sg">
    <header className="sg-row">
      <Link className="sg-brand" to="/"><ArrowUpRight/>SalesGenie</Link>
      <nav aria-label="Homepage"><a href="#workflow">Workflow</a><a href="#connections">Integrations &amp; security</a></nav>
      <Link to="/login">Sign in <ArrowUpRight size={17}/></Link>
    </header>
    <main>
      <section className="sg-hero">
        <div>
          <span className="sg-caption">Sales intelligence</span>
          <h1>See what’s at risk.<br/><em>Know who to call.</em></h1>
          <p>Trace a change in your forecast back to the deal, check the lead details and draft your next follow-up in SalesGenie.</p>
          <button className="sg-cta" onClick={() => explore(0)}>Take the tour <ArrowRight size={18}/></button>
          <small>No sign-up required</small>
        </div>
        <section id="sg-tour" aria-label="Interactive product tour">
          <div className="sg-row"><strong>Product tour</strong><span>Fictional data</span></div>
          <div className="sg-options" role="group" aria-label="Tour view">
            {steps.map(({name,icon: Icon},i) =>
              <button key={name} ref={el => { controls.current[i] = el; }} aria-pressed={step === i}
                onClick={() => setStep(i)}><Icon size={17}/>{name}</button>)}
          </div>
          <div aria-live="polite">
            <div hidden={step !== 0}><Forecast delayed={delayed} onChange={() => setDelayed(!delayed)}/></div>
            <div hidden={step !== 1}><Lead/></div>
            <div hidden={step !== 2}><Draft/></div>
          </div>
        </section>
      </section>
      <section id="workflow">
        <span className="sg-caption">Sales assistance · Fictional example</span>
        <h2>One deal, three decisions</h2>
        <div className="sg-grid">
          {steps.map(({title, detail, icon: Icon, name},i) => <article key={name}>
            <Icon/><h3>{title}</h3><p>{detail}</p>
            <button onClick={() => explore(i)}>Explore {name.toLowerCase()} <ArrowRight size={16}/></button>
          </article>)}
        </div>
      </section>
      <section id="connections" className="sg-grid">
        <div><Plug/><h3>Integrations</h3><p>Preview and import HubSpot contacts. Gemini helps draft outreach and summarize meetings when configured.</p></div>
        <div><ShieldCheck/><h3>Workspace security</h3><p>Sign-in uses cookie-based sessions. Workspace access checks and CSRF protection guard authenticated requests.</p></div>
        <Link to="/Dashboard/">Open dashboard <ArrowUpRight/></Link>
      </section>
    </main>
  </div>;
}
