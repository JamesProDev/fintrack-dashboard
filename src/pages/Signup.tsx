import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { BarChart3, Eye, EyeOff, Loader2, Users, User } from "lucide-react";
import { signup } from "@/lib/auth";
import { toast } from "sonner";

export default function Signup() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<"choose" | "create" | "join">("choose");
  const [form, setForm] = useState({
    full_name: "",
    email: "",
    password: "",
    confirm_password: "",
    invite_code: "",
  });
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.full_name || !form.email || !form.password) {
      toast.error("Please fill in all required fields");
      return;
    }
    if (form.password !== form.confirm_password) {
      toast.error("Passwords do not match");
      return;
    }
    if (form.password.length < 8) {
      toast.error("Password must be at least 8 characters");
      return;
    }
    if (mode === "join" && !form.invite_code) {
      toast.error("Please enter an invite code");
      return;
    }

    setLoading(true);
    const result = await signup({
      email: form.email,
      password: form.password,
      full_name: form.full_name,
      invite_code: mode === "join" ? form.invite_code : undefined,
    });

    if (!result.success) {
      toast.error(result.error || "Signup failed");
      setLoading(false);
      return;
    }

    toast.success("Account created! Please sign in.");
    navigate("/login");
  };

  const passwordStrength = (pwd: string): { label: string; color: string; width: string } => {
    if (pwd.length === 0) return { label: "", color: "", width: "0%" };
    if (pwd.length < 6) return { label: "Weak", color: "bg-destructive", width: "25%" };
    if (pwd.length < 8) return { label: "Fair", color: "bg-amber-500", width: "50%" };
    if (pwd.length < 12 || !/[A-Z]/.test(pwd) || !/[0-9]/.test(pwd)) return { label: "Good", color: "bg-primary/70", width: "75%" };
    return { label: "Strong", color: "bg-primary", width: "100%" };
  };

  const strength = passwordStrength(form.password);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 py-8">
      <div className="w-full max-w-sm">
        {/* Logo */}
        <div className="mb-8 flex items-center justify-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary">
            <BarChart3 className="h-5 w-5 text-primary-foreground" />
          </div>
          <span className="text-2xl font-bold tracking-tight text-foreground">FinTrack</span>
        </div>

        {/* Choose mode */}
        {mode === "choose" && (
          <div className="rounded-xl bg-card p-8 shadow-stroke">
            <h1 className="mb-1 text-xl font-semibold text-foreground">Create account</h1>
            <p className="mb-6 text-sm text-muted-foreground">How would you like to get started?</p>

            <div className="space-y-3">
              <button
                onClick={() => setMode("create")}
                className="flex w-full items-center gap-4 rounded-xl border border-border bg-muted/40 p-4 text-left transition-all hover:border-primary/50 hover:bg-primary/5"
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10">
                  <User className="h-5 w-5 text-primary" />
                </div>
                <div>
                  <p className="text-sm font-medium text-foreground">Create new workspace</p>
                  <p className="text-xs text-muted-foreground">Start fresh and invite your partner later</p>
                </div>
              </button>

              <button
                onClick={() => setMode("join")}
                className="flex w-full items-center gap-4 rounded-xl border border-border bg-muted/40 p-4 text-left transition-all hover:border-primary/50 hover:bg-primary/5"
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-indigo-500/10">
                  <Users className="h-5 w-5 text-indigo-400" />
                </div>
                <div>
                  <p className="text-sm font-medium text-foreground">Join existing workspace</p>
                  <p className="text-xs text-muted-foreground">Use an invite code from your partner</p>
                </div>
              </button>
            </div>

            <p className="mt-6 text-center text-xs text-muted-foreground">
              Already have an account?{" "}
              <Link to="/login" className="text-primary hover:underline font-medium">
                Sign in
              </Link>
            </p>
          </div>
        )}

        {/* Create or Join form */}
        {(mode === "create" || mode === "join") && (
          <div className="rounded-xl bg-card p-8 shadow-stroke">
            <button
              onClick={() => setMode("choose")}
              className="mb-4 text-xs text-muted-foreground hover:text-foreground"
            >
              ← Back
            </button>

            <h1 className="mb-1 text-xl font-semibold text-foreground">
              {mode === "create" ? "Create your account" : "Join a workspace"}
            </h1>
            <p className="mb-6 text-sm text-muted-foreground">
              {mode === "create"
                ? "Set up your FinTrack account"
                : "Enter your invite code to join your partner's workspace"}
            </p>

            <form onSubmit={handleSignup} className="space-y-4">
              {/* Full name */}
              <div>
                <label className="mb-1.5 block text-xs font-medium text-muted-foreground">Full Name</label>
                <input
                  type="text"
                  value={form.full_name}
                  onChange={(e) => setForm((p) => ({ ...p, full_name: e.target.value }))}
                  placeholder="e.g. John Smith"
                  autoComplete="name"
                  className="w-full rounded-lg border border-border bg-muted px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/50 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
                />
              </div>

              {/* Email */}
              <div>
                <label className="mb-1.5 block text-xs font-medium text-muted-foreground">Email</label>
                <input
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
                  placeholder="you@example.com"
                  autoComplete="email"
                  className="w-full rounded-lg border border-border bg-muted px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/50 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
                />
              </div>

              {/* Password */}
              <div>
                <label className="mb-1.5 block text-xs font-medium text-muted-foreground">Password</label>
                <div className="relative">
                  <input
                    type={showPassword ? "text" : "password"}
                    value={form.password}
                    onChange={(e) => setForm((p) => ({ ...p, password: e.target.value }))}
                    placeholder="Min. 8 characters"
                    autoComplete="new-password"
                    className="w-full rounded-lg border border-border bg-muted px-3 py-2.5 pr-10 text-sm text-foreground placeholder:text-muted-foreground/50 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((p) => !p)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                {/* Password strength */}
                {form.password.length > 0 && (
                  <div className="mt-2 space-y-1">
                    <div className="h-1 w-full rounded-full bg-muted overflow-hidden">
                      <div className={`h-full rounded-full transition-all duration-300 ${strength.color}`} style={{ width: strength.width }} />
                    </div>
                    <p className={`text-[11px] font-medium ${
                      strength.label === "Strong" ? "text-primary"
                      : strength.label === "Good" ? "text-primary/70"
                      : strength.label === "Fair" ? "text-amber-500"
                      : "text-destructive"
                    }`}>
                      {strength.label}
                    </p>
                  </div>
                )}
              </div>

              {/* Confirm password */}
              <div>
                <label className="mb-1.5 block text-xs font-medium text-muted-foreground">Confirm Password</label>
                <div className="relative">
                  <input
                    type={showConfirm ? "text" : "password"}
                    value={form.confirm_password}
                    onChange={(e) => setForm((p) => ({ ...p, confirm_password: e.target.value }))}
                    placeholder="Repeat your password"
                    autoComplete="new-password"
                    className={`w-full rounded-lg border bg-muted px-3 py-2.5 pr-10 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-primary ${
                      form.confirm_password && form.confirm_password !== form.password
                        ? "border-destructive focus:border-destructive"
                        : "border-border focus:border-primary"
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirm((p) => !p)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  >
                    {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                {form.confirm_password && form.confirm_password !== form.password && (
                  <p className="mt-1 text-[11px] text-destructive">Passwords do not match</p>
                )}
              </div>

              {/* Invite code (join mode only) */}
              {mode === "join" && (
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                    Invite Code <span className="text-destructive">*</span>
                  </label>
                  <input
                    type="text"
                    value={form.invite_code}
                    onChange={(e) => setForm((p) => ({ ...p, invite_code: e.target.value.trim() }))}
                    placeholder="e.g. a1b2c3d4"
                    className="w-full rounded-lg border border-border bg-muted px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/50 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary font-mono tracking-wider"
                  />
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    Ask your partner to share their invite code from Settings
                  </p>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-primary py-2.5 text-sm font-medium text-primary-foreground transition-all hover:brightness-110 active:scale-[0.98] disabled:opacity-50 mt-2"
              >
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                {loading ? "Creating account…" : mode === "create" ? "Create Account" : "Join Workspace"}
              </button>
            </form>

            <p className="mt-6 text-center text-xs text-muted-foreground">
              Already have an account?{" "}
              <Link to="/login" className="text-primary hover:underline font-medium">
                Sign in
              </Link>
            </p>
          </div>
        )}
      </div>
    </div>
  );
}