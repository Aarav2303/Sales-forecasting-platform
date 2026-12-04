import api from "./client";

function getAuthConfig() {
  const token = localStorage.getItem("token");
  return token
    ? { headers: { Authorization: `Bearer ${token}` } }
    : {};
}

export async function fetchCrmStatus(leadId) {
  const response = await api.get(`/crm/status/${leadId}`, getAuthConfig());
  return response.data;
}

export async function triggerCrmSync(leadId, payload = {}) {
  const response = await api.post(`/crm/sync/${leadId}`, payload, getAuthConfig());
  return response.data;
}


export async function fetchHubSpotConnection() {
  return (await api.get("/crm/connection", getAuthConfig())).data;
}

export async function previewHubSpotContacts() {
  return (await api.get("/crm/contacts/preview", getAuthConfig())).data;
}

export async function importHubSpotContacts() {
  return (await api.post("/crm/sync/contacts", {}, getAuthConfig())).data;
}

export async function fetchHubSpotImportLogs() {
  return (await api.get("/crm/logs", getAuthConfig())).data;
}


export async function fetchWebhookEvents(limit = 20) {
  const response = await api.get(`/crm/webhook/events?limit=${limit}`, getAuthConfig());
  return response.data;
}
