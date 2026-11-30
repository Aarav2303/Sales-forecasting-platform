import React from "react";

export default function RecentActivityTimeline({
  activities = [],
  loading = false,
  error = "",
}) {
  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Recent Activity
          </h2>
          <p className="text-xs text-slate-500">
            Live CRM sync &amp; engagement history
          </p>
        </div>
        <span className="px-2.5 py-0.5 text-xs font-medium rounded-full bg-slate-100 text-slate-700 border border-slate-200">
          {activities.length} {activities.length === 1 ? "event" : "events"}
        </span>
      </div>

      {loading && (
        <p className="text-xs text-slate-500 py-4">Loading recent activity...</p>
      )}

      {!loading && error && (
        <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-3">
          {error}
        </p>
      )}

      {!loading && !error && activities.length === 0 && (
        <div className="p-4 rounded-lg border border-dashed border-slate-200 text-center space-y-1">
          <p className="text-sm font-medium text-slate-700">No activity yet</p>
          <p className="text-xs text-slate-500">
            Trigger a CRM sync on the left to record activity events.
          </p>
        </div>
      )}

      {!loading && activities.length > 0 && (
        <ol className="relative border-l border-slate-200 ml-2 space-y-4">
          {activities.map((entry, idx) => (
            <li key={entry.id ?? idx} className="ml-4">
              <span className="absolute -left-1.5 mt-1.5 h-3 w-3 rounded-full bg-blue-600 ring-4 ring-white" />
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-100 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-slate-900">
                    {entry.title}
                  </p>
                  {entry.created_at && (
                    <span className="text-[11px] text-slate-400 shrink-0">
                      {new Date(entry.created_at).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                  )}
                </div>
                {entry.detail && (
                  <p className="text-xs text-slate-600">{entry.detail}</p>
                )}
              </div>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}