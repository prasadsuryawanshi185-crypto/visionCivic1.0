import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { NotificationItem, SafeUser, WeatherData } from '../types';
import {
  fetchMeApi,
  fetchNotificationsApi,
  fetchWeatherApi,
  getStoredToken,
  loginApi,
  markNotificationsReadApi,
  registerApi,
  setStoredToken,
} from '../services/api';

interface AuthContextValue {
  user: SafeUser | null;
  loading: boolean;
  notifications: NotificationItem[];
  unreadCount: number;
  activeWeather: WeatherData | null;
  login: (email: string, password: string) => Promise<SafeUser>;
  register: (payload: {
    name: string;
    email: string;
    password: string;
    phone?: string;
    wardId?: string;
    preferredLanguage?: 'en' | 'hi' | 'mr';
  }) => Promise<SafeUser>;
  logout: () => void;
  refreshUser: () => Promise<void>;
  refreshNotifications: () => Promise<void>;
  markAllRead: () => Promise<void>;
  refreshWeather: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<SafeUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [activeWeather, setActiveWeather] = useState<WeatherData | null>(null);

  const refreshNotifications = useCallback(async () => {
    if (!getStoredToken()) {
      setNotifications([]);
      return;
    }
    try {
      const list = await fetchNotificationsApi();
      setNotifications(list);
    } catch {
      // ignore
    }
  }, []);

  const refreshWeather = useCallback(async () => {
    try {
      const res = await fetchWeatherApi();
      setActiveWeather(res.active);
    } catch {
      // ignore
    }
  }, []);

  const refreshUser = useCallback(async () => {
    if (!getStoredToken()) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const me = await fetchMeApi();
      setUser(me);
    } catch {
      setStoredToken(null);
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
    refreshWeather();
  }, [refreshUser, refreshWeather]);

  useEffect(() => {
    if (user) refreshNotifications();
    else setNotifications([]);
  }, [user, refreshNotifications]);

  const login = async (email: string, password: string): Promise<SafeUser> => {
    const { user: u, token } = await loginApi(email, password);
    setStoredToken(token);
    setUser(u);
    return u;
  };

  const register = async (payload: {
    name: string;
    email: string;
    password: string;
    phone?: string;
    wardId?: string;
    preferredLanguage?: 'en' | 'hi' | 'mr';
  }): Promise<SafeUser> => {
    const { user: u, token } = await registerApi(payload);
    setStoredToken(token);
    setUser(u);
    return u;
  };

  const logout = () => {
    setStoredToken(null);
    setUser(null);
    setNotifications([]);
  };

  const markAllRead = async () => {
    await markNotificationsReadApi();
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
  };

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        notifications,
        unreadCount,
        activeWeather,
        login,
        register,
        logout,
        refreshUser,
        refreshNotifications,
        markAllRead,
        refreshWeather,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
