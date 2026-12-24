import { useMemo, useState } from "react";
import { parsePipelineCsv } from "./salesCsv";
import api from "../api/client";
import {currencies} from "./dealMetrics";
import {
  DEFAULT_STAGE_PROBABILITIES,
  isOpenDeal,
  scenarioDealChange,
  shiftSelectedDates,
  summarizePipeline,
  uniqueQuarterRanges,
  withScenarioDates,
} from "./pipelineScenario";

const template = "deal_id,company,stage,amount,expected_close_date,currency,actual_close_date\nD-001,Example Co,Proposal,50000,2026-06-20,USD,\n";
const templateHref = "data:text/csv;charset=utf-8," + encodeURIComponent(template);
const money = (value, currency) => new Intl.NumberFormat("en-US", { style: "currency", currency, maximumFractionDigits: 0 }).format(value);
const dateLabel = (date) => new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }).format(new Date(`${date}T00:00:00Z`));

function targetGap(total, target) {
  return target === null ? null : target - total;
}

function gapLabel(gap, currency) {
  if (gap === null) return "Set a target";
  if (gap === 0) return "On target";
  return gap > 0 ? `${money(gap, currency)} short` : `${money(Math.abs(gap), currency)} above`;
}

function signedMoney(value, currency) {
  if (value === 0) return money(0, currency);
  return `${value > 0 ? "+" : "−"}${money(Math.abs(value), currency)}`;
}

function timingSentence(change, currency, scope) {
  const dates = `${dateLabel(change.originalExpected)} → ${dateLabel(change.revisedExpected)}`;
  if (change.weightedContribution === null) return `${dates}. This deal's stage is unscored, so it contributes no weighted pipeline in either timing.`;
  if (change.weightedContribution === 0) return `${dates}. Its 0% stage assumption contributes ${money(0, currency)}, so no weighted pipeline moved.`;
  if (change.changedQuarter) return `${money(change.weightedContribution, currency)} in weighted pipeline moved from ${change.sourcePeriod.label} to ${change.destinationPeriod.label} (${dates}). In ${scope}, its contribution changed from ${money(change.baselineContribution, currency)} to ${money(change.scenarioContribution, currency)} (${signedMoney(change.delta, currency)}).`;
  return `${dates}. ${money(change.weightedContribution, currency)} remains in ${change.sourcePeriod.label}; in ${scope}, its contribution changed from ${money(change.baselineContribution, currency)} to ${money(change.scenarioContribution, currency)} (${signedMoney(change.delta, currency)}).`;
}

