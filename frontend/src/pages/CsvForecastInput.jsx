import { useRef, useState } from "react";
import { labelMonth, parseSalesCsv } from "./salesCsv";

const example = "sale_date,units_sold\n2026-07-01,84\n2026-08-01,90\n2026-09-01,89\n2026-10-01,97\n2026-11-01,101\n2026-12-01,105\n";
const sampleLink = "data:text/csv;charset=utf-8," + encodeURIComponent(example);

export default function CsvForecastInput({dataset, onDataset}) {
  const [error,setError] = useState("");
  const [preview,setPreview] = useState(null);
  const [busy,setBusy] = useState(false);
  const request = useRef(0);
  async function choose(e) {
    const file = e.target.files?.[0];
    const id = ++request.current;
    e.target.value = "";
    setError("");
    setPreview(null);
    setBusy(false);
    if (!file) return;
    if (!/\.csv$/i.test(file.name) || file.size > 2 * 1024 * 1024) { setError("Choose a .csv file up to 2 MB."); return; }
    setBusy(true);
    try {
      const data = parseSalesCsv(await file.text());
      if (id===request.current) setPreview({...data, name:file.name});
    } catch (err) {
      if (id===request.current) setError(err.message || "Could not read this CSV.");
    } finally {
      if (id===request.current) setBusy(false);
    }
  }
  function apply() { onDataset(preview); setPreview(null); }
  function sample() { ++request.current; setBusy(false); setPreview(null);setError("");onDataset(null); }
  return <section className="surface pres-card pres-csv" aria-labelledby="sales-csv-title">
    <h2 id="sales-csv-title">Use your sales history</h2>
    <p>Upload a CSV with <code>sale_date</code> and <code>units_sold</code> across at least three consecutive months. Files stay in this browser tab and reset on refresh. The built-in example CSV is illustrative, not observed sales.</p>
    <div className="pres-tools">
      <label>Choose CSV <input type="file" accept=".csv,text/csv" onChange={choose}/></label>
      <a className="button-secondary" href={sampleLink} download="sample-sales-history.csv">Download example CSV</a>
      {dataset&&<button type="button" className="button-secondary" onClick={sample}>Use built-in sample</button>}
    </div>
    {busy&&<p role="status">Reading CSV…</p>}
    {error&&<p className="field-error" role="alert">{error}</p>}
    {dataset && <p role="status"><strong>In use:</strong> {dataset.name} · {dataset.rowCount.toLocaleString()} rows</p>}
    {preview && <div className="pres-csv-preview">
      <h3>Preview: {preview.name}</h3>
      <p>{preview.rowCount.toLocaleString()} rows · {preview.history.length} months · {labelMonth(preview.history[0].period,true)} to {labelMonth(preview.history.at(-1).period,true)}. Showing up to six newest months.</p>
      <table><thead><tr><th scope="col">Month</th><th scope="col">Units sold</th></tr></thead><tbody>{preview.history.slice(-6).map(r=><tr key={r.period}><th scope="row">{labelMonth(r.period,true)}</th><td>{r.units.toLocaleString()}</td></tr>)}</tbody></table>
      <button type="button" className="button-primary" onClick={apply}>Use this dataset →</button>
    </div>}
  </section>;
}
