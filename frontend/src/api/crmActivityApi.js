import api from "./client";

function getAuthConfig() {
  const token = localStorage.getItem("token");
  return token
    ? { headers: { Authorization: `Bearer ${token}` } }
    : {};
}

export async function fetchHubSpotImportRuns({ mode = "all", limit = 50 } = {}) {
  const params = { limit };
  if (mode && mode !== "all") {
    params.mode = mode;
  }
  const response = await api.get("/crm-activity/import-runs", {
    ...getAuthConfig(),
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
  const response = await api.get("/crm-activity/activities", {
    ...getAuthConfig(),
    params,
  });
  return response.data;
}

export async function fetchLeadCrmActivity(leadId) {
  const response = await api.get(`/crm-activity/leads/${leadId}`, getAuthConfig());
  return response.data;
}