import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import DashboardLayout from '../layouts/DashboardLayout';
import api from '../services/api';
import { useSocket } from '../context/SocketContext';
import Card from '../components/Card';
import Button from '../components/Button';
import Badge from '../components/Badge';
import Modal from '../components/Modal';
import Input from '../components/Input';
import Select from '../components/Select';
import Loader from '../components/Loader';
import {
  CATEGORY_META,
  SLOT_STATUS_META,
  formatCurrency,
  formatDateTime,
} from '../constants/parking';
import {
  ArrowLeft,
  MapPin,
  Clock,
  CheckCircle2,
  CreditCard,
  Car,
  Plus,
  QrCode,
  ShieldCheck,
} from 'lucide-react';

const LotDetail = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { socket, joinLot, leaveLot } = useSocket();

  const [lot, setLot] = useState(null);
  const [vehicles, setVehicles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [selectedCategory, setSelectedCategory] = useState('all');
  const [selectedSlot, setSelectedSlot] = useState(null);
  const [selectedVehicleId, setSelectedVehicleId] = useState('');
  const [durationHours, setDurationHours] = useState(2);
  const [paymentMethod, setPaymentMethod] = useState('upi');
  const [bookingLoading, setBookingLoading] = useState(false);

  const [confirmedReservation, setConfirmedReservation] = useState(null);
  const [quickVehicleOpen, setQuickVehicleOpen] = useState(false);
  const [quickVehicle, setQuickVehicle] = useState({
    plateNumber: '',
    make: '',
    model: '',
    color: 'Silver',
    category: 'four-wheeler',
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [lotRes, vehRes] = await Promise.all([
        api.get(`/lots/${id}`),
        api.get('/vehicles'),
      ]);
      const lotData = lotRes.data.data;
      const vehData = vehRes.data.data || [];
      setLot(lotData);
      setVehicles(vehData);
      const defaultVeh = vehData.find((v) => v.isDefault) || vehData[0];
      if (defaultVeh) setSelectedVehicleId(defaultVeh._id);
    } catch (err) {
      setError(err.response?.data?.message || 'Could not load parking lot details');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Real-time Socket.IO subscription for this specific parking lot
  useEffect(() => {
    if (!socket || !id) return;
    joinLot(id);

    const onSlotUpdated = (payload) => {
      if (payload.lotId !== id || !payload.slot) return;
      setLot((prev) => {
        if (!prev) return prev;
        const exists = prev.slots?.some((s) => s._id === payload.slot._id);
        const updatedSlots = exists
          ? prev.slots.map((s) => (s._id === payload.slot._id ? payload.slot : s))
          : [...(prev.slots || []), payload.slot];
        return { ...prev, slots: updatedSlots };
      });
      setSelectedSlot((prev) =>
        prev && prev._id === payload.slot._id && payload.slot.status !== 'available'
          ? null
          : prev
      );
    };

    const onAvailability = (payload) => {
      if (payload.lotId !== id) return;
      setLot((prev) =>
        prev
          ? {
              ...prev,
              totalSlots: payload.totalSlots,
              availableSlots: payload.availableSlots,
              reservedSlots: payload.reservedSlots,
              occupiedSlots: payload.occupiedSlots,
              maintenanceSlots: payload.maintenanceSlots,
              byCategory: payload.byCategory,
            }
          : prev
      );
    };

    socket.on('slot:updated', onSlotUpdated);
    socket.on('lot:availabilityUpdated', onAvailability);

    return () => {
      leaveLot(id);
      socket.off('slot:updated', onSlotUpdated);
      socket.off('lot:availabilityUpdated', onAvailability);
    };
  }, [socket, id, joinLot, leaveLot]);

  const selectedVehicle = useMemo(
    () => vehicles.find((v) => v._id === selectedVehicleId) || null,
    [vehicles, selectedVehicleId]
  );

  const filteredSlots = useMemo(() => {
    if (!lot?.slots) return [];
    if (selectedCategory === 'all') return lot.slots;
    return lot.slots.filter((s) => s.category === selectedCategory);
  }, [lot, selectedCategory]);

  const isSlotCompatibleWithVehicle = (slot) => {
    if (!selectedVehicle) return true;
    if (selectedVehicle.category === slot.category) return true;
    if (
      slot.category === 'valet' &&
      ['four-wheeler', 'ev', 'valet'].includes(selectedVehicle.category)
    ) {
      return true;
    }
    return false;
  };

  const estimatedTotal = useMemo(() => {
    if (!lot || !selectedSlot) return 0;
    const rate = lot.pricing?.[selectedSlot.category] || 50;
    return rate * Number(durationHours || 1);
  }, [lot, selectedSlot, durationHours]);

  const handleQuickAddVehicle = async (e) => {
    e.preventDefault();
    setError('');
    try {
      const res = await api.post('/vehicles', { ...quickVehicle, isDefault: vehicles.length === 0 });
      const created = res.data.data;
      setVehicles((prev) => [created, ...prev]);
      setSelectedVehicleId(created._id);
      setQuickVehicleOpen(false);
      setQuickVehicle({
        plateNumber: '',
        make: '',
        model: '',
        color: 'Silver',
        category: 'four-wheeler',
      });
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to register vehicle');
    }
  };

  const handleConfirmBooking = async () => {
    if (!selectedSlot || !selectedVehicleId) {
      setError('Please select an available slot and a vehicle.');
      return;
    }

    setError('');
    setBookingLoading(true);
    try {
      const res = await api.post('/reservations', {
        lotId: lot._id,
        slotId: selectedSlot._id,
        vehicleId: selectedVehicleId,
        durationHours: Number(durationHours),
        paymentMethod,
      });
      setConfirmedReservation(res.data.data);
      setSelectedSlot(null);
    } catch (err) {
      setError(err.response?.data?.message || 'Reservation failed. Please try another slot.');
    } finally {
      setBookingLoading(false);
    }
  };

  if (loading) {
    return (
      <DashboardLayout>
        <div className="py-24 flex justify-center">
          <Loader />
        </div>
      </DashboardLayout>
    );
  }

  if (!lot) {
    return (
      <DashboardLayout>
        <div className="space-y-4">
          <Link to="/explore" className="inline-flex items-center gap-2 text-sm text-indigo-400">
            <ArrowLeft size={16} /> Back to Parking Map
          </Link>
          <Card>
            <p className="text-red-400">{error || 'Parking lot not found.'}</p>
          </Card>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <Link
              to="/explore"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-400 hover:text-indigo-300 mb-2"
            >
              <ArrowLeft size={14} />
              <span>Back to Map & Search</span>
            </Link>
            <h1 className="text-2xl font-bold text-slate-100">{lot.name}</h1>
            <p className="text-sm text-slate-400 flex items-center gap-1.5 mt-1">
              <MapPin size={14} className="text-indigo-400" />
              <span>
                {lot.address}, {lot.city}
              </span>
              <span className="text-slate-600">•</span>
              <Clock size={14} className="text-emerald-400" />
              <span>{lot.operatingHours}</span>
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Badge variant={lot.availableSlots > 0 ? 'success' : 'danger'}>
              {lot.availableSlots} / {lot.totalSlots} Slots Available
            </Badge>
          </div>
        </div>

        {/* Pricing & Amenities Bar */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {['two-wheeler', 'four-wheeler', 'ev', 'valet'].map((cat) => {
            const meta = CATEGORY_META[cat];
            const stats = lot.byCategory?.[cat] || { available: 0, total: 0 };
            return (
              <Card key={cat} className="!p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-400">{meta.label}</span>
                  <Badge variant={meta.badgeVariant}>{meta.shortLabel}</Badge>
                </div>
                <div className="text-xl font-bold text-slate-100 mt-2">
                  {formatCurrency(lot.pricing?.[cat])}
                  <span className="text-xs font-normal text-slate-400">/hr</span>
                </div>
                <div className="text-xs text-emerald-400 mt-1">
                  {stats.available} of {stats.total} free
                </div>
              </Card>
            );
          })}
        </div>

        {error && (
          <div className="p-3.5 rounded-lg bg-red-500/10 border border-red-500/30 text-red-300 text-sm">
            {error}
          </div>
        )}

        {/* Main Workspace: Live Slot Matrix + Booking Checkout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Slot Grid */}
          <div className="lg:col-span-7 space-y-4">
            <Card
              title="Live Parking Slot Map"
              subtitle="Click any available green slot to reserve in real time"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
                <div className="flex flex-wrap gap-1.5">
                  {['all', 'two-wheeler', 'four-wheeler', 'ev', 'valet'].map((cat) => (
                    <button
                      key={cat}
                      onClick={() => setSelectedCategory(cat)}
                      className={`px-3 py-1 rounded-full text-xs font-semibold border transition-colors ${
                        selectedCategory === cat
                          ? 'bg-indigo-600/20 text-indigo-300 border-indigo-500/40'
                          : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-slate-200'
                      }`}
                    >
                      {cat === 'all' ? 'All Slots' : CATEGORY_META[cat].label}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-400">
                  {Object.entries(SLOT_STATUS_META).map(([key, meta]) => (
                    <span key={key} className="flex items-center gap-1.5">
                      <span className={`w-2.5 h-2.5 rounded-full ${meta.dotClass}`} />
                      {meta.label}
                    </span>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-3">
                {filteredSlots.map((slot) => {
                  const statusMeta = SLOT_STATUS_META[slot.status] || SLOT_STATUS_META.available;
                  const catMeta = CATEGORY_META[slot.category];
                  const isAvailable = slot.status === 'available';
                  const compatible = isSlotCompatibleWithVehicle(slot);
                  const isSelected = selectedSlot?._id === slot._id;

                  return (
                    <button
                      key={slot._id}
                      type="button"
                      disabled={!isAvailable}
                      onClick={() => {
                        setError('');
                        setSelectedSlot(slot);
                      }}
                      className={`relative rounded-xl border p-3 text-left transition-all ${
                        isSelected
                          ? 'bg-indigo-600/25 border-indigo-400 ring-2 ring-indigo-400/50 text-white'
                          : statusMeta.cardClass
                      } ${!isAvailable ? 'opacity-65 cursor-not-allowed' : 'cursor-pointer'} ${
                        isAvailable && selectedVehicle && !compatible ? 'opacity-50' : ''
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono font-bold text-sm">{slot.slotNumber}</span>
                        <span className={`w-2 h-2 rounded-full ${statusMeta.dotClass}`} />
                      </div>
                      <div className="text-[11px] opacity-80 mt-1">{catMeta?.shortLabel}</div>
                      <div className="text-[10px] opacity-65">{slot.floor}</div>
                    </button>
                  );
                })}
              </div>
            </Card>
          </div>

          {/* Reservation Checkout Panel */}
          <div className="lg:col-span-5">
            <Card
              title="Reservation Summary"
              subtitle="Instant booking with QR entry pass & 5-min free cancellation"
            >
              <div className="space-y-4">
                {/* Vehicle Selection */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-sm font-medium text-slate-300">Select Vehicle</label>
                    <button
                      type="button"
                      onClick={() => setQuickVehicleOpen(true)}
                      className="text-xs font-semibold text-indigo-400 hover:text-indigo-300 flex items-center gap-1"
                    >
                      <Plus size={13} />
                      <span>Add Vehicle</span>
                    </button>
                  </div>

                  {vehicles.length === 0 ? (
                    <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 text-xs text-amber-300 flex items-center justify-between">
                      <span>No vehicles added yet.</span>
                      <Button size="sm" onClick={() => setQuickVehicleOpen(true)}>
                        Add Now
                      </Button>
                    </div>
                  ) : (
                    <select
                      value={selectedVehicleId}
                      onChange={(e) => setSelectedVehicleId(e.target.value)}
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2.5 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    >
                      {vehicles.map((v) => (
                        <option key={v._id} value={v._id}>
                          {v.plateNumber} — {v.make} {v.model} ({CATEGORY_META[v.category]?.shortLabel})
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                {/* Selected Slot Info */}
                <div className="rounded-xl bg-slate-900/90 border border-slate-800 p-4">
                  {selectedSlot ? (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs text-slate-400">Selected Slot</span>
                        <Badge variant={CATEGORY_META[selectedSlot.category]?.badgeVariant}>
                          {CATEGORY_META[selectedSlot.category]?.label}
                        </Badge>
                      </div>
                      <div className="text-lg font-bold text-slate-100 font-mono">
                        {selectedSlot.slotNumber}{' '}
                        <span className="text-xs font-sans font-normal text-slate-400">
                          ({selectedSlot.floor} • {selectedSlot.zone})
                        </span>
                      </div>
                      {!isSlotCompatibleWithVehicle(selectedSlot) && (
                        <p className="text-xs text-amber-400">
                          Note: Your selected vehicle ({selectedVehicle?.category}) does not match this{' '}
                          {selectedSlot.category} slot. Choose a matching slot or vehicle.
                        </p>
                      )}
                    </div>
                  ) : (
                    <div className="text-sm text-slate-400 text-center py-2">
                      Select an available slot from the grid on the left
                    </div>
                  )}
                </div>

                {/* Duration & Payment Method */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-400 mb-1.5">
                      Duration (Hours)
                    </label>
                    <select
                      value={durationHours}
                      onChange={(e) => setDurationHours(Number(e.target.value))}
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    >
                      {[1, 2, 3, 4, 6, 8, 12, 24].map((h) => (
                        <option key={h} value={h}>
                          {h} {h === 1 ? 'Hour' : 'Hours'}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-400 mb-1.5">
                      Payment Method
                    </label>
                    <select
                      value={paymentMethod}
                      onChange={(e) => setPaymentMethod(e.target.value)}
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    >
                      <option value="upi">UPI Instant Pay</option>
                      <option value="card">Credit / Debit Card</option>
                      <option value="wallet">ParkEase Wallet</option>
                    </select>
                  </div>
                </div>

                {/* Price Breakdown */}
                <div className="rounded-xl bg-slate-900/60 border border-slate-800 p-4 space-y-2 text-sm">
                  <div className="flex justify-between text-slate-400">
                    <span>Hourly Rate</span>
                    <span>
                      {selectedSlot
                        ? formatCurrency(lot.pricing?.[selectedSlot.category])
                        : '—'}
                    </span>
                  </div>
                  <div className="flex justify-between text-slate-400">
                    <span>Duration</span>
                    <span>{durationHours} hrs</span>
                  </div>
                  <div className="border-t border-slate-800 pt-2 flex justify-between font-bold text-base text-slate-100">
                    <span>Total Payable</span>
                    <span className="text-emerald-400">{formatCurrency(estimatedTotal)}</span>
                  </div>
                </div>

                <div className="flex items-start gap-2 text-xs text-slate-400 bg-indigo-500/5 border border-indigo-500/20 rounded-lg p-3">
                  <ShieldCheck size={16} className="text-indigo-400 shrink-0 mt-0.5" />
                  <span>
                    Free full-refund cancellation available for 5 minutes after booking confirmation.
                  </span>
                </div>

                <Button
                  className="w-full py-3 flex items-center justify-center gap-2"
                  disabled={
                    bookingLoading ||
                    !selectedSlot ||
                    !selectedVehicleId ||
                    !isSlotCompatibleWithVehicle(selectedSlot)
                  }
                  onClick={handleConfirmBooking}
                >
                  <CreditCard size={18} />
                  <span>
                    {bookingLoading
                      ? 'Processing Payment...'
                      : `Pay ${formatCurrency(estimatedTotal)} & Reserve`}
                  </span>
                </Button>
              </div>
            </Card>
          </div>
        </div>

        {/* Quick Add Vehicle Modal */}
        <Modal
          isOpen={quickVehicleOpen}
          onClose={() => setQuickVehicleOpen(false)}
          title="Quick Add Vehicle"
        >
          <form onSubmit={handleQuickAddVehicle} className="space-y-4">
            <Input
              label="Plate Number"
              placeholder="KA-01-XY-9999"
              value={quickVehicle.plateNumber}
              onChange={(e) =>
                setQuickVehicle({ ...quickVehicle, plateNumber: e.target.value.toUpperCase() })
              }
              required
            />
            <div className="grid grid-cols-2 gap-3">
              <Input
                label="Make"
                placeholder="Hyundai"
                value={quickVehicle.make}
                onChange={(e) => setQuickVehicle({ ...quickVehicle, make: e.target.value })}
                required
              />
              <Input
                label="Model"
                placeholder="i20"
                value={quickVehicle.model}
                onChange={(e) => setQuickVehicle({ ...quickVehicle, model: e.target.value })}
                required
              />
            </div>
            <Select
              label="Category"
              value={quickVehicle.category}
              onChange={(e) => setQuickVehicle({ ...quickVehicle, category: e.target.value })}
              options={[
                { value: 'four-wheeler', label: 'Four-Wheeler' },
                { value: 'two-wheeler', label: 'Two-Wheeler' },
                { value: 'ev', label: 'EV' },
                { value: 'valet', label: 'Valet' },
              ]}
            />
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setQuickVehicleOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Save Vehicle</Button>
            </div>
          </form>
        </Modal>

        {/* Booking Confirmed + QR Pass Modal */}
        <Modal
          isOpen={Boolean(confirmedReservation)}
          onClose={() => setConfirmedReservation(null)}
          title="Reservation Confirmed!"
        >
          {confirmedReservation && (
            <div className="space-y-5 text-center">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/15 text-emerald-400 text-xs font-semibold">
                <CheckCircle2 size={15} />
                <span>Booking {confirmedReservation.bookingCode} Active</span>
              </div>

              <div className="bg-white p-4 rounded-2xl inline-block shadow-lg">
                <img
                  src={confirmedReservation.qrCodeDataUrl}
                  alt={`QR Code for ${confirmedReservation.bookingCode}`}
                  className="w-48 h-48 mx-auto"
                />
              </div>

              <div className="text-left rounded-xl bg-slate-900 border border-slate-800 p-4 space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-slate-400">Facility</span>
                  <span className="font-semibold text-slate-100">{confirmedReservation.lot?.name}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Slot</span>
                  <span className="font-mono font-bold text-indigo-400">
                    {confirmedReservation.slot?.slotNumber}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Vehicle</span>
                  <span className="font-mono text-slate-200">
                    {confirmedReservation.vehicleSnapshot?.plateNumber}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Valid Until</span>
                  <span className="text-slate-200">{formatDateTime(confirmedReservation.endTime)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Amount Paid</span>
                  <span className="font-bold text-emerald-400">
                    {formatCurrency(confirmedReservation.totalAmount)}
                  </span>
                </div>
              </div>

              <div className="flex gap-3">
                <Button
                  variant="outline"
                  className="flex-1"
                  onClick={() => setConfirmedReservation(null)}
                >
                  Stay on Lot
                </Button>
                <Button
                  className="flex-1 flex items-center justify-center gap-2"
                  onClick={() => navigate('/bookings')}
                >
                  <QrCode size={16} />
                  <span>Go to My Bookings</span>
                </Button>
              </div>
            </div>
          )}
        </Modal>
      </div>
    </DashboardLayout>
  );
};

export default LotDetail;
