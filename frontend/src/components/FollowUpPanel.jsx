import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

const API_BASE = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";

export default function FollowUpPanel() {
  const [data, setData] = useState({
    total_count: 0,
    overdue_action_items_count: 0,
    missing_outreach_count: 0,
    recommendations: [],
  });
  const [filter, setFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchRecommendations = async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`${API_BASE}/followups/recommendations`);
      if (!res.ok) {
        throw new Error(`Server responded with ${res.status}`);
      }
      const json = await res.json();
      setData(json);
    } catch (err) {
      setError(err.message || "Could not load follow-up recommendations.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRecommendations();
  }, []);

  const visibleItems =
    filter === "all"
      ? data.recommendations
      : data.recommendations.filter((item) => item.category === filter);

  return (
    <section
      style={{
        background: "#ffffff",
        border: "1px solid #e2e8f0",
        borderRadius: "12px",
        padding: "20px",
        marginTop: "20px",
        boxShadow: "0 1px 3px rgba(0, 0, 0, 0.05)",
      }}
    >
      {/* Header */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: "12px",
          marginBottom: "16px",
        }}
      >
        <div>
          <h2 style={{ margin: 0, fontSize: "1.15rem", color: "#0f172a" }}>
            Recommended Follow-Ups
          </h2>
          <p style={{ margin: "4px 0 0", fontSize: "0.875rem", color: "#64748b" }}>
            Prioritized next steps based on overdue meeting action items and high-priority leads without outreach.
          </p>
        </div>

        <button
          type="button"
          onClick={fetchRecommendations}
          disabled={loading}
          style={{
            padding: "6px 12px",
            fontSize: "0.85rem",
            borderRadius: "8px",
            border: "1px solid #cbd5e1",
            background: "#f8fafc",
            color: "#334155",
            cursor: loading ? "not-allowed" : "pointer",
          }}
        >
          {loading ? "Refreshing..." : "Refresh"}
        </button>
      </div>

      {/* Filter Pills */}
      <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", marginBottom: "16px" }}>
        {[
          { key: "all", label: `All (${data.total_count})` },
          {
            key: "overdue_action_item",
            label: `Overdue Action Items (${data.overdue_action_items_count})`,
          },
          {
            key: "missing_outreach",
            label: `Missing Outreach (${data.missing_outreach_count})`,
          },
        ].map((tab) => {
          const active = filter === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setFilter(tab.key)}
              style={{
                padding: "6px 12px",
                borderRadius: "999px",
                fontSize: "0.8rem",
                fontWeight: 600,
                border: active ? "1px solid #0f172a" : "1px solid #e2e8f0",
                background: active ? "#0f172a" : "#f8fafc",
                color: active ? "#ffffff" : "#475569",
                cursor: "pointer",
              }}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* States */}
      {loading ? (
        <p style={{ color: "#64748b", fontSize: "0.9rem" }}>
          Analyzing leads and meeting action items...
        </p>
      ) : error ? (
        <div
          style={{
            padding: "12px",
            borderRadius: "8px",
            background: "#fef2f2",
            border: "1px solid #fecaca",
            color: "#b91c1c",
            fontSize: "0.875rem",
          }}
        >
          {error}
        </div>
      ) : visibleItems.length === 0 ? (
        <div
          style={{
            padding: "16px",
            borderRadius: "8px",
            background: "#f8fafc",
            border: "1px dashed #cbd5e1",
            color: "#475569",
            fontSize: "0.9rem",
          }}
        >
          All caught up! No pending follow-up recommendations in this category.
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
          {visibleItems.map((rec) => {
            const isHigh = rec.urgency === "high";
            return (
              <div
                key={rec.id}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "flex-start",
                  flexWrap: "wrap",
                  gap: "12px",
                  padding: "14px 16px",
                  borderRadius: "10px",
                  border: "1px solid #e2e8f0",
                  background: "#f8fafc",
                }}
              >
                <div style={{ flex: "1 1 320px" }}>
                  {/* Badges + Lead Link */}
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "8px",
                      flexWrap: "wrap",
                      marginBottom: "6px",
                    }}
                  >
                    <span
                      style={{
                        fontSize: "0.72rem",
                        fontWeight: 700,
                        textTransform: "uppercase",
                        padding: "2px 8px",
                        borderRadius: "999px",
                        background: isHigh ? "#fee2e2" : "#fef3c7",
                        color: isHigh ? "#991b1b" : "#92400e",
                      }}
                    >
                      {rec.urgency} priority
                    </span>

                    <span
                      style={{
                        fontSize: "0.75rem",
                        fontWeight: 600,
                        padding: "2px 8px",
                        borderRadius: "999px",
                        background: "#e2e8f0",
                        color: "#334155",
                      }}
                    >
                      {rec.category === "overdue_action_item"
                        ? "Overdue Meeting Item"
                        : "Missing Outreach"}
                    </span>

                    <Link
                      to={`/Leads?leadId=${rec.lead_id}`}
                      style={{
                        fontWeight: 700,
                        fontSize: "0.95rem",
                        color: "#0f172a",
                        textDecoration: "underline",
                      }}
                    >
                      {rec.company_name}
                    </Link>

                    {rec.contact_person && (
                      <span style={{ fontSize: "0.82rem", color: "#64748b" }}>
                        ({rec.contact_person})
                      </span>
                    )}
                  </div>

                  {/* What to do next */}
                  <p
                    style={{
                      margin: "4px 0",
                      fontSize: "0.92rem",
                      fontWeight: 600,
                      color: "#1e293b",
                    }}
                  >
                    Next step: {rec.next_action}
                  </p>

                  {/* Why */}
                  <p style={{ margin: 0, fontSize: "0.85rem", color: "#475569" }}>
                    Why: {rec.reason}
                  </p>
                </div>

                {/* Action Button */}
                <Link
                  to={rec.target_route}
                  style={{
                    alignSelf: "center",
                    padding: "8px 14px",
                    borderRadius: "8px",
                    background: "#0f172a",
                    color: "#ffffff",
                    fontSize: "0.85rem",
                    fontWeight: 600,
                    textDecoration: "none",
                    whiteSpace: "nowrap",
                  }}
                >
                  {rec.cta_label} →
                </Link>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}