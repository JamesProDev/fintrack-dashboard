import { useState } from "react";
import { User, Shield, AlertTriangle } from "lucide-react";
import { getEmail } from "@/lib/auth";

export default function SettingsPage() {
  const [currency, setCurrency] = useState("USD");
  const [emailAlerts, setEmailAlerts] = useState(true);
  const [dailySummary, setDailySummary] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState(false);

  return (
    <div className="space-y-6 max-w-2xl">
      <h1 className="text-xl font-semibold tracking-tight text-foreground">Settings</h1>

      {/* Profile */}
      <section className="rounded-lg bg-card p-5 shadow-stroke">
        <div className="flex items-center gap-3 mb-4">
          <User className="h-4 w-4 text-muted-foreground" />
          <h2 className="text-sm font-medium text-foreground">Profile</h2>
        </div>
        <div className="space-y-3">
          <div>
            <label className="mb-1 block text-xs text-muted-foreground">Email</label>
            <input
              type="email"
              value={getEmail() || "user@fintrack.com"}
              readOnly
              className="w-full rounded-lg bg-muted px-3 py-2.5 text-sm text-muted-foreground"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-muted-foreground">New Password</label>
            <input
              type="password"
              placeholder="••••••••"
              className="w-full rounded-lg bg-muted px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
            />
          </div>
          <button className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-all hover:brightness-110 active:scale-[0.98]">
            Update Password
          </button>
        </div>
      </section>

      {/* Preferences */}
      <section className="rounded-lg bg-card p-5 shadow-stroke">
        <div className="flex items-center gap-3 mb-4">
          <Shield className="h-4 w-4 text-muted-foreground" />
          <h2 className="text-sm font-medium text-foreground">Preferences</h2>
        </div>
        <div className="space-y-4">
          <div>
            <label className="mb-1 block text-xs text-muted-foreground">Default Currency</label>
            <select
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
              className="w-full rounded-lg bg-muted px-3 py-2.5 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
            >
              <option value="USD">USD — US Dollar</option>
              <option value="EUR">EUR — Euro</option>
              <option value="GBP">GBP — British Pound</option>
            </select>
          </div>

          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-foreground">Email alerts on big moves</p>
              <p className="text-xs text-muted-foreground">Get notified when a stock moves 5%+</p>
            </div>
            <Toggle checked={emailAlerts} onChange={setEmailAlerts} />
          </div>

          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-foreground">Daily summary email</p>
              <p className="text-xs text-muted-foreground">Receive a daily portfolio recap</p>
            </div>
            <Toggle checked={dailySummary} onChange={setDailySummary} />
          </div>
        </div>
      </section>

      {/* Danger Zone */}
      <section className="rounded-lg bg-card p-5 shadow-stroke border border-destructive/20">
        <div className="flex items-center gap-3 mb-4">
          <AlertTriangle className="h-4 w-4 text-destructive" />
          <h2 className="text-sm font-medium text-destructive">Danger Zone</h2>
        </div>
        <p className="text-xs text-muted-foreground mb-3">
          Permanently delete your account and all associated data. This cannot be undone.
        </p>
        <button
          onClick={() => setDeleteConfirm(true)}
          className="rounded-lg bg-destructive/10 px-4 py-2 text-sm font-medium text-destructive transition-colors hover:bg-destructive/20"
        >
          Delete Account
        </button>
      </section>

      {/* Delete Confirm */}
      {deleteConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-sm" onClick={() => setDeleteConfirm(false)}>
          <div onClick={(e) => e.stopPropagation()} className="w-full max-w-md rounded-xl bg-card p-6 shadow-elevation animate-in fade-in zoom-in-95">
            <h2 className="mb-2 text-base font-semibold text-foreground">Delete Account</h2>
            <p className="text-sm text-muted-foreground">This will permanently delete your account, all savings data, stock holdings, and history. Are you absolutely sure?</p>
            <div className="mt-4 flex gap-2">
              <button onClick={() => setDeleteConfirm(false)} className="flex-1 rounded-lg bg-muted py-2.5 text-sm font-medium text-foreground">Cancel</button>
              <button className="flex-1 rounded-lg bg-destructive py-2.5 text-sm font-medium text-destructive-foreground hover:brightness-110">Delete Forever</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Toggle({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      onClick={() => onChange(!checked)}
      className={`relative h-6 w-11 rounded-full transition-colors ${checked ? "bg-primary" : "bg-muted"}`}
    >
      <span
        className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-foreground transition-transform ${
          checked ? "translate-x-5" : ""
        }`}
      />
    </button>
  );
}
