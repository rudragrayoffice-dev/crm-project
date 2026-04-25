import React, { useEffect, useState } from "react";
import api, { formatApiError } from "../lib/api";
import { toast } from "sonner";
import { Plus, Trash2, Pencil, Users as UsersIcon, ShieldCheck } from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { Textarea } from "../components/ui/textarea";
import { Checkbox } from "../components/ui/checkbox";
import { Badge } from "../components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../components/ui/tabs";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription,
} from "../components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "../components/ui/alert-dialog";

const PERMS = [
  { key: "addConcern", label: "Add Concern" },
  { key: "updateStatus", label: "Update Status" },
  { key: "resolve", label: "Resolve" },
  { key: "addBonus", label: "Add Bonus" },
  { key: "viewReports", label: "View Reports" },
  { key: "export", label: "Export" },
];

function fmt(d) { try { return new Date(d).toLocaleString(); } catch { return d; } }

export default function Settings() {
  const { user } = useAuth();
  const [tab, setTab] = useState("teams");
  const [teams, setTeams] = useState([]);
  const [staff, setStaff] = useState([]);
  const [audit, setAudit] = useState([]);

  // Team form
  const [teamOpen, setTeamOpen] = useState(false);
  const [teamForm, setTeamForm] = useState({ id: null, name: "", description: "" });
  const [teamDel, setTeamDel] = useState(null);

  // Staff form
  const [staffOpen, setStaffOpen] = useState(false);
  const [staffForm, setStaffForm] = useState(initStaff());
  const [staffDel, setStaffDel] = useState(null);

  function initStaff() {
    return {
      id: null, userId: "", password: "", name: "",
      team_ids: [],
      permissions: { addConcern: true, updateStatus: true, resolve: false, addBonus: true, viewReports: true, export: false },
    };
  }

  const loadAll = async () => {
    try {
      const [t, s, a] = await Promise.all([
        api.get("/teams"),
        api.get("/staff"),
        api.get("/audit"),
      ]);
      setTeams(t.data); setStaff(s.data); setAudit(a.data);
    } catch (e) { toast.error(formatApiError(e)); }
  };
  useEffect(() => { loadAll(); }, []);

  // Teams
  const saveTeam = async (e) => {
    e.preventDefault();
    try {
      if (teamForm.id) {
        await api.put(`/teams/${teamForm.id}`, { name: teamForm.name, description: teamForm.description });
        toast.success("Team updated");
      } else {
        await api.post("/teams", { name: teamForm.name, description: teamForm.description });
        toast.success("Team created");
      }
      setTeamOpen(false); setTeamForm({ id: null, name: "", description: "" });
      loadAll();
    } catch (e) { toast.error(formatApiError(e)); }
  };
  const deleteTeam = async () => {
    try {
      await api.delete(`/teams/${teamDel.id}`);
      toast.success("Team deleted"); setTeamDel(null); loadAll();
    } catch (e) { toast.error(formatApiError(e)); }
  };

  // Staff
  const saveStaff = async (e) => {
    e.preventDefault();
    try {
      if (staffForm.id) {
        const body = { name: staffForm.name, team_ids: staffForm.team_ids, permissions: staffForm.permissions };
        if (staffForm.password) body.password = staffForm.password;
        await api.put(`/staff/${staffForm.id}`, body);
        toast.success("Staff updated");
      } else {
        await api.post("/staff", staffForm);
        toast.success("Staff created");
      }
      setStaffOpen(false); setStaffForm(initStaff());
      loadAll();
    } catch (e) { toast.error(formatApiError(e)); }
  };
  const deleteStaff = async () => {
    try {
      await api.delete(`/staff/${staffDel.id}`);
      toast.success("Staff deleted"); setStaffDel(null); loadAll();
    } catch (e) { toast.error(formatApiError(e)); }
  };

  return (
    <div className="space-y-6 fade-up">
      <div>
        <div className="text-xs uppercase tracking-[0.18em] text-muted-foreground">Administration</div>
        <h1 className="font-display text-3xl font-bold tracking-tight mt-1">Settings</h1>
        <p className="text-sm text-muted-foreground mt-1">Manage teams, staff & permissions.</p>
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="teams" data-testid="tab-teams">Teams</TabsTrigger>
          <TabsTrigger value="staff" data-testid="tab-staff">Staff</TabsTrigger>
          <TabsTrigger value="audit" data-testid="tab-audit">Audit Log</TabsTrigger>
        </TabsList>

        {/* TEAMS */}
        <TabsContent value="teams" className="space-y-4 mt-6">
          <div className="flex justify-between items-center">
            <h2 className="font-display text-lg font-semibold">{teams.length} teams</h2>
            <Button size="sm" className="bg-slate-900 hover:bg-slate-800" onClick={() => { setTeamForm({ id: null, name: "", description: "" }); setTeamOpen(true); }} data-testid="add-team-btn">
              <Plus className="h-4 w-4 mr-1.5" /> New Team
            </Button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {teams.length === 0 ? (
              <Card className="md:col-span-3"><CardContent className="p-8 text-center text-muted-foreground">No teams yet — create one.</CardContent></Card>
            ) : teams.map((t) => (
              <Card key={t.id} className="card-lift" data-testid={`team-${t.id}`}>
                <CardContent className="p-5 space-y-2">
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="font-display font-bold text-lg">{t.name}</div>
                      <div className="text-sm text-muted-foreground">{t.description || "—"}</div>
                    </div>
                    <div className="flex gap-1">
                      <Button size="icon" variant="ghost" onClick={() => { setTeamForm({ id: t.id, name: t.name, description: t.description || "" }); setTeamOpen(true); }} data-testid={`edit-team-${t.id}`}>
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button size="icon" variant="ghost" className="text-red-600" onClick={() => setTeamDel(t)} data-testid={`del-team-${t.id}`}>
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                  <div className="text-xs text-muted-foreground pt-1">Created {fmt(t.created_at)}</div>
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>

        {/* STAFF */}
        <TabsContent value="staff" className="space-y-4 mt-6">
          <div className="flex justify-between items-center">
            <h2 className="font-display text-lg font-semibold">{staff.length} staff members</h2>
            <Button size="sm" className="bg-slate-900 hover:bg-slate-800" onClick={() => { setStaffForm(initStaff()); setStaffOpen(true); }} data-testid="add-staff-btn">
              <Plus className="h-4 w-4 mr-1.5" /> New Staff
            </Button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {staff.length === 0 ? (
              <Card className="md:col-span-2"><CardContent className="p-8 text-center text-muted-foreground">No staff yet.</CardContent></Card>
            ) : staff.map((s) => (
              <Card key={s.id} className="card-lift" data-testid={`staff-${s.id}`}>
                <CardContent className="p-5 space-y-3">
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="font-display font-bold">{s.name}</div>
                      <div className="text-sm text-muted-foreground">@{s.userId}</div>
                    </div>
                    <div className="flex gap-1">
                      <Button size="icon" variant="ghost" onClick={() => { setStaffForm({ id: s.id, userId: s.userId, password: "", name: s.name, team_ids: s.team_ids || [], permissions: { ...s.permissions } }); setStaffOpen(true); }} data-testid={`edit-staff-${s.id}`}>
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button size="icon" variant="ghost" className="text-red-600" onClick={() => setStaffDel(s)} data-testid={`del-staff-${s.id}`}>
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] uppercase tracking-wider text-muted-foreground mb-1">Teams</div>
                    <div className="flex flex-wrap gap-1">
                      {(s.team_ids || []).length === 0 ? (
                        <Badge variant="outline" className="text-xs text-red-600 border-red-200">No teams (blocked)</Badge>
                      ) : (s.team_ids || []).map((tid) => {
                        const t = teams.find((x) => x.id === tid);
                        return <Badge key={tid} variant="secondary" className="text-xs">{t?.name || tid.slice(0, 6)}</Badge>;
                      })}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] uppercase tracking-wider text-muted-foreground mb-1">Permissions</div>
                    <div className="flex flex-wrap gap-1">
                      {PERMS.map((p) => s.permissions?.[p.key] && (
                        <Badge key={p.key} variant="outline" className="text-xs"><ShieldCheck className="h-3 w-3 mr-1" />{p.label}</Badge>
                      ))}
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>

        {/* AUDIT */}
        <TabsContent value="audit" className="space-y-4 mt-6">
          <Card>
            <CardHeader><CardTitle className="font-display">Recent Activity</CardTitle></CardHeader>
            <CardContent>
              {audit.length === 0 ? (
                <div className="text-sm text-muted-foreground py-8 text-center">No activity yet.</div>
              ) : (
                <div className="overflow-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-left text-xs uppercase tracking-wider text-muted-foreground border-b">
                        <th className="py-2 px-2">When</th>
                        <th className="py-2 px-2">Who</th>
                        <th className="py-2 px-2">Action</th>
                        <th className="py-2 px-2">Entity</th>
                        <th className="py-2 px-2">Details</th>
                      </tr>
                    </thead>
                    <tbody>
                      {audit.map((a) => (
                        <tr key={a.id} className="border-b hover:bg-slate-50" data-testid={`audit-${a.id}`}>
                          <td className="py-2 px-2 text-xs">{fmt(a.at)}</td>
                          <td className="py-2 px-2">{a.by_user_name || a.by_userId}</td>
                          <td className="py-2 px-2"><Badge variant="outline" className="text-xs">{a.action}</Badge></td>
                          <td className="py-2 px-2">{a.entity_type}</td>
                          <td className="py-2 px-2 text-xs text-muted-foreground">{JSON.stringify(a.details)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Team dialog */}
      <Dialog open={teamOpen} onOpenChange={setTeamOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{teamForm.id ? "Edit Team" : "New Team"}</DialogTitle>
            <DialogDescription>Teams scope all concerns and bonuses.</DialogDescription>
          </DialogHeader>
          <form onSubmit={saveTeam} className="space-y-4">
            <div className="space-y-2"><Label>Name *</Label>
              <Input value={teamForm.name} onChange={(e) => setTeamForm({ ...teamForm, name: e.target.value })} required data-testid="team-name" /></div>
            <div className="space-y-2"><Label>Description</Label>
              <Textarea value={teamForm.description} onChange={(e) => setTeamForm({ ...teamForm, description: e.target.value })} data-testid="team-desc" /></div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setTeamOpen(false)}>Cancel</Button>
              <Button type="submit" className="bg-slate-900 hover:bg-slate-800" data-testid="team-save">Save</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Team delete */}
      <AlertDialog open={!!teamDel} onOpenChange={() => setTeamDel(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete team?</AlertDialogTitle>
            <AlertDialogDescription>"{teamDel?.name}" — staff will lose access. Concerns &amp; bonuses remain.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction className="bg-red-600 hover:bg-red-700" onClick={deleteTeam} data-testid="team-confirm-del">Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Staff dialog */}
      <Dialog open={staffOpen} onOpenChange={setStaffOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{staffForm.id ? "Edit Staff" : "New Staff"}</DialogTitle>
            <DialogDescription>Assign teams &amp; permissions.</DialogDescription>
          </DialogHeader>
          <form onSubmit={saveStaff} className="space-y-4 max-h-[70vh] overflow-y-auto pr-1">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2"><Label>User ID *</Label>
                <Input value={staffForm.userId} disabled={!!staffForm.id} onChange={(e) => setStaffForm({ ...staffForm, userId: e.target.value })} required data-testid="staff-userid" /></div>
              <div className="space-y-2"><Label>Password {staffForm.id && "(leave blank to keep)"}</Label>
                <Input type="password" value={staffForm.password} onChange={(e) => setStaffForm({ ...staffForm, password: e.target.value })} required={!staffForm.id} data-testid="staff-password" /></div>
            </div>
            <div className="space-y-2"><Label>Name *</Label>
              <Input value={staffForm.name} onChange={(e) => setStaffForm({ ...staffForm, name: e.target.value })} required data-testid="staff-name" /></div>
            <div className="space-y-2">
              <Label>Teams *</Label>
              <div className="border rounded-md p-3 space-y-2 max-h-32 overflow-y-auto">
                {teams.length === 0 ? <span className="text-xs text-muted-foreground">Create a team first.</span> : teams.map((t) => (
                  <label key={t.id} className="flex items-center gap-2 text-sm cursor-pointer">
                    <Checkbox
                      checked={staffForm.team_ids.includes(t.id)}
                      onCheckedChange={(v) => setStaffForm({
                        ...staffForm,
                        team_ids: v ? [...staffForm.team_ids, t.id] : staffForm.team_ids.filter((x) => x !== t.id),
                      })}
                      data-testid={`staff-team-${t.id}`}
                    />
                    <span>{t.name}</span>
                  </label>
                ))}
              </div>
            </div>
            <div className="space-y-2">
              <Label>Permissions</Label>
              <div className="grid grid-cols-2 gap-2 border rounded-md p-3">
                {PERMS.map((p) => (
                  <label key={p.key} className="flex items-center gap-2 text-sm cursor-pointer">
                    <Checkbox
                      checked={!!staffForm.permissions[p.key]}
                      onCheckedChange={(v) => setStaffForm({ ...staffForm, permissions: { ...staffForm.permissions, [p.key]: !!v } })}
                      data-testid={`staff-perm-${p.key}`}
                    />
                    <span>{p.label}</span>
                  </label>
                ))}
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setStaffOpen(false)}>Cancel</Button>
              <Button type="submit" className="bg-slate-900 hover:bg-slate-800" data-testid="staff-save">Save</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Staff delete */}
      <AlertDialog open={!!staffDel} onOpenChange={() => setStaffDel(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete staff?</AlertDialogTitle>
            <AlertDialogDescription>"{staffDel?.name}" will lose access immediately.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction className="bg-red-600 hover:bg-red-700" onClick={deleteStaff} data-testid="staff-confirm-del">Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
