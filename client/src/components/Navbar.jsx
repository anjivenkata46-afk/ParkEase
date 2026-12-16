import React, { useState, useRef, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import {
  LogOut,
  User as UserIcon,
  Menu,
  ParkingSquare,
  Radio,
  Bell,
  CheckCheck,
} from 'lucide-react';
import Button from './Button';
import Badge from './Badge';
import { formatDateTime } from '../constants/parking';

const Navbar = ({ onToggleSidebar }) => {
  const { user, logout } = useAuth();
  const { connected, notifications, unreadCount, markAsRead, markAllAsRead } = useSocket();
  const navigate = useNavigate();

  const [notifOpen, setNotifOpen] = useState(false);
  const dropdownRef = useRef(null);

  useEffect(() => {
    const handleOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <nav className="glass border-b border-slate-800 sticky top-0 z-40 px-4 sm:px-6 py-3.5 flex items-center justify-between">
      <div className="flex items-center space-x-3">
        {user && (
          <button
            onClick={onToggleSidebar}
            className="md:hidden text-slate-400 hover:text-slate-100 p-1.5 rounded-lg hover:bg-slate-800 transition-colors"
            aria-label="Toggle Menu"
          >
            <Menu size={20} />
          </button>
        )}
        <Link
          to={user?.role === 'admin' ? '/admin' : '/explore'}
          className="flex items-center space-x-2.5 group"
        >
          <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-indigo-500 to-emerald-500 flex items-center justify-center shadow-lg shadow-indigo-500/20">
            <ParkingSquare size={20} className="text-white" />
          </div>
          <div>
            <span className="text-xl font-extrabold bg-gradient-to-r from-indigo-400 via-sky-300 to-emerald-400 bg-clip-text text-transparent tracking-tight">
              ParkEase
            </span>
            <span className="hidden sm:block text-[10px] text-slate-400 leading-none tracking-wider uppercase">
              Smart Parking Platform
            </span>
          </div>
        </Link>
      </div>

      <div className="flex items-center space-x-3 sm:space-x-4">
        <div
          className={`hidden sm:flex items-center space-x-1.5 px-2.5 py-1 rounded-full text-xs font-medium border ${
            connected
              ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/25'
              : 'bg-amber-500/10 text-amber-400 border-amber-500/25'
          }`}
          title="Socket.IO real-time slot updates"
        >
          <Radio size={12} className={connected ? 'animate-pulse' : ''} />
          <span>{connected ? 'Live Updates' : 'Connecting...'}</span>
        </div>

        {user ? (
          <>
            {/* Notification Bell */}
            <div className="relative" ref={dropdownRef}>
              <button
                type="button"
                onClick={() => setNotifOpen((prev) => !prev)}
                className="relative p-2 rounded-lg text-slate-300 hover:text-indigo-400 hover:bg-slate-800/70 transition-colors"
                aria-label="Notifications"
              >
                <Bell size={19} />
                {unreadCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-indigo-500 text-white text-[10px] font-bold flex items-center justify-center">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-slate-900/95 backdrop-blur-xl rounded-xl border border-slate-700/80 shadow-2xl z-50 overflow-hidden">
                  <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between bg-slate-900/70">
                    <span className="text-sm font-bold text-slate-100">
                      Messages & Alerts ({unreadCount} unread)
                    </span>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={markAllAsRead}
                        className="text-xs text-indigo-400 hover:text-indigo-300 flex items-center gap-1"
                      >
                        <CheckCheck size={13} />
                        <span>Mark all read</span>
                      </button>
                    )}
                  </div>

                  <div className="max-h-80 overflow-y-auto divide-y divide-slate-800/70">
                    {notifications.length === 0 ? (
                      <div className="p-6 text-center text-xs text-slate-400">
                        No messages yet. Booking confirmations and check-out alerts appear here.
                      </div>
                    ) : (
                      notifications.map((n) => (
                        <button
                          key={n._id}
                          type="button"
                          onClick={() => {
                            if (!n.isRead) markAsRead(n._id);
                            setNotifOpen(false);
                            navigate('/bookings');
                          }}
                          className={`w-full text-left px-4 py-3 hover:bg-slate-800/60 transition-colors flex items-start gap-2.5 ${
                            !n.isRead ? 'bg-indigo-500/5' : ''
                          }`}
                        >
                          <span
                            className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${
                              !n.isRead ? 'bg-indigo-400' : 'bg-slate-700'
                            }`}
                          />
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-bold text-slate-100 truncate">
                                {n.title}
                              </span>
                              <span className="text-[10px] text-slate-500 shrink-0">
                                {formatDateTime(n.createdAt)}
                              </span>
                            </div>
                            <p className="text-xs text-slate-300 mt-0.5 leading-relaxed">
                              {n.message}
                            </p>
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <Link
              to="/profile"
              className="flex items-center space-x-2 text-sm text-slate-300 hover:text-indigo-400 transition-colors"
            >
              <div className="h-8 w-8 rounded-full bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center text-indigo-400">
                <UserIcon size={16} />
              </div>
              <div className="hidden sm:flex flex-col">
                <span className="font-semibold leading-tight">{user.name}</span>
              </div>
              <Badge
                variant={user.role === 'admin' ? 'warning' : 'primary'}
                className="hidden md:inline-flex"
              >
                {user.role === 'admin' ? 'Admin' : 'Driver'}
              </Badge>
            </Link>
            <Button
              variant="outline"
              size="sm"
              onClick={handleLogout}
              className="flex items-center space-x-1.5 border-slate-700 text-slate-300 hover:bg-slate-800/80"
            >
              <LogOut size={14} />
              <span className="hidden sm:inline">Logout</span>
            </Button>
          </>
        ) : (
          <div className="space-x-3">
            <Link
              to="/login"
              className="text-sm font-medium text-slate-300 hover:text-indigo-400 transition-colors"
            >
              Login
            </Link>
            <Link to="/register">
              <Button size="sm">Register</Button>
            </Link>
          </div>
        )}
      </div>
    </nav>
  );
};

export default Navbar;
