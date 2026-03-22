import { useState, useEffect, useCallback } from "react";
import {
  Plus,
  CheckCircle2,
  Circle,
  Trash2,
  X,
  Calendar,
  Flag,
  Clock,
} from "lucide-react";
import { supabase, getWorkspaceId } from "@/lib/supabase";
import { getUserId, getFullName } from "@/lib/auth";
import { formatDate } from "@/lib/format";
import { useRealtimeSync } from "@/hooks/useRealtimeSync";
import { toast } from "sonner";

interface Todo {
  id: string;
  user_id: string;
  workspace_id: string;
  title: string;
  description: string | null;
  priority: string;
  due_date: string | null;
  is_done: boolean;
  done_by_user_id: string | null;
  done_by_name: string | null;
  done_at: string | null;
  created_by_name: string;
  created_at: string;
}

const PRIORITY_STYLES: Record<
  string,
  { label: string; badge: string; dot: string }
> = {
  low: {
    label: "Low",
    badge: "bg-indigo-500/10 text-indigo-400",
    dot: "bg-indigo-400",
  },
  medium: {
    label: "Medium",
    badge: "bg-amber-500/10 text-amber-500",
    dot: "bg-amber-500",
  },
  high: {
    label: "High",
    badge: "bg-destructive/10 text-destructive",
    dot: "bg-destructive",
  },
};

