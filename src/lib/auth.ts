const API_URL = import.meta.env.VITE_API_URL || "";

const TOKEN_KEY = "fintrack_token";
const USER_ID_KEY = "fintrack_user_id";
const EMAIL_KEY = "fintrack_email";
const FULL_NAME_KEY = "fintrack_full_name";
const WORKSPACE_ID_KEY = "fintrack_workspace_id";
const ROLE_KEY = "fintrack_role";

// ─── Storage helpers ──────────────────────────────────────────────
export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function getUserId(): string | null {
  return localStorage.getItem(USER_ID_KEY);
}

export function getEmail(): string | null {
  return localStorage.getItem(EMAIL_KEY);
}

export function getFullName(): string | null {
  return localStorage.getItem(FULL_NAME_KEY);
}

export function getWorkspaceId(): string | null {
  return localStorage.getItem(WORKSPACE_ID_KEY);
}

export function getRole(): string | null {
  return localStorage.getItem(ROLE_KEY);
}

export function isAuthenticated(): boolean {
  return !!getToken();
}

export function logout(): void {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_ID_KEY);
  localStorage.removeItem(EMAIL_KEY);
  localStorage.removeItem(FULL_NAME_KEY);
  localStorage.removeItem(WORKSPACE_ID_KEY);
  localStorage.removeItem(ROLE_KEY);
  window.location.href = "/login";
}

function saveSession(data: {
  access_token: string;
  user_id: string;
  email: string;
  full_name: string;
  workspace_id: string;
  role: string;
}) {
  localStorage.setItem(TOKEN_KEY, data.access_token);
  localStorage.setItem(USER_ID_KEY, data.user_id);
  localStorage.setItem(EMAIL_KEY, data.email);
  localStorage.setItem(FULL_NAME_KEY, data.full_name);
  localStorage.setItem(WORKSPACE_ID_KEY, data.workspace_id);
  localStorage.setItem(ROLE_KEY, data.role);
}

// ─── Auth fetch (attaches token) ──────────────────────────────────
export async function authFetch(url: string, options: RequestInit = {}): Promise<Response> {
  const token = getToken();
  return fetch(url, {
    ...options,
    headers: {
      ...options.headers,
      "Content-Type": "application/json",
      Authorization: token ? `Bearer ${token}` : "",
    },
  });
}

// ─── Sign Up ──────────────────────────────────────────────────────
export async function signup(data: {
  email: string;
  password: string;
  full_name: string;
  invite_code?: string;
}): Promise<{ success: boolean; error?: string }> {
  try {
    const res = await fetch(`${API_URL}/api/auth/signup`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    const json = await res.json();
    if (!res.ok) return { success: false, error: json.detail || "Signup failed" };
    return { success: true };
  } catch {
    return { success: false, error: "Network error" };
  }
}

// ─── Login step 1 (password → triggers 2FA email) ─────────────────
export async function login(email: string, password: string): Promise<{
  success: boolean;
  requires_2fa?: boolean;
  email?: string;
  error?: string;
}> {
  try {
    const res = await fetch(`${API_URL}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    const json = await res.json();
    if (!res.ok) return { success: false, error: json.detail || "Login failed" };
    return { success: true, requires_2fa: true, email: json.email };
  } catch {
    return { success: false, error: "Network error" };
  }
}

// ─── Login step 2 (verify 2FA code) ──────────────────────────────
export async function verify2FA(email: string, code: string): Promise<{
  success: boolean;
  error?: string;
}> {
  try {
    const res = await fetch(`${API_URL}/api/auth/verify-2fa`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, code }),
    });
    const json = await res.json();
    if (!res.ok) return { success: false, error: json.detail || "Invalid code" };
    saveSession(json);
    return { success: true };
  } catch {
    return { success: false, error: "Network error" };
  }
}

// ─── Forgot password ──────────────────────────────────────────────
export async function forgotPassword(email: string): Promise<{
  success: boolean;
  error?: string;
}> {
  try {
    const res = await fetch(`${API_URL}/api/auth/forgot-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
    });
    const json = await res.json();
    if (!res.ok) return { success: false, error: json.detail || "Failed" };
    return { success: true };
  } catch {
    return { success: false, error: "Network error" };
  }
}

// ─── Reset password ───────────────────────────────────────────────
export async function resetPassword(token: string, new_password: string): Promise<{
  success: boolean;
  error?: string;
}> {
  try {
    const res = await fetch(`${API_URL}/api/auth/reset-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token, new_password }),
    });
    const json = await res.json();
    if (!res.ok) return { success: false, error: json.detail || "Failed" };
    return { success: true };
  } catch {
    return { success: false, error: "Network error" };
  }
}

// ─── Get workspace info ───────────────────────────────────────────
export async function getWorkspaceInfo(): Promise<any> {
  try {
    const res = await authFetch(`${API_URL}/api/auth/workspace-info`);
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}