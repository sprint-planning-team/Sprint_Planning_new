import { createContext, useContext, useEffect, useRef, useState, useCallback } from 'react';
import { getToken } from '../api/client';
import { useAuth } from './AuthContext';

const SyncContext = createContext(null);

export function SyncProvider({ children }) {
  const { user } = useAuth();
  const [connected, setConnected] = useState(false);
  const [lastEvent, setLastEvent] = useState(null);
  const [toasts, setToasts] = useState([]);
  const listenersRef = useRef(new Set());
  const wsRef = useRef(null);
  const reconnectTimerRef = useRef(null);

  const pushToast = useCallback((message, variant = 'info') => {
    const id = `${Date.now()}-${Math.random()}`;
    setToasts((prev) => [...prev.slice(-3), { id, message, variant }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const subscribe = useCallback((fn) => {
    listenersRef.current.add(fn);
    return () => listenersRef.current.delete(fn);
  }, []);

  useEffect(() => {
    if (!user) {
      if (wsRef.current) wsRef.current.close();
      setConnected(false);
      return;
    }

    let cancelled = false;

    const connect = () => {
      const token = getToken();
      if (!token || cancelled) return;

      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${proto}//${window.location.host}/ws?token=${encodeURIComponent(token)}`;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        if (!cancelled) setConnected(true);
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          if (msg.type === 'connected') return;
          setLastEvent(msg);
          for (const listener of listenersRef.current) {
            listener(msg);
          }
          if (msg.type === 'progress:updated' && msg.payload?.employeeName) {
            pushToast(
              `${msg.payload.employeeName} updated ${msg.payload.taskCode} (${msg.payload.completionPct}%) — Dashboards synced`,
              'success'
            );
          } else if (msg.type === 'project:approved' && msg.payload?.name) {
            pushToast(`Project "${msg.payload.name}" approved and launched`, 'info');
          }
        } catch {
          // ignore malformed messages
        }
      };

      ws.onclose = () => {
        if (cancelled) return;
        setConnected(false);
        reconnectTimerRef.current = setTimeout(connect, 3500);
      };

      ws.onerror = () => {
        ws.close();
      };
    };

    connect();

    return () => {
      cancelled = true;
      clearTimeout(reconnectTimerRef.current);
      if (wsRef.current) wsRef.current.close();
    };
  }, [user, pushToast]);

  return (
    <SyncContext.Provider value={{ connected, lastEvent, subscribe, pushToast, toasts, dismissToast }}>
      {children}
    </SyncContext.Provider>
  );
}

export function useSync() {
  const ctx = useContext(SyncContext);
  if (!ctx) throw new Error('useSync must be used inside SyncProvider');
  return ctx;
}
