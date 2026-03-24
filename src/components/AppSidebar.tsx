import { useLocation, Link } from "react-router-dom";
import { useState, useEffect } from "react";
import {
  LayoutDashboard,
  Landmark,
  TrendingUp,
  Bell,
  Settings,
  LogOut,
  BarChart3,
  LineChart,
  CreditCard,
  Bitcoin,
  History,
  Table2,
  ChevronDown,
  ChevronRight,
  CheckSquare,
  Building2,
  Receipt,
} from "lucide-react";
import { supabase, getWorkspaceId } from "@/lib/supabase";
import { logout, getEmail, getFullName } from "@/lib/auth";

const navItems = [
  { title: "Dashboard", url: "/dashboard", icon: LayoutDashboard },
  {
    title: "Accounts",
    url: "/accounts",
    icon: CreditCard,
    children: [
      { title: "Overview", url: "/accounts/overview", icon: Table2 },
      { title: "History", url: "/accounts/history", icon: History },
    ],
  },
  { title: "Savings", url: "/savings", icon: Landmark },
  { title: "Real Estate", url: "/real-estate", icon: Building2 },
  { title: "Expenses", url: "/expenses", icon: Receipt },
  { title: "Stocks", url: "/stocks", icon: TrendingUp },
  { title: "Crypto", url: "/crypto", icon: Bitcoin },
  { title: "Markets", url: "/markets", icon: LineChart },
  { title: "To Do", url: "/todos", icon: CheckSquare },
  { title: "Notifications", url: "/notifications", icon: Bell },
  { title: "Settings", url: "/settings", icon: Settings },
];

export function AppSidebar() {
  const location = useLocation();
  const [unreadCount, setUnreadCount] = useState(0);
  const [activeTodosCount, setActiveTodosCount] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const userEmail = getEmail() || "user@fintrack.com";
  const fullName = getFullName();
  const workspaceId = getWorkspaceId();

  useEffect(() => {
    if (location.pathname.startsWith("/accounts")) {
      setExpanded(true);
    }
  }, [location.pathname]);

  useEffect(() => {
    if (!workspaceId) return;

    async function fetchUnread() {
      const { count } = await supabase
        .from("notifications")
        .select("*", { count: "exact", head: true })
        .eq("workspace_id", workspaceId!)
        .eq("is_read", false);
      setUnreadCount(count || 0);
    }

    async function fetchActiveTodos() {
      const { count } = await supabase
        .from("todos")
        .select("*", { count: "exact", head: true })
        .eq("workspace_id", workspaceId!)
        .eq("is_done", false);
      setActiveTodosCount(count || 0);
    }

    fetchUnread();
    fetchActiveTodos();

    const notifChannel = supabase
      .channel("sidebar-notif-count")
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "notifications",
          filter: `workspace_id=eq.${workspaceId}`,
        },
        () => {
          fetchUnread();
        },
      )
      .subscribe();

    const todosChannel = supabase
      .channel("sidebar-todos-count")
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "todos",
          filter: `workspace_id=eq.${workspaceId}`,
        },
        () => {
          fetchActiveTodos();
        },
      )
      .subscribe();

    const interval = setInterval(() => {
      fetchUnread();
      fetchActiveTodos();
    }, 5000);

    return () => {
      supabase.removeChannel(notifChannel);
      supabase.removeChannel(todosChannel);
      clearInterval(interval);
    };
  }, [workspaceId]);

  return (
    <aside className="fixed left-0 top-0 z-40 flex h-screen w-60 flex-col bg-card shadow-stroke">
      <div className="flex items-center gap-2.5 px-6 py-5">
        <BarChart3 className="h-6 w-6 text-primary" />
        <span className="text-lg font-semibold tracking-tight text-foreground">
          FinTrack
        </span>
      </div>

      <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 pt-2">
        {navItems.map((item) => {
          const active =
            location.pathname === item.url ||
            (item.url === "/real-estate" &&
              location.pathname.startsWith("/real-estate"));
          const hasChildren = item.children && item.children.length > 0;
          const isParentActive =
            hasChildren && location.pathname.startsWith(item.url);

          if (hasChildren) {
            return (
              <div key={item.url}>
                <button
                  onClick={() => setExpanded((prev) => !prev)}
                  className={`group relative flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-sm transition-colors duration-150 ${
                    isParentActive
                      ? "bg-primary/5 text-foreground"
                      : "text-muted-foreground hover:bg-accent hover:text-foreground"
                  }`}
                >
                  {isParentActive && (
                    <span className="absolute left-0 top-1/2 h-5 w-0.5 -translate-y-1/2 rounded-r bg-primary" />
                  )}
                  <item.icon className="h-4 w-4 shrink-0" />
                  <span className="flex-1 text-left">{item.title}</span>
                  {expanded ? (
                    <ChevronDown className="h-3.5 w-3.5 shrink-0 transition-transform" />
                  ) : (
                    <ChevronRight className="h-3.5 w-3.5 shrink-0 transition-transform" />
                  )}
                </button>

                {expanded && (
                  <div className="ml-4 mt-0.5 space-y-0.5 border-l border-border pl-3">
                    <Link
                      to={item.url}
                      className={`flex items-center gap-2 rounded-md px-2 py-2 text-xs transition-colors ${
                        location.pathname === item.url
                          ? "bg-primary/10 font-medium text-primary"
                          : "text-muted-foreground hover:bg-accent hover:text-foreground"
                      }`}
                    >
                      <item.icon className="h-3.5 w-3.5 shrink-0" />
                      Accounts
                    </Link>
                    {item.children!.map((child) => {
                      const childActive = location.pathname === child.url;
                      return (
                        <Link
                          key={child.url}
                          to={child.url}
                          className={`flex items-center gap-2 rounded-md px-2 py-2 text-xs transition-colors ${
                            childActive
                              ? "bg-primary/10 font-medium text-primary"
                              : "text-muted-foreground hover:bg-accent hover:text-foreground"
                          }`}
                        >
                          <child.icon className="h-3.5 w-3.5 shrink-0" />
                          {child.title}
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          }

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
              <span className="flex-1">{item.title}</span>
              {item.title === "Notifications" && unreadCount > 0 && (
                <span className="ml-auto flex h-5 min-w-5 items-center justify-center rounded-full bg-primary/15 px-1.5 text-[11px] font-medium text-primary">
                  {unreadCount}
                </span>
              )}
              {item.title === "To Do" && activeTodosCount > 0 && (
                <span className="ml-auto flex h-5 min-w-5 items-center justify-center rounded-full bg-amber-500/15 px-1.5 text-[11px] font-medium text-amber-500">
                  {activeTodosCount}
                </span>
              )}
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-border px-4 py-4">
        <p className="truncate text-xs font-medium text-foreground">
          {fullName}
        </p>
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
