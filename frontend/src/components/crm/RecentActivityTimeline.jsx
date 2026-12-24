import React from "react";

export default function RecentActivityTimeline({
  activities = [],
  loading = false,
  error = "",
}) {
  return (
    <div className="recent-activity-panel bg-surface border border-theme-line rounded-xl p-5 shadow-sm space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-ink">
            Recent Activity
          </h2>
          <p className="text-xs text-muted">
            Workspace activity, including simulated CRM events
          </p>
        </div>
        <span className="px-2.5 py-0.5 text-xs font-medium rounded-full bg-canvas text-ink border border-theme-line">
          {activities.length} {activities.length === 1 ? "event" : "events"}
        </span>
      </div>

      {loading && (
        <p className="text-xs text-muted py-4">Loading recent activity...</p>
      )}

      {!loading && error && (
        <p className="text-xs text-danger bg-canvas border border-theme-line rounded-lg p-3">
          {error}
        </p>
      )}

      {!loading && !error && activities.length === 0 && (
        <div className="p-4 rounded-lg border border-dashed border-theme-line text-center space-y-1">
          <p className="text-sm font-medium text-ink">No activity yet</p>
          <p className="text-xs text-muted">
            Run a local simulation to record workflow activity.
          </p>
        </div>
      )}

      {!loading && activities.length > 0 && (
        <ol className="relative border-l border-theme-line ml-2 space-y-4">
          {activities.map((entry, idx) => (
            <li key={entry.id ?? idx} className="ml-4">
              <span className="absolute -left-1.5 mt-1.5 h-3 w-3 rounded-full bg-teal-700 ring-4 ring-surface" />
              <div className="p-3 rounded-lg bg-canvas border border-theme-line space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-ink">
                    {entry.title || 'Simulated CRM workflow'}
                  </p>
                  {entry.created_at && (
                    <span className="text-[11px] text-muted shrink-0">
                      {new Date(entry.created_at).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                  )}
                </div>
                {entry.detail && (
                  <p className="text-xs text-muted">{entry.activity_type==='crm_sync'||entry.activity_type==='crm_simulation'?'Local simulation recorded; no external CRM write.':entry.detail}</p>
                )}
              </div>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
