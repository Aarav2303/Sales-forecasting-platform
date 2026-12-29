import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Plug, ShieldCheck } from "lucide-react";
import "./Home.css";

const steps = [
  { name: "Forecast", title: "Check the quarter",
    detail: "Model a delay without editing deals. Northstar’s $20,000 proposal at 60% puts $12,000 of weighted pipeline in play." },
  { name: "Qualify", title: "Review the lead",
    detail: "Rule-based scores explain lead priority. Northstar has a named contact and a proposal, but the approval date is still open." },
  { name: "Draft", title: "Ask for a date",
    detail: "Use a stage-aware draft to clarify timing with Mira. Review and edit the message before sending it yourself." },
];

function Forecast({ delayed, onChange }) {
  const line = delayed ? "L370 63 L440 55" : "L370 39 L440 15";
  return <>
    <p>Q2 weighted pipeline</p>
    <strong role="status" className="sg-total">{delayed ? "$72,000" : "$84,000"}</strong>
    <svg viewBox="0 0 460 150" role="img" aria-label="Cumulative weighted pipeline rises through April, May and June">
      <defs>
        <linearGradient id="sg-fill" x2="0" y2="1">
          <stop stopColor="#48efac" stopOpacity=".4"/>
          <stop offset="1" stopColor="#48efac" stopOpacity="0"/>
        </linearGradient>
      </defs>
      <path stroke="#ffffff20" strokeDasharray="4 5" d="M10 15H450 M10 55H450 M10 95H450 M10 135H450"/>
      <path fill="url(#sg-fill)" d={`M18 132 L85 115 L151 110 L222 78 L300 72 ${line} V140 H18Z`}/>
      <path fill="none" stroke="#56ffc1" strokeWidth="3" pathLength="1"
        d={`M18 132 L85 115 L151 110 L222 78 L300 72 ${line}`}/>
      <circle cx="440" cy={delayed ? 55 : 15} r="6" fill="#62ffc1" stroke="#fff" strokeWidth="2"/>
    </svg>
    <div className="sg-row"><span>Apr</span><span>May</span><span>Jun</span></div>
    <button className="sg-switch" role="switch" aria-checked={delayed} onClick={onChange}>
      <span aria-hidden="true"/> Move Northstar to Q3
    </button>
    <p className="sg-impact">$20,000 × 60% = $12,000 in {delayed ? "Q3" : "Q2"}</p>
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

function TourTabs({ step, onSelect, controls }) {
  function navigate(event) {
    const next = {
      ArrowRight: (step + 1) % steps.length,
      ArrowLeft: (step + steps.length - 1) % steps.length,
      Home: 0,
      End: steps.length - 1,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    onSelect(next);
    controls.current[next].focus();
  }

  return <div className="sg-options" role="tablist" aria-label="Tour view"
    style={{ "--step": step }} onKeyDown={navigate}>
    {steps.map(({ name }, i) =>
      <button key={name} role="tab" id={`sg-tab-${i}`} aria-controls={`sg-panel-${i}`}
        aria-selected={step === i} tabIndex={step === i ? 0 : -1}
        ref={el => { controls.current[i] = el; }} onClick={() => onSelect(i)}>
        {name}
      </button>)}
  </div>;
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
      <Link className="sg-brand" to="/">SalesGenie</Link>
      <nav aria-label="Homepage"><a href="#workflow">Workflow</a><a href="#connections">Integrations &amp; security</a></nav>
      <Link to="/login">Sign in</Link>
    </header>
    <main>
      <section className="sg-hero">
        <div>
          <h1>What if a deal<br/><em>slips a quarter?</em></h1>
          <p>Move a proposal out of June, see how the forecast changes and draft a follow-up to confirm the buyer’s timeline.</p>
          <button className="sg-cta" onClick={() => explore(0)}>Take the tour</button>
          <small>No sign-up required</small>
        </div>
        <section id="sg-tour" aria-label="Interactive product tour">
          <div className="sg-row"><strong>Product tour</strong><span>Fictional data</span></div>
          <TourTabs step={step} onSelect={setStep} controls={controls}/>
          <div className="sg-panels">
            {[
              <Forecast key="forecast" delayed={delayed} onChange={() => setDelayed(value => !value)}/>,
              <Lead key="lead"/>,
              <Draft key="draft"/>,
            ].map((panel, i) =>
              <div key={panel.key} role="tabpanel" id={`sg-panel-${i}`} aria-labelledby={`sg-tab-${i}`}
                tabIndex={step === i ? 0 : -1} aria-hidden={step !== i} inert={step !== i}>
                {panel}
              </div>)}
          </div>
        </section>
      </section>
      <section id="workflow">
        <h2>Inside the Northstar example</h2>
        <ol>
          {steps.map(({ title, detail, name }, i) => <li key={name}>
            <h3>{title}</h3><p>{detail}</p>
            <button onClick={() => explore(i)}>View {name.toLowerCase()}</button>
          </li>)}
        </ol>
      </section>
      <section id="connections" className="sg-grid">
        <div><Plug/><h3>Integrations</h3><p>Preview and import HubSpot contacts. Gemini helps draft outreach and summarize meetings when configured.</p></div>
        <div><ShieldCheck/><h3>Workspace security</h3><p>Sign-in uses cookie-based sessions. Workspace access checks and CSRF protection guard authenticated requests.</p></div>
        <Link to="/Dashboard/">Open dashboard</Link>
      </section>
    </main>
  </div>;
}
