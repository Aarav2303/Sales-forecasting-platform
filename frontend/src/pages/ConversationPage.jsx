import React, { useCallback, useEffect, useState } from "react";
import { useLocation, useParams } from "react-router-dom";
import CrmSyncStatusPanel from "../components/crm/CrmSyncStatusPanel";
import RecentActivityTimeline from "../components/crm/RecentActivityTimeline";
import { fetchCrmStatus, triggerCrmSync } from "../api/crmApi";

const FALLBACK_LEAD_ID = 1;

export default function ConversationsPage() {
  const { leadId: paramLeadId } = useParams();
  const location = useLocation();
  const stateLead = location.state?.lead;

  const parsedParamId = Number(paramLeadId);
  const activeLeadId =
    Number.isInteger(parsedParamId) && parsedParamId > 0
      ? parsedParamId
      : stateLead?.id || FALLBACK_LEAD_ID;

  const [crmData, setCrmData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState("");

  const loadStatus = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await fetchCrmStatus(activeLeadId);
      setCrmData(data);
    } catch (err) {
      setError(
        err?.response?.data?.detail ||
          `Could not load CRM status for Lead #${activeLeadId}.`
      );
    } finally {
      setLoading(false);
    }
  }, [activeLeadId]);

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  const handleSync = async (syncStatusLabel = null) => {
    setSyncing(true);
    setError("");
    try {
      const payload = syncStatusLabel
        ? { sync_status: syncStatusLabel }
        : {};
      const updated = await triggerCrmSync(activeLeadId, payload);
      setCrmData(updated);
    } catch (err) {
      setError(
        err?.response?.data?.detail || "Failed to sync lead with CRM."
      );
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 py-6 px-4 sm:px-6 lg:px-8">
      <div className="max-w-7xl mx-auto space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h1 className="text-xl font-bold text-slate-900">
              Conversations &amp; CRM Sync
            </h1>
            <p className="text-sm text-slate-500">
              Active Lead #{activeLeadId}
              {!paramLeadId && !stateLead?.id ? " (using fallback lead ID)" : ""}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
          {/* Left Slot: CRM Sync Status */}
          <div>
            <CrmSyncStatusPanel
              leadId={activeLeadId}
              companyName={crmData?.company_name || stateLead?.company_name}
              overallStatus={crmData?.overall_status || "Ready to Sync"}
              lastSyncedAt={crmData?.last_synced_at}
              syncStatuses={crmData?.sync_statuses || []}
              syncing={syncing}
              onSyncAll={() => handleSync(null)}
              onSyncSingle={(label) => handleSync(label)}
            />
          </div>

          {/* Center Slot: Reserved for Meeting Summary (Dev 4) */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-2">
            <h2 className="text-base font-semibold text-slate-900">
              Meeting Summary
            </h2>
            <p className="text-xs text-slate-500">
              Conversation notes, key points, and action items appear here.
            </p>
          </div>

          {/* Right Slot: Recent Activity Timeline */}
          <div>
            <RecentActivityTimeline
              activities={crmData?.recent_activity || []}
              loading={loading}
              error={error}
            />
          </div>
        </div>
      </div>
    </div>
  );
}