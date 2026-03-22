import { useState, useEffect, useCallback } from "react";
import { Bell, CheckCheck, Trash2 } from "lucide-react";
import { supabase, getWorkspaceId } from "@/lib/supabase";
import { getUserId } from "@/lib/auth";
import { formatDate } from "@/lib/format";
import { useRealtimeSync } from "@/hooks/useRealtimeSync";
import type { Notification } from "@/types/database";
import { toast } from "sonner";

const tabs = [
  "All",
  "Unread",
  "Success",
  "Alerts",
  "Info",
  "Warnings",
] as const;
type Tab = (typeof tabs)[number];

const dotColor: Record<string, string> = {
  success: "bg-primary",
  alert: "bg-destructive",
  warning: "bg-amber-500",
  info: "bg-indigo-500",
};

const badgeBg: Record<string, string> = {
  success: "bg-primary/10 text-primary",
  alert: "bg-destructive/10 text-destructive",
  warning: "bg-amber-500/10 text-amber-500",
  info: "bg-indigo-500/10 text-indigo-400",
};

export default function Notifications() {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<Tab>("All");
  const workspaceId = getWorkspaceId();
  const userId = getUserId();

  const fetchNotifications = useCallback(async () => {
    if (!workspaceId) return;
    setLoading(true);
    const { data, error } = await supabase
      .from("notifications")
      .select("*")
      .eq("workspace_id", workspaceId)
      .order("created_at", { ascending: false });
    if (error) {
      toast.error("Failed to load notifications");
    } else {
      setNotifications((data || []) as Notification[]);
    }
    setLoading(false);
  }, [workspaceId]);

  useRealtimeSync(
    useCallback(() => {
      fetchNotifications();
    }, [fetchNotifications]),
  );

  useEffect(() => {
    fetchNotifications();
  }, [fetchNotifications]);

  useEffect(() => {
    if (!workspaceId) return;
    const channel = supabase
      .channel("notifications-realtime")
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "notifications",
          filter: `workspace_id=eq.${workspaceId}`,
        },
        (payload) => {
          const newNotif = payload.new as Notification;
          const currentUserId = getUserId();
          if (newNotif.user_id === currentUserId) return;
          setNotifications((prev) => [newNotif, ...prev]);
          if (newNotif.type === "success") {
            toast.success(newNotif.title, { description: newNotif.message });
          } else if (newNotif.type === "alert") {
            toast.error(newNotif.title, { description: newNotif.message });
          } else if (newNotif.type === "warning") {
            toast.warning(newNotif.title, { description: newNotif.message });
          } else {
            toast.info(newNotif.title, { description: newNotif.message });
          }
        },
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [workspaceId]);

  const filtered = notifications.filter((n) => {
    if (activeTab === "Unread") return !n.is_read;
    if (activeTab === "Success") return n.type === "success";
    if (activeTab === "Alerts") return n.type === "alert";
    if (activeTab === "Warnings") return n.type === "warning";
    if (activeTab === "Info") return n.type === "info";
    return true;
  });

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  const markAllRead = async () => {
    const { error } = await supabase
      .from("notifications")
      .update({ is_read: true })
      .eq("workspace_id", workspaceId!)
      .eq("is_read", false);
    if (error) {
      toast.error("Failed to mark all as read");
    } else {
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
      toast.success("All notifications marked as read");
    }
  };

  const markRead = async (id: string) => {
    const { error } = await supabase
      .from("notifications")
      .update({ is_read: true })
      .eq("id", id);
    if (!error) {
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, is_read: true } : n)),
      );
    }
  };

  const deleteNotification = async (id: string) => {
    const { error } = await supabase
      .from("notifications")
      .delete()
      .eq("id", id);
    if (!error) {
      setNotifications((prev) => prev.filter((n) => n.id !== id));
    }
  };

  const deleteAll = async () => {
    const { error } = await supabase
      .from("notifications")
      .delete()
      .eq("workspace_id", workspaceId!);
    if (!error) {
      setNotifications([]);
      toast.success("All notifications cleared");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">
            Notifications
          </h1>
          {unreadCount > 0 && (
            <p className="mt-0.5 text-xs text-muted-foreground">
              <span className="font-medium text-primary">{unreadCount}</span>{" "}
              unread
            </p>
          )}
        </div>
        <div className="flex gap-2">
          <button
            onClick={markAllRead}
            className="flex items-center gap-1.5 rounded-lg bg-muted px-3 py-2 text-xs font-medium text-foreground transition-colors hover:bg-accent"
          >
            <CheckCheck className="h-3.5 w-3.5" /> Mark all read
          </button>
          <button
            onClick={deleteAll}
            className="flex items-center gap-1.5 rounded-lg bg-muted px-3 py-2 text-xs font-medium text-destructive transition-colors hover:bg-destructive/10"
          >
            <Trash2 className="h-3.5 w-3.5" /> Clear all
          </button>
        </div>
      </div>

      <div className="flex flex-wrap gap-1 rounded-lg bg-muted p-1 w-fit">
        {tabs.map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              activeTab === tab
                ? "bg-card text-foreground shadow-stroke"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {tab}
            {tab === "Unread" && unreadCount > 0 && (
              <span className="ml-1.5 rounded-full bg-primary px-1.5 py-0.5 text-[10px] text-primary-foreground">
                {unreadCount}
              </span>
            )}
          </button>
        ))}
      </div>

      <div className="rounded-lg bg-card shadow-stroke overflow-hidden">
        {loading ? (
          <div className="space-y-0">
            {[1, 2, 3, 4, 5].map((i) => (
              <div
                key={i}
                className="flex items-center gap-4 px-5 py-3.5 border-b border-border/50"
              >
                <div className="h-2.5 w-2.5 animate-pulse rounded-full bg-muted" />
                <div className="h-4 w-16 animate-pulse rounded bg-muted" />
                <div className="flex-1 space-y-1">
                  <div className="h-4 w-40 animate-pulse rounded bg-muted" />
                  <div className="h-3 w-64 animate-pulse rounded bg-muted" />
                </div>
              </div>
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center py-16">
            <Bell className="h-10 w-10 text-muted-foreground" />
            <p className="mt-3 text-sm text-foreground">No notifications</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Actions like adding accounts or stocks will appear here
            </p>
          </div>
        ) : (
          filtered.map((n, i) => (
            <div
              key={n.id}
              className={`flex items-center gap-4 px-5 py-3.5 transition-colors hover:bg-accent/30 ${!n.is_read ? "bg-muted/30" : ""} ${i > 0 ? "border-t border-border/50" : ""}`}
            >
              <span
                className={`h-2.5 w-2.5 shrink-0 rounded-full ${dotColor[n.type] || "bg-muted"}`}
              />
              <span
                className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider ${badgeBg[n.type] || "bg-muted text-muted-foreground"}`}
              >
                {n.type}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-foreground">{n.title}</p>
                <p className="text-xs text-muted-foreground">{n.message}</p>
              </div>
              <p className="shrink-0 text-[11px] text-muted-foreground">
                {formatDate(n.created_at)}
              </p>
              <span
                className={`shrink-0 text-[10px] font-medium ${n.is_read ? "text-muted-foreground" : "text-primary"}`}
              >
                {n.is_read ? "Read" : "Unread"}
              </span>
              <div className="flex shrink-0 gap-1">
                {!n.is_read && (
                  <button
                    onClick={() => markRead(n.id)}
                    className="rounded px-2 py-1 text-[11px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                  >
                    Mark read
                  </button>
                )}
                <button
                  onClick={() => deleteNotification(n.id)}
                  className="rounded p-1 text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
