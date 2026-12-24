import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";

import { API_BASE } from "../api/baseUrl";
import { sessionHeaders } from "../api/csrf";
import { leadPriority } from "./leadPriority";
import { suggestLeadOutreach } from "./leadOutreachSuggestion";

function formatApiError(errData) {
  if (!errData) return "Failed to add lead.";
  if (typeof errData.detail === "string") return errData.detail;
  if (Array.isArray(errData.detail)) {
    return errData.detail
      .map((item) => {
        const field = Array.isArray(item.loc)
          ? item.loc[item.loc.length - 1]
          : "field";
        return `${field}: ${item.msg}`;
      })
      .join(" | ");
  }
  return "Validation error while adding lead.";
}

function LeadsPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const query = searchParams.get("q")?.trim().toLowerCase() ?? "";
  const [leads, setLeads] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const [companyName, setCompanyName] = useState("");
  const [contactPerson, setContactPerson] = useState("");
  const [industry, setIndustry] = useState("");
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState("new");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const [showAdd,setShowAdd]=useState(()=>window.location.hash==="#add-lead-title");

  const getSessionHeaders = () => sessionHeaders({ "Content-Type": "application/json" });

  useEffect(() => {
    const controller = new AbortController();

    async function loadLeads() {
      try {
        const response = await fetch(`${API_BASE}/leads/`, {
          headers: getSessionHeaders(),
          credentials: "include",
          signal: controller.signal,
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const data = await response.json();
        if (!Array.isArray(data)) throw new Error("Unexpected response");
        setLeads(data);
      } catch {
        if (!controller.signal.aborted) {
          setLoadError("Could not load leads. Check that the backend is running, then refresh.");
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    loadLeads();
    return () => controller.abort();
  }, []);

  const handleAddLead = async (e) => {
    e.preventDefault();
    setFormError("");

    if (!companyName.trim() || !email.trim()) {
      setFormError("Please enter both company name and email.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch(`${API_BASE}/leads/`, {
        method: "POST",
        headers: getSessionHeaders(),
        credentials: "include",
        body: JSON.stringify({
          company_name: companyName.trim(),
          contact_person: contactPerson.trim() || null,
          industry: industry.trim() || null,
          email: email.trim(),
          status,
        }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => null);
        throw new Error(formatApiError(errData));
      }

      const createdLead = await res.json();
      setLeads((previous) => [...previous, createdLead]);
      setCompanyName("");
      setContactPerson("");
      setIndustry("");
      setEmail("");
      setStatus("new");setShowAdd(false);
    } catch (err) {
      setFormError(err.message || "Could not add lead.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleOpenOutreach = (lead) => {
    navigate(`/Outreach/${lead.id}`, {
      state: {
        lead: {
          ...lead,
          name: lead.company_name || lead.contact_person || `Lead #${lead.id}`,
        },
      },
    });
  };
  const handleSuggestOutreach = (lead) => {
    const priority=leadPriority(lead);
    navigate(`/Outreach/${lead.id}`, {state:{lead:{...lead,name:lead.company_name||lead.contact_person||`Lead #${lead.id}`},suggestedDraft:suggestLeadOutreach(lead,priority)}});
  };

  const visibleLeads = [...(query ? leads.filter(lead => [lead.company_name, lead.contact_person, lead.email, lead.industry].some(value => String(value ?? "").toLowerCase().includes(query))) : leads)].sort((a,b)=>leadPriority(b).points-leadPriority(a).points||String(a.company_name).localeCompare(String(b.company_name)));
  return (
    <main className="workspace-page leads-page">
      <header className="page-heading lead-title-row"><div><h1>Leads</h1><p>Manage your contacts and open a lead to start outreach.</p></div><button type="button" className="button-primary" aria-expanded={showAdd} onClick={()=>setShowAdd(v=>!v)}>{showAdd?"Close form":"+ Add lead"}</button></header>

      {showAdd&&<section className="surface lead-entry" aria-labelledby="add-lead-title">
        <h2 id="add-lead-title">Add a lead</h2>
        <form className="lead-form" onSubmit={handleAddLead}>
          <label>
            Company
            <input value={companyName} onChange={(e) => setCompanyName(e.target.value)} required />
          </label>
          <label>
            Contact
            <input value={contactPerson} onChange={(e) => setContactPerson(e.target.value)} />
          </label>
          <label>
            Industry
            <input value={industry} onChange={(e) => setIndustry(e.target.value)} />
          </label>
          <label>
            Email
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </label>
          <label>
            Stage
            <select value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="new">New</option>
              <option value="contacted">Contacted</option>
              <option value="interested">Interested</option>
            </select>
          </label>
          <button className="button-primary" type="submit" disabled={loading || submitting}>
            {submitting ? "Adding…" : "Add lead"}
          </button>
        </form>
        {formError && <p className="field-error" role="alert">{formError}</p>}
      </section>}

      <section className="surface lead-directory" aria-labelledby="lead-directory-title">
        <header className="section-heading">
          <h2 id="lead-directory-title">Lead directory</h2>
          {!loading && !loadError && (
            <span className="count-label">{visibleLeads.length} {visibleLeads.length === 1 ? "lead" : "leads"}</span>
          )}
        </header>

        {loading && <p className="directory-message" role="status">Loading leads…</p>}
        {loadError && <p className="directory-message field-error" role="alert">{loadError}</p>}
        {!loading && !loadError && visibleLeads.length === 0 && (
          <p className="directory-message">{query ? "No leads or companies match your search." : "No leads yet. Add a lead above or import contacts from HubSpot."}</p>
        )}

        {visibleLeads.length > 0 && (
          <div className="table-scroll" tabIndex={0} role="region" aria-label="Lead directory table">
            <table>
              <thead>
                <tr>
                  <th scope="col">Company</th>
                  <th scope="col">Contact</th>
                  <th scope="col">Industry</th>
                  <th scope="col">Email</th>
                  <th scope="col">Stage</th>
                  <th scope="col" aria-sort="descending">Priority <small className="lead-priority-note">Rule-based priority, not conversion probability.</small></th>
                  <th scope="col">Action</th>
                </tr>
              </thead>
              <tbody>
                {visibleLeads.map((lead) => {
                  const priority=leadPriority(lead);
                  return <tr key={lead.id}>
                    <th scope="row" data-label="Company">{lead.company_name || "—"}</th>
                    <td data-label="Contact">{lead.contact_person || "—"}</td>
                    <td data-label="Industry">{lead.industry || "—"}</td>
                    <td className="lead-email" data-label="Email"><span title={lead.email}>{lead.email}</span></td>
                    <td data-label="Stage"><span className="lead-status">{lead.status}</span></td>
                    <td className="lead-priority" data-label="Priority"><strong className={"lead-priority-label "+priority.label.toLowerCase().replace(/\s+/g,"-")}>{priority.label} · {priority.points}/{priority.maximum}</strong><details><summary>Score breakdown</summary><ul>{priority.rules.map(rule=><li key={rule.label} data-missing={rule.missing}><strong>{rule.label}: {rule.points}/{rule.max}</strong><span>{rule.observed}</span>{rule.missing&&<small>Missing evidence</small>}</li>)}</ul></details><small>Next: {priority.action}</small></td>
                    <td data-label="Action"><div className="lead-row-actions">
                      <button className="button-secondary" type="button" onClick={() => handleOpenOutreach(lead)}>
                        Open outreach
                      </button>
                      <button className="button-secondary lead-suggest" type="button" onClick={() => handleSuggestOutreach(lead)}>
                        Suggest action &amp; draft
                      </button></div>
                    </td>
                  </tr>;
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}

export default LeadsPage;
