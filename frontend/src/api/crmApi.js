import api from "./client";

export async function fetchCrmStatus(leadId) {
  const response = await api.get(`/crm/status/${leadId}`);
  return response.data;
}

export async function triggerCrmSync(leadId, payload = {}) {
  const response = await api.post(`/crm/sync/${leadId}`, payload);
  return response.data;
}


export async function fetchHubSpotConnection() {
  return (await api.get("/crm/connection")).data;
}

export async function previewHubSpotContacts() {
  return (await api.get("/crm/contacts/preview")).data;
}

export async function importHubSpotContacts() {
  return (await api.post("/crm/sync/contacts", {})).data;
}

export async function fetchHubSpotImportLogs() {
  return (await api.get("/crm/logs")).data;
}
