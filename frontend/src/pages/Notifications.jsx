import React, { useEffect, useState } from "react";
import api, { formatApiError } from "../lib/api";
import { toast } from "sonner";
import { Bell, Check, CheckCheck } from "lucide-react";
import { Button } from "../components/ui/button";
import { Card, CardContent } from "../components/ui/card";
import { Badge } from "../components/ui/badge";

const KIND_LABEL = {
  concern_new: "New Concern",
  concern_status: "Concern Update",
  bonus_new: "New Bonus",
  bonus_status: "Bonus Update",
};

function fmt(d) { try { return new Date(d).toLocaleString(); } catch { return d; } }

export default function Notifications() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    try {
      const { data } = await api.get("/notifications");
      setItems(data);
    } catch (e) { toast.error(formatApiError(e)); }
    finally { setLoading(false); }
  };

  useEffect(() => { load(); }, []);
  useEffect(() => { const t = setInterval(load, 5000); return () => clearInterval(t); }, []);

  const markRead = async (id) => {
    await api.post(`/notifications/${id}/read`).catch(() => {});
    load();
  };
  const markAll = async () => {
    await api.post("/notifications/read_all").catch(() => {});
    toast.success("All marked as read");
    load();
  };

  const unread = items.filter((n) => !n.is_read);

  return (
    <div className="space-y-6 fade-up">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-xs uppercase tracking-[0.18em] text-muted-foreground">Activity</div>
          <h1 className="font-display text-3xl font-bold tracking-tight mt-1">Notifications</h1>
          <p className="text-sm text-muted-foreground mt-1">{unread.length} unread of {items.length} total</p>
        </div>
        <Button variant="outline" size="sm" onClick={markAll} disabled={unread.length === 0} data-testid="mark-all-read">
          <CheckCheck className="h-4 w-4 mr-1.5" /> Mark all as read
        </Button>
      </div>

      {loading ? (
        <div className="text-sm text-muted-foreground">Loading…</div>
      ) : items.length === 0 ? (
        <Card><CardContent className="p-12 text-center text-muted-foreground">
          <Bell className="h-8 w-8 mx-auto mb-3 opacity-30" />
          No notifications yet.
        </CardContent></Card>
      ) : (
        <div className="space-y-2" data-testid="notifications-list">
          {items.map((n) => (
            <Card key={n.id} className={`card-lift ${!n.is_read ? "border-blue-200 bg-blue-50/30" : ""}`} data-testid={`notif-${n.id}`}>
              <CardContent className="p-4 flex items-start gap-3">
                <div className={`mt-1 h-2 w-2 rounded-full ${n.is_read ? "bg-slate-300" : "bg-blue-500"}`} />
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className="text-[10px] uppercase tracking-wider">{KIND_LABEL[n.kind] || n.kind}</Badge>
                    <span className="font-medium">{n.title}</span>
                  </div>
                  <div className="text-sm text-muted-foreground mt-0.5">{n.message}</div>
                  <div className="text-xs text-muted-foreground mt-1">{fmt(n.created_at)}</div>
                </div>
                {!n.is_read && (
                  <Button size="sm" variant="ghost" onClick={() => markRead(n.id)} data-testid={`read-${n.id}`}>
                    <Check className="h-4 w-4" />
                  </Button>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
