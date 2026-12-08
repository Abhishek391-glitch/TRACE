import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { api } from '../api/client';
import {
  firebaseSignOut,
  isFirebaseConfigured,
  subscribeFirebaseIdToken,
} from '../lib/firebase';
import type { UserProfile } from '../types/trace';

interface AuthContextValue {
  user: UserProfile | null;
  loading: boolean;
  aiMode: 'gemini_live' | 'limited_local';
  demoMode: boolean;
  unreadCount: number;
  refreshUser: () => Promise<void>;
  refreshNotifications: () => Promise<void>;
  loginDemo: (persona?: 'owner' | 'finder' | 'staff') => Promise<void>;
  logout: () => void;
  setUser: React.Dispatch<React.SetStateAction<UserProfile | null>>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [aiMode, setAiMode] = useState<'gemini_live' | 'limited_local'>('limited_local');
  const [unreadCount, setUnreadCount] = useState(0);

  const refreshNotifications = useCallback(async () => {
    try {
      const token = localStorage.getItem('trace_auth_token');
      if (!token) return;
      const res = await api.getNotifications();
      setUnreadCount(res.unread_count);
    } catch {
      // silent background check
    }
  }, []);

  const refreshUser = useCallback(async () => {
    try {
      const health = await api.getHealth();
      setAiMode(health.ai_mode);
    } catch {
      // backend might be booting
    }

    const token = localStorage.getItem('trace_auth_token');
    if (token) {
      try {
        const me = await api.getMe();
        setUser(me);
        await refreshNotifications();
        setLoading(false);
        return;
      } catch {
        localStorage.removeItem('trace_auth_token');
      }
    }

    // Auto-enter isolated demo persona if no session exists yet so hackathon reviewers can immediately explore
    try {
      const demo = await api.demoLogin('owner');
      localStorage.setItem('trace_auth_token', demo.token);
      setUser(demo.user);
      await refreshNotifications();
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, [refreshNotifications]);

  useEffect(() => {
    void refreshUser();
  }, [refreshUser]);

  useEffect(() => {
    if (!isFirebaseConfigured) return;
    return subscribeFirebaseIdToken(async (token) => {
      if (token) {
        localStorage.setItem('trace_auth_token', token);
        try {
          const me = await api.getMe();
          setUser(me);
        } catch {
          // ignore if backend cannot verify yet
        }
      }
    });
  }, []);

  useEffect(() => {
    const interval = window.setInterval(() => {
      void refreshNotifications();
    }, 15000);
    return () => window.clearInterval(interval);
  }, [refreshNotifications]);

  const loginDemo = async (persona: 'owner' | 'finder' | 'staff' = 'owner') => {
    if (isFirebaseConfigured) {
      await firebaseSignOut();
    }
    const res = await api.demoLogin(persona);
    localStorage.setItem('trace_auth_token', res.token);
    setUser(res.user);
    await refreshNotifications();
  };

  const logout = () => {
    void firebaseSignOut();
    localStorage.removeItem('trace_auth_token');
    setUser(null);
    setUnreadCount(0);
  };

  const demoMode = Boolean(user?.email.endsWith('@trace.demo'));

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        aiMode,
        demoMode,
        unreadCount,
        refreshUser,
        refreshNotifications,
        loginDemo,
        logout,
        setUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