function Modal({
  children,
  onClose,
  title,
}: {
  children: React.ReactNode;
  onClose: () => void;
  title: string;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-xl bg-card p-6 shadow-elevation animate-in fade-in zoom-in-95 max-h-[90vh] overflow-y-auto"
      >
        <div className="mb-5 flex items-center justify-between">
          <h2 className="text-base font-semibold text-foreground">{title}</h2>
          <button
            onClick={onClose}
            className="flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export default function Todos() {
  const [todos, setTodos] = useState<Todo[]>([]);
  const [doneTodos, setDoneTodos] = useState<Todo[]>([]);
  const [loading, setLoading] = useState(true);
  const [addModal, setAddModal] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [activeTab, setActiveTab] = useState<"active" | "history">("active");
  const [filterPriority, setFilterPriority] = useState<string>("all");
  const [form, setForm] = useState({
    title: "",
    description: "",
    priority: "medium",
    due_date: "",
  });

  const userId = getUserId();
  const workspaceId = getWorkspaceId();
  const fullName = getFullName();

  const fetchTodos = useCallback(async () => {
    if (!workspaceId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const { data, error } = await supabase
      .from("todos")
      .select("*")
      .eq("workspace_id", workspaceId)
      .order("created_at", { ascending: false });
    if (error) {
      toast.error("Failed to load todos");
      setLoading(false);
      return;
    }
    const all = (data || []) as Todo[];
    setTodos(all.filter((t) => !t.is_done));
    setDoneTodos(all.filter((t) => t.is_done));
    setLoading(false);
  }, [workspaceId]);

  useRealtimeSync(
    useCallback(() => {
      fetchTodos();
    }, [fetchTodos]),
  );

  useEffect(() => {
    fetchTodos();
  }, [fetchTodos]);

  const handleAdd = async () => {
    if (!userId || !workspaceId || !fullName) return;
    if (!form.title.trim()) {
      toast.error("Please enter a title");
      return;
    }
    setSaving(true);
    const { error } = await supabase.from("todos").insert({
      user_id: userId,
      workspace_id: workspaceId,
      title: form.title.trim(),
      description: form.description.trim() || null,
      priority: form.priority,
      due_date: form.due_date || null,
      is_done: false,
      created_by_name: fullName,
    });
    if (error) {
      toast.error("Failed to add task: " + error.message);
    } else {
      toast.success("Task added");
      setAddModal(false);
      setForm({ title: "", description: "", priority: "medium", due_date: "" });
      fetchTodos();
    }
    setSaving(false);
  };

  const handleMarkDone = async (todo: Todo) => {
    if (!userId || !fullName) return;
    const { error } = await supabase
      .from("todos")
      .update({
        is_done: true,
        done_by_user_id: userId,
        done_by_name: fullName,
        done_at: new Date().toISOString(),
      })
      .eq("id", todo.id);
    if (error) {
      toast.error("Failed to mark as done");
      return;
    }
    toast.success("Task completed");
    fetchTodos();
  };

  const handleMarkUndone = async (id: string) => {
    const { error } = await supabase
      .from("todos")
      .update({
        is_done: false,
        done_by_user_id: null,
        done_by_name: null,
        done_at: null,
      })
      .eq("id", id);
    if (error) {
      toast.error("Failed to reopen task");
      return;
    }
    toast.success("Task reopened");
    fetchTodos();
  };

  const handleDelete = async (id: string) => {
    const { error } = await supabase.from("todos").delete().eq("id", id);
    if (error) {
      toast.error("Failed to delete task");
    } else {
      toast.success("Task deleted");
      fetchTodos();
    }
    setDeleteConfirm(null);
  };

  const filteredTodos = todos.filter(
    (t) => filterPriority === "all" || t.priority === filterPriority,
  );
  const filteredDone = doneTodos.filter(
    (t) => filterPriority === "all" || t.priority === filterPriority,
  );

  const isOverdue = (due: string | null) =>
    due && new Date(due) < new Date() && !false;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">
            To Do
          </h1>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {todos.length} active · {doneTodos.length} completed
          </p>
        </div>
        <button
          onClick={() => setAddModal(true)}
          className="flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-all hover:brightness-110 active:scale-[0.98]"
        >
          <Plus className="h-4 w-4" /> Add Task
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="flex gap-1 rounded-lg bg-muted p-1">
          {(["active", "history"] as const).map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium capitalize transition-colors ${activeTab === tab ? "bg-card text-foreground shadow-stroke" : "text-muted-foreground hover:text-foreground"}`}
            >
              {tab === "active"
                ? `Active (${todos.length})`
                : `History (${doneTodos.length})`}
            </button>
          ))}
        </div>
        <div className="flex gap-1 rounded-lg bg-muted p-1">
          {["all", "high", "medium", "low"].map((p) => (
            <button
              key={p}
              onClick={() => setFilterPriority(p)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium capitalize transition-colors ${filterPriority === p ? "bg-card text-foreground shadow-stroke" : "text-muted-foreground hover:text-foreground"}`}
            >
              {p === "all" ? "All" : p}
            </button>
          ))}
        </div>
      </div>

      {activeTab === "active" && (
        <>
          {loading ? (
            <div className="space-y-3">
              {[1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="h-20 animate-pulse rounded-lg bg-muted"
                />
              ))}
            </div>
          ) : filteredTodos.length === 0 ? (
            <div className="flex flex-col items-center rounded-lg border border-dashed border-border py-16">
              <CheckCircle2 className="h-10 w-10 text-muted-foreground" />
              <p className="mt-3 text-sm text-foreground">No active tasks</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Add a task to get started
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredTodos.map((todo) => {
                const priority =
                  PRIORITY_STYLES[todo.priority] || PRIORITY_STYLES.medium;
                const overdue = isOverdue(todo.due_date);
                return (
                  <div
                    key={todo.id}
                    className="rounded-lg bg-card p-4 shadow-stroke transition-shadow hover:shadow-elevation"
                  >
                    <div className="flex items-start gap-3">
                      <button
                        onClick={() => handleMarkDone(todo)}
                        className="mt-0.5 shrink-0 text-muted-foreground transition-colors hover:text-primary"
                      >
                        <Circle className="h-5 w-5" />
                      </button>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-medium text-foreground">
                            {todo.title}
                          </p>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${priority.badge}`}
                          >
                            {priority.label}
                          </span>
                          {overdue && (
                            <span className="rounded-full bg-destructive/10 px-2 py-0.5 text-[10px] font-medium text-destructive">
                              Overdue
                            </span>
                          )}
                        </div>
                        {todo.description && (
                          <p className="mt-1 text-xs text-muted-foreground">
                            {todo.description}
                          </p>
                        )}
                        <div className="mt-2 flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground">
                          <span className="flex items-center gap-1">
                            <Clock className="h-3 w-3" /> Added by{" "}
                            {todo.created_by_name}
                          </span>
                          {todo.due_date && (
                            <span
                              className={`flex items-center gap-1 ${overdue ? "text-destructive" : ""}`}
                            >
                              <Calendar className="h-3 w-3" /> Due{" "}
                              {formatDate(todo.due_date)}
                            </span>
                          )}
                        </div>
                      </div>
                      <button
                        onClick={() => setDeleteConfirm(todo.id)}
                        className="shrink-0 rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {activeTab === "history" && (
        <>
          {loading ? (
            <div className="space-y-3">
              {[1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="h-20 animate-pulse rounded-lg bg-muted"
                />
              ))}
            </div>
          ) : filteredDone.length === 0 ? (
            <div className="flex flex-col items-center rounded-lg border border-dashed border-border py-16">
              <Flag className="h-10 w-10 text-muted-foreground" />
              <p className="mt-3 text-sm text-foreground">
                No completed tasks yet
              </p>
            </div>
          ) : (
            <div className="rounded-lg bg-card shadow-stroke overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead>
                    <tr className="border-b border-border">
                      {[
                        "Task",
                        "Description",
                        "Priority",
                        "Added By",
                        "Completed By",
                        "Completed At",
                        "Due Date",
                        "Actions",
                      ].map((h) => (
                        <th
                          key={h}
                          className="px-4 pb-3 pt-4 text-[11px] font-medium uppercase tracking-wider text-muted-foreground"
                        >
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {filteredDone.map((todo) => {
                      const priority =
                        PRIORITY_STYLES[todo.priority] ||
                        PRIORITY_STYLES.medium;
                      return (
                        <tr
                          key={todo.id}
                          className="border-b border-border/50 transition-colors hover:bg-accent/30"
                        >
                          <td className="px-4 py-3 text-xs font-medium text-muted-foreground line-through">
                            {todo.title}
                          </td>
                          <td className="px-4 py-3 text-xs text-muted-foreground">
                            {todo.description || "—"}
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${priority.badge}`}
                            >
                              {priority.label}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-xs text-muted-foreground">
                            {todo.created_by_name}
                          </td>
                          <td className="px-4 py-3 text-xs font-medium text-primary">
                            {todo.done_by_name || "—"}
                          </td>
                          <td className="px-4 py-3 text-xs text-muted-foreground">
                            {todo.done_at ? formatDate(todo.done_at) : "—"}
                          </td>
                          <td className="px-4 py-3 text-xs text-muted-foreground">
                            {todo.due_date ? formatDate(todo.due_date) : "—"}
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex gap-1">
                              <button
                                onClick={() => handleMarkUndone(todo.id)}
                                className="rounded px-2 py-1 text-[10px] font-medium text-primary transition-colors hover:bg-primary/10"
                              >
                                Reopen
                              </button>
                              <button
                                onClick={() => setDeleteConfirm(todo.id)}
                                className="rounded p-1 text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}

      {addModal && (
        <Modal onClose={() => setAddModal(false)} title="Add Task">
          <div className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                Title
              </label>
              <input
                type="text"
                value={form.title}
                onChange={(e) =>
                  setForm((p) => ({ ...p, title: e.target.value }))
                }
                placeholder="e.g. Review monthly expenses"
                className="w-full rounded-lg border border-border bg-muted px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/50 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                Description (optional)
              </label>
              <textarea
                value={form.description}
                onChange={(e) =>
                  setForm((p) => ({ ...p, description: e.target.value }))
                }
                placeholder="Add more details..."
                rows={3}
                className="w-full rounded-lg border border-border bg-muted px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/50 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary resize-none"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                Priority
              </label>
              <div className="flex gap-2">
                {["low", "medium", "high"].map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() =>
                      setForm((prev) => ({ ...prev, priority: p }))
                    }
                    className={`flex-1 rounded-lg border py-2 text-xs font-medium capitalize transition-colors ${
                      form.priority === p
                        ? p === "high"
                          ? "border-destructive bg-destructive/10 text-destructive"
                          : p === "medium"
                            ? "border-amber-500 bg-amber-500/10 text-amber-500"
                            : "border-indigo-500 bg-indigo-500/10 text-indigo-400"
                        : "border-border bg-muted text-muted-foreground hover:bg-accent"
                    }`}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                Due Date (optional)
              </label>
              <input
                type="date"
                value={form.due_date}
                onChange={(e) =>
                  setForm((p) => ({ ...p, due_date: e.target.value }))
                }
                className="w-full rounded-lg border border-border bg-muted px-3 py-2.5 text-sm text-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>
            <button
              onClick={handleAdd}
              disabled={saving}
              className="w-full rounded-lg bg-primary py-2.5 text-sm font-medium text-primary-foreground transition-all hover:brightness-110 active:scale-[0.98] disabled:opacity-50"
            >
              {saving ? "Adding…" : "Add Task"}
            </button>
          </div>
        </Modal>
      )}

      {deleteConfirm && (
        <Modal onClose={() => setDeleteConfirm(null)} title="Delete Task">
          <p className="text-sm text-muted-foreground">
            Are you sure you want to delete this task? This cannot be undone.
          </p>
          <div className="mt-4 flex gap-2">
            <button
              onClick={() => setDeleteConfirm(null)}
              className="flex-1 rounded-lg bg-muted py-2.5 text-sm font-medium text-foreground hover:bg-accent"
            >
              Cancel
            </button>
            <button
              onClick={() => handleDelete(deleteConfirm)}
              className="flex-1 rounded-lg bg-destructive py-2.5 text-sm font-medium text-destructive-foreground hover:brightness-110"
            >
              Delete
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
