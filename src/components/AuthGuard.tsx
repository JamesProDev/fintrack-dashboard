import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { isAuthenticated, getToken, logout } from "@/lib/auth";
import { BarChart3 } from "lucide-react";

const API_URL = import.meta.env.VITE_API_URL || "";

export function AuthGuard({ children }: { children: React.ReactNode }) {
  const navigate = useNavigate();
  const [checking, setChecking] = useState(true);
  const [valid, setValid] = useState(false);

  useEffect(() => {
    async function checkAuth() {
      if (!isAuthenticated()) {
        navigate("/login", { replace: true });
        setChecking(false);
        return;
      }

      try {
        const token = getToken();
        const res = await fetch(`${API_URL}/api/auth/verify`, {
          headers: { Authorization: `Bearer ${token}` },
        });

        if (!res.ok) {
          logout();
          navigate("/login", { replace: true });
          setChecking(false);
          return;
        }

        setValid(true);
        setChecking(false);
      } catch {
        // If backend is unreachable, still allow access if token exists
        setValid(true);
        setChecking(false);
      }
    }

    checkAuth();
  }, [navigate]);

  if (checking) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary animate-pulse">
            <BarChart3 className="h-6 w-6 text-primary-foreground" />
          </div>
          <p className="text-xs text-muted-foreground">Loading…</p>
        </div>
      </div>
    );
  }

  if (!valid) return null;

  return <>{children}</>;
}