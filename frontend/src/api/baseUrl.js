export function resolveApiBase(configured, hostname) {
  const override = configured?.trim();
  if (override) return override.replace(/\/+$/, "");
  return hostname === "localhost" || hostname === "127.0.0.1"
    ? `http://${hostname}:8000`
    : "";
}

export const API_BASE = resolveApiBase(
  import.meta.env?.VITE_API_URL,
  globalThis.location?.hostname,
);
