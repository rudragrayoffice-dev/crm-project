import React, { useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card";
import { Alert, AlertDescription } from "../components/ui/alert";
import { Loader2, ShieldCheck, KeyRound } from "lucide-react";
import { formatApiError } from "../lib/api";

export default function Login() {
  const { login } = useAuth();
  const nav = useNavigate();
  const loc = useLocation();
  const [userId, setUserId] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setErr("");
    setLoading(true);
    try {
      await login(userId.trim(), password);
      nav(loc.state?.from?.pathname || "/concerns", { replace: true });
    } catch (e) {
      setErr(formatApiError(e));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full grid lg:grid-cols-2 bg-background">
      {/* Left brand panel */}
      <div className="hidden lg:flex flex-col justify-between sidebar-bg text-slate-100 p-12 relative overflow-hidden">
        <div className="absolute inset-0 opacity-[0.04] bg-[radial-gradient(circle_at_30%_20%,white,transparent_40%)]" aria-hidden="true" />
        <div className="relative z-10">
          <div className="flex items-center gap-3">
            <div className="h-11 w-11 rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center font-display font-bold text-lg">CB</div>
            <div>
              <div className="font-display font-bold text-xl leading-none">Concern CRM</div>
              <div className="text-xs uppercase tracking-[0.22em] text-slate-400 mt-1.5">Pro Edition</div>
            </div>
          </div>
        </div>

        <div className="relative z-10 space-y-8 max-w-md">
          <h1 className="font-display text-4xl xl:text-5xl font-bold leading-tight tracking-tight">
            Multi-team concern & bonus operations, in one calm dashboard.
          </h1>
          <ul className="space-y-3 text-slate-300">
            <li className="flex gap-3"><ShieldCheck className="h-5 w-5 text-blue-400 mt-0.5 shrink-0" /><span>Persistent secure sessions, no auto logout.</span></li>
            <li className="flex gap-3"><KeyRound className="h-5 w-5 text-blue-400 mt-0.5 shrink-0" /><span>Role &amp; team-scoped permissions.</span></li>
          </ul>
        </div>

        <div className="relative z-10 text-xs text-slate-400">© {new Date().getFullYear()} Concern CRM</div>
      </div>

      {/* Right form */}
      <div className="flex items-center justify-center p-6 lg:p-12">
        <Card className="w-full max-w-md border-slate-200/80 shadow-sm">
          <CardHeader className="space-y-1">
            <CardTitle className="font-display text-2xl tracking-tight">Sign in</CardTitle>
            <p className="text-sm text-muted-foreground">Use your assigned user ID and password.</p>
          </CardHeader>
          <CardContent>
            <form onSubmit={submit} className="space-y-4" data-testid="login-form">
              <div className="space-y-2">
                <Label htmlFor="userId">User ID</Label>
                <Input id="userId" data-testid="login-userid" autoFocus value={userId} onChange={(e) => setUserId(e.target.value)} placeholder="e.g. admin" required />
              </div>
              <div className="space-y-2">
                <Label htmlFor="password">Password</Label>
                <Input id="password" data-testid="login-password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
              </div>
              {err && <Alert variant="destructive" data-testid="login-error"><AlertDescription>{err}</AlertDescription></Alert>}
              <Button type="submit" disabled={loading} className="w-full bg-slate-900 hover:bg-slate-800 text-white" data-testid="login-submit">
                {loading && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                Sign in
              </Button>
              <div className="text-xs text-muted-foreground text-center pt-2">
                Default admin → <span className="font-mono font-medium">admin</span> / <span className="font-mono font-medium">admin123</span>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
