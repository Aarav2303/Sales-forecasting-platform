import api from "./client";

// Use the same local hostname so the existing SameSite cookie is sent.
const hostname = window.location.hostname;
const config = {
  withCredentials: true,
  ...(["localhost", "127.0.0.1"].includes(hostname)
    ? { baseURL: `http://${hostname}:8000` }
    : {}),
};

export async function signInForCrmActivity(email, password) {
  await api.post("/auth/login", { email, password }, config);
}

export async function signOutOfCrmActivity() {
  await api.post("/auth/logout", null, config);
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
