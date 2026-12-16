import React, { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import DashboardLayout from '../../layouts/DashboardLayout';
import api from '../../services/api';
import { useSocket } from '../../context/SocketContext';
import Card from '../../components/Card';
import Badge from '../../components/Badge';
import Loader from '../../components/Loader';
import Button from '../../components/Button';
import { CATEGORY_META, formatCurrency } from '../../constants/parking';
import {
  IndianRupee,
  BarChart3,
  Activity,
  Building2,
  TrendingUp,
  MapPin,
  QrCode,
} from 'lucide-react';

const AdminAnalytics = () => {
  const { socket } = useSocket();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchAnalytics = useCallback(async () => {
    try {
      const res = await api.get('/analytics/overview');
      setData(res.data.data);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load analytics');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAnalytics();
  }, [fetchAnalytics]);

  useEffect(() => {
    if (!socket) return;
    const refresh = () => fetchAnalytics();
    socket.on('reservation:updated', refresh);
    socket.on('lot:availabilityUpdated', refresh);
    return () => {
      socket.off('reservation:updated', refresh);
      socket.off('lot:availabilityUpdated', refresh);
    };
  }, [socket, fetchAnalytics]);

  if (loading) {
    return (
      <DashboardLayout>
        <div className="py-24 flex justify-center">
          <Loader />
        </div>
      </DashboardLayout>
    );
  }

  const summary = data?.summary || {};
  const trend = data?.dailyTrend || [];
  const maxRevenue = Math.max(1, ...trend.map((d) => d.revenue));
  const categoryBreakdown = data?.categoryBreakdown || [];
  const popularLocations = data?.popularLocations || [];

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-100">Admin Operations & Analytics</h1>
            <p className="text-slate-400 text-sm mt-1">
              Real-time revenue, occupancy metrics, booking trends, and facility performance
            </p>
          </div>
          <div className="flex gap-2.5">
            <Link to="/admin/scanner">
              <Button variant="secondary" className="flex items-center gap-1.5">
                <QrCode size={16} />
                <span>QR Gate Scanner</span>
              </Button>
            </Link>
            <Link to="/admin/lots">
              <Button className="flex items-center gap-1.5">
                <Building2 size={16} />
                <span>Manage Lots</span>
              </Button>
            </Link>
          </div>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-red-400 text-sm">
            {error}
          </div>
        )}

        {/* Top KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <Card className="!p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                Total Revenue
              </span>
              <div className="h-9 w-9 rounded-lg bg-emerald-500/10 text-emerald-400 flex items-center justify-center">
                <IndianRupee size={18} />
              </div>
            </div>
            <div className="text-2xl font-extrabold text-slate-100 mt-3">
              {formatCurrency(summary.totalRevenue)}
            </div>
            <p className="text-xs text-slate-400 mt-1">
              Across {summary.totalBookings || 0} total bookings
            </p>
          </Card>

          <Card className="!p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                Occupancy Rate
              </span>
              <div className="h-9 w-9 rounded-lg bg-indigo-500/10 text-indigo-400 flex items-center justify-center">
                <Activity size={18} />
              </div>
            </div>
            <div className="text-2xl font-extrabold text-slate-100 mt-3">
              {summary.occupancyRate ?? 0}%
            </div>
            <p className="text-xs text-slate-400 mt-1">
              {(summary.occupied || 0) + (summary.reserved || 0)} utilized of {summary.totalSlots || 0} slots
            </p>
          </Card>

          <Card className="!p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                Active Reservations
              </span>
              <div className="h-9 w-9 rounded-lg bg-sky-500/10 text-sky-400 flex items-center justify-center">
                <TrendingUp size={18} />
              </div>
            </div>
            <div className="text-2xl font-extrabold text-slate-100 mt-3">
              {summary.activeBookings || 0}
            </div>
            <p className="text-xs text-slate-400 mt-1">
              {summary.checkedInNow || 0} currently parked inside
            </p>
          </Card>

          <Card className="!p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                Active Facilities
              </span>
              <div className="h-9 w-9 rounded-lg bg-amber-500/10 text-amber-400 flex items-center justify-center">
                <Building2 size={18} />
              </div>
            </div>
            <div className="text-2xl font-extrabold text-slate-100 mt-3">
              {summary.totalLots || 0}
            </div>
            <p className="text-xs text-slate-400 mt-1">
              {summary.available || 0} slots available right now
            </p>
          </Card>
        </div>

        {/* Charts & Breakdown */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Revenue & Booking Trends */}
          <div className="lg:col-span-7">
            <Card
              title="Revenue & Booking Trends"
              subtitle="Daily revenue aggregation over the past 14 days"
            >
              {trend.length === 0 ? (
                <p className="text-sm text-slate-400 py-10 text-center">
                  No booking trend data available yet.
                </p>
              ) : (
                <div className="space-y-4">
                  <div className="h-56 flex items-end gap-2 sm:gap-3 pt-6 px-1">
                    {trend.map((day) => {
                      const heightPct = Math.max(8, Math.round((day.revenue / maxRevenue) * 100));
                      return (
                        <div
                          key={day.date}
                          className="flex-1 flex flex-col items-center justify-end h-full group"
                        >
                          <div className="text-[10px] text-slate-400 opacity-0 group-hover:opacity-100 transition-opacity mb-1 whitespace-nowrap">
                            {formatCurrency(day.revenue)}
                          </div>
                          <div
                            style={{ height: `${heightPct}%` }}
                            className="w-full max-w-[38px] rounded-t-lg bg-gradient-to-t from-indigo-600 to-emerald-400 hover:brightness-110 transition-all"
                            title={`${day.date}: ${formatCurrency(day.revenue)} (${day.bookings} bookings)`}
                          />
                          <div className="text-[10px] text-slate-500 mt-2 truncate max-w-full">
                            {day.date.slice(5)}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </Card>
          </div>

          {/* Slot Status & Category Breakdown */}
          <div className="lg:col-span-5 space-y-6">
            <Card title="Live Slot Distribution" subtitle="Current facility capacity across all lots">
              <div className="space-y-3">
                {[
                  { label: 'Available', count: summary.available || 0, color: 'bg-emerald-500' },
                  { label: 'Occupied', count: summary.occupied || 0, color: 'bg-rose-500' },
                  { label: 'Reserved', count: summary.reserved || 0, color: 'bg-amber-500' },
                  { label: 'Maintenance', count: summary.maintenance || 0, color: 'bg-slate-500' },
                ].map((item) => {
                  const pct = summary.totalSlots
                    ? Math.round((item.count / summary.totalSlots) * 100)
                    : 0;
                  return (
                    <div key={item.label} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="text-slate-300 font-medium">{item.label}</span>
                        <span className="text-slate-400">
                          {item.count} ({pct}%)
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${item.color}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </Card>

            <Card title="Revenue by Vehicle Category">
              <div className="space-y-2.5">
                {categoryBreakdown.length === 0 ? (
                  <p className="text-xs text-slate-400">No category revenue yet.</p>
                ) : (
                  categoryBreakdown.map((cat) => {
                    const meta = CATEGORY_META[cat.category] || CATEGORY_META['four-wheeler'];
                    return (
                      <div
                        key={cat.category}
                        className="flex items-center justify-between p-2.5 rounded-lg bg-slate-900/70 border border-slate-800"
                      >
                        <div className="flex items-center gap-2.5">
                          <Badge variant={meta.badgeVariant}>{meta.label}</Badge>
                          <span className="text-xs text-slate-400">
                            {cat.bookings} bookings • avg {cat.avgDuration}h
                          </span>
                        </div>
                        <span className="font-bold text-sm text-emerald-400">
                          {formatCurrency(cat.revenue)}
                        </span>
                      </div>
                    );
                  })
                )}
              </div>
            </Card>
          </div>
        </div>

        {/* Popular Parking Locations */}
        <Card
          title="Popular Parking Locations"
          subtitle="Ranked by total bookings and revenue (MongoDB Aggregation)"
        >
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-800 text-xs uppercase text-slate-400">
                  <th className="py-3 px-4">Facility</th>
                  <th className="py-3 px-4">City</th>
                  <th className="py-3 px-4">Total Bookings</th>
                  <th className="py-3 px-4">Active Now</th>
                  <th className="py-3 px-4 text-right">Revenue</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {popularLocations.map((loc) => (
                  <tr key={loc._id} className="hover:bg-slate-900/50">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-100 flex items-center gap-1.5">
                        <MapPin size={14} className="text-indigo-400" />
                        <span>{loc.name}</span>
                      </div>
                      <div className="text-xs text-slate-500">{loc.address}</div>
                    </td>
                    <td className="py-3 px-4 text-slate-300">{loc.city}</td>
                    <td className="py-3 px-4 font-semibold text-slate-200">{loc.bookings}</td>
                    <td className="py-3 px-4">
                      <Badge variant={loc.activeCount > 0 ? 'success' : 'secondary'}>
                        {loc.activeCount} active
                      </Badge>
                    </td>
                    <td className="py-3 px-4 text-right font-bold text-emerald-400">
                      {formatCurrency(loc.revenue)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    </DashboardLayout>
  );
};

export default AdminAnalytics;
