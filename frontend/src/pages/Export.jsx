import React, { useEffect, useState } from "react";
import api, { API, formatApiError } from "../lib/api";
import { toast } from "sonner";
import { Download, FileSpreadsheet, FileText } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { Label } from "../components/ui/label";
import { Input } from "../components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../components/ui/select";

export default function ExportPage() {
  const [teams, setTeams] = useState([]);
  const [c, setC] = useState({ status: "ALL", team_id: "ALL", start: "", end: "" });
  const [b, setB] = useState({ status: "ALL", team_id: "ALL", start: "", end: "" });

  useEffect(() => { api.get("/teams").then(({ data }) => setTeams(data)).catch(() => {}); }, []);

  const download = async (kind, fmt, params) => {
    const qs = new URLSearchParams({ fmt });
    if (params.status && params.status !== "ALL") qs.set("status", params.status);
    if (params.team_id && params.team_id !== "ALL") qs.set("team_id", params.team_id);
    if (params.start) qs.set("start", new Date(params.start).toISOString());
    if (params.end) qs.set("end", new Date(params.end).toISOString());
    try {
      const token = localStorage.getItem("access_token");
      const resp = await fetch(`${API}/export/${kind}?${qs.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!resp.ok) {
        const err = await resp.json().catch(() => ({}));
        throw new Error(err.detail || "Export failed");
      }
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${kind}_${Date.now()}.${fmt === "xlsx" ? "xlsx" : "csv"}`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success("Export ready");
    } catch (e) {
      toast.error(e.message || formatApiError(e));
    }
  };

  return (
    <div className="space-y-6 fade-up">
      <div>
        <div className="text-xs uppercase tracking-[0.18em] text-muted-foreground">Reports</div>
        <h1 className="font-display text-3xl font-bold tracking-tight mt-1">Export</h1>
        <p className="text-sm text-muted-foreground mt-1">Download concern & bonus data as CSV or Excel.</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Concerns */}
        <Card>
          <CardHeader><CardTitle className="font-display flex items-center gap-2"><Download className="h-5 w-5" /> Concerns</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5"><Label>Status</Label>
                <Select value={c.status} onValueChange={(v) => setC({ ...c, status: v })}>
                  <SelectTrigger data-testid="exp-c-status"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">All</SelectItem>
                    {["CHECKING","PENDING","SUCCESS","REFUNDED","SOLVED","RESOLVED"].map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                  </SelectContent>
                </Select></div>
              <div className="space-y-1.5"><Label>Team</Label>
                <Select value={c.team_id} onValueChange={(v) => setC({ ...c, team_id: v })}>
                  <SelectTrigger data-testid="exp-c-team"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">All teams</SelectItem>
                    {teams.map((t) => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}
                  </SelectContent>
                </Select></div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5"><Label>From</Label><Input type="date" value={c.start} onChange={(e) => setC({ ...c, start: e.target.value })} data-testid="exp-c-start" /></div>
              <div className="space-y-1.5"><Label>To</Label><Input type="date" value={c.end} onChange={(e) => setC({ ...c, end: e.target.value })} data-testid="exp-c-end" /></div>
            </div>
            <div className="flex gap-2 pt-2">
              <Button variant="outline" className="flex-1" onClick={() => download("concerns", "csv", c)} data-testid="exp-c-csv"><FileText className="h-4 w-4 mr-1.5" /> CSV</Button>
              <Button className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white" onClick={() => download("concerns", "xlsx", c)} data-testid="exp-c-xlsx"><FileSpreadsheet className="h-4 w-4 mr-1.5" /> Excel</Button>
            </div>
          </CardContent>
        </Card>

        {/* Bonuses */}
        <Card>
          <CardHeader><CardTitle className="font-display flex items-center gap-2"><Download className="h-5 w-5" /> Bonuses</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5"><Label>Status</Label>
                <Select value={b.status} onValueChange={(v) => setB({ ...b, status: v })}>
                  <SelectTrigger data-testid="exp-b-status"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">All</SelectItem>
                    <SelectItem value="PENDING">PENDING</SelectItem>
                    <SelectItem value="DONE">CLAIMED (DONE)</SelectItem>
                    <SelectItem value="CANCEL">DECLINE (CANCEL)</SelectItem>
                  </SelectContent>
                </Select></div>
              <div className="space-y-1.5"><Label>Team</Label>
                <Select value={b.team_id} onValueChange={(v) => setB({ ...b, team_id: v })}>
                  <SelectTrigger data-testid="exp-b-team"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">All teams</SelectItem>
                    {teams.map((t) => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}
                  </SelectContent>
                </Select></div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5"><Label>From</Label><Input type="date" value={b.start} onChange={(e) => setB({ ...b, start: e.target.value })} data-testid="exp-b-start" /></div>
              <div className="space-y-1.5"><Label>To</Label><Input type="date" value={b.end} onChange={(e) => setB({ ...b, end: e.target.value })} data-testid="exp-b-end" /></div>
            </div>
            <div className="flex gap-2 pt-2">
              <Button variant="outline" className="flex-1" onClick={() => download("bonuses", "csv", b)} data-testid="exp-b-csv"><FileText className="h-4 w-4 mr-1.5" /> CSV</Button>
              <Button className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white" onClick={() => download("bonuses", "xlsx", b)} data-testid="exp-b-xlsx"><FileSpreadsheet className="h-4 w-4 mr-1.5" /> Excel</Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
