import { useState, useEffect, useCallback } from "react";
import { Bell, CheckCheck } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { getUserId } from "@/lib/auth";
import { formatDate } from "@/lib/format";
import type { Notification } from "@/types/database";
import { toast } from "sonner";

const tabs = ["All", "Unread", "Success", "Alerts"] as const;
type Tab = (typeof tabs)[number];

const dotColor: Record<string, string> = {
  success: "bg-primary",
  alert: "bg-destructive",
  warning: "bg-warning",
  info: "bg-secondary",
};

const badgeBg: Record<string, string> = {
  success: "bg-primary/10 text-primary",
  alert: "bg-destructive/10 text-destructive",
  warning: "bg-warning/10 text-warning",
  info: "bg-secondary/10 text-secondary",
};

export default function Notifications() {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<Tab>("All");

  const userId = getUserId();

  const fetchNotifications = useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    const { data, error } = await supabase
      .from("notifications")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false });
    if (error) {
      toast.error("Failed to load notifications");
    } else {
      setNotifications(
        (data || []).map((n: any) => ({ ...n, read: n.is_read }))
      );
    }
    setLoading(false);
  }, [userId]);

  useEffect(() => {
    fetchNotifications();
  }, [fetchNotifications]);

  // Supabase Realtime for new notifications
  useEffect(() => {
    if (!userId) return;
    const channel = supabase
      .channel("notifications-realtime")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "notifications", filter: `user_id=eq.${userId}` },
        (payload) => {
          const newNotif = { ...payload.new, read: payload.new.is_read } as Notification;
          setNotifications((prev) => [newNotif, ...prev]);
          toast.info(newNotif.title, { description: newNotif.message });
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [userId]);

  const filtered = notifications.filter((n) => {
    if (activeTab === "Unread") return !n.read;
    if (activeTab === "Success") return n.type === "success";
    if (activeTab === "Alerts") return n.type === "alert" || n.type === "warning";
    return true;
  });

  const markAllRead = async () => {
    const { error } = await supabase
      .from("notifications")
      .update({ is_read: true })
      .eq("user_id", userId!)
      .eq("is_read", false);
    if (error) {
      toast.error("Failed to mark all as read");
    } else {
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true, is_read: true })));
    }
  };

  const markRead = async (id: string) => {
    const { error } = await supabase
      .from("notifications")
      .update({ is_read: true })
      .eq("id", id);
    if (!error) {
      setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true, is_read: true } : n)));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">Notifications</h1>
        <button
          onClick={markAllRead}
          className="flex items-center gap-1.5 rounded-lg bg-muted px-3 py-2 text-xs font-medium text-foreground transition-colors hover:bg-accent"
        >
          <CheckCheck className="h-3.5 w-3.5" /> Mark all as read
        </button>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 rounded-lg bg-muted p-1 w-fit">
        {tabs.map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              activeTab === tab ? "bg-card text-foreground shadow-stroke" : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

      {/* List */}
      <div className="rounded-lg bg-card shadow-stroke overflow-hidden">
        {loading ? (
          <div className="space-y-0">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="flex items-center gap-4 px-5 py-3.5 border-b border-border/50">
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
          </div>
        ) : (
          filtered.map((n, i) => (
            <div
              key={n.id}
              className={`flex items-center gap-4 px-5 py-3.5 transition-colors hover:bg-accent/30 ${
                !n.read ? "bg-muted/20" : ""
              } ${i > 0 ? "border-t border-border/50" : ""}`}
            >
              <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${dotColor[n.type]}`} />
              <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider ${badgeBg[n.type]}`}>
                {n.type}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-foreground">{n.title}</p>
                <p className="truncate text-xs text-muted-foreground">{n.message}</p>
              </div>
              <p className="shrink-0 text-[11px] text-muted-foreground">{formatDate(n.created_at)}</p>
              <span className={`shrink-0 text-[10px] font-medium ${n.read ? "text-muted-foreground" : "text-primary"}`}>
                {n.read ? "Read" : "Unread"}
              </span>
              {!n.read && (
                <button
                  onClick={() => markRead(n.id)}
                  className="shrink-0 rounded px-2 py-1 text-[11px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                >
                  Mark read
                </button>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
