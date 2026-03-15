import { useLocation, Link } from "react-router-dom";
import { useState, useEffect } from "react";
import { LayoutDashboard, Landmark, TrendingUp, Bell, Settings, LogOut, BarChart3 } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { logout, getEmail, getUserId } from "@/lib/auth";

const navItems = [
  { title: "Dashboard", url: "/dashboard", icon: LayoutDashboard },
  { title: "Savings", url: "/savings", icon: Landmark },
  { title: "Stocks", url: "/stocks", icon: TrendingUp },
  { title: "Notifications", url: "/notifications", icon: Bell },
  { title: "Settings", url: "/settings", icon: Settings },
];

export function AppSidebar() {
  const location = useLocation();
  const [unreadCount, setUnreadCount] = useState(0);
  const userEmail = getEmail() || "user@fintrack.com";
  const userId = getUserId();

  useEffect(() => {
    if (!userId) return;
    async function fetchUnread() {
      const { count } = await supabase
        .from("notifications")
        .select("*", { count: "exact", head: true })
        .eq("user_id", userId!)
        .eq("is_read", false);
      setUnreadCount(count || 0);
    }
    fetchUnread();

    const channel = supabase
      .channel("sidebar-notif-count")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "notifications", filter: `user_id=eq.${userId}` },
        () => { fetchUnread(); }
      )
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [userId]);

  return (
    <aside className="fixed left-0 top-0 z-40 flex h-screen w-60 flex-col bg-card shadow-stroke">
      {/* Logo */}
      <div className="flex items-center gap-2.5 px-6 py-5">
        <BarChart3 className="h-6 w-6 text-primary" />
        <span className="text-lg font-semibold tracking-tight text-foreground">FinTrack</span>
      </div>

      {/* Nav */}
      <nav className="flex-1 space-y-0.5 px-3 pt-2">
        {navItems.map((item) => {
          const active = location.pathname === item.url;
          return (
            <Link
              key={item.url}
              to={item.url}
              className={`group relative flex items-center gap-3 rounded-md px-3 py-2.5 text-sm transition-colors duration-150 ${
                active
                  ? "bg-primary/5 text-foreground"
                  : "text-muted-foreground hover:bg-accent hover:text-foreground"
              }`}
            >
              {active && (
                <span className="absolute left-0 top-1/2 h-5 w-0.5 -translate-y-1/2 rounded-r bg-primary" />
              )}
              <item.icon className="h-4 w-4 shrink-0" />
              <span>{item.title}</span>
              {item.title === "Notifications" && unreadCount > 0 && (
                <span className="ml-auto flex h-5 min-w-5 items-center justify-center rounded-full bg-primary/15 px-1.5 text-[11px] font-medium text-primary">
                  {unreadCount}
                </span>
              )}
            </Link>
          );
        })}
      </nav>

      {/* User */}
      <div className="border-t border-border px-4 py-4">
        <p className="truncate text-xs text-muted-foreground">{userEmail}</p>
        <button
          onClick={logout}
          className="mt-2 flex items-center gap-2 text-xs text-muted-foreground transition-colors hover:text-foreground"
        >
          <LogOut className="h-3.5 w-3.5" />
          Logout
        </button>
      </div>
    </aside>
  );
}
