import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ChartColumn, Contact, NotebookText, Mail, Search, ListChecks, UserCheck, RotateCcw } from "lucide-react";
import "./Home.css";

const money = value => "$" + value.toLocaleString("en-US");
const weighted = 20000 * 0.6;
const initialDraft = "Hi Mira,\n\nThanks for reviewing the Northstar proposal. When will your finance team meet to discuss approval? I can share a breakdown of the rollout costs ahead of time.\n\nBest,\nSam";

// Animate only the visual number. Assistive technology gets the final value once.
function CountUp({ value }) {
  const [shown, setShown] = useState(value);
  const current = useRef(value);
  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame;
    const start = performance.now();
    const from = current.current;
    function tick(now) {
      const t = motion.matches ? 1 : Math.min(1, (now - start) / 700);
      current.current = Math.round(value + (from - value) * (1 - t) ** 3);
      setShown(current.current);
      if (t < 1) frame = requestAnimationFrame(tick);
    }
    if (from !== value) frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return <strong className="sg-number" role="status">
    <span aria-hidden="true">{money(shown)}</span><span className="sr-only">{money(value)}</span>
  </strong>;
}

function Pipeline({ months, total, delayed, onDelay }) {
  return <div className="sg-scene">
    <div className="sg-board">
      <div className="sg-between"><b>Pipeline forecast</b><small>Q2 · Fictional data</small></div>
      <CountUp value={total}/>
      <p>Weighted pipeline in USD</p>
      <div className="sg-chart">
        {months.map(([name, amount], index) =>
          <div className="sg-month" key={name}>
            <div className="sg-bar" style={{ height: amount / 400 + "%", animationDelay: index * 90 + "ms" }}>
              <b>{money(amount)}</b>
              {index === 2 && !delayed && <i style={{ height: weighted / amount * 100 + "%" }}/>}
            </div>
            <span>{name}</span>
          </div>)}
      </div>
      <div className="sg-legend">
        Northstar · {money(weighted)} weighted {delayed ? "in July (outside Q2)" : "in June"}
      </div>
    </div>
    <div className="sg-deal">
      <div key={String(delayed)} className="sg-slip">
        <div className="sg-between"><b>Northstar Analytics</b><Contact/></div>
        <h3>{delayed ? "July" : "June"} close</h3>
        <p>$20,000 proposal × 60% assumed win chance (illustrative)</p>
        <strong>{money(weighted)} in {delayed ? "Q3" : "Q2"}</strong>
        <p>{delayed ? "June loses $12,000. Confirm the revised date with Mira." : "Finance approval is pending. Try a one-month delay."}</p>
      </div>
      <button className="sg-switch" role="switch" aria-checked={delayed} onClick={() => onDelay(!delayed)}>
        <span/>Move deal to July
      </button>
      <button className="sg-reset" disabled={!delayed} onClick={() => onDelay(false)}><RotateCcw size={16}/>Reset scenario</button>
    </div>
  </div>;
}

function Relay({ delayed, total, openDraft }) {
  const stages = [
    [Contact, "Lead input", "Start with Mira’s proposal", "Mira Shah · Northstar Analytics", "The example record includes a $20,000 proposal and a contact for the rollout."],
    [Search, "Context", "Read the meeting notes", "“Finance still needs to sign off.”", "The buyer mentioned a finance review. The notes don’t give a date."],
    [ListChecks, "Qualify", "Find the missing detail", "Contact known · Approval date missing", "Prioritize a timing question before treating the close date as confirmed."],
    [ChartColumn, "Forecast", "Model the timing risk", money(total) + " weighted in Q2", delayed ? "The July scenario excludes Northstar’s $12,000 contribution from Q2." : "June includes $12,000 from Northstar. A July close would shift it into Q3."],
    [UserCheck, "Review", "Review the follow-up", "“When will your finance team meet?”", "Check the wording and edit the sample email below. Nothing is sent."],
  ];
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const last = stages.length - 1;
  const [Icon, label, title, evidence, detail] = stages[index];

  useEffect(() => {
    if (!playing || index >= last) return;
    const timer = setTimeout(() => {
      setIndex(index + 1);
      if (index + 1 === last) setPlaying(false);
    }, 3500);
    return () => clearTimeout(timer);
  }, [playing, index, last]);

  function select(i) {
    setPlaying(false);
    setIndex(i);
  }

  return <section id="relay" className="sg-wrap sg-section">
    <div className="sg-between">
      <div><h2>Agent relay</h2><p>Prototype simulation with fictional records. No agents run or update your CRM.</p></div>
      <div className="sg-actions">
        <button className="sg-primary" onClick={() => {
          if (index === last) setIndex(0);
          setPlaying(!playing);
        }}>{playing ? "Pause" : index === last ? "Replay flow" : index ? "Resume flow" : "Play flow"}</button>
        <button onClick={() => select(0)}>Reset</button>
      </div>
    </div>
    <div className="sg-track" role="group" aria-label="Simulation steps">
      {stages.map(([Symbol, name], i) =>
        <button key={name} aria-pressed={index === i} onClick={() => select(i)}>
          <Symbol/>{name}
          {i < last && <span aria-hidden="true" className={playing && index === i ? "pulsing" : ""}/>}
        </button>)}
    </div>
    <div className="sg-evidence" aria-live="polite">
      <div><small>Step {index + 1} of {stages.length} · {label}</small><h3>{title}</h3><p>{detail}</p></div>
      <blockquote key={index}><Icon/>{evidence}</blockquote>
    </div>
    {index === last && <button className="sg-link" onClick={openDraft}>Edit sample draft</button>}
  </section>;
}

