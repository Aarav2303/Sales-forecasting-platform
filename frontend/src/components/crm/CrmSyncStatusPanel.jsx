import React from "react";

const FALLBACK_STATUSES = [
  {
    label: "Contact Synced",
    badge: "Ready",
    platform: "Salesforce",
    detail: "Sync lead contact details to CRM",
    is_synced: false,
  },
  {
    label: "Activity Logged",
    badge: "Ready",
    platform: "HubSpot",
    detail: "Log outreach and call activity",
    is_synced: false,
  },
  {
    label: "Deal Stage Updated",
    badge: "Ready",
    platform: "Salesforce",
    detail: "Update opportunity stage in pipeline",
    is_synced: false,
  },
  {
    label: "Task Created",
    badge: "Ready",
    platform: "Salesforce",
    detail: "Create follow-up reminder task",
    is_synced: false,
  },
];

export default function CrmSyncStatusPanel({
  leadId,
  companyName,
  overallStatus = "Ready to Sync",
  lastSyncedAt,
  syncStatuses = [],
  syncing = false,
  onSyncAll,
  onSyncSingle,
}) {
  const items = syncStatuses.length > 0 ? syncStatuses : FALLBACK_STATUSES;

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            CRM Sync Status
          </h2>
          <p className="text-xs text-slate-500">
            {companyName ? `${companyName} · Lead #${leadId}` : `Lead #${leadId}`}
          </p>
        </div>
        <span className="px-2.5 py-0.5 text-xs font-medium rounded-full bg-blue-50 text-blue-700 border border-blue-200 shrink-0">
          {overallStatus}
        </span>
      </div>

      <button
        type="button"
        onClick={onSyncAll}
        disabled={syncing}
        className="w-full py-2 px-4 rounded-lg text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 transition-colors cursor-pointer"
      >
        {syncing ? "Syncing to CRM..." : "Sync All to CRM"}
      </button>

      <ul className="space-y-2.5">
        {items.map((item) => (
          <li
            key={item.label}
            className="p-3 rounded-lg border border-slate-200 bg-slate-50/70 flex items-start justify-between gap-3"
          >
            <div className="space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-sm font-semibold text-slate-900">
                  {item.label}
                </span>
                <span
                  className={`text-[11px] font-medium px-2 py-0.5 rounded-full border ${
                    item.is_synced
                      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                      : "bg-slate-100 text-slate-600 border-slate-200"
                  }`}
                >
                  {item.badge}
                </span>
              </div>
              <p className="text-xs text-slate-500">
                {item.detail} · <span className="font-medium">{item.platform}</span>
              </p>
            </div>

            {onSyncSingle && (
              <button
                type="button"
                onClick={() => onSyncSingle(item.label)}
                disabled={syncing}
                className="text-xs font-medium text-blue-600 hover:text-blue-800 shrink-0 cursor-pointer"
              >
                Sync
              </button>
            )}
          </li>
        ))}
      </ul>

      <p className="text-[11px] text-slate-400 pt-1 border-t border-slate-100">
        {lastSyncedAt
          ? `Last synced: ${new Date(lastSyncedAt).toLocaleString()}`
          : "Not synced yet"}
      </p>
    </div>
  );
}