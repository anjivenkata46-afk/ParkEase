import React, { useEffect, useState, useCallback } from 'react';
import DashboardLayout from '../../layouts/DashboardLayout';
import api from '../../services/api';
import Card from '../../components/Card';
import Badge from '../../components/Badge';
import Button from '../../components/Button';
import Loader from '../../components/Loader';
import { BOOKING_STATUS_META, CATEGORY_META, formatCurrency, formatDateTime } from '../../constants/parking';
import { Search, LogIn, LogOut, XCircle } from 'lucide-react';

const AdminReservations = () => {
  const [reservations, setReservations] = useState([]);
  const [lots, setLots] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [lotFilter, setLotFilter] = useState('all');
  const [error, setError] = useState('');

  const fetchAll = useCallback(async () => {
    setLoading(true);
    try {
      const [resvRes, lotsRes] = await Promise.all([
        api.get('/reservations', {
          params: {
            status: statusFilter,
            lotId: lotFilter,
            search: search.trim() || undefined,
          },
        }),
        api.get('/lots', { params: { includeInactive: 'true' } }),
      ]);
      setReservations(resvRes.data.data || []);
      setLots(lotsRes.data.data || []);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load reservations');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, lotFilter, search]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  const handleGateAction = async (booking, action) => {
    try {
      await api.post('/reservations/verify-qr', {
        qrPayload: booking.qrToken,
        action,
      });
      await fetchAll();
    } catch (err) {
      setError(err.response?.data?.message || 'Action failed');
    }
  };

  const handleAdminCancel = async (bookingId) => {
    try {
      await api.post(`/reservations/${bookingId}/cancel`);
      await fetchAll();
    } catch (err) {
      setError(err.response?.data?.message || 'Cancel failed');
    }
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-100">All Reservations</h1>
          <p className="text-slate-400 text-sm mt-1">
            Monitor facility bookings, check-in status, and payment records across all lots
          </p>
        </div>

        <Card className="!p-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="relative">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search booking code or plate..."
                className="w-full bg-slate-900 border border-slate-700 rounded-lg pl-9 pr-3 py-2 text-sm text-slate-100"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-100"
            >
              <option value="all">All Statuses</option>
              <option value="confirmed">Confirmed</option>
              <option value="checked_in">Checked In</option>
              <option value="completed">Completed</option>
              <option value="cancelled">Cancelled</option>
            </select>

            <select
              value={lotFilter}
              onChange={(e) => setLotFilter(e.target.value)}
              className="bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-100"
            >
              <option value="all">All Parking Lots</option>
              {lots.map((l) => (
                <option key={l._id} value={l._id}>
                  {l.name}
                </option>
              ))}
            </select>
          </div>
        </Card>

        {error && (
          <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-red-400 text-sm">
            {error}
          </div>
        )}

        <Card className="!p-0 overflow-hidden">
          {loading ? (
            <div className="py-16 flex justify-center">
              <Loader />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-800 bg-slate-900/60 text-xs uppercase text-slate-400">
                    <th className="py-3.5 px-4">Booking</th>
                    <th className="py-3.5 px-4">Driver & Vehicle</th>
                    <th className="py-3.5 px-4">Lot & Slot</th>
                    <th className="py-3.5 px-4">Schedule</th>
                    <th className="py-3.5 px-4">Amount</th>
                    <th className="py-3.5 px-4">Status</th>
                    <th className="py-3.5 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {reservations.map((r) => {
                    const statusMeta = BOOKING_STATUS_META[r.status];
                    const catMeta = CATEGORY_META[r.vehicleCategory];
                    return (
                      <tr key={r._id} className="hover:bg-slate-900/40">
                        <td className="py-3.5 px-4">
                          <div className="font-mono font-bold text-indigo-300">{r.bookingCode}</div>
                          <div className="text-[11px] text-slate-500">{catMeta?.shortLabel}</div>
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="font-medium text-slate-100">{r.user?.name}</div>
                          <div className="text-xs font-mono text-slate-400">
                            {r.vehicleSnapshot?.plateNumber}
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="text-slate-200">{r.lot?.name}</div>
                          <div className="text-xs font-mono text-emerald-400">
                            Slot {r.slot?.slotNumber}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-xs text-slate-300">
                          <div>{formatDateTime(r.startTime)}</div>
                          <div className="text-slate-500">{r.durationHours}h</div>
                        </td>
                        <td className="py-3.5 px-4 font-bold text-emerald-400">
                          {formatCurrency(r.totalAmount)}
                        </td>
                        <td className="py-3.5 px-4">
                          <Badge variant={statusMeta?.badgeVariant}>{statusMeta?.label}</Badge>
                        </td>
                        <td className="py-3.5 px-4 text-right space-x-1.5 whitespace-nowrap">
                          {r.status === 'confirmed' && (
                            <>
                              <Button
                                size="sm"
                                variant="success"
                                onClick={() => handleGateAction(r, 'check_in')}
                                title="Check In"
                              >
                                <LogIn size={13} />
                              </Button>
                              <Button
                                size="sm"
                                variant="danger"
                                onClick={() => handleAdminCancel(r._id)}
                                title="Cancel"
                              >
                                <XCircle size={13} />
                              </Button>
                            </>
                          )}
                          {r.status === 'checked_in' && (
                            <Button
                              size="sm"
                              onClick={() => handleGateAction(r, 'check_out')}
                              title="Check Out"
                            >
                              <LogOut size={13} />
                            </Button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
    </DashboardLayout>
  );
};

export default AdminReservations;
