import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { io } from 'socket.io-client';
import { Bell, X, CheckCircle2 } from 'lucide-react';
import { useAuth } from './AuthContext';
import api from '../services/api';

const SocketContext = createContext(null);

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || 'http://localhost:5000';

export const SocketProvider = ({ children }) => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [socket, setSocket] = useState(null);
  const [connected, setConnected] = useState(false);

  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [toastNotification, setToastNotification] = useState(null);

  useEffect(() => {
    const instance = io(SOCKET_URL, {
      transports: ['websocket', 'polling'],
      autoConnect: true,
    });

    instance.on('connect', () => setConnected(true));
    instance.on('disconnect', () => setConnected(false));

    setSocket(instance);

    return () => {
      instance.disconnect();
    };
  }, []);

  const fetchNotifications = useCallback(async () => {
    if (!user) {
      setNotifications([]);
      setUnreadCount(0);
      return;
    }
    try {
      const res = await api.get('/notifications');
      setNotifications(res.data.data || []);
      setUnreadCount(res.data.unreadCount || 0);
    } catch {
      // ignore if unauthenticated
    }
  }, [user]);

  useEffect(() => {
    fetchNotifications();
  }, [fetchNotifications]);

  useEffect(() => {
    if (!socket || !connected || !user) return;
    socket.emit('join:user', user._id);
    if (user.role === 'admin') {
      socket.emit('join:admin');
    }
  }, [socket, connected, user]);

  useEffect(() => {
    if (!socket) return;

    const onNewNotification = (notif) => {
      setNotifications((prev) => [notif, ...prev.filter((n) => n._id !== notif._id)].slice(0, 30));
      setUnreadCount((prev) => prev + 1);
      setToastNotification(notif);
    };

    socket.on('notification:new', onNewNotification);
    return () => socket.off('notification:new', onNewNotification);
  }, [socket]);

  useEffect(() => {
    if (!toastNotification) return;
    const timer = setTimeout(() => setToastNotification(null), 6500);
    return () => clearTimeout(timer);
  }, [toastNotification]);

  const markAsRead = useCallback(async (id) => {
    try {
      await api.patch(`/notifications/${id}/read`);
      setNotifications((prev) =>
        prev.map((n) => (n._id === id ? { ...n, isRead: true } : n))
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));
    } catch {
      // ignore
    }
  }, []);

  const markAllAsRead = useCallback(async () => {
    try {
      await api.patch('/notifications/read-all');
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
    } catch {
      // ignore
    }
  }, []);

  const joinLot = useCallback(
    (lotId) => {
      if (socket && lotId) {
        socket.emit('join:lot', lotId);
      }
    },
    [socket]
  );

  const leaveLot = useCallback(
    (lotId) => {
      if (socket && lotId) {
        socket.emit('leave:lot', lotId);
      }
    },
    [socket]
  );

  return (
    <SocketContext.Provider
      value={{
        socket,
        connected,
        joinLot,
        leaveLot,
        notifications,
        unreadCount,
        markAsRead,
        markAllAsRead,
        refreshNotifications: fetchNotifications,
      }}
    >
      {children}

      {toastNotification && (
        <div className="fixed bottom-5 right-5 z-[100] max-w-sm w-full glass border border-indigo-500/40 rounded-xl p-4 shadow-2xl shadow-indigo-950/60 flex items-start gap-3">
          <div className="h-9 w-9 rounded-lg bg-emerald-500/15 text-emerald-400 flex items-center justify-center shrink-0">
            {toastNotification.type === 'checked_out' || toastNotification.type === 'booking_confirmed' ? (
              <CheckCircle2 size={18} />
            ) : (
              <Bell size={18} />
            )}
          </div>
          <div
            className="flex-1 min-w-0 cursor-pointer"
            onClick={() => {
              markAsRead(toastNotification._id);
              setToastNotification(null);
              navigate('/bookings');
            }}
          >
            <p className="text-sm font-bold text-slate-100">{toastNotification.title}</p>
            <p className="text-xs text-slate-300 mt-0.5 leading-relaxed">
              {toastNotification.message}
            </p>
          </div>
          <button
            onClick={() => setToastNotification(null)}
            className="text-slate-400 hover:text-slate-100 p-1 rounded-lg"
            aria-label="Dismiss notification"
          >
            <X size={15} />
          </button>
        </div>
      )}
    </SocketContext.Provider>
  );
};

export const useSocket = () => {
  const context = useContext(SocketContext);
  if (!context) {
    throw new Error('useSocket must be used within a SocketProvider');
  }
  return context;
};
