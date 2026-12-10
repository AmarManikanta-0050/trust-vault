import axios from "axios";

const PRODUCTION_API_BASE_URL = "https://trust-vault-80l4.onrender.com/api";

export function resolveApiBaseUrl() {
  if (
    typeof window !== "undefined" &&
    window.location.hostname.endsWith(".vercel.app") &&
    import.meta.env.VITE_USE_DIRECT_API !== "true"
  ) {
    return "/api";
  }

  const raw = import.meta.env.VITE_API_BASE_URL?.trim();
  if (!raw) {
    return import.meta.env.PROD ? PRODUCTION_API_BASE_URL : "/api";
  }

  const trimmed = raw.replace(/\/+$/, "");
  if (/^https?:\/\//i.test(trimmed) && !trimmed.endsWith("/api")) {
    return `${trimmed}/api`;
  }
  return trimmed || "/api";
}

export const api = axios.create({
  baseURL: resolveApiBaseUrl(),
  withCredentials: true,
  timeout: 30000,
});

api.interceptors.response.use(
  (response) => response,
  (err) => {
    if (
      typeof window !== "undefined" &&
      err?.response?.status === 401
    ) {
      const requestUrl = String(err?.config?.url || "");
      const isPublicAuthRoute =
        requestUrl.includes("/auth/login") ||
        requestUrl.includes("/auth/register") ||
        requestUrl.includes("/auth/session");
      if (!isPublicAuthRoute) {
        window.dispatchEvent(new CustomEvent("trustvault:unauthorized"));
      }
    }
    return Promise.reject(err);
  }
);

export function getApiErrorMessage(err, fallback = "Something went wrong") {
  if (err?.response?.data?.message) {
    return err.response.data.message;
  }
  if (err?.response?.status === 413) {
    return "File size exceeds the upload limit.";
  }
  if (
    err?.code === "ECONNABORTED" ||
    err?.message?.toLowerCase().includes("timeout")
  ) {
    return "The server took too long to respond. Please try again.";
  }
  if (err?.message && !err.message.toLowerCase().includes("network")) {
    return err.message;
  }
  if (err?.code === "ERR_NETWORK") {
    return "Unable to reach the server. Please try again.";
  }
  return fallback;
}

export async function parseBlobError(err, fallback = "Unable to access document") {
  const data = err?.response?.data;
  if (data instanceof Blob && data.type?.includes("application/json")) {
    try {
      const text = await data.text();
      const parsed = JSON.parse(text);
      if (parsed?.message) {
        return parsed.message;
      }
    } catch {
      return fallback;
    }
  }
  return getApiErrorMessage(err, fallback);
}

export const authApi = {
  register: (payload) => api.post("/auth/register", payload).then((r) => r.data),
  login: (payload) => api.post("/auth/login", payload).then((r) => r.data),
  logout: () => api.post("/auth/logout").then((r) => r.data),
  session: () =>
    api.get("/auth/session", { timeout: 20000 }).then((r) => r.data),
  me: () => api.get("/auth/me", { timeout: 20000 }).then((r) => r.data),
};

export const userApi = {
  search: (q) => api.get("/users/search", { params: { q } }).then((r) => r.data),
};

export const documentApi = {
  upload: (file) => {
    const formData = new FormData();
    formData.append("file", file);
    return api.post("/documents", formData, { timeout: 60000 }).then((r) => r.data);
  },
  listOwned: () => api.get("/documents/owned").then((r) => r.data),
  listShared: () => api.get("/documents/shared").then((r) => r.data),
  getById: (id) => api.get(`/documents/${id}`).then((r) => r.data),
  previewBlob: (id) =>
    api.get(`/documents/${id}/preview`, { responseType: "blob", timeout: 60000 }),
  downloadBlob: (id) =>
    api.get(`/documents/${id}/download`, { responseType: "blob", timeout: 60000 }),
  softDelete: (id) => api.delete(`/documents/${id}`).then((r) => r.data),
};

export const shareApi = {
  list: (docId) => api.get(`/documents/${docId}/shares`).then((r) => r.data),
  create: (docId, payload) =>
    api.post(`/documents/${docId}/shares`, payload).then((r) => r.data),
  updatePermission: (docId, shareId, permission) =>
    api
      .patch(`/documents/${docId}/shares/${shareId}`, { permission })
      .then((r) => r.data),
  revoke: (docId, shareId) =>
    api.delete(`/documents/${docId}/shares/${shareId}`).then((r) => r.data),
};

export const auditApi = {
  myDocuments: (params) =>
    api.get("/audit/my-documents", { params }).then((r) => r.data),
  forDocument: (docId, params) =>
    api.get(`/audit/documents/${docId}`, { params }).then((r) => r.data),
};

export const adminApi = {
  listUsers: (params) =>
    api.get("/admin/users", { params }).then((r) => r.data),
  updateUserStatus: (userId, payload) =>
    api.patch(`/admin/users/${userId}/status`, payload).then((r) => r.data),
  listAudit: (params) =>
    api.get("/admin/audit", { params }).then((r) => r.data),
  verifyAuditChain: () =>
    api.get("/admin/audit/verify").then((r) => r.data),
  shareDocument: (docId, payload) =>
    api.post(`/admin/documents/${docId}/share`, payload).then((r) => r.data),
  revokeDocumentShare: (docId, payload) =>
    api.post(`/admin/documents/${docId}/revoke`, payload).then((r) => r.data),
  deleteDocument: (docId, payload) =>
    api.post(`/admin/documents/${docId}/delete`, payload).then((r) => r.data),
};
