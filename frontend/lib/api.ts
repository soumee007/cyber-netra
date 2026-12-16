const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL || "http://127.0.0.1:8000";
const REFRESH_PATH = "/api/v1/auth/refresh";
let refreshInFlight: Promise<string | null> | null = null;

async function readResponseData(response: Response): Promise<any> {
  const text = await response.text();
  try {
    return text ? JSON.parse(text) : {};
  } catch {
    return { raw: text };
  }
}

function isReplayableBody(body: BodyInit | null | undefined): boolean {
  if (body == null || typeof body === "string") return true;
  return (
    (typeof FormData !== "undefined" && body instanceof FormData) ||
    (typeof URLSearchParams !== "undefined" && body instanceof URLSearchParams) ||
    (typeof Blob !== "undefined" && body instanceof Blob) ||
    (typeof ArrayBuffer !== "undefined" && body instanceof ArrayBuffer)
  );
}

export async function refreshAccessToken(): Promise<string | null> {
  if (!refreshInFlight) {
    refreshInFlight = (async () => {
      const response = await fetch(`${API_BASE}${REFRESH_PATH}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
        credentials: "include",
      });
      const data = await readResponseData(response);

      if (response.status === 401) {
        if (typeof window !== "undefined") {
          window.dispatchEvent(new Event("vajra:session-expired"));
        }
        return null;
      }
      if (!response.ok) {
        const message = data?.detail || data?.message || `Session refresh failed (${response.status})`;
        throw new Error(typeof message === "string" ? message : JSON.stringify(message));
      }
      if (typeof data?.access_token !== "string" || !data.access_token) {
        throw new Error("Session refresh response did not include an access token.");
      }

      if (typeof window !== "undefined") {
        window.localStorage.setItem("vajra_access_token", data.access_token);
        window.dispatchEvent(new CustomEvent<string>("vajra:token-refreshed", { detail: data.access_token }));
      }
      return data.access_token as string;
    })();
  }

  const pendingRefresh = refreshInFlight;
  try {
    return await pendingRefresh;
  } finally {
    if (refreshInFlight === pendingRefresh) {
      refreshInFlight = null;
    }
  }
}

export function getApiBase(): string {
  return API_BASE;
}

export async function apiRequest<T = any>(
  path: string,
  options: RequestInit = {},
  token?: string | null
): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (!(options.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  const request = (accessToken?: string | null) => {
    const requestHeaders = new Headers(headers);
    if (accessToken) {
      requestHeaders.set("Authorization", `Bearer ${accessToken}`);
    } else {
      requestHeaders.delete("Authorization");
    }
    return fetch(`${API_BASE}${path}`, {
      ...options,
      headers: requestHeaders,
      credentials: "include",
    });
  };

  let res = await request(token);
  if (res.status === 401 && token && path !== REFRESH_PATH && isReplayableBody(options.body)) {
    const refreshedToken = await refreshAccessToken();
    if (refreshedToken) {
      res = await request(refreshedToken);
    }
  }

  const data = await readResponseData(res);

  if (!res.ok) {
    const errMsg = data?.detail || data?.message || `Request failed (${res.status})`;
    throw new Error(typeof errMsg === "string" ? errMsg : JSON.stringify(errMsg));
  }
  return data as T;
}
