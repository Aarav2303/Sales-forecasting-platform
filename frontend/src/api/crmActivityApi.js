import api from "./client";

const config = { withCredentials: true };

export async function signInForCrmActivity(email, password) {
  await api.post("/auth/login", { email, password }, config);
}

export async function signOutOfCrmActivity() {
  await api.post("/auth/logout", null, config);
  window.dispatchEvent(new Event("sales-workspace-signed-out"));
}

export async function fetchHubSpotImportRuns({ mode = "all", limit = 50 } = {}) {
  const params = { limit };
  if (mode && mode !== "all") {
    params.mode = mode;
  }
  const response = await api.get("/auth/crm-activity/import-runs", {
    ...config,
    params,
  });
  return response.data;
}

export async function fetchCrmActivities({
  leadId = null,
  activityType = "all",
  search = "",
  limit = 100,
} = {}) {
  const params = { limit };
  if (leadId) {
    params.lead_id = leadId;
  }
  if (activityType && activityType !== "all") {
    params.activity_type = activityType;
  }
  if (search && search.trim()) {
    params.search = search.trim();
  }
  const response = await api.get("/auth/crm-activity/activities", {
    ...config,
    params,
  });
  return response.data;
}

export async function fetchLeadCrmActivity(leadId) {
  const response = await api.get(`/auth/crm-activity/leads/${leadId}`, config);
  return response.data;
}

export async function fetchWebhookEvents(signal) {
  const response = await api.get("/auth/crm/webhook/events", {
    ...config,
    signal,
    params: { limit: 20 },
  });
  return response.data;
}