export default function PipelineForecast() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [assumptions, setAssumptions] = useState(DEFAULT_STAGE_PROBABILITIES);
  const [range, setRange] = useState({ start: "", end: "" });
  const [rangeChoice, setRangeChoice] = useState("all");
  const [targetInput, setTargetInput] = useState("");
  const [selectedIds, setSelectedIds] = useState([]);
  const [shiftInput, setShiftInput] = useState("30");
  const [scenarioDates, setScenarioDates] = useState({});
  const [scenarioError, setScenarioError] = useState("");
  const [boardCurrency,setBoardCurrency] = useState("USD");

  async function loadBoard() {
    try {
      const {data:board}=await api.get("/pipeline/");
      const deals=board.deals.filter(d=>d.currency===boardCurrency).map(d=>({...d, amount:Number(d.amount)}));
      if (!deals.length) {setError("No saved deals in "+boardCurrency+".");return;}
      setData({deals, currency:boardCurrency, name:"Workspace deals"});
      setAssumptions(DEFAULT_STAGE_PROBABILITIES);
      setRangeChoice("all"); setRange({start:"",end:""}); setTargetInput("");
      resetScenario(); setError("");
    } catch {setError("Could not load workspace deals.");}
  }

  async function choose(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    setError("");
    if (!file) return;
    if (!/\.csv$/i.test(file.name) || file.size > 2 * 1024 * 1024) {
      setError("Choose a .csv file up to 2 MB.");
      return;
    }
    try {
      const next = parsePipelineCsv(await file.text());
      setData({ ...next, name: file.name });
      setAssumptions((current) => {
        const nextStages = Object.fromEntries(next.deals.map((deal) => {
          const key = deal.stage.toLowerCase();
          return [key, current[key] ?? ""];
        }));
        return { ...current, ...nextStages };
      });
      setRange({ start: "", end: "" });
      setRangeChoice("all");
      setTargetInput("");
      setSelectedIds([]);
      setScenarioDates({});
      setScenarioError("");
    } catch (err) {
      setData(null);
      setError(err.message || "Could not read this deal CSV.");
    }
  }

  const open = useMemo(() => data?.deals.filter(isOpenDeal) ?? [], [data]);
  const scenarioDeals = useMemo(() => withScenarioDates(open, scenarioDates), [open, scenarioDates]);
  const quarters = useMemo(() => uniqueQuarterRanges([...open, ...scenarioDeals]), [open, scenarioDeals]);
  const selected = new Set(selectedIds);
  const target = targetInput.trim() === "" ? null : Number(targetInput);
  const targetIsValid = target === null || (Number.isFinite(target) && target >= 0);
  const rangeIsValid = !range.start || !range.end || range.start <= range.end;
  const baseline = useMemo(() => summarizePipeline(open, assumptions, range), [open, assumptions, range]);
  const scenario = useMemo(() => summarizePipeline(scenarioDeals, assumptions, range), [scenarioDeals, assumptions, range]);
  const changedDeals = useMemo(() => open
    .filter((deal) => scenarioDates[deal.id])
    .map((deal) => ({ ...deal, ...scenarioDealChange(deal, scenarioDates[deal.id], assumptions, range) })), [open, scenarioDates, assumptions, range]);
  const stages = [...new Set(open.map((deal) => deal.stage))];
  const selectedQuarter = quarters.find((quarter) => quarter.id === rangeChoice);
  const scenarioScope = rangeChoice === "all"
    ? "all expected-close dates"
    : rangeChoice === "custom"
      ? (range.start && range.end ? `the custom window ${dateLabel(range.start)} to ${dateLabel(range.end)}` : "the custom window")
      : selectedQuarter?.label ?? "the selected window";

  const updateAssumption = (key, value) => setAssumptions((current) => ({
    ...current,
    [key]: value === "" ? "" : Math.max(0, Math.min(100, Number(value))),
  }));

  function chooseRange(value) {
    setRangeChoice(value);
    if (value === "all") {
      setRange({ start: "", end: "" });
      return;
    }
    const next = quarters.find((quarter) => quarter.id === value);
    if (next) setRange({ start: next.start, end: next.end });
  }

  function setCustomRange(key, value) {
    setRangeChoice("custom");
    setRange((current) => ({ ...current, [key]: value }));
  }

  function toggleDeal(id) {
    setSelectedIds((current) => current.includes(id) ? current.filter((value) => value !== id) : [...current, id]);
    setScenarioError("");
  }

  function applyShift() {
    const days = Number(shiftInput);
    if (!selectedIds.length) {
      setScenarioError("Select at least one open deal before shifting dates.");
      return;
    }
    if (!Number.isInteger(days) || days === 0) {
      setScenarioError("Enter a whole number of days other than 0.");
      return;
    }
    if (!rangeIsValid) {
      setScenarioError("Set an end date on or after the start date before comparing this scenario.");
      return;
    }
    if (!targetIsValid) {
      setScenarioError(`Enter a target of 0 or more in ${data.currency}.`);
      return;
    }
    setScenarioDates((current) => shiftSelectedDates(open, current, selectedIds, days));
    setScenarioError("");
  }

  function resetScenario() {
    setScenarioDates({});
    setScenarioError("");
  }

  return (
    <section className="surface pres-card pipeline-forecast" aria-labelledby="pipeline-title">
      <div className="pres-snapshot-head">
        <div>
          <span className="scenario-kicker">PIPELINE SIMULATOR / BROWSER ONLY</span>
          <h2 id="pipeline-title">Pipeline forecast (what-if)</h2>
          <p>Upload deals locally, set a window, and test a close-date slip against the unchanged baseline. This is an assumption-based planning aid, not a guarantee or probability distribution.</p>
        </div>
        {data && <button className="button-secondary" type="button" onClick={() => { setData(null); resetScenario(); }}>Clear deal data</button>}
      </div>

      <div className="pres-tools">
        <label>Deal CSV <input type="file" accept=".csv,text/csv" onChange={choose} /></label>
        <label>Board currency<select value={boardCurrency} onChange={e=>setBoardCurrency(e.target.value)}>{currencies.map(c=><option key={c}>{c}</option>)}</select></label>
        <button className="button-secondary" onClick={loadBoard}>Load workspace deals</button>
        <a className="button-secondary" href={templateHref} download="pipeline-deal-template.csv">Download schema template</a>
      </div>
      {error && <p className="field-error" role="alert">{error}</p>}

      {data && <>
        <p role="status"><strong>Previewing locally:</strong> {data.name} · {data.deals.length} deals · {data.currency}. No upload, CRM sync, or CSV write occurs.</p>

        <div className="pipeline-assumptions">
          <h3>Stage assumptions</h3>
          {stages.map((stage) => {
            const key = stage.toLowerCase();
            const unknown = assumptions[key] === "";
            return <label key={stage}>{stage}
              <input type="number" min="0" max="100" value={assumptions[key]} placeholder="Unscored" onChange={(event) => updateAssumption(key, event.target.value)} />
              <span>{unknown ? "Unknown stage — excluded from weighted total" : `${assumptions[key]}%`}</span>
            </label>;
          })}
        </div>

        <div className="pipeline-scenario-controls">
          <div>
            <h3>Forecast window</h3>
            <label>Quarter or range
              <select value={rangeChoice} onChange={(event) => chooseRange(event.target.value)}>
                <option value="all">All expected-close dates</option>
                {quarters.map((quarter) => <option key={quarter.id} value={quarter.id}>{quarter.label} · {quarter.start} to {quarter.end}</option>)}
                <option value="custom">Custom date range</option>
              </select>
            </label>
            <div className="pipeline-date-controls">
              <label>Start date<input type="date" value={range.start} onChange={(event) => setCustomRange("start", event.target.value)} /></label>
              <label>End date<input type="date" value={range.end} onChange={(event) => setCustomRange("end", event.target.value)} /></label>
            </div>
            {!rangeIsValid && <p className="field-error" role="alert">End date must be on or after start date.</p>}
          </div>
          <div>
            <h3>Target</h3>
            <label>Target ({data.currency})
              <input aria-describedby="pipeline-target-help" inputMode="decimal" min="0" step="0.01" placeholder="e.g. 100000" value={targetInput} onChange={(event) => setTargetInput(event.target.value)} />
            </label>
            <p id="pipeline-target-help">Leave blank to compare weighted totals without a target.</p>
            {!targetIsValid && <p className="field-error" role="alert">Enter a target of 0 or more.</p>}
          </div>
        </div>

        <div className="pipeline-comparison" aria-live="polite">
          <article><span>Baseline weighted</span><strong>{money(baseline.weighted, data.currency)}</strong><small>{gapLabel(targetGap(baseline.weighted, target), data.currency)}{target === null ? "" : " to target"}</small></article>
          <article><span>Scenario weighted</span><strong>{money(scenario.weighted, data.currency)}</strong><small>{gapLabel(targetGap(scenario.weighted, target), data.currency)}{target === null ? "" : " to target"}</small></article>
          <article><span>Scenario change</span><strong className={scenario.weighted - baseline.weighted < 0 ? "pipeline-negative" : scenario.weighted - baseline.weighted > 0 ? "pipeline-positive" : ""}>{signedMoney(scenario.weighted - baseline.weighted, data.currency)}</strong><small>Weighted contribution in this window</small></article>
        </div>
        {(baseline.unknown || scenario.unknown) && <p className="pipeline-note">{money(Math.max(baseline.unknown, scenario.unknown), data.currency)} in this window has an unscored stage and is excluded from weighted totals.</p>}

        <div className="pipeline-deals">
          <div className="pres-snapshot-head">
            <div>
              <h3>Shift selected deals</h3>
              <p>Select one or more open deals; scenario dates can move without changing the uploaded baseline. Repeated Apply actions stack from each deal’s current scenario date. Reset clears scenario dates only—it does not edit the CSV, baseline, stage assumptions, target, or window.</p>
            </div>
            <label className="pipeline-shift">Days to shift<input type="number" inputMode="numeric" step="1" value={shiftInput} onChange={(event) => setShiftInput(event.target.value)} /></label>
          </div>
          {open.length ? <div className="pipeline-deal-list" role="group" aria-label="Open deals to include in scenario">
            {open.map((deal) => {
              const chance = assumptions[deal.stage.toLowerCase()];
              return <label className="pipeline-deal" key={deal.id}>
                <input type="checkbox" checked={selected.has(deal.id)} onChange={() => toggleDeal(deal.id)} />
                <span><strong>{deal.company}</strong><small>{deal.stage} · {money(deal.amount, data.currency)} · {chance === "" || chance === undefined ? "unscored" : `× ${chance}%`}</small></span>
                <time dateTime={scenarioDates[deal.id] ?? deal.expected}>{scenarioDates[deal.id] ? "Current scenario: " : "Original: "}{dateLabel(scenarioDates[deal.id] ?? deal.expected)}</time>
              </label>;
            })}
          </div> : <p className="pipeline-note">There are no open deals to model. Won and lost deals are excluded.</p>}
          <div className="pres-tools">
            <button className="button-primary" type="button" onClick={applyShift}>Apply scenario shift</button>
            <button className="button-secondary" type="button" onClick={resetScenario} disabled={!Object.keys(scenarioDates).length}>Reset to baseline</button>
          </div>
          {scenarioError && <p className="field-error" role="alert">{scenarioError}</p>}
        </div>

        <section className="pipeline-timing" aria-labelledby="pipeline-timing-title">
          <h3 id="pipeline-timing-title">Timing explanation</h3>
          {changedDeals.length ? <>
            <p>Current scenario dates are compared with the original dates in the uploaded CSV. These explanations use the current stage assumptions and {data.currency}.</p>
            <ul>{changedDeals.map((deal) => <li key={deal.id}><strong>{deal.company}</strong><span>{timingSentence(deal, data.currency, scenarioScope)}</span></li>)}</ul>
          </> : <p>No timing shifts have been applied. Baseline and scenario use the same original expected-close dates.</p>}
        </section>

        {changedDeals.length > 0 && <section className="pipeline-changes" aria-labelledby="pipeline-changes-title">
          <h3 id="pipeline-changes-title">Scenario deal contributions</h3>
          <p>Only the scenario date changes. Contributions below are exact weighted amounts under the current stage assumption and selected window.</p>
          <div className="pipeline-change-scroll">
            <table>
              <thead><tr><th scope="col">Deal</th><th scope="col">Original date</th><th scope="col">Current scenario date</th><th scope="col">Weighted amount</th><th scope="col">Baseline in window</th><th scope="col">Scenario in window</th><th scope="col">Delta</th></tr></thead>
              <tbody>{changedDeals.map((deal) => <tr key={deal.id}>
                <th scope="row">{deal.company}</th>
                <td>{dateLabel(deal.originalExpected)}</td>
                <td>{dateLabel(deal.revisedExpected)}</td>
                <td>{deal.weightedContribution === null ? "Unscored" : money(deal.weightedContribution, data.currency)}</td>
                <td>{money(deal.baselineContribution, data.currency)}</td>
                <td>{money(deal.scenarioContribution, data.currency)}</td>
                <td className={deal.delta < 0 ? "pipeline-negative" : deal.delta > 0 ? "pipeline-positive" : ""}>{signedMoney(deal.delta, data.currency)}</td>
              </tr>)}</tbody>
            </table>
          </div>
        </section>}

        <p className="pipeline-note">Weighted totals use amount × editable stage assumption for open deals only. Lost deals are excluded and won deals remain outside this simulator. Results are assumption-based—not a promise of revenue or a probability distribution.</p>
      </>}
    </section>
  );
}
