import React from 'react';
import { NavLink } from 'react-router-dom';
import {
  MapPin,
  CalendarCheck,
  Car,
  User,
  BarChart3,
  Building2,
  QrCode,
  ClipboardList,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const Sidebar = ({ isOpen, onClose }) => {
  const { user } = useAuth();

  const driverLinks = [
    { name: 'Find Parking', path: '/explore', icon: MapPin },
    { name: 'My Bookings', path: '/bookings', icon: CalendarCheck },
    { name: 'My Vehicles', path: '/vehicles', icon: Car },
    { name: 'Profile', path: '/profile', icon: User },
  ];

  const adminLinks = [
    { name: 'Analytics', path: '/admin', icon: BarChart3, end: true },
    { name: 'Manage Lots & Slots', path: '/admin/lots', icon: Building2 },
    { name: 'QR Gate Scanner', path: '/admin/scanner', icon: QrCode },
    { name: 'All Reservations', path: '/admin/reservations', icon: ClipboardList },
  ];

  const renderLinks = (items) =>
    items.map((link) => {
      const Icon = link.icon;
      return (
        <NavLink
          key={link.path}
          to={link.path}
          end={link.end}
          onClick={onClose}
          className={({ isActive }) =>
            `flex items-center space-x-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-200 ${
              isActive
                ? 'bg-indigo-600/15 text-indigo-300 border border-indigo-500/30 shadow-sm'
                : 'text-slate-400 hover:bg-slate-800/50 hover:text-slate-200'
            }`
          }
        >
          <Icon size={18} />
          <span>{link.name}</span>
        </NavLink>
      );
    });

  return (
    <aside
      className={`fixed md:sticky top-[65px] left-0 h-[calc(100vh-65px)] w-64 glass border-r border-slate-800 transition-transform duration-300 z-30 md:translate-x-0 ${
        isOpen ? 'translate-x-0' : '-translate-x-full'
      }`}
    >
      <div className="p-5 flex flex-col h-full justify-between overflow-y-auto">
        <div className="space-y-6">
          {user?.role === 'admin' && (
            <div>
              <span className="text-[11px] font-bold text-amber-400/80 uppercase tracking-widest px-3 block mb-3">
                Administrator
              </span>
              <nav className="space-y-1">{renderLinks(adminLinks)}</nav>
            </div>
          )}

          <div>
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-widest px-3 block mb-3">
              {user?.role === 'admin' ? 'Driver View' : 'Parking Menu'}
            </span>
            <nav className="space-y-1">{renderLinks(driverLinks)}</nav>
          </div>
        </div>

        {user && (
          <div className="border-t border-slate-800/80 pt-4 px-3 space-y-1">
            <p className="text-xs font-semibold text-slate-300 truncate">{user.name}</p>
            <p className="text-xs text-slate-500 truncate">{user.email}</p>
            <p className="text-[11px] text-indigo-400/80 uppercase tracking-wider font-semibold pt-1">
              {user.role === 'admin' ? 'Facility Admin' : 'Registered Driver'}
            </p>
          </div>
        )}
      </div>
    </aside>
  );
};

export default Sidebar;
