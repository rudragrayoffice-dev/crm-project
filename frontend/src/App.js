import React from "react";
import "@/App.css";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { Toaster } from "@/components/ui/sonner";
import { AuthProvider } from "@/contexts/AuthContext";
import ProtectedRoute from "@/components/ProtectedRoute";
import Layout from "@/components/Layout";
import Login from "@/pages/Login";
import Concerns from "@/pages/Concerns";
import Bonus from "@/pages/Bonus";
import Analytics from "@/pages/Analytics";
import Notifications from "@/pages/Notifications";
import ExportPage from "@/pages/Export";
import Settings from "@/pages/Settings";

function Shell({ children }) {
  return (
    <ProtectedRoute>
      <Layout>{children}</Layout>
    </ProtectedRoute>
  );
}

function AdminShell({ children }) {
  return (
    <ProtectedRoute adminOnly>
      <Layout>{children}</Layout>
    </ProtectedRoute>
  );
}

function App() {
  return (
    <div className="App">
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="/" element={<Navigate to="/concerns" replace />} />
            <Route path="/concerns" element={<Shell><Concerns /></Shell>} />
            <Route path="/bonus" element={<Shell><Bonus /></Shell>} />
            <Route path="/analytics" element={<Shell><Analytics /></Shell>} />
            <Route path="/notifications" element={<Shell><Notifications /></Shell>} />
            <Route path="/export" element={<Shell><ExportPage /></Shell>} />
            <Route path="/settings" element={<AdminShell><Settings /></AdminShell>} />
            <Route path="*" element={<Navigate to="/concerns" replace />} />
          </Routes>
        </BrowserRouter>
        <Toaster richColors position="top-right" />
      </AuthProvider>
    </div>
  );
}

export default App;
