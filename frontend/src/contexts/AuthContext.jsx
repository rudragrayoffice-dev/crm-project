import React, { createContext, useContext, useEffect, useState, useCallback } from "react";
import api from "../lib/api";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(undefined); // undefined = loading
  const [bootstrapped, setBootstrapped] = useState(false);

  const fetchMe = useCallback(async () => {
    try {
      const { data } = await api.get("/auth/me");
      setUser(data);
      return data;
    } catch (e) {
      setUser(null);
      return null;
    }
  }, []);

  useEffect(() => {
    const token = localStorage.getItem("access_token");
    if (!token) {
      setUser(null);
      setBootstrapped(true);
      return;
    }
    fetchMe().finally(() => setBootstrapped(true));
  }, [fetchMe]);

  const login = async (userId, password) => {
    const { data } = await api.post("/auth/login", { userId, password });
    localStorage.setItem("access_token", data.access_token);
    localStorage.setItem("refresh_token", data.refresh_token);
    setUser(data.user);
    return data.user;
  };

  const logout = async () => {
    const rt = localStorage.getItem("refresh_token");
    try { await api.post("/auth/logout", { refresh_token: rt }); } catch (_) {}
    localStorage.removeItem("access_token");
    localStorage.removeItem("refresh_token");
    setUser(null);
  };

  const hasPerm = (p) => {
    if (!user) return false;
    if (user.role === "super_admin") return true;
    return !!user.permissions?.[p];
  };

  return (
    <AuthContext.Provider value={{ user, login, logout, refreshMe: fetchMe, hasPerm, bootstrapped }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
