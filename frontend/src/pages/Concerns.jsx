import React, { useEffect, useMemo, useState } from "react";
import api, { formatApiError } from "../lib/api";
import { useAuth } from "../contexts/AuthContext";
import { toast } from "sonner";
import {
  Plus, Search, RefreshCcw, Filter, ClipboardList, Clock, CheckCircle2,
  Undo2, AlertCircle, ShieldCheck,
} from "lucide-react";
import { Card, CardContent } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { Textarea } from "../components/ui/textarea";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "../components/ui/select";
import { Badge } from "../components/ui/badge";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from "../components/ui/dialog";

const STATUS_FILTERS = [
  { key: "ALL", label: "All", icon: ClipboardList, color: "text-slate-700" },
  { key: "CHECKING", label: "Checking", icon: Clock, color: "text-blue-600" },
  { key: "PENDING", label: "Pending", icon: AlertCircle, color: "text-amber-600" },
  { key: "SUCCESS", label: "Success", icon: CheckCircle2, color: "text-emerald-600" },
  { key: "REFUNDED", label: "Refunded", icon: Undo2, color: "text-slate-600" },
  { key: "SOLVED", label: "Solved", icon: CheckCircle2, color: "text-teal-600" },
  { key: "RESOLVED", label: "Resolved", icon: ShieldCheck, color: "text-emerald-700" },
];

const STATUS_CLASS = {
  CHECKING: "status-checking",
  PENDING: "status-pending",
  SUCCESS: "status-success",
  REFUNDED: "status-refunded",
  SOLVED: "status-solved",
  RESOLVED: "status-resolved",
};

function fmtDt(dt) {
  if (!dt) return "—";
  try { return new Date(dt).toLocaleString(); } catch { return dt; }
}

function delayString(start, end) {
  if (!start) return "—";
  const s = new Date(start);
  const e = end ? new Date(end) : new Date();
  let secs = Math.max(0, Math.floor((e - s) / 1000));
  const d = Math.floor(secs / 86400); secs -= d * 86400;
  const h = Math.floor(secs / 3600); secs -= h * 3600;
  const m = Math.floor(secs / 60);
  if (d > 0) return `${d}d ${h}h ${m}m`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}

