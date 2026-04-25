import React, { useEffect, useState } from "react";
import api, { formatApiError } from "../lib/api";
import { useAuth } from "../contexts/AuthContext";
import { toast } from "sonner";
import {
  Gift, Plus, Search, RefreshCcw, CheckCircle2, XCircle, Wallet, Clock,
} from "lucide-react";
import { Card, CardContent } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "../components/ui/select";
import { Badge } from "../components/ui/badge";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from "../components/ui/dialog";

const FILTERS = [
  { key: "ALL", label: "All", icon: Gift, color: "text-slate-700" },
  { key: "PENDING", label: "Pending", icon: Clock, color: "text-amber-600" },
  { key: "DONE", label: "Claimed", icon: CheckCircle2, color: "text-emerald-600" },
  { key: "CANCEL", label: "Decline", icon: XCircle, color: "text-red-600" },
];

const STATUS_CLASS = { PENDING: "status-pending", DONE: "status-done", CANCEL: "status-cancel" };
const STATUS_LABEL = { PENDING: "PENDING", DONE: "CLAIMED", CANCEL: "DECLINE" };

function fmtDt(dt) {
  if (!dt) return "—";
  try { return new Date(dt).toLocaleString(); } catch { return dt; }
}

export default function Bonus() {
  const { hasPerm } = useAuth();
  const [stats, setStats] = useState({ amounts: { PENDING: 0, DONE: 0, CANCEL: 0 } });
  const [items, setItems] = useState([]);
  const [filter, setFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const [teams, setTeams] = useState([]);
  const [teamFilter, setTeamFilter] = useState("ALL");
  const [loading, setLoading] = useState(true);

  const [addOpen, setAddOpen] = useState(false);
  const [form, setForm] = useState({ userId: "", depositAmount: "", bonusType: "WELCOME", team_id: "" });
  const [submitting, setSubmitting] = useState(false);

  const previewAmt = form.depositAmount && !isNaN(form.depositAmount)
    ? (Number(form.depositAmount) * (form.bonusType === "WELCOME" ? 0.1 : 0.05)).toFixed(2)
    : "0.00";

  const load = async () => {
    try {
      const params = new URLSearchParams();
      if (filter !== "ALL") params.set("status", filter);
      if (teamFilter !== "ALL") params.set("team_id", teamFilter);
      if (search) params.set("search", search);
      const [{ data: list }, { data: s }] = await Promise.all([
        api.get(`/bonuses?${params.toString()}`),
        api.get("/bonuses/stats"),
      ]);
      setItems(list);
      setStats(s);
    } catch (e) {
      toast.error(formatApiError(e));
    } finally { setLoading(false); }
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
  useEffect(() => {
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
    // eslint-disable-next-line
  }, [filter, teamFilter, search]);

  const submit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.post("/bonuses", {
        userId: form.userId.trim(),
        depositAmount: Number(form.depositAmount),
        bonusType: form.bonusType,
        team_id: form.team_id,
      });
      toast.success("Bonus added");
      setAddOpen(false);
      setForm({ ...form, userId: "", depositAmount: "" });
      load();
    } catch (e) { toast.error(formatApiError(e)); }
    finally { setSubmitting(false); }
  };

  const updateStatus = async (b, status) => {
    try {
      await api.put(`/bonuses/${b.id}/status`, { status });
      toast.success(`Marked ${STATUS_LABEL[status]}`);
      load();
    } catch (e) { toast.error(formatApiError(e)); }
  };

  const teamName = (id) => teams.find((t) => t.id === id)?.name || id?.slice(0, 6);

  return (
    <div className="space-y-6 fade-up">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-xs uppercase tracking-[0.18em] text-muted-foreground">Rewards</div>
          <h1 className="font-display text-3xl font-bold tracking-tight mt-1">Bonus Dashboard</h1>
          <p className="text-sm text-muted-foreground mt-1">Track and process bonus requests for your teams.</p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={load} data-testid="refresh-bonus"><RefreshCcw className="h-4 w-4 mr-1.5" />Refresh</Button>
          {hasPerm("addBonus") && (
            <Button size="sm" className="bg-slate-900 hover:bg-slate-800" onClick={() => setAddOpen(true)} data-testid="add-bonus-btn">
              <Plus className="h-4 w-4 mr-1.5" /> Add Bonus
            </Button>
          )}
        </div>
      </div>

      {/* Filter cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3" data-testid="bonus-filter-cards">
        {FILTERS.map((f) => {
          const Icon = f.icon;
          const count = f.key === "ALL" ? (stats.TOTAL || 0) : (stats[f.key] || 0);
          const amount = f.key === "ALL"
            ? (Object.values(stats.amounts || {}).reduce((a, b) => a + b, 0))
            : (stats.amounts?.[f.key] || 0);
          const active = filter === f.key;
          return (
            <button
              key={f.key}
              onClick={() => setFilter(f.key)}
              data-testid={`bonus-filter-${f.key.toLowerCase()}`}
              className={`text-left rounded-lg border p-5 card-lift bg-white ${active ? "border-slate-900 ring-2 ring-slate-900/10" : "border-border"}`}
            >
              <div className="flex items-center justify-between">
                <Icon className={`h-4 w-4 ${f.color}`} />
                <span className="text-xs uppercase tracking-wider text-muted-foreground">{f.label}</span>
              </div>
              <div className="font-display text-2xl font-bold mt-2 tabular-nums">{count}</div>
              <div className="text-xs text-muted-foreground mt-1 tabular-nums">₹ {amount.toFixed(2)}</div>
            </button>
          );
        })}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 bg-white rounded-lg border p-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by userId…" className="pl-9" data-testid="bonus-search" />
        </div>
        <Select value={teamFilter} onValueChange={setTeamFilter}>
          <SelectTrigger className="w-48" data-testid="bonus-team-filter"><SelectValue placeholder="Team" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">All teams</SelectItem>
            {teams.map((t) => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      {/* Cards */}
      {loading ? (
        <div className="text-sm text-muted-foreground">Loading…</div>
      ) : items.length === 0 ? (
        <Card><CardContent className="p-12 text-center text-muted-foreground">No bonuses for this filter.</CardContent></Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4" data-testid="bonuses-list">
          {items.map((b) => {
            const tone = b.status === "DONE" ? "border-emerald-200 bg-emerald-50/40" : b.status === "CANCEL" ? "border-red-200 bg-red-50/30" : "border-amber-200 bg-amber-50/30";
            return (
              <Card key={b.id} className={`card-lift ${tone}`} data-testid={`bonus-card-${b.id}`}>
                <CardContent className="p-5 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-xs uppercase tracking-wider text-muted-foreground">User ID</div>
                      <div className="font-display font-bold text-lg">{b.userId}</div>
                    </div>
                    <Badge className={`${STATUS_CLASS[b.status]} border-0`} data-testid={`bonus-status-${b.id}`}>{STATUS_LABEL[b.status]}</Badge>
                  </div>
                  <div className="grid grid-cols-2 gap-3 text-sm">
                    <div>
                      <div className="text-[11px] uppercase tracking-wider text-muted-foreground">Deposit</div>
                      <div className="tabular-nums font-medium">₹ {b.depositAmount?.toFixed(2)}</div>
                    </div>
                    <div>
                      <div className="text-[11px] uppercase tracking-wider text-muted-foreground">Bonus ({b.bonusType === "WELCOME" ? "10%" : "5%"})</div>
                      <div className="tabular-nums font-bold text-emerald-700">₹ {b.bonusAmount?.toFixed(2)}</div>
                    </div>
                  </div>
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>{teamName(b.team_id)}</span>
                    <span>by {b.created_by_name || "—"} • {fmtDt(b.created_at)}</span>
                  </div>
                  {b.status === "PENDING" && (hasPerm("addBonus") || hasPerm("updateStatus")) && (
                    <div className="flex gap-2 pt-1">
                      <Button size="sm" className="bg-emerald-600 hover:bg-emerald-700 text-white" onClick={() => updateStatus(b, "DONE")} data-testid={`bonus-done-${b.id}`}>
                        <CheckCircle2 className="h-4 w-4 mr-1" /> Mark Done
                      </Button>
                      <Button size="sm" variant="outline" className="border-red-300 text-red-700 hover:bg-red-50" onClick={() => updateStatus(b, "CANCEL")} data-testid={`bonus-cancel-${b.id}`}>
                        <XCircle className="h-4 w-4 mr-1" /> Cancel
                      </Button>
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Add Dialog */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add Bonus</DialogTitle>
            <DialogDescription>Daily restriction: one bonus per userId per day.</DialogDescription>
          </DialogHeader>
          <form onSubmit={submit} className="space-y-4" data-testid="add-bonus-form">
            <div className="space-y-2"><Label>User ID *</Label>
              <Input value={form.userId} onChange={(e) => setForm({ ...form, userId: e.target.value })} required data-testid="bform-userid" /></div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2"><Label>Deposit *</Label>
                <Input type="number" step="0.01" min="0" value={form.depositAmount} onChange={(e) => setForm({ ...form, depositAmount: e.target.value })} required data-testid="bform-deposit" /></div>
              <div className="space-y-2"><Label>Type</Label>
                <Select value={form.bonusType} onValueChange={(v) => setForm({ ...form, bonusType: v })}>
                  <SelectTrigger data-testid="bform-type"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="WELCOME">WELCOME (10%)</SelectItem>
                    <SelectItem value="DAY_DEPOSIT">DAY_DEPOSIT (5%)</SelectItem>
                  </SelectContent>
                </Select></div>
            </div>
            <div className="space-y-2"><Label>Team *</Label>
              <Select value={form.team_id} onValueChange={(v) => setForm({ ...form, team_id: v })}>
                <SelectTrigger data-testid="bform-team"><SelectValue placeholder="Select team" /></SelectTrigger>
                <SelectContent>{teams.map((t) => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}</SelectContent>
              </Select></div>
            <div className="bg-slate-50 border rounded-md p-3 text-sm flex items-center justify-between">
              <span className="text-muted-foreground"><Wallet className="h-4 w-4 inline -mt-0.5 mr-1" /> Auto bonus</span>
              <span className="font-bold tabular-nums text-emerald-700">₹ {previewAmt}</span>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setAddOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={submitting} className="bg-slate-900 hover:bg-slate-800" data-testid="bform-submit">{submitting ? "Saving…" : "Add Bonus"}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
