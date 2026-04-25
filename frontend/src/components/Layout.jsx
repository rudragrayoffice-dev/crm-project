import React, { useEffect, useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import {
  LayoutDashboard, Gift, BarChart3, Bell, Download, Settings as SettingsIcon,
  LogOut, Search, Users, Activity, ChevronLeft, ChevronRight,
} from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
import api from "../lib/api";
import { Button } from "./ui/button";
import { Badge } from "./ui/badge";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
  DropdownMenuLabel, DropdownMenuSeparator,
} from "./ui/dropdown-menu";
import { Input } from "./ui/input";
import { Avatar, AvatarFallback } from "./ui/avatar";

const NAV = [
  { to: "/concerns", label: "Concerns", icon: LayoutDashboard, perm: null },
  { to: "/bonus", label: "Bonus", icon: Gift, perm: null },
  { to: "/analytics", label: "Analytics", icon: BarChart3, perm: "viewReports" },
  { to: "/notifications", label: "Notifications", icon: Bell, perm: null },
  { to: "/export", label: "Export", icon: Download, perm: "export" },
  { to: "/settings", label: "Settings", icon: SettingsIcon, perm: null, adminOnly: true },
];

export default function Layout({ children }) {
  const { user, logout, hasPerm } = useAuth();
  const nav = useNavigate();
  const [collapsed, setCollapsed] = useState(false);
  const [unread, setUnread] = useState(0);
  const [searchQ, setSearchQ] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchResults, setSearchResults] = useState({ concerns: [], bonuses: [] });

  const fetchUnread = async () => {
    try {
      const { data } = await api.get("/notifications/unread_count");
      setUnread(data.count || 0);
    } catch (_) {}
  };

  useEffect(() => {
    fetchUnread();
    const t = setInterval(fetchUnread, 8000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (!searchQ) { setSearchResults({ concerns: [], bonuses: [] }); return; }
    const t = setTimeout(async () => {
      try {
        const { data } = await api.get(`/search?q=${encodeURIComponent(searchQ)}`);
        setSearchResults(data);
        setSearchOpen(true);
      } catch (_) {}
    }, 250);
    return () => clearTimeout(t);
  }, [searchQ]);

  const initials = (user?.name || user?.userId || "?").slice(0, 2).toUpperCase();

  return (
    <div className="flex h-screen w-full bg-background">
      {/* Sidebar */}
      <aside
        className={`sidebar-bg text-slate-100 flex flex-col transition-[width] duration-200 ${collapsed ? "w-16" : "w-64"}`}
        data-testid="sidebar"
      >
        <div className="flex items-center gap-2 px-4 py-5 border-b border-white/5">
          <div className="h-9 w-9 rounded-md bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center font-display font-bold">CB</div>
          {!collapsed && (
            <div className="flex-1">
              <div className="font-display font-bold text-base leading-none">Concern CRM</div>
              <div className="text-[11px] uppercase tracking-[0.18em] text-slate-400 mt-1">Pro</div>
            </div>
          )}
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1">
          {NAV.filter((n) => {
            if (n.adminOnly && user?.role !== "super_admin") return false;
            if (n.perm && !hasPerm(n.perm)) return false;
            return true;
          }).map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              data-testid={`nav-${n.label.toLowerCase()}`}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2.5 rounded-md text-sm font-medium transition-colors ${
                  isActive ? "bg-white/10 text-white" : "text-slate-300 hover:bg-white/5 hover:text-white"
                }`
              }
            >
              <n.icon className="h-4 w-4 shrink-0" />
              {!collapsed && <span>{n.label}</span>}
              {!collapsed && n.label === "Notifications" && unread > 0 && (
                <Badge className="ml-auto bg-red-500 hover:bg-red-500 text-white" data-testid="nav-unread-badge">{unread}</Badge>
              )}
            </NavLink>
          ))}
        </nav>

        <div className="px-3 py-3 border-t border-white/5">
          <button
            onClick={() => setCollapsed(!collapsed)}
            className="w-full flex items-center gap-2 px-2 py-2 text-slate-400 hover:text-white text-xs"
            data-testid="sidebar-toggle"
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
            {!collapsed && <span>Collapse</span>}
          </button>
        </div>
      </aside>

      {/* Main */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Top bar */}
        <header className="h-16 border-b bg-white flex items-center px-6 gap-4">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              data-testid="global-search"
              placeholder="Search userId, concerns, bonuses..."
              className="pl-9 bg-slate-50 border-slate-200"
              value={searchQ}
              onChange={(e) => setSearchQ(e.target.value)}
              onFocus={() => searchQ && setSearchOpen(true)}
              onBlur={() => setTimeout(() => setSearchOpen(false), 200)}
            />
            {searchOpen && (searchResults.concerns.length > 0 || searchResults.bonuses.length > 0) && (
              <div className="absolute top-full mt-1 w-full bg-white border rounded-md shadow-lg max-h-96 overflow-auto z-50" data-testid="search-results">
                {searchResults.concerns.length > 0 && (
                  <div>
                    <div className="px-3 py-1.5 text-xs uppercase tracking-wider text-muted-foreground bg-slate-50 border-b">Concerns</div>
                    {searchResults.concerns.slice(0, 5).map((c) => (
                      <div key={c.id} onClick={() => { nav(`/concerns?focus=${c.id}`); setSearchOpen(false); setSearchQ(""); }}
                        className="px-3 py-2 hover:bg-slate-50 cursor-pointer text-sm">
                        <div className="font-medium">{c.userId}</div>
                        <div className="text-xs text-muted-foreground">{c.status} • {c.remark || "—"}</div>
                      </div>
                    ))}
                  </div>
                )}
                {searchResults.bonuses.length > 0 && (
                  <div>
                    <div className="px-3 py-1.5 text-xs uppercase tracking-wider text-muted-foreground bg-slate-50 border-b">Bonuses</div>
                    {searchResults.bonuses.slice(0, 5).map((b) => (
                      <div key={b.id} onClick={() => { nav(`/bonus?focus=${b.id}`); setSearchOpen(false); setSearchQ(""); }}
                        className="px-3 py-2 hover:bg-slate-50 cursor-pointer text-sm">
                        <div className="font-medium">{b.userId} <span className="tabular-nums">+{b.bonusAmount}</span></div>
                        <div className="text-xs text-muted-foreground">{b.bonusType} • {b.status}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          <Button variant="ghost" size="icon" onClick={() => nav("/notifications")} className="relative" data-testid="bell-button">
            <Bell className="h-5 w-5" />
            {unread > 0 && (
              <span className="absolute -top-0.5 -right-0.5 h-4 min-w-[16px] px-1 rounded-full bg-red-500 text-[10px] text-white flex items-center justify-center font-semibold" data-testid="bell-unread">
                {unread > 99 ? "99+" : unread}
              </span>
            )}
          </Button>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" className="gap-2" data-testid="user-menu">
                <Avatar className="h-8 w-8">
                  <AvatarFallback className="bg-slate-900 text-white text-xs">{initials}</AvatarFallback>
                </Avatar>
                <div className="text-left hidden sm:block">
                  <div className="text-sm font-medium leading-none">{user?.name}</div>
                  <div className="text-[11px] text-muted-foreground mt-0.5 uppercase tracking-wider">{user?.role?.replace("_", " ")}</div>
                </div>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuLabel>
                <div className="flex flex-col">
                  <span className="font-medium">{user?.name}</span>
                  <span className="text-xs text-muted-foreground">@{user?.userId}</span>
                </div>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => nav("/notifications")} data-testid="menu-notifications">
                <Bell className="h-4 w-4 mr-2" /> Notifications
                {unread > 0 && <Badge className="ml-auto bg-red-500 text-white">{unread}</Badge>}
              </DropdownMenuItem>
              {user?.role === "super_admin" && (
                <DropdownMenuItem onClick={() => nav("/settings")} data-testid="menu-settings">
                  <SettingsIcon className="h-4 w-4 mr-2" /> Settings
                </DropdownMenuItem>
              )}
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={async () => { await logout(); nav("/login"); }} className="text-red-600" data-testid="menu-logout">
                <LogOut className="h-4 w-4 mr-2" /> Logout
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </header>

        <main className="flex-1 overflow-auto p-6 lg:p-8" data-testid="main-content">
          {children}
        </main>
      </div>
    </div>
  );
}