export default function Concerns() {
  const { user, hasPerm } = useAuth();
  const [stats, setStats] = useState({});
  const [items, setItems] = useState([]);
  const [filter, setFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const [teams, setTeams] = useState([]);
  const [teamFilter, setTeamFilter] = useState("ALL");
  const [loading, setLoading] = useState(true);
  const [tick, setTick] = useState(0);

  // Add dialog
  const [addOpen, setAddOpen] = useState(false);
  const [form, setForm] = useState({ userId: "", withdrawTime: "", remark: "", team_id: "" });
  const [submitting, setSubmitting] = useState(false);

  // Parse "2026-04-25 17:07:21" or "2026-04-25T17:07:21" or any ISO format.
  // Returns ISO string or null.
  const parseWithdrawTime = (raw) => {
    if (!raw) return null;
    const s = raw.trim().replace(" ", "T");
    const d = new Date(s);
    if (isNaN(d.getTime())) return null;
    return d.toISOString();
  };
  const wtPreview = parseWithdrawTime(form.withdrawTime);

  // Status update dialog
  const [statusOpen, setStatusOpen] = useState(false);
  const [target, setTarget] = useState(null);
  const [statusForm, setStatusForm] = useState({ status: "PENDING", remark: "" });

  const load = async () => {
    try {
      const params = new URLSearchParams();
      if (filter !== "ALL") params.set("status", filter);
      if (teamFilter !== "ALL") params.set("team_id", teamFilter);
      if (search) params.set("search", search);
      const [{ data: list }, { data: s }] = await Promise.all([
        api.get(`/concerns?${params.toString()}`),
        api.get("/concerns/stats"),
      ]);
      setItems(list);
      setStats(s);
    } catch (e) {
      toast.error(formatApiError(e));
    } finally {
      setLoading(false);
    }
  };

  const loadTeams = async () => {
    try {
      const { data } = await api.get("/teams");
      setTeams(data);
      if (data.length && !form.team_id) setForm((f) => ({ ...f, team_id: data[0].id }));
    } catch (_) {}
  };

  useEffect(() => { loadTeams(); }, []);
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [filter, teamFilter, search]);

  // Real-time polling + live tick for delay
  useEffect(() => {
    const poll = setInterval(load, 5000);
    const ticker = setInterval(() => setTick((x) => x + 1), 30000);
    return () => { clearInterval(poll); clearInterval(ticker); };
    // eslint-disable-next-line
  }, [filter, teamFilter, search]);

  const submitConcern = async (e) => {
    e.preventDefault();
    if (!form.userId || !form.withdrawTime || !form.team_id) {
      toast.error("Please fill all required fields");
      return;
    }
    const iso = parseWithdrawTime(form.withdrawTime);
    if (!iso) {
      toast.error("Invalid withdraw time. Use format: 2026-04-25 17:07:21");
      return;
    }
    setSubmitting(true);
    try {
      await api.post("/concerns", {
        userId: form.userId.trim(),
        withdrawTime: iso,
        remark: form.remark,
        team_id: form.team_id,
      });
      toast.success("Concern added");
      setAddOpen(false);
      setForm({ userId: "", withdrawTime: "", remark: "", team_id: form.team_id });
      load();
    } catch (e) { toast.error(formatApiError(e)); }
    finally { setSubmitting(false); }
  };

  const submitStatus = async (e) => {
    e.preventDefault();
    if (!statusForm.remark.trim()) { toast.error("Remark is required"); return; }
    try {
      await api.put(`/concerns/${target.id}/status`, statusForm);
      toast.success(`Marked as ${statusForm.status}`);
      setStatusOpen(false);
      load();
    } catch (e) { toast.error(formatApiError(e)); }
  };

  const teamName = (id) => teams.find((t) => t.id === id)?.name || id?.slice(0, 6);

  const visibleTeams = teams; // already filtered server-side for staff

  return (
    <div className="space-y-6 fade-up">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-xs uppercase tracking-[0.18em] text-muted-foreground">Operations</div>
          <h1 className="font-display text-3xl font-bold tracking-tight mt-1">Concern Dashboard</h1>
          <p className="text-sm text-muted-foreground mt-1">Live feed of customer concerns across your assigned teams.</p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={load} data-testid="refresh-concerns"><RefreshCcw className="h-4 w-4 mr-1.5" />Refresh</Button>
          {hasPerm("addConcern") && (
            <Button size="sm" className="bg-slate-900 hover:bg-slate-800" onClick={() => setAddOpen(true)} data-testid="add-concern-btn">
              <Plus className="h-4 w-4 mr-1.5" /> Add Concern
            </Button>
          )}
        </div>
      </div>

      {/* Filter cards with counts */}
      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-3" data-testid="status-filter-cards">
        {STATUS_FILTERS.map((s) => {
          const count = s.key === "ALL" ? (stats.TOTAL || 0) : (stats[s.key] || 0);
          const active = filter === s.key;
          const Icon = s.icon;
          return (
            <button
              key={s.key}
              onClick={() => setFilter(s.key)}
              data-testid={`filter-${s.key.toLowerCase()}`}
              className={`text-left rounded-lg border p-4 card-lift bg-white ${active ? "border-slate-900 ring-2 ring-slate-900/10" : "border-border"}`}
            >
              <div className="flex items-center justify-between">
                <Icon className={`h-4 w-4 ${s.color}`} />
                <span className="text-xs uppercase tracking-wider text-muted-foreground">{s.label}</span>
              </div>
              <div className="font-display text-2xl font-bold mt-2 tabular-nums">{count}</div>
            </button>
          );
        })}
      </div>

      {/* Filters bar */}
      <div className="flex flex-wrap items-center gap-3 bg-white rounded-lg border p-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by userId or remark…" className="pl-9" data-testid="concerns-search" />
        </div>
        <Select value={teamFilter} onValueChange={setTeamFilter}>
          <SelectTrigger className="w-48" data-testid="concerns-team-filter"><Filter className="h-4 w-4 mr-1.5" /><SelectValue placeholder="Team" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">All teams</SelectItem>
            {visibleTeams.map((t) => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      {/* Cards */}
      {loading ? (
        <div className="text-muted-foreground text-sm">Loading…</div>
      ) : items.length === 0 ? (
        <Card><CardContent className="p-12 text-center text-muted-foreground">No concerns yet for this filter.</CardContent></Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4" data-testid="concerns-list" key={tick}>
          {items.map((c) => (
            <Card key={c.id} className={`card-lift ${c.status === "SUCCESS" ? "border-emerald-200 bg-emerald-50/40" : ""}`} data-testid={`concern-card-${c.id}`}>
              <CardContent className="p-5 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs uppercase tracking-wider text-muted-foreground">User ID</div>
                    <div className="font-display font-bold text-lg">{c.userId}</div>
                  </div>
                  <Badge className={`${STATUS_CLASS[c.status] || ""} border-0 font-medium`} data-testid={`concern-status-${c.id}`}>{c.status}</Badge>
                </div>
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <div>
                    <div className="text-[11px] uppercase tracking-wider text-muted-foreground">Withdraw</div>
                    <div className="tabular-nums">{fmtDt(c.withdrawTime)}</div>
                  </div>
                  <div>
                    <div className="text-[11px] uppercase tracking-wider text-muted-foreground">{c.status === "RESOLVED" ? "Final delay" : "Live delay"}</div>
                    <div className="tabular-nums font-medium">{delayString(c.withdrawTime, c.resolved_at)}</div>
                  </div>
                </div>
                {c.remark && <div className="text-sm bg-slate-50 border rounded-md p-2 text-slate-700">{c.remark}</div>}
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>{teamName(c.team_id)}</span>
                  <span>by {c.created_by_name || "—"}</span>
                </div>
                <div className="flex flex-wrap gap-2 pt-1">
                  {c.status !== "RESOLVED" && hasPerm("updateStatus") && (
                    <Button size="sm" variant="outline" onClick={() => { setTarget(c); setStatusForm({ status: "PENDING", remark: "" }); setStatusOpen(true); }} data-testid={`update-status-${c.id}`}>
                      Update Status
                    </Button>
                  )}
                  {c.status !== "RESOLVED" && hasPerm("resolve") && (
                    <Button size="sm" className="bg-emerald-600 hover:bg-emerald-700 text-white" onClick={() => { setTarget(c); setStatusForm({ status: "RESOLVED", remark: "" }); setStatusOpen(true); }} data-testid={`resolve-${c.id}`}>
                      Resolve
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Add Dialog */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add Concern</DialogTitle>
            <DialogDescription>Submit a new concern. Status starts at CHECKING.</DialogDescription>
          </DialogHeader>
          <form onSubmit={submitConcern} className="space-y-4" data-testid="add-concern-form">
            <div className="space-y-2"><Label>User ID *</Label>
              <Input value={form.userId} onChange={(e) => setForm({ ...form, userId: e.target.value })} required data-testid="form-userid" /></div>
            <div className="space-y-2"><Label>Withdraw Time *</Label>
              <Input
                type="text"
                placeholder="2026-04-25 17:07:21"
                value={form.withdrawTime}
                onChange={(e) => setForm({ ...form, withdrawTime: e.target.value })}
                required
                data-testid="form-withdrawtime"
              />
              <div className="text-[11px] text-muted-foreground">
                Paste format: <span className="font-mono">YYYY-MM-DD HH:MM:SS</span>
                {form.withdrawTime && (
                  <span className={`ml-2 ${wtPreview ? "text-emerald-600" : "text-red-600"}`}>
                    {wtPreview ? `→ ${new Date(wtPreview).toLocaleString()}` : "Invalid format"}
                  </span>
                )}
              </div>
            </div>
            <div className="space-y-2"><Label>Team *</Label>
              <Select value={form.team_id} onValueChange={(v) => setForm({ ...form, team_id: v })}>
                <SelectTrigger data-testid="form-team"><SelectValue placeholder="Select team" /></SelectTrigger>
                <SelectContent>{visibleTeams.map((t) => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}</SelectContent>
              </Select></div>
            <div className="space-y-2"><Label>Remark</Label>
              <Textarea value={form.remark} onChange={(e) => setForm({ ...form, remark: e.target.value })} data-testid="form-remark" /></div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setAddOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={submitting} className="bg-slate-900 hover:bg-slate-800" data-testid="form-submit">{submitting ? "Saving…" : "Add"}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Status Update Dialog */}
      <Dialog open={statusOpen} onOpenChange={setStatusOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Update Status</DialogTitle>
            <DialogDescription>{target?.userId} • {target?.status}</DialogDescription>
          </DialogHeader>
          <form onSubmit={submitStatus} className="space-y-4">
            <div className="space-y-2"><Label>New Status</Label>
              <Select value={statusForm.status} onValueChange={(v) => setStatusForm({ ...statusForm, status: v })}>
                <SelectTrigger data-testid="status-select"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {["CHECKING","PENDING","SUCCESS","REFUNDED","SOLVED","RESOLVED"].map((s) => {
                    if (s === "RESOLVED" && !hasPerm("resolve")) return null;
                    return <SelectItem key={s} value={s}>{s}</SelectItem>;
                  })}
                </SelectContent>
              </Select></div>
            <div className="space-y-2"><Label>Remark *</Label>
              <Textarea value={statusForm.remark} onChange={(e) => setStatusForm({ ...statusForm, remark: e.target.value })} required data-testid="status-remark" /></div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setStatusOpen(false)}>Cancel</Button>
              <Button type="submit" className="bg-slate-900 hover:bg-slate-800" data-testid="status-submit">Apply</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
