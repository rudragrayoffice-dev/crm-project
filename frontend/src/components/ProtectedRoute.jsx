import React from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";

export default function ProtectedRoute({ children, adminOnly = false }) {
  const { user, bootstrapped } = useAuth();
  const loc = useLocation();
  if (!bootstrapped) {
    return (
      <div className="flex h-screen items-center justify-center text-muted-foreground" data-testid="protected-loading">
        Loading…
      </div>
    );
  }
  if (!user) return <Navigate to="/login" state={{ from: loc }} replace />;
  if (adminOnly && user.role !== "super_admin") return <Navigate to="/concerns" replace />;
  return children;
}
