const API_URL = import.meta.env.VITE_API_URL || "";

export function getToken(): string | null {
  return localStorage.getItem("fintrack_token");
}

export function getEmail(): string | null {
  return localStorage.getItem("fintrack_email");
}

export function getUserId(): string | null {
  return localStorage.getItem("fintrack_user_id");
}

export function isAuthenticated(): boolean {
  return !!getToken();
}

export function logout() {
  localStorage.removeItem("fintrack_token");
  localStorage.removeItem("fintrack_email");
  localStorage.removeItem("fintrack_user_id");
  window.location.href = "/login";
}

export async function authFetch(url: string, options: RequestInit = {}) {
  const token = getToken();
  const res = await fetch(url, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  });
  if (res.status === 401) {
    // Only logout if backend auth endpoint rejects — not for missing stock prices
    if (url.includes("/api/auth")) {
      logout();
    }
    throw new Error("Unauthorized");
  }
  return res;
}

export async function login(email: string, password: string) {
  const res = await fetch(`${API_URL}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.detail || data.message || "Login failed");
  }
  const data = await res.json();
  localStorage.setItem("fintrack_token", data.access_token);
  localStorage.setItem("fintrack_email", data.email || email);
  if (data.user_id) {
    localStorage.setItem("fintrack_user_id", data.user_id);
  }
  return data;
}

export async function forgotPassword(email: string) {
  const res = await fetch(`${API_URL}/api/auth/forgot-password`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email }),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.detail || data.message || "Request failed");
  }
  return res.json();
}

export async function resetPassword(token: string, new_password: string) {
  const res = await fetch(`${API_URL}/api/auth/reset-password`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token, new_password }),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.detail || data.message || "Reset failed");
  }
  return res.json();
}