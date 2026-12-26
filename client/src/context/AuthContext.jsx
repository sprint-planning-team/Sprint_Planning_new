import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { api, getToken, setToken } from '../api/client';

const AuthContext = createContext(null);

export function roleHomePath(role) {
  switch (role) {
    case 'COMPANY_HEAD':
      return '/company';
    case 'TEAM_LEADER':
      return '/leader';
    case 'EMPLOYEE':
      return '/employee';
    default:
      return '/login';
  }
}

export function formatRole(role) {
  switch (role) {
    case 'COMPANY_HEAD':
      return 'Company Head';
    case 'TEAM_LEADER':
      return 'Team Leader';
    case 'EMPLOYEE':
      return 'Employee';
    default:
      return role || 'User';
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadSession = useCallback(async () => {
    const token = getToken();
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const data = await api.get('/api/auth/me');
      setUser(data.user);
    } catch {
      setToken(null);
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSession();
    const handleUnauthorized = () => {
      setToken(null);
      setUser(null);
    };
    window.addEventListener('sprintiq:unauthorized', handleUnauthorized);
    return () => window.removeEventListener('sprintiq:unauthorized', handleUnauthorized);
  }, [loadSession]);

  const login = async (identifier, password) => {
    const data = await api.post('/api/auth/login', { identifier, password });
    setToken(data.token);
    setUser(data.user);
    return data.user;
  };

  const register = async (payload) => {
    const data = await api.post('/api/auth/register', payload);
    setToken(data.token);
    setUser(data.user);
    return data.user;
  };

  const logout = async () => {
    try {
      await api.post('/api/auth/logout');
    } catch {
      // Ignore network errors during logout
    }
    setToken(null);
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout, refreshUser: loadSession }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
