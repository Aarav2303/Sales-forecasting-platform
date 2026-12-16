import HubSpotAddContact from "./HubSpotAddContact";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  fetchHubSpotConnection,
  previewHubSpotContacts,
  importHubSpotContacts,
  fetchHubSpotImportLogs,
} from "../api/crmApi";

const modeLabel = (mode) => mode === "live" ? "HubSpot connected" : "Sandbox sample data";
const summary = (run) => `${run.created} added · ${run.updated} updated · ${run.skipped} skipped`;
const errorMessage = (error) => error.response?.data?.detail || error.message;

export default function CrmIntegrationPage() {
  const [mode, setMode] = useState(null);
  const [canWrite, setCanWrite] = useState(false);
  const [preview, setPreview] = useState(null);
  const [runs, setRuns] = useState([]);
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    fetchHubSpotImportLogs().then(setRuns).catch((error) => setError(errorMessage(error)));
  }, []);

  async function run(action) {
    setError("");
    setBusy(true);
    try {
      await action();
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="workspace-page crm-demo space-y-5">
      <header className="page-heading"><h1>HubSpot contacts</h1></header>
      <p className="count-label crm-connection-status" role="status">{mode ? modeLabel(mode) : "Connection unchecked"}</p>
      {error && <p role="alert" className="text-danger crm-feedback">{error}</p>}
      <div className="flex flex-wrap gap-3 crm-actions">
        <button className="button-secondary" disabled={busy} onClick={() => run(async () => {
          setMode(null);
          setPreview(null);
          setCanWrite(false);
          const connection = await fetchHubSpotConnection();
          setCanWrite(connection.can_write === true);
          setMode(connection.mode);
        })}>Check connection</button>
        <button className="button-secondary" disabled={busy} onClick={() => run(async () => {
          setPreview(null);
          const data = await previewHubSpotContacts();
          setMode(data.mode);
          setPreview(data);
        })}>Preview contacts</button>
        <button className="button-primary" disabled={busy || !preview?.contacts.length} onClick={() => run(async () => {
          setResult(null);
          const data = await importHubSpotContacts();
          setResult(data);
          setMode(data.mode);
          setRuns(await fetchHubSpotImportLogs());
        })}>Import into Leads</button>
      </div>
      <HubSpotAddContact mode={mode} canWrite={canWrite}/>
      {preview && (
        <section className="surface space-y-2 crm-preview">
          <h2 className="font-semibold">Contact preview</h2>
          <p>First batch of up to 25 contacts. {preview.skipped} missing a usable or unique email.</p>
          <ul className="list-disc pl-6">
            {preview.contacts.map((contact) => (
              <li key={contact.email}>
                {contact.company_name} · {contact.contact_person || contact.email}
              </li>
            ))}
          </ul>
        </section>
      )}
      {result && <p role="status" className="crm-feedback">{summary(result)}. <Link className="font-semibold text-accent-ink underline" to="/Leads/">View Leads</Link></p>}
      <section className="surface space-y-2 crm-sync-logs">
        <h2 className="font-semibold">Sync logs</h2>
        {runs.length ? (
          <ul className="space-y-1">
            {runs.map((run) => <li key={run.id}>
              {new Date(run.synced_at).toLocaleString()} · {modeLabel(run.mode)} · {summary(run)}
            </li>)}
          </ul>
        ) : <p>No imports recorded.</p>}
      </section>
    </main>
  );
}