const features = [
  [ChartColumn, "Forecast", "Compare the weighted value of each month and see where the proposal lands."],
  [Contact, "Lead priority", "Inspect the recorded signals behind a follow-up decision."],
  [Mail, "Draft", "Edit a stage-aware follow-up locally. Your changes last until you refresh."],
  [NotebookText, "Meeting insights", "Compare the buyer’s words with a sample summary and action item."],
];

function Explorer({ active, setActive, months, total, delayed }) {
  const [draft, setDraft] = useState(initialDraft);
  const [notes, setNotes] = useState(false);
  return <section className="sg-wrap sg-section" id="tour" tabIndex={-1}>
    <h2>Tour the workspace</h2>
    <p>Four views of the same fictional account. No sign-up required.</p>
    <div className="sg-explorer">
      <div role="group" aria-label="Choose a feature">
        {features.map(([Icon, name], i) =>
          <button key={name} aria-pressed={active === i} onClick={() => setActive(i)}><Icon/>{name}</button>)}
      </div>
      <div className="sg-sheet" key={active}>
        <small>Northstar Analytics · {features[active][1]}</small>
        <p role="status">{features[active][2]}</p>
        {active === 0 && <>
          <h3 className="sg-total">Q2 · {money(total)}</h3>
          {months.map(([name, value]) => <div className="sg-meter" key={name}>
            {name}<span><i style={{ width: value / 400 + "%" }}/></span>{money(value)}
          </div>)}
          <p>Northstar contributes $12,000 in {delayed ? "July, outside Q2" : "June"}. <a href="#scenario">Change scenario</a></p>
        </>}
        {active === 1 && <>
          <h3>Mira Shah</h3>
          <dl>{[["Email", "mira@example.com"], ["Stage", "Proposal"], ["Approval date", "Missing"]].map(([field, value]) =>
            <div key={field} className="sg-between"><dt>{field}</dt><dd>{value}</dd></div>)}</dl>
          <button className="sg-link" onClick={() => setActive(2)}>Draft a timing question</button>
        </>}
        {active === 2 && <>
          <label htmlFor="sg-email">To Mira Shah · Unsent</label>
          <textarea id="sg-email" value={draft} onChange={event => setDraft(event.target.value)}/>
          <button className="sg-link" onClick={() => setDraft(initialDraft)}>Restore sample</button>
        </>}
        {active === 3 && <>
          <h3>Rollout review</h3>
          {notes ? <blockquote>“We’re comfortable with the rollout plan. Finance still needs to sign off. I’ll check when they meet.”</blockquote>
            : <><b>Decision pending</b><p>Mira supports the plan. Finance has yet to approve the cost.</p><b>Action for Sam</b><p>Ask Mira for the finance review date.</p></>}
          <button className="sg-link" onClick={() => setNotes(!notes)}>{notes ? "Show summary" : "Read transcript"}</button>
        </>}
      </div>
    </div>
  </section>;
}

export default function Home() {
  const [delayed, setDelayed] = useState(false);
  const [active, setActive] = useState(0);
  const months = [["Apr", 24000], ["May", 28000], ["Jun", 20000 + (delayed ? 0 : weighted)]];
  const total = months.reduce((sum, [, amount]) => sum + amount, 0);

  function tour(index) {
    setActive(index);
    document.getElementById("tour").focus({ preventScroll: true });
    document.getElementById("tour").scrollIntoView();
  }

  return <div className="sg">
    <header className="sg-wrap sg-between">
      <Link className="sg-brand" to="/">SalesGenie</Link>
      <nav><a href="#scenario">Forecast</a><a href="#relay">Agent relay</a><a href="#tour">Product tour</a></nav>
      <Link to="/login">Sign in</Link>
    </header>
    <main>
      <section className="sg-hero">
        <div className="sg-wrap">
          <h1>See which deals <em>shape your quarter.</em></h1>
          <p>Model a late close, check the buyer’s priorities and draft the follow-up that gets you a date.</p>
          <div className="sg-actions"><button className="sg-primary" onClick={() => tour(0)}>Take the tour</button><a href="#relay">Explore the relay</a></div>
          <div id="scenario"><Pipeline {...{ months, total, delayed }} onDelay={setDelayed}/></div>
        </div>
      </section>
      <Relay delayed={delayed} total={total} openDraft={() => tour(2)}/>
      <div className="sg-paper"><Explorer {...{ active, setActive, months, total, delayed }}/></div>
      <footer className="sg-wrap">
        <div><b>Integrations</b><p>Preview and import HubSpot contacts. When configured, Gemini assists with drafts and meeting summaries.</p></div>
        <div><b>Workspace security</b><p>Cookie-based sessions, workspace access checks and CSRF protection guard authenticated requests.</p></div>
        <Link className="sg-primary" to="/Dashboard/">Open dashboard</Link>
      </footer>
    </main>
  </div>;
}
