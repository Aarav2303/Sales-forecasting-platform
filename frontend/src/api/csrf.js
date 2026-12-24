export function csrfToken() {
  const prefix = "sales_csrf=";
  const cookie = document.cookie.split(";").map((item) => item.trim()).find((item) => item.startsWith(prefix));
  return cookie ? decodeURIComponent(cookie.slice(prefix.length)) : "";
}

export function sessionHeaders(headers = {}) {
  const token = csrfToken();
  return token ? { ...headers, "X-CSRF-Token": token } : headers;
}
