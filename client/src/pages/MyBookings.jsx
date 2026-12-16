import React, { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import DashboardLayout from '../layouts/DashboardLayout';
import api from '../services/api';
import { useSocket } from '../context/SocketContext';
import Card from '../components/Card';
import Button from '../components/Button';
import Badge from '../components/Badge';
import Modal from '../components/Modal';
import Loader from '../components/Loader';
import EmptyState from '../components/EmptyState';
import {
  BOOKING_STATUS_META,
  CATEGORY_META,
  formatCurrency,
  formatDateTime,
} from '../constants/parking';
import {
  QrCode,
  Clock,
  CalendarCheck,
  Download,
  Copy,
  Check,
  PlusCircle,
  XCircle,
  MapPin,
  Receipt,
} from 'lucide-react';

const formatCountdown = (ms) => {
  if (ms <= 0) return '00:00';
  const totalSec = Math.ceil(ms / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
};

const MyBookings = () => {
  const { socket } = useSocket();
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('all');
  const [nowMs, setNowMs] = useState(Date.now());
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const [qrModalBooking, setQrModalBooking] = useState(null);
  const [extendModalBooking, setExtendModalBooking] = useState(null);
  const [extendHours, setExtendHours] = useState(1);
  const [extendMethod, setExtendMethod] = useState('upi');
  const [actionLoading, setActionLoading] = useState(false);
  const [copiedToken, setCopiedToken] = useState(false);

  const fetchBookings = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/reservations/my');
      setBookings(res.data.data || []);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load bookings');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchBookings();
  }, [fetchBookings]);

  // 1-second ticker for 5-minute cancellation window countdowns
  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  // Real-time reservation updates (e.g., gate check-in / check-out)
  useEffect(() => {
    if (!socket) return;
    const onUpdated = (updated) => {
      setBookings((prev) => prev.map((b) => (b._id === updated._id ? updated : b)));
      setQrModalBooking((prev) => (prev && prev._id === updated._id ? updated : prev));
    };
    socket.on('reservation:updated', onUpdated);
    return () => socket.off('reservation:updated', onUpdated);
  }, [socket]);

  const handleCancel = async (booking) => {
    setError('');
    setSuccessMsg('');
    setActionLoading(true);
    try {
      const res = await api.post(`/reservations/${booking._id}/cancel`);
      setBookings((prev) => prev.map((b) => (b._id === booking._id ? res.data.data : b)));
      setSuccessMsg(`Booking ${booking.bookingCode} cancelled and full refund initiated.`);
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to cancel reservation');
    } finally {
      setActionLoading(false);
    }
  };

  const handleExtend = async (e) => {
    e.preventDefault();
    if (!extendModalBooking) return;
    setError('');
    setSuccessMsg('');
    setActionLoading(true);
    try {
      const res = await api.post(`/reservations/${extendModalBooking._id}/extend`, {
        additionalHours: Number(extendHours),
        paymentMethod: extendMethod,
      });
      setBookings((prev) =>
        prev.map((b) => (b._id === extendModalBooking._id ? res.data.data : b))
      );
      setSuccessMsg(
        `Extended ${extendModalBooking.bookingCode} by ${extendHours} hour(s).`
      );
      setExtendModalBooking(null);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to extend booking');
    } finally {
      setActionLoading(false);
    }
  };

  const handleDownloadQR = (booking) => {
    const a = document.createElement('a');
    a.href = booking.qrCodeDataUrl;
    a.download = `ParkEase-${booking.bookingCode}.png`;
    a.click();
  };

  const handleCopyToken = (token) => {
    navigator.clipboard?.writeText(token);
    setCopiedToken(true);
    setTimeout(() => setCopiedToken(false), 1800);
  };

  const filteredBookings = bookings.filter((b) => {
    if (filter === 'all') return true;
    if (filter === 'active') return ['confirmed', 'checked_in'].includes(b.status);
    return b.status === filter;
  });

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-100">My Reservations</h1>
            <p className="text-slate-400 text-sm mt-1">
              View QR entry passes, extend active parking, or cancel within the 5-minute window
            </p>
          </div>
          <Link to="/explore">
            <Button>Find New Parking</Button>
          </Link>
        </div>

        <div className="flex flex-wrap gap-2">
          {[
            { id: 'all', label: 'All' },
            { id: 'active', label: 'Active' },
            { id: 'completed', label: 'Completed' },
            { id: 'cancelled', label: 'Cancelled' },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setFilter(tab.id)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
                filter === tab.id
                  ? 'bg-indigo-600/20 text-indigo-300 border-indigo-500/40'
                  : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-red-400 text-sm">
            {error}
          </div>
        )}
        {successMsg && (
          <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-sm">
            {successMsg}
          </div>
        )}

        {loading ? (
          <div className="py-16 flex justify-center">
            <Loader />
          </div>
        ) : filteredBookings.length === 0 ? (
          <EmptyState
            icon={CalendarCheck}
            title="No reservations found"
            description="Reserve a parking spot from the interactive map to receive your instant QR entry pass."
            action={
              <Link to="/explore">
                <Button>Explore Parking Lots</Button>
              </Link>
            }
          />
        ) : (
          <div className="space-y-4">
            {filteredBookings.map((booking) => {
              const statusMeta = BOOKING_STATUS_META[booking.status] || BOOKING_STATUS_META.confirmed;
              const catMeta = CATEGORY_META[booking.vehicleCategory];
              const cancelRemainingMs =
                new Date(booking.cancellationDeadline).getTime() - nowMs;
              const canCancel = booking.status === 'confirmed' && cancelRemainingMs > 0;
              const canExtend = ['confirmed', 'checked_in'].includes(booking.status);

              return (
                <Card key={booking._id} className="!p-5">
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
                    <div className="space-y-2.5 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-bold text-indigo-300 bg-indigo-500/10 border border-indigo-500/30 px-2.5 py-0.5 rounded-md">
                          {booking.bookingCode}
                        </span>
                        <Badge variant={statusMeta.badgeVariant}>{statusMeta.label}</Badge>
                        {catMeta && <Badge variant={catMeta.badgeVariant}>{catMeta.label}</Badge>}
                        {booking.extensionCount > 0 && (
                          <Badge variant="warning">Extended ×{booking.extensionCount}</Badge>
                        )}
                      </div>

                      <div>
                        <h3 className="text-lg font-bold text-slate-100">
                          {booking.lot?.name || 'Parking Facility'}
                        </h3>
                        <p className="text-xs text-slate-400 flex items-center gap-1 mt-0.5">
                          <MapPin size={12} />
                          <span>{booking.lot?.address}</span>
                        </p>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1 text-xs">
                        <div className="bg-slate-900/80 border border-slate-800 rounded-lg p-2.5">
                          <span className="text-slate-400 block">Slot</span>
                          <span className="font-mono font-bold text-slate-100 text-sm">
                            {booking.slot?.slotNumber || 'N/A'}
                          </span>
                        </div>
                        <div className="bg-slate-900/80 border border-slate-800 rounded-lg p-2.5">
                          <span className="text-slate-400 block">Vehicle</span>
                          <span className="font-mono font-semibold text-slate-200">
                            {booking.vehicleSnapshot?.plateNumber}
                          </span>
                        </div>
                        <div className="bg-slate-900/80 border border-slate-800 rounded-lg p-2.5">
                          <span className="text-slate-400 block">Window</span>
                          <span className="text-slate-200">
                            {formatDateTime(booking.startTime)} ({booking.durationHours}h)
                          </span>
                        </div>
                        <div className="bg-slate-900/80 border border-slate-800 rounded-lg p-2.5">
                          <span className="text-slate-400 block">Total Paid</span>
                          <span className="font-bold text-emerald-400 text-sm">
                            {formatCurrency(booking.totalAmount)}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row lg:flex-col items-stretch sm:items-center lg:items-end gap-2.5 shrink-0">
                      <Button
                        size="sm"
                        onClick={() => setQrModalBooking(booking)}
                        className="flex items-center justify-center gap-1.5"
                      >
                        <QrCode size={15} />
                        <span>View QR Pass</span>
                      </Button>

                      {canExtend && (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => {
                            setExtendHours(1);
                            setExtendModalBooking(booking);
                          }}
                          className="flex items-center justify-center gap-1.5"
                        >
                          <PlusCircle size={15} />
                          <span>Extend Booking</span>
                        </Button>
                      )}

                      {canCancel && (
                        <Button
                          size="sm"
                          variant="danger"
                          disabled={actionLoading}
                          onClick={() => handleCancel(booking)}
                          className="flex items-center justify-center gap-1.5"
                        >
                          <XCircle size={15} />
                          <span>Cancel ({formatCountdown(cancelRemainingMs)})</span>
                        </Button>
                      )}
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        )}

        {/* QR Pass & Payment Details Modal */}
        <Modal
          isOpen={Boolean(qrModalBooking)}
          onClose={() => setQrModalBooking(null)}
          title={`Booking Pass — ${qrModalBooking?.bookingCode || ''}`}
          size="md"
        >
          {qrModalBooking && (
            <div className="space-y-5">
              <div className="text-center space-y-3">
                <div className="bg-white p-4 rounded-2xl inline-block shadow-lg">
                  <img
                    src={qrModalBooking.qrCodeDataUrl}
                    alt={`QR for ${qrModalBooking.bookingCode}`}
                    className="w-48 h-48 mx-auto"
                  />
                </div>
                <p className="text-xs text-slate-400">
                  Scan this QR code at the parking gate for automated check-in and check-out
                </p>

                <div className="flex items-center justify-center gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => handleDownloadQR(qrModalBooking)}
                    className="flex items-center gap-1.5"
                  >
                    <Download size={14} />
                    <span>Download QR</span>
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => handleCopyToken(qrModalBooking.qrToken)}
                    className="flex items-center gap-1.5"
                  >
                    {copiedToken ? <Check size={14} className="text-emerald-400" /> : <Copy size={14} />}
                    <span>{copiedToken ? 'Copied!' : 'Copy QR Token'}</span>
                  </Button>
                </div>
              </div>

              <div className="rounded-xl bg-slate-900 border border-slate-800 p-4 space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-400">Check-in Time</span>
                  <span className="text-slate-200">{formatDateTime(qrModalBooking.checkInTime)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Check-out Time</span>
                  <span className="text-slate-200">{formatDateTime(qrModalBooking.checkOutTime)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Reserved Until</span>
                  <span className="text-slate-200">{formatDateTime(qrModalBooking.endTime)}</span>
                </div>
              </div>

              {qrModalBooking.paymentHistory?.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                    <Receipt size={13} />
                    <span>Payment History</span>
                  </h4>
                  <div className="space-y-1.5">
                    {qrModalBooking.paymentHistory.map((p, idx) => (
                      <div
                        key={idx}
                        className="flex items-center justify-between text-xs bg-slate-900/70 border border-slate-800 rounded-lg px-3 py-2"
                      >
                        <div>
                          <span className="font-semibold text-slate-200 capitalize">{p.type}</span>
                          <span className="text-slate-500 ml-2 font-mono">{p.transactionId}</span>
                        </div>
                        <span
                          className={
                            p.type === 'refund' ? 'text-amber-400 font-bold' : 'text-emerald-400 font-bold'
                          }
                        >
                          {p.type === 'refund' ? '-' : '+'}
                          {formatCurrency(p.amount)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </Modal>

        {/* Extend Booking Modal */}
        <Modal
          isOpen={Boolean(extendModalBooking)}
          onClose={() => setExtendModalBooking(null)}
          title={`Extend Booking ${extendModalBooking?.bookingCode || ''}`}
        >
          {extendModalBooking && (
            <form onSubmit={handleExtend} className="space-y-4">
              <div className="rounded-xl bg-slate-900 border border-slate-800 p-4 text-sm space-y-1">
                <div className="text-slate-400 text-xs">Current End Time</div>
                <div className="font-semibold text-slate-100">
                  {formatDateTime(extendModalBooking.endTime)}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1.5">
                    Additional Hours
                  </label>
                  <select
                    value={extendHours}
                    onChange={(e) => setExtendHours(Number(e.target.value))}
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-100"
                  >
                    {[1, 2, 3, 4, 6, 8, 12].map((h) => (
                      <option key={h} value={h}>
                        +{h} {h === 1 ? 'Hour' : 'Hours'}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1.5">
                    Payment Method
                  </label>
                  <select
                    value={extendMethod}
                    onChange={(e) => setExtendMethod(e.target.value)}
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-100"
                  >
                    <option value="upi">UPI Instant Pay</option>
                    <option value="card">Card</option>
                    <option value="wallet">ParkEase Wallet</option>
                  </select>
                </div>
              </div>

              <div className="flex items-center justify-between p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/25">
                <span className="text-sm text-slate-200 flex items-center gap-1.5">
                  <Clock size={16} className="text-emerald-400" />
                  Additional Charge ({extendHours}h × {formatCurrency(extendModalBooking.hourlyRate)})
                </span>
                <span className="text-lg font-bold text-emerald-400">
                  {formatCurrency(extendHours * extendModalBooking.hourlyRate)}
                </span>
              </div>

              <div className="flex justify-end gap-3">
                <Button variant="outline" onClick={() => setExtendModalBooking(null)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={actionLoading}>
                  {actionLoading ? 'Processing...' : 'Pay & Extend'}
                </Button>
              </div>
            </form>
          )}
        </Modal>
      </div>
    </DashboardLayout>
  );
};

export default MyBookings;
