import { useState, useEffect, useCallback } from "react";
import {
  Copy,
  Check,
  Users,
  Shield,
  LogOut,
  RefreshCw,
  Mail,
  Crown,
  User,
  Activity,
} from "lucide-react";
import { supabase, getWorkspaceId } from "@/lib/supabase";
import {
  getWorkspaceInfo,
  getFullName,
  getEmail,
  getRole,
  getUserId,
  logout,
} from "@/lib/auth";
import { formatDate } from "@/lib/format";
import { useRealtimeSync } from "@/hooks/useRealtimeSync";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";

interface WorkspaceData {
  id: string;
  name: string;
  invite_code: string;
  created_at: string;
}

interface MemberData {
  id: string;
  full_name: string;
  email: string;
  role: string;
  created_at: string;
}

interface ActivityLogEntry {
  id: string;
  user_name: string;
  action: string;
  entity_name: string | null;
  details: string | null;
  created_at: string;
}

export default function Settings() {
  const navigate = useNavigate();
  const [workspace, setWorkspace] = useState<WorkspaceData | null>(null);
  const [members, setMembers] = useState<MemberData[]>([]);
  const [activityLog, setActivityLog] = useState<ActivityLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);

  const fullName = getFullName();
  const email = getEmail();
  const role = getRole();
  const userId = getUserId();

  const fetchWorkspace = useCallback(async () => {
    setLoading(true);
    const data = await getWorkspaceInfo();
    if (data) {
      setWorkspace(data.workspace as WorkspaceData);
      setMembers((data.members || []) as MemberData[]);
    }
    setLoading(false);
  }, []);

  const fetchActivity = useCallback(async () => {
    if (!workspace?.id) return;
    const { data } = await supabase
      .from("activity_log")
      .select("*")
      .eq("workspace_id", workspace.id)
      .order("created_at", { ascending: false })
      .limit(3);
    setActivityLog((data || []) as ActivityLogEntry[]);
  }, [workspace?.id]);

  useRealtimeSync(
    useCallback(() => {
      fetchWorkspace();
      fetchActivity();
    }, [fetchWorkspace, fetchActivity]),
  );

  useEffect(() => {
    fetchWorkspace();
  }, [fetchWorkspace]);
  useEffect(() => {
    if (workspace?.id) fetchActivity();
  }, [workspace?.id, fetchActivity]);

  const copyInviteCode = () => {
    if (!workspace?.invite_code) return;
    navigator.clipboard.writeText(workspace.invite_code);
    setCopied(true);
    toast.success("Invite code copied to clipboard");
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          Settings
        </h1>
        <p className="mt-0.5 text-xs text-muted-foreground">
          Manage your account and workspace
        </p>
      </div>

      <div className="rounded-lg bg-card p-5 shadow-stroke">
        <h3 className="mb-4 text-sm font-medium text-foreground">
          Your Profile
        </h3>
        <div className="flex items-center gap-4">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-primary/10 text-xl font-bold text-primary">
            {fullName?.charAt(0).toUpperCase() || "?"}
          </div>
          <div className="flex-1">
            <p className="text-sm font-semibold text-foreground">{fullName}</p>
            <p className="text-xs text-muted-foreground">{email}</p>
            <div className="mt-1 flex items-center gap-1.5">
              {role === "owner" ? (
                <span className="flex items-center gap-1 rounded-full bg-amber-500/10 px-2 py-0.5 text-[11px] font-medium text-amber-500">
                  <Crown className="h-3 w-3" />
                  <span>Owner</span>
                </span>
              ) : (
                <span className="flex items-center gap-1 rounded-full bg-indigo-500/10 px-2 py-0.5 text-[11px] font-medium text-indigo-400">
                  <User className="h-3 w-3" />
                  <span>Member</span>
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="rounded-lg bg-card p-5 shadow-stroke">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-sm font-medium text-foreground">Workspace</h3>
          <button
            onClick={fetchWorkspace}
            disabled={loading}
            className="flex items-center gap-1.5 rounded-lg bg-muted px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-accent disabled:opacity-50"
          >
            <RefreshCw className={`h-3 w-3 ${loading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>
        </div>
        {loading ? (
          <div className="space-y-3">
            {[1, 2].map((i) => (
              <div key={i} className="h-12 animate-pulse rounded-lg bg-muted" />
            ))}
          </div>
        ) : workspace ? (
          <div className="space-y-4">
            <div className="rounded-lg border border-border bg-muted/40 px-4 py-3">
              <p className="text-[11px] text-muted-foreground">
                Workspace Name
              </p>
              <p className="mt-0.5 text-sm font-semibold text-foreground">
                {workspace.name}
              </p>
            </div>
            <div className="rounded-lg border border-primary/20 bg-primary/5 px-4 py-3">
              <p className="text-[11px] text-muted-foreground">Invite Code</p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Share this code with your partner to join your workspace
              </p>
              <div className="mt-2 flex items-center gap-2">
                <code className="flex-1 rounded-lg border border-border bg-muted px-3 py-2 font-mono text-sm font-bold tracking-widest text-foreground">
                  {workspace.invite_code}
                </code>
                <button
                  onClick={copyInviteCode}
                  className="flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-muted transition-colors hover:bg-accent"
                >
                  {copied ? (
                    <Check className="h-4 w-4 text-primary" />
                  ) : (
                    <Copy className="h-4 w-4 text-muted-foreground" />
                  )}
                </button>
              </div>
            </div>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">No workspace found</p>
        )}
      </div>

      <div className="rounded-lg bg-card p-5 shadow-stroke">
        <div className="mb-4 flex items-center gap-2">
          <Users className="h-4 w-4 text-muted-foreground" />
          <h3 className="text-sm font-medium text-foreground">
            Team Members
            <span className="ml-2 rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
              {members.length}
            </span>
          </h3>
        </div>
        {loading ? (
          <div className="space-y-2">
            {[1, 2].map((i) => (
              <div key={i} className="h-12 animate-pulse rounded-lg bg-muted" />
            ))}
          </div>
        ) : members.length === 0 ? (
          <p className="py-4 text-center text-xs text-muted-foreground">
            No members yet
          </p>
        ) : (
          <div className="space-y-2">
            {members.map((member) => (
              <div
                key={member.id}
                className={`flex items-center gap-3 rounded-lg px-3 py-2.5 ${member.id === userId ? "bg-primary/5 border border-primary/20" : "bg-muted/40"}`}
              >
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-bold text-primary">
                  {member.full_name?.charAt(0).toUpperCase() || "?"}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5">
                    <p className="text-xs font-medium text-foreground truncate">
                      {member.full_name}
                    </p>
                    {member.id === userId && (
                      <span className="rounded-full bg-primary/10 px-1.5 py-0.5 text-[10px] text-primary">
                        You
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1 mt-0.5">
                    <Mail className="h-2.5 w-2.5 text-muted-foreground" />
                    <p className="text-[11px] text-muted-foreground truncate">
                      {member.email}
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  {member.role === "owner" ? (
                    <span className="flex items-center gap-1 rounded-full bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium text-amber-500">
                      <Crown className="h-2.5 w-2.5" />
                      <span>Owner</span>
                    </span>
                  ) : (
                    <span className="flex items-center gap-1 rounded-full bg-indigo-500/10 px-2 py-0.5 text-[10px] font-medium text-indigo-400">
                      <User className="h-2.5 w-2.5" />
                      <span>Member</span>
                    </span>
                  )}
                  <p className="text-[10px] text-muted-foreground">
                    Joined {formatDate(member.created_at)}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="rounded-lg bg-card p-5 shadow-stroke">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Shield className="h-4 w-4 text-muted-foreground" />
            <h3 className="text-sm font-medium text-foreground">
              Recent Activity
            </h3>
          </div>
          <button
            onClick={() => navigate("/notifications")}
            className="text-[11px] text-primary hover:underline"
          >
            View all activity
          </button>
        </div>
        {activityLog.length === 0 ? (
          <p className="py-4 text-center text-xs text-muted-foreground">
            No activity yet
          </p>
        ) : (
          <div className="space-y-1">
            {activityLog.map((log) => (
              <div
                key={log.id}
                className="flex items-start gap-3 rounded-lg px-3 py-2.5 transition-colors hover:bg-accent/30"
              >
                <div className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-muted">
                  <Activity className="h-3 w-3 text-muted-foreground" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <p className="text-xs font-medium text-foreground">
                      {log.user_name}
                    </p>
                    <span className="text-[11px] text-muted-foreground">
                      {log.action}
                    </span>
                    {log.entity_name && (
                      <span className="text-[11px] font-medium text-foreground truncate">
                        {log.entity_name}
                      </span>
                    )}
                  </div>
                  {log.details && (
                    <p className="text-[11px] text-muted-foreground truncate">
                      {log.details}
                    </p>
                  )}
                </div>
                <p className="shrink-0 text-[11px] text-muted-foreground">
                  {formatDate(log.created_at)}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="rounded-lg bg-card p-5 shadow-stroke">
        <h3 className="mb-4 text-sm font-medium text-foreground">Security</h3>
        <div className="space-y-3">
          <div className="flex items-center justify-between rounded-lg bg-muted/40 px-4 py-3">
            <div>
              <p className="text-xs font-medium text-foreground">
                Two-Factor Authentication
              </p>
              <p className="text-[11px] text-muted-foreground">
                Email code sent on every login
              </p>
            </div>
            <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary">
              Enabled
            </span>
          </div>
          <div className="flex items-center justify-between rounded-lg bg-muted/40 px-4 py-3">
            <div>
              <p className="text-xs font-medium text-foreground">Password</p>
              <p className="text-[11px] text-muted-foreground">
                Change via forgot password on login page
              </p>
            </div>
            <a
              href="/forgot-password"
              className="rounded-lg bg-muted px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-accent"
            >
              Reset
            </a>
          </div>
        </div>
      </div>

      <div className="rounded-lg bg-card p-5 shadow-stroke">
        <h3 className="mb-4 text-sm font-medium text-foreground">Session</h3>
        <button
          onClick={logout}
          className="flex items-center gap-2 rounded-lg bg-destructive/10 px-4 py-2.5 text-sm font-medium text-destructive transition-colors hover:bg-destructive/20"
        >
          <LogOut className="h-4 w-4" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );
}
