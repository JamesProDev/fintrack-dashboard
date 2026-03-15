import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { BarChart3, Eye, EyeOff, Loader2 } from "lucide-react";
import { login, verify2FA } from "@/lib/auth";
import { toast } from "sonner";

export default function Login() {
  const navigate = useNavigate();
  const [step, setStep] = useState<"password" | "2fa">("password");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState(["", "", "", "", "", ""]);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [pendingEmail, setPendingEmail] = useState("");

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) { toast.error("Please fill in all fields"); return; }
    setLoading(true);
    const result = await login(email, password);
    if (!result.success) {
      toast.error(result.error || "Login failed");
      setLoading(false);
      return;
    }
    setPendingEmail(result.email || email);
    setStep("2fa");
    setLoading(false);
    toast.success("Check your email for the 6-digit code");
  };

  const handleVerify2FA = async (e: React.FormEvent) => {
    e.preventDefault();
    const fullCode = code.join("");
    if (fullCode.length !== 6) { toast.error("Please enter the full 6-digit code"); return; }
    setLoading(true);
    const result = await verify2FA(pendingEmail, fullCode);
    if (!result.success) {
      toast.error(result.error || "Invalid code");
      setLoading(false);
      return;
    }
    toast.success("Welcome back!");
    navigate("/dashboard");
  };

  const handleCodeChange = (index: number, value: string) => {
    if (value.length > 1) {
      // Handle paste
      const digits = value.replace(/\D/g, "").slice(0, 6).split("");
      const newCode = [...code];
      digits.forEach((d, i) => {
        if (index + i < 6) newCode[index + i] = d;
      });
      setCode(newCode);
      const nextIndex = Math.min(index + digits.length, 5);
      document.getElementById(`code-${nextIndex}`)?.focus();
      return;
    }
    if (!/^\d*$/.test(value)) return;
    const newCode = [...code];
    newCode[index] = value;
    setCode(newCode);
    if (value && index < 5) {
      document.getElementById(`code-${index + 1}`)?.focus();
    }
  };

  const handleCodeKeyDown = (index: number, e: React.KeyboardEvent) => {
    if (e.key === "Backspace" && !code[index] && index > 0) {
      document.getElementById(`code-${index - 1}`)?.focus();
    }
  };

  const handleResendCode = async () => {
    setLoading(true);
    const result = await login(email, password);
    if (result.success) {
      toast.success("New code sent to your email");
      setCode(["", "", "", "", "", ""]);
    } else {
      toast.error("Failed to resend code");
    }
    setLoading(false);
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="w-full max-w-sm">
        {/* Logo */}
        <div className="mb-8 flex items-center justify-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary">
            <BarChart3 className="h-5 w-5 text-primary-foreground" />
          </div>
          <span className="text-2xl font-bold tracking-tight text-foreground">FinTrack</span>
        </div>

        {step === "password" ? (
          <div className="rounded-xl bg-card p-8 shadow-stroke">
            <h1 className="mb-1 text-xl font-semibold text-foreground">Welcome back</h1>
            <p className="mb-6 text-sm text-muted-foreground">Sign in to your account</p>

            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-muted-foreground">Email</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  autoComplete="email"
                  className="w-full rounded-lg border border-border bg-muted px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/50 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-muted-foreground">Password</label>
                <div className="relative">
                  <input
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    autoComplete="current-password"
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
              </div>

              <div className="flex items-center justify-end">
                <Link to="/forgot-password" className="text-xs text-primary hover:underline">
                  Forgot password?
                </Link>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-primary py-2.5 text-sm font-medium text-primary-foreground transition-all hover:brightness-110 active:scale-[0.98] disabled:opacity-50"
              >
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                {loading ? "Signing in…" : "Sign In"}
              </button>
            </form>

            <p className="mt-6 text-center text-xs text-muted-foreground">
              Don't have an account?{" "}
              <Link to="/signup" className="text-primary hover:underline font-medium">
                Create one
              </Link>
            </p>
          </div>
        ) : (
          <div className="rounded-xl bg-card p-8 shadow-stroke">
            <div className="mb-6 text-center">
              <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-primary/10">
                <span className="text-2xl">📧</span>
              </div>
              <h1 className="text-xl font-semibold text-foreground">Check your email</h1>
              <p className="mt-1.5 text-sm text-muted-foreground">
                We sent a 6-digit code to
              </p>
              <p className="text-sm font-medium text-foreground">{pendingEmail}</p>
            </div>

            <form onSubmit={handleVerify2FA} className="space-y-6">
              {/* 6-digit code input */}
              <div>
                <label className="mb-3 block text-center text-xs font-medium text-muted-foreground">
                  Enter your code
                </label>
                <div className="flex items-center justify-center gap-2">
                  {code.map((digit, i) => (
                    <input
                      key={i}
                      id={`code-${i}`}
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      value={digit}
                      onChange={(e) => handleCodeChange(i, e.target.value)}
                      onKeyDown={(e) => handleCodeKeyDown(i, e)}
                      className={`h-12 w-10 rounded-lg border text-center text-lg font-bold text-foreground focus:outline-none focus:ring-2 focus:ring-primary transition-all ${
                        digit
                          ? "border-primary bg-primary/5"
                          : "border-border bg-muted"
                      }`}
                    />
                  ))}
                </div>
              </div>

              <button
                type="submit"
                disabled={loading || code.join("").length !== 6}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-primary py-2.5 text-sm font-medium text-primary-foreground transition-all hover:brightness-110 active:scale-[0.98] disabled:opacity-50"
              >
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                {loading ? "Verifying…" : "Verify & Sign In"}
              </button>
            </form>

            <div className="mt-4 flex items-center justify-between">
              <button
                onClick={() => { setStep("password"); setCode(["", "", "", "", "", ""]); }}
                className="text-xs text-muted-foreground hover:text-foreground"
              >
                ← Back
              </button>
              <button
                onClick={handleResendCode}
                disabled={loading}
                className="text-xs text-primary hover:underline disabled:opacity-50"
              >
                Resend code
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}