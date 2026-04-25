import React, { useEffect, useState } from "react";
import api, { formatApiError } from "../lib/api";
import { toast } from "sonner";
import {
  ResponsiveContainer, AreaChart, Area, BarChart, Bar, XAxis, YAxis,
  CartesianGrid, Tooltip, PieChart, Pie, Cell, Legend,
} from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../components/ui/select";
import { Activity, Clock, TrendingUp, Wallet, Users, ListChecks } from "lucide-react";

const STATUS_COLORS = {
  CHECKING: "#3b82f6",
  PENDING: "#f59e0b",
  SUCCESS: "#10b981",
  REFUNDED: "#64748b",
  SOLVED: "#0ea5e9",
  RESOLVED: "#059669",
};

function StatCard({ icon: Icon, label, value, sub, color = "text-slate-700" }) {
  return (
    <Card className="card-lift">
      <CardContent className="p-5">
        <div className="flex items-center justify-between">
          <Icon className={`h-4 w-4 ${color}`} />
          <span className="text-xs uppercase tracking-wider text-muted-foreground">{label}</span>
        </div>
        <div className="font-display text-3xl font-bold mt-3 tabular-nums">{value}</div>
        {sub && <div className="text-xs text-muted-foreground mt-1">{sub}</div>}
      </CardContent>
    </Card>
  );
}

export default function Analytics() {
  const [overview, setOverview] = useState(null);
  const [today, setToday] = useState(null);
  const [days, setDays] = useState("7");

  const load = async () => {
    try {
      const [{ data: ov }, { data: td }] = await Promise.all([
        api.get(`/analytics/overview?days=${days}`),
        api.get("/analytics/today"),
      ]);
      setOverview(ov);
      setToday(td);
    } catch (e) { toast.error(formatApiError(e)); }
  };

  useEffect(() => { load(); /* eslint-disable-next-line */ }, [days]);
  useEffect(() => { const t = setInterval(load, 10000); return () => clearInterval(t); /* eslint-disable-next-line */ }, [days]);

  if (!overview || !today) return <div className="text-sm text-muted-foreground">Loading analytics…</div>;

  const concernPie = Object.entries(overview.concerns)
    .filter(([k]) => k !== "TOTAL")
    .map(([k, v]) => ({ name: k, value: v, color: STATUS_COLORS[k] }));

  const bonusBars = [
    { name: "Pending", value: overview.bonus.pending, color: "#f59e0b" },
    { name: "Done", value: overview.bonus.done, color: "#10b981" },
    { name: "Cancel", value: overview.bonus.cancel, color: "#ef4444" },
  ];

  return (
    <div className="space-y-6 fade-up">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-xs uppercase tracking-[0.18em] text-muted-foreground">Insights</div>
          <h1 className="font-display text-3xl font-bold tracking-tight mt-1">Analytics</h1>
          <p className="text-sm text-muted-foreground mt-1">Operational performance across concerns & bonuses.</p>
        </div>
        <Select value={days} onValueChange={setDays}>
          <SelectTrigger className="w-44" data-testid="analytics-range"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="7">Last 7 days</SelectItem>
            <SelectItem value="14">Last 14 days</SelectItem>
            <SelectItem value="30">Last 30 days</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Today summary */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        <StatCard icon={ListChecks} label="Concerns Today" value={today.concerns_today} color="text-blue-600" />
        <StatCard icon={Activity} label="Resolved Today" value={today.resolved_today} color="text-emerald-600" />
        <StatCard icon={Wallet} label="Bonuses Today" value={today.bonuses_today} color="text-amber-600" />
        <StatCard icon={Users} label="Bonus Users" value={today.bonus_users_today} color="text-indigo-600" />
        <StatCard icon={TrendingUp} label="Bonus Amount" value={`₹ ${today.bonus_amount_today.toFixed(2)}`} color="text-emerald-700" />
        <StatCard icon={Clock} label="Avg Resolve" value={`${overview.avg_delay_min}m`} sub={`Last ${days} days`} color="text-slate-700" />
      </div>

      {/* Trend chart */}
      <Card>
        <CardHeader><CardTitle className="font-display">Trend ({days} days)</CardTitle></CardHeader>
        <CardContent className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={overview.trend}>
              <defs>
                <linearGradient id="cGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.5} />
                  <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="bGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.5} />
                  <stop offset="95%" stopColor="#f59e0b" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="date" tick={{ fontSize: 11, fill: "#64748b" }} />
              <YAxis tick={{ fontSize: 11, fill: "#64748b" }} allowDecimals={false} />
              <Tooltip />
              <Legend />
              <Area type="monotone" dataKey="concerns" stroke="#3b82f6" fill="url(#cGrad)" name="Concerns" />
              <Area type="monotone" dataKey="bonuses" stroke="#f59e0b" fill="url(#bGrad)" name="Bonuses" />
            </AreaChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader><CardTitle className="font-display">Concern Status Distribution</CardTitle></CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={concernPie} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={90} label>
                  {concernPie.map((entry, i) => (<Cell key={i} fill={entry.color} />))}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="font-display">Bonus Outcomes</CardTitle></CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={bonusBars}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" tick={{ fontSize: 12, fill: "#64748b" }} />
                <YAxis tick={{ fontSize: 11, fill: "#64748b" }} allowDecimals={false} />
                <Tooltip />
                <Bar dataKey="value" radius={[6, 6, 0, 0]}>
                  {bonusBars.map((e, i) => (<Cell key={i} fill={e.color} />))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* Today's bonus list */}
      <Card>
        <CardHeader><CardTitle className="font-display">Today's Bonuses</CardTitle></CardHeader>
        <CardContent>
          {today.bonus_list.length === 0 ? (
            <div className="text-sm text-muted-foreground py-8 text-center">No bonuses today.</div>
          ) : (
            <div className="overflow-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs uppercase tracking-wider text-muted-foreground border-b">
                    <th className="py-2 px-2">User</th>
                    <th className="py-2 px-2">Type</th>
                    <th className="py-2 px-2 text-right">Deposit</th>
                    <th className="py-2 px-2 text-right">Bonus</th>
                    <th className="py-2 px-2">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {today.bonus_list.map((b) => (
                    <tr key={b.id} className="border-b hover:bg-slate-50">
                      <td className="py-2 px-2 font-medium">{b.userId}</td>
                      <td className="py-2 px-2">{b.bonusType}</td>
                      <td className="py-2 px-2 text-right tabular-nums">₹ {b.depositAmount.toFixed(2)}</td>
                      <td className="py-2 px-2 text-right tabular-nums font-medium text-emerald-700">₹ {b.bonusAmount.toFixed(2)}</td>
                      <td className="py-2 px-2">{b.status === "DONE" ? "CLAIMED" : b.status === "CANCEL" ? "DECLINE" : b.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
