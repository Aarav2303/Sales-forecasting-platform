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