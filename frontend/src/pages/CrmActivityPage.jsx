import React, { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { fetchCrmActivities, fetchHubSpotImportRuns, signInForCrmActivity, signOutOfCrmActivity } from "../api/crmActivityApi";
import { fetchWebhookEvents } from "../api/crmActivityApi";
import { startWebhookPolling } from "../api/webhookPolling";
import styles from "./CrmActivityPage.module.css";

function formatDateTime(value) {
  if (!value) return "—";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return String(value);
  return parsed.toLocaleString([], {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function LiveWebhookActivity({ onSessionExpired }) {
  const [state, setState] = useState({ kind: "loading" });

  useEffect(() => startWebhookPolling(
    fetchWebhookEvents,
    (nextState) => {
      if (nextState.kind === "signed-out") {
        onSessionExpired();
      } else {
        setState(nextState);
      }
    }
  ), [onSessionExpired]);

  return (
    <section className={`surface ${styles.filterPanel}`} aria-labelledby="live-webhook-heading">
      <h2 id="live-webhook-heading">Live webhook activity</h2>
      {state.kind === "loading" && <p role="status">Loading webhook events…</p>}
      {state.kind === "error" && <p role="status">Could not load webhook events. Retrying shortly.</p>}
      {state.kind === "loaded" && (state.events.length ? (
        <ul>
          {state.events.map((event) => (
            <li key={event.id}>
              <strong>{event.event_type}</strong>{" · "}
              {event.external_object_id ?? "No contact ID"}{" · "}
              {formatDateTime(event.received_at)}
            </li>
          ))}
        </ul>
      ) : <p>No webhook events received yet.</p>)}
    </section>
  );
}

export default function CrmActivityPage() {
  const [importMode, setImportMode] = useState("all");
  const [leadIdFilter, setLeadIdFilter] = useState("");
  const [activityTypeFilter, setActivityTypeFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");

  const [importRuns, setImportRuns] = useState([]);
  const [activities, setActivities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [needsSignIn, setNeedsSignIn] = useState(false);
  const [hasSession, setHasSession] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState("");
  const historyRequest = useRef(0);

  const loadHistory = useCallback(async () => {
    const request = ++historyRequest.current;
    setLoading(true);
    setError("");
    try {
      const trimmedLeadId = leadIdFilter.trim();
      const parsedLeadId = trimmedLeadId ? Number(trimmedLeadId) : null;

      if (trimmedLeadId && (!Number.isInteger(parsedLeadId) || parsedLeadId < 1)) {
        setError("Lead ID must be a positive whole number.");
        setLoading(false);
        return;
      }

      const [runsData, activityData] = await Promise.all([
        fetchHubSpotImportRuns({ mode: importMode, limit: 30 }),
        fetchCrmActivities({
          leadId: parsedLeadId,
          activityType: activityTypeFilter,
          search: searchQuery,
          limit: 100,
        }),
      ]);

      if (request !== historyRequest.current) return;
      setNeedsSignIn(false);
      setHasSession(true);
      setImportRuns(Array.isArray(runsData) ? runsData : []);
      setActivities(Array.isArray(activityData) ? activityData : []);
    } catch (err) {
      if (request !== historyRequest.current) return;
      setImportRuns([]);
      setActivities([]);
      if (err?.response?.status === 401) {
        setHasSession(false);
        setNeedsSignIn(true);
        return;
      }
      const detail = err?.response?.data?.detail;
      setError(
        (typeof detail === "string" ? detail : "") ||
          err?.message ||
          "Could not load CRM activity history."
      );
    } finally {
      if (request === historyRequest.current) setLoading(false);
    }
  }, [importMode, leadIdFilter, activityTypeFilter, searchQuery]);

  useEffect(() => {
    if (!needsSignIn) loadHistory();
  }, [loadHistory, needsSignIn]);

  function handleResetFilters() {
    setImportMode("all");
    setLeadIdFilter("");
    setActivityTypeFilter("all");
    setSearchQuery("");
  }

  async function signIn(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    setAuthBusy(true);
    setAuthError("");
    try {
      await signInForCrmActivity(fields.get("email"), fields.get("password"));
      form.reset();
      setNeedsSignIn(false);
    } catch (err) {
      const detail = err?.response?.data?.detail;
      setAuthError(typeof detail === "string" ? detail : "Could not sign in.");
    } finally {
      setAuthBusy(false);
    }
  }

  async function signOut() {
    historyRequest.current += 1;
    setAuthBusy(true);
    setAuthError("");
    try {
      await signOutOfCrmActivity();
      setHasSession(false);
      setImportRuns([]);
      setActivities([]);
      setNeedsSignIn(true);
    } catch {
      setAuthError("Could not sign out. Try again.");
    } finally {
      setAuthBusy(false);
    }
  }

  const expireSession = useCallback(() => {
    historyRequest.current += 1;
    setHasSession(false);
    setImportRuns([]);
    setActivities([]);
    setNeedsSignIn(true);
  }, []);

  if (needsSignIn) {
    return (
      <main className={`workspace-page ${styles.page}`}>
        <h1>CRM Activity History</h1>
        <form className={`surface ${styles.filterPanel}`} onSubmit={signIn}>
          <label className={styles.filterField}>
            Email
            <input type="email" name="email" autoComplete="username" required />
          </label>
          <label className={styles.filterField}>
            Password
            <input type="password" name="password" autoComplete="current-password" required />
          </label>
          <button type="submit" className={styles.refreshBtn} disabled={authBusy}>
            {authBusy ? "Signing in…" : "Sign in"}
          </button>
        </form>
        {(authError || error) && <p role="alert">{authError || error}</p>}
      </main>
    );
  }

  return (
    <main className={`workspace-page ${styles.page}`}>
      <header className={styles.headerRow}>
        <div className="page-heading">
          <h1>CRM Activity History</h1>
          <p>
            Read-only audit log of HubSpot import runs and per-lead CRM activity.
          </p>
        </div>
        <button
          type="button"
          className={styles.refreshBtn}
          onClick={loadHistory}
          disabled={loading}
        >
          {loading ? "Refreshing…" : "Refresh history"}
        </button>
        <button type="button" className={styles.refreshBtn} onClick={signOut} disabled={loading || authBusy}>
          Sign out
        </button>
      </header>
      {authError && <p role="alert">{authError}</p>}
      {hasSession && !authBusy && <LiveWebhookActivity onSessionExpired={expireSession} />}

      <section
        className={`surface ${styles.filterPanel}`}
        aria-label="Activity and import filters"
      >
        <label className={styles.filterField}>
          Search
          <input
            type="text"
            placeholder="Company, contact, event, detail…"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </label>

        <label className={styles.filterField}>
          Lead ID
          <input
            type="number"
            min="1"
            placeholder="All leads"
            value={leadIdFilter}
            onChange={(e) => setLeadIdFilter(e.target.value)}
          />
        </label>

        <label className={styles.filterField}>
          Activity filter
          <select
            value={activityTypeFilter}
            onChange={(e) => setActivityTypeFilter(e.target.value)}
          >
            <option value="all">All CRM activity</option>
            <option value="crm_sync">CRM Sync</option>
            <option value="activity_log">Activity Log Entries</option>
            <option value="crm_sync_log">Sync Status Logs</option>
          </select>
        </label>

        <label className={styles.filterField}>
          HubSpot import mode
          <select
            value={importMode}
            onChange={(e) => setImportMode(e.target.value)}
          >
            <option value="all">All modes</option>
            <option value="live">Live</option>
            <option value="sandbox">Sandbox</option>
          </select>
        </label>

        <button
          type="button"
          className={styles.resetBtn}
          onClick={handleResetFilters}
        >
          Reset
        </button>
      </section>

      {error && (
        <div className={styles.errorBox} role="alert">
          {error}
        </div>
      )}

      <div className={styles.gridLayout}>
        <section
          className={`surface ${styles.card}`}
          aria-labelledby="per-lead-activity-heading"
        >
          <div className={styles.cardHeader}>
            <h2 id="per-lead-activity-heading">Per-Lead CRM Activity</h2>
            <span className={styles.pill}>
              {activities.length} {activities.length === 1 ? "event" : "events"}
            </span>
          </div>

          {loading ? (
            <p className={styles.stateBox} role="status">
              Loading CRM activity…
            </p>
          ) : error ? null : activities.length === 0 ? (
            <p className={styles.stateBox}>
              No CRM activity matches the current filters.
            </p>
          ) : (
            <ul className={styles.list}>
              {activities.map((item) => (
                <li key={item.id} className={styles.rowItem}>
                  <div className={styles.rowTop}>
                    <span className={styles.rowTitle}>{item.title}</span>
                    <span className={styles.timestamp}>
                      {formatDateTime(item.occurred_at)}
                    </span>
                  </div>

                  {item.detail && (
                    <div className={styles.rowMeta}>
                      <span>{item.detail}</span>
                    </div>
                  )}

                  <div className={styles.rowMeta}>
                    {item.lead_id ? (
                      <Link
                        to={`/conversations/${item.lead_id}`}
                        state={{
                          lead: {
                            id: item.lead_id,
                            company_name: item.company_name,
                            contact_person: item.contact_person,
                            email: item.lead_email,
                          },
                        }}
                        className={styles.leadLink}
                      >
                        Lead #{item.lead_id}: {item.company_name || "View Lead"}
                      </Link>
                    ) : (
                      <span>No linked lead</span>
                    )}
                    {item.platform && <span>Platform: {item.platform}</span>}
                    {item.badge && <span className={styles.modeBadge}>{item.badge}</span>}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section
          className={`surface ${styles.card}`}
          aria-labelledby="hubspot-runs-heading"
        >
          <div className={styles.cardHeader}>
            <h2 id="hubspot-runs-heading">HubSpot Import Runs</h2>
            <span className={styles.pill}>
              {importRuns.length} {importRuns.length === 1 ? "run" : "runs"}
            </span>
          </div>

          {loading ? (
            <p className={styles.stateBox} role="status">
              Loading import runs…
            </p>
          ) : error ? null : importRuns.length === 0 ? (
            <p className={styles.stateBox}>
              No HubSpot import runs recorded for this filter.
            </p>
          ) : (
            <ul className={styles.list}>
              {importRuns.map((run) => (
                <li key={run.id} className={styles.rowItem}>
                  <div className={styles.rowTop}>
                    <span className={styles.rowTitle}>
                      Import Run #{run.id}
                    </span>
                    <span className={styles.timestamp}>
                      {formatDateTime(run.synced_at)}
                    </span>
                  </div>

                  <div className={styles.rowMeta}>
                    <span className={styles.modeBadge}>{run.mode}</span>
                    <span>{run.created} added</span>
                    <span>{run.updated} updated</span>
                    <span>{run.skipped} skipped</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </main>
  );
}
