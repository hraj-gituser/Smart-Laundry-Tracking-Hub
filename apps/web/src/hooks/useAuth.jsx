import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { authService } from '../services/authService';
import { setAccessToken, getAccessToken, setAuthFailureHandler } from '../lib/api';
import { disconnectSocket } from '../lib/socket';

const AuthContext = createContext(null);

function decodeTokenExpiryMs(token) {
  if (!token || typeof token !== 'string') return null;
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const payload = JSON.parse(atob(base64));
    return typeof payload.exp === 'number' ? payload.exp * 1000 : null;
  } catch (_err) {
    return null;
  }
}

export function getHomePathForRole(role) {
  if (role === 'admin' || role === 'super_admin') return '/admin';
  if (role === 'operator') return '/operator';
  if (role === 'maintenance') return '/maintenance/tasks';
  return '/dashboard';
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const refreshTimerRef = useRef(null);

  const clearRefreshTimer = useCallback(() => {
    if (refreshTimerRef.current) {
      clearTimeout(refreshTimerRef.current);
      refreshTimerRef.current = null;
    }
  }, []);

  const forceClearAuth = useCallback(() => {
    clearRefreshTimer();
    setAccessToken(null);
    disconnectSocket();
    setUser(null);
  }, [clearRefreshTimer]);

  const scheduleProactiveRefresh = useCallback(
    (token) => {
      clearRefreshTimer();
      const expMs = decodeTokenExpiryMs(token);
      if (!expMs) return;

      // Regenerate access token ~60s before its 15-min expiry while the user is online
      const refreshInMs = Math.max(10_000, expMs - Date.now() - 60_000);
      refreshTimerRef.current = setTimeout(async () => {
        try {
          const data = await authService.refreshToken();
          if (data?.user) {
            setUser(data.user);
          }
          if (data?.accessToken) {
            scheduleProactiveRefresh(data.accessToken);
          }
        } catch (_err) {
          // 7-day refresh token expired or session revoked
          forceClearAuth();
        }
      }, refreshInMs);
    },
    [clearRefreshTimer, forceClearAuth]
  );

  const initAuth = useCallback(async () => {
    try {
      const refreshed = await authService.refreshToken();
      if (refreshed?.user) {
        setUser(refreshed.user);
      } else {
        const me = await authService.getMe();
        setUser(me);
      }
      if (refreshed?.accessToken) {
        scheduleProactiveRefresh(refreshed.accessToken);
      }
    } catch (_err) {
      setAccessToken(null);
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, [scheduleProactiveRefresh]);

  useEffect(() => {
    setAuthFailureHandler(forceClearAuth);
    return () => setAuthFailureHandler(null);
  }, [forceClearAuth]);

  useEffect(() => {
    initAuth();
    return () => clearRefreshTimer();
  }, [initAuth, clearRefreshTimer]);

  // If the user returns to an open tab after >15m idle, immediately refresh access token if near/past expiry
  useEffect(() => {
    if (!user) return undefined;

    const handleVisibilityOrFocus = async () => {
      if (document.visibilityState === 'hidden') return;
      const token = getAccessToken();
      const expMs = decodeTokenExpiryMs(token);
      if (!expMs || expMs - Date.now() < 60_000) {
        try {
          const data = await authService.refreshToken();
          if (data?.user) setUser(data.user);
          if (data?.accessToken) scheduleProactiveRefresh(data.accessToken);
        } catch (_err) {
          forceClearAuth();
        }
      }
    };

    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    return () => {
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
    };
  }, [user, scheduleProactiveRefresh, forceClearAuth]);

  const login = async (credentials) => {
    const data = await authService.login(credentials);
    setUser(data.user);
    if (data?.accessToken) {
      scheduleProactiveRefresh(data.accessToken);
    }
    return data;
  };

  const register = async (userData) => {
    const data = await authService.register(userData);
    setUser(data.user);
    if (data?.accessToken) {
      scheduleProactiveRefresh(data.accessToken);
    }
    return data;
  };

  const logout = async () => {
    clearRefreshTimer();
    await authService.logout();
    setUser(null);
  };

  const logoutAll = async () => {
    clearRefreshTimer();
    await authService.logoutAll();
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        login,
        register,
        logout,
        logoutAll,
        forceClearAuth,
        isAuthenticated: !!user,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
