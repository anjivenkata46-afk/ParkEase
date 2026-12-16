import React, { useEffect, useState, useCallback, useMemo } from 'react';
import jsQR from 'jsqr';
import DashboardLayout from '../../layouts/DashboardLayout';
import api from '../../services/api';
import Card from '../../components/Card';
import Button from '../../components/Button';
import Badge from '../../components/Badge';
import Input from '../../components/Input';
import Modal from '../../components/Modal';
import { BOOKING_STATUS_META, CATEGORY_META, formatCurrency, formatDateTime } from '../../constants/parking';
import {
  QrCode,
  Upload,
  CheckCircle2,
  LogIn,
  LogOut,
  ScanLine,
  Sparkles,
  Download,
  Copy,
  Check,
} from 'lucide-react';

const AdminScanner = () => {
  const [qrInput, setQrInput] = useState('');
  const [actionMode, setActionMode] = useState('auto');
  const [processing, setProcessing] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [activeBookings, setActiveBookings] = useState([]);

  // QR Generator state
  const [customers, setCustomers] = useState([]);
  const [lots, setLots] = useState([]);
  const [selectedLotDetail, setSelectedLotDetail] = useState(null);
  const [genForm, setGenForm] = useState({
    userId: '',
    lotId: '',
    slotId: '',
    plateNumber: '',
    durationHours: 2,
    autoCheckIn: false,
  });
  const [generating, setGenerating] = useState(false);
  const [generatedPass, setGeneratedPass] = useState(null);
  const [qrPreviewBooking, setQrPreviewBooking] = useState(null);
  const [copiedToken, setCopiedToken] = useState(false);

  const loadInitialData = useCallback(async () => {
    try {
      const [resvRes, custRes, lotsRes] = await Promise.all([
        api.get('/reservations'),
        api.get('/auth/customers'),
        api.get('/lots'),
      ]);
      const items = (resvRes.data.data || []).filter((r) =>
        ['confirmed', 'checked_in'].includes(r.status)
      );
      setActiveBookings(items);
      setCustomers(custRes.data.data || []);
      const lotList = lotsRes.data.data || [];
      setLots(lotList);

      if (lotList.length > 0) {
        setGenForm((prev) => (prev.lotId ? prev : { ...prev, lotId: lotList[0]._id }));
      }
    } catch {
      // ignore initial load errors cleanly
    }
  }, []);

  const loadActiveBookings = useCallback(async () => {
    try {
      const res = await api.get('/reservations');
      const items = (res.data.data || []).filter((r) =>
        ['confirmed', 'checked_in'].includes(r.status)
      );
      setActiveBookings(items);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    loadInitialData();
  }, [loadInitialData]);

  useEffect(() => {
    if (!genForm.lotId) {
      setSelectedLotDetail(null);
      return;
    }
    api
      .get(`/lots/${genForm.lotId}`)
      .then((res) => {
        const lotData = res.data.data;
        setSelectedLotDetail(lotData);
        const firstAvail = (lotData?.slots || []).find((s) => s.status === 'available');
        setGenForm((prev) => ({
          ...prev,
          slotId: firstAvail?._id || '',
        }));
      })
      .catch(() => setSelectedLotDetail(null));
  }, [genForm.lotId]);

  const availableSlots = useMemo(
    () => (selectedLotDetail?.slots || []).filter((s) => s.status === 'available'),
    [selectedLotDetail]
  );

  const submitVerification = async (payloadValue, overrideAction = actionMode) => {
    if (!payloadValue?.trim()) {
      setError('Enter or scan a QR token or booking code');
      return;
    }
    setError('');
    setResult(null);
    setProcessing(true);
    try {
      const res = await api.post('/reservations/verify-qr', {
        qrPayload: payloadValue.trim(),
        action: overrideAction,
      });
      setResult(res.data);
      setQrInput('');
      if (generatedPass && res.data.data?._id === generatedPass._id) {
        setGeneratedPass(res.data.data);
      }
      if (qrPreviewBooking && res.data.data?._id === qrPreviewBooking._id) {
        setQrPreviewBooking(res.data.data);
      }
      await loadActiveBookings();
      if (genForm.lotId) {
        const lotRes = await api.get(`/lots/${genForm.lotId}`);
        setSelectedLotDetail(lotRes.data.data);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'QR verification failed');
    } finally {
      setProcessing(false);
    }
  };

  const handleGenerateQR = async (e) => {
    e.preventDefault();
    setError('');
    setGenerating(true);
    try {
      const res = await api.post('/reservations/admin-qr', {
        lotId: genForm.lotId,
        slotId: genForm.slotId || undefined,
        userId: genForm.userId || undefined,
        plateNumber: genForm.plateNumber.trim() || undefined,
        durationHours: Number(genForm.durationHours),
        autoCheckIn: genForm.autoCheckIn,
      });
      setGeneratedPass(res.data.data);
      await loadActiveBookings();
      if (genForm.lotId) {
        const lotRes = await api.get(`/lots/${genForm.lotId}`);
        const lotData = lotRes.data.data;
        setSelectedLotDetail(lotData);
        const nextAvail = (lotData?.slots || []).find((s) => s.status === 'available');
        setGenForm((prev) => ({ ...prev, slotId: nextAvail?._id || '', plateNumber: '' }));
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to generate Check-In QR');
    } finally {
      setGenerating(false);
    }
  };

  const handleImageUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');

    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0);
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const decoded = jsQR(imageData.data, imageData.width, imageData.height);
      if (decoded?.data) {
        setQrInput(decoded.data);
        submitVerification(decoded.data);
      } else {
        setError('Could not detect a valid QR code in the uploaded image.');
      }
    };
    img.onerror = () => setError('Invalid image file.');
    img.src = URL.createObjectURL(file);
  };

  const handleDownloadQR = (booking) => {
    const a = document.createElement('a');
    a.href = booking.qrCodeDataUrl;
    a.download = `ParkEase-CheckIn-${booking.bookingCode}.png`;
    a.click();
  };

  const handleCopyToken = (token) => {
    navigator.clipboard?.writeText(token);
    setCopiedToken(true);
    setTimeout(() => setCopiedToken(false), 1800);
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-100">QR Gate Scanner & Auto Check-In Generator</h1>
          <p className="text-slate-400 text-sm mt-1">
            Generate scannable QR passes for automatic check-in or verify incoming driver QR passes
          </p>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-red-400 text-sm">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Column: Admin QR Generator + Gate Scanner */}
          <div className="lg:col-span-6 space-y-6">
            {/* Generate Auto Check-In QR */}
            <Card
              title="Generate Auto Check-In QR Pass"
              subtitle="Issue a scannable QR code for a customer or walk-in vehicle"
            >
              <form onSubmit={handleGenerateQR} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-400 mb-1.5">
                      Customer (Optional)
                    </label>
                    <select
                      value={genForm.userId}
                      onChange={(e) => setGenForm({ ...genForm, userId: e.target.value })}
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-100"
                    >
                      <option value="">Walk-In / Admin Gate Issue</option>
                      {customers.map((c) => (
                        <option key={c._id} value={c._id}>
                          {c.name} ({c.email})
                        </option>
                      ))}
                    </select>
                  </div>

                  <Input
                    label="Vehicle Plate (Optional override)"
                    placeholder="KA-01-XX-1234"
                    value={genForm.plateNumber}
                    onChange={(e) =>
                      setGenForm({ ...genForm, plateNumber: e.target.value.toUpperCase() })
                    }
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-400 mb-1.5">
                      Parking Lot
                    </label>
                    <select
                      value={genForm.lotId}
                      onChange={(e) => setGenForm({ ...genForm, lotId: e.target.value })}
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-100"
                      required
                    >
                      {lots.map((l) => (
                        <option key={l._id} value={l._id}>
                          {l.name} ({l.availableSlots} free)
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-400 mb-1.5">
                      Duration
                    </label>
                    <select
                      value={genForm.durationHours}
                      onChange={(e) =>
                        setGenForm({ ...genForm, durationHours: Number(e.target.value) })
                      }
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-100"
                    >
                      {[1, 2, 3, 4, 6, 8, 12].map((h) => (
                        <option key={h} value={h}>
                          {h} {h === 1 ? 'Hour' : 'Hours'}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1.5">
                    Available Slot
                  </label>
                  <select
                    value={genForm.slotId}
                    onChange={(e) => setGenForm({ ...genForm, slotId: e.target.value })}
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-100"
                    required
                  >
                    {availableSlots.length === 0 ? (
                      <option value="">No available slots in this lot</option>
                    ) : (
                      availableSlots.map((s) => (
                        <option key={s._id} value={s._id}>
                          {s.slotNumber} — {CATEGORY_META[s.category]?.label} ({s.floor})
                        </option>
                      ))
                    )}
                  </select>
                </div>

                <label className="flex items-center space-x-2 text-xs text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={genForm.autoCheckIn}
                    onChange={(e) => setGenForm({ ...genForm, autoCheckIn: e.target.checked })}
                    className="rounded border-slate-700 bg-slate-800 text-indigo-600"
                  />
                  <span>Check in immediately upon generating QR (skip arrival scan)</span>
                </label>

                <Button
                  type="submit"
                  disabled={generating || availableSlots.length === 0}
                  className="w-full flex items-center justify-center gap-2"
                >
                  <Sparkles size={16} />
                  <span>{generating ? 'Generating QR...' : 'Generate Auto Check-In QR'}</span>
                </Button>
              </form>

              {generatedPass && (
                <div className="mt-5 p-4 rounded-xl bg-slate-900 border border-indigo-500/30 space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="font-mono font-bold text-indigo-300 text-sm">
                        {generatedPass.bookingCode}
                      </span>
                      <div className="text-xs text-slate-400">
                        {generatedPass.lot?.name} • Slot {generatedPass.slot?.slotNumber} •{' '}
                        {generatedPass.vehicleSnapshot?.plateNumber}
                      </div>
                    </div>
                    <Badge variant={BOOKING_STATUS_META[generatedPass.status]?.badgeVariant}>
                      {BOOKING_STATUS_META[generatedPass.status]?.label}
                    </Badge>
                  </div>

                  <div className="flex flex-col sm:flex-row items-center gap-4">
                    <div className="bg-white p-2.5 rounded-xl shrink-0">
                      <img
                        src={generatedPass.qrCodeDataUrl}
                        alt={`QR ${generatedPass.bookingCode}`}
                        className="w-32 h-32"
                      />
                    </div>
                    <div className="flex-1 space-y-2 w-full">
                      <div className="text-[11px] font-mono text-slate-400 bg-slate-950 p-2 rounded-lg break-all border border-slate-800">
                        {generatedPass.qrToken}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleDownloadQR(generatedPass)}
                          className="flex items-center gap-1"
                        >
                          <Download size={13} />
                          <span>Download PNG</span>
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleCopyToken(generatedPass.qrToken)}
                          className="flex items-center gap-1"
                        >
                          {copiedToken ? <Check size={13} className="text-emerald-400" /> : <Copy size={13} />}
                          <span>{copiedToken ? 'Copied' : 'Copy Token'}</span>
                        </Button>
                        {generatedPass.status === 'confirmed' && (
                          <Button
                            size="sm"
                            variant="success"
                            disabled={processing}
                            onClick={() => submitVerification(generatedPass.qrToken, 'check_in')}
                            className="flex items-center gap-1"
                          >
                            <LogIn size={13} />
                            <span>Auto Check-In Now</span>
                          </Button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </Card>

            {/* Verify QR Pass */}
            <Card
              title="Verify QR Pass at Gate"
              subtitle="Paste a QR token, enter a booking code, or upload a QR PNG to auto check-in/out"
            >
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  submitVerification(qrInput);
                }}
                className="space-y-4"
              >
                <Input
                  label="QR Payload or Booking Code"
                  placeholder="PARKEASE:PK-XXXXXX:... or PK-XXXXXX"
                  value={qrInput}
                  onChange={(e) => setQrInput(e.target.value)}
                />

                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'auto', label: 'Auto Detect' },
                    { id: 'check_in', label: 'Check-In' },
                    { id: 'check_out', label: 'Check-Out' },
                  ].map((mode) => (
                    <button
                      type="button"
                      key={mode.id}
                      onClick={() => setActionMode(mode.id)}
                      className={`py-2 px-3 rounded-lg text-xs font-semibold border transition-colors ${
                        actionMode === mode.id
                          ? 'bg-indigo-600/20 text-indigo-300 border-indigo-500/40'
                          : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-slate-200'
                      }`}
                    >
                      {mode.label}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap gap-3">
                  <Button
                    type="submit"
                    disabled={processing}
                    className="flex-1 flex items-center justify-center gap-2"
                  >
                    <ScanLine size={16} />
                    <span>{processing ? 'Verifying...' : 'Verify & Process Gate'}</span>
                  </Button>

                  <label className="cursor-pointer inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 text-sm font-medium text-slate-200 transition-colors">
                    <Upload size={16} />
                    <span>Upload QR PNG</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleImageUpload}
                      className="hidden"
                    />
                  </label>
                </div>
              </form>

              {result && (
                <div className="mt-4 p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 space-y-2">
                  <div className="flex items-center gap-2 text-emerald-300 font-bold text-sm">
                    <CheckCircle2 size={18} />
                    <span>{result.message}</span>
                  </div>
                  <div className="text-xs text-slate-300 grid grid-cols-2 gap-2 pt-1">
                    <div>Driver: {result.data?.user?.name}</div>
                    <div>Plate: {result.data?.vehicleSnapshot?.plateNumber}</div>
                    <div>Lot: {result.data?.lot?.name}</div>
                    <div>Slot: {result.data?.slot?.slotNumber}</div>
                    <div>Total: {formatCurrency(result.data?.totalAmount)}</div>
                    <div>Status: {result.data?.status}</div>
                  </div>
                </div>
              )}
            </Card>
          </div>

          {/* Right Column: Active Gate Queue */}
          <div className="lg:col-span-6">
            <Card
              title="Active Reservations Queue"
              subtitle="Inspect booking QR passes or trigger arrival check-in / exit check-out"
            >
              {activeBookings.length === 0 ? (
                <div className="text-center py-10 text-sm text-slate-400">
                  No confirmed or checked-in vehicles in queue right now.
                </div>
              ) : (
                <div className="space-y-3 max-h-[760px] overflow-y-auto pr-1">
                  {activeBookings.map((booking) => {
                    const meta = BOOKING_STATUS_META[booking.status];
                    const isConfirmed = booking.status === 'confirmed';
                    return (
                      <div
                        key={booking._id}
                        className="rounded-xl bg-slate-900/90 border border-slate-800 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-bold text-sm text-indigo-300">
                              {booking.bookingCode}
                            </span>
                            <Badge variant={meta?.badgeVariant}>{meta?.label}</Badge>
                          </div>
                          <div className="text-sm font-semibold text-slate-100">
                            {booking.lot?.name} • Slot {booking.slot?.slotNumber}
                          </div>
                          <div className="text-xs text-slate-400">
                            {booking.user?.name} • {booking.vehicleSnapshot?.plateNumber} • Ends{' '}
                            {formatDateTime(booking.endTime)}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setQrPreviewBooking(booking)}
                            className="flex items-center gap-1"
                          >
                            <QrCode size={14} />
                            <span>QR</span>
                          </Button>
                          <Button
                            size="sm"
                            variant={isConfirmed ? 'success' : 'primary'}
                            disabled={processing}
                            onClick={() =>
                              submitVerification(
                                booking.qrToken,
                                isConfirmed ? 'check_in' : 'check_out'
                              )
                            }
                            className="flex items-center gap-1.5"
                          >
                            {isConfirmed ? <LogIn size={14} /> : <LogOut size={14} />}
                            <span>{isConfirmed ? 'Check-In' : 'Check-Out'}</span>
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>
          </div>
        </div>

        {/* QR Preview Modal */}
        <Modal
          isOpen={Boolean(qrPreviewBooking)}
          onClose={() => setQrPreviewBooking(null)}
          title={`Gate QR Pass — ${qrPreviewBooking?.bookingCode || ''}`}
        >
          {qrPreviewBooking && (
            <div className="space-y-4 text-center">
              <div className="bg-white p-4 rounded-2xl inline-block">
                <img
                  src={qrPreviewBooking.qrCodeDataUrl}
                  alt={`QR ${qrPreviewBooking.bookingCode}`}
                  className="w-48 h-48 mx-auto"
                />
              </div>
              <div className="text-xs font-mono text-slate-400 bg-slate-900 p-2.5 rounded-lg break-all border border-slate-800">
                {qrPreviewBooking.qrToken}
              </div>
              <div className="flex justify-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => handleDownloadQR(qrPreviewBooking)}
                  className="flex items-center gap-1.5"
                >
                  <Download size={14} />
                  <span>Download PNG</span>
                </Button>
                <Button
                  size="sm"
                  variant={qrPreviewBooking.status === 'confirmed' ? 'success' : 'primary'}
                  disabled={processing}
                  onClick={() =>
                    submitVerification(
                      qrPreviewBooking.qrToken,
                      qrPreviewBooking.status === 'confirmed' ? 'check_in' : 'check_out'
                    )
                  }
                  className="flex items-center gap-1.5"
                >
                  <ScanLine size={14} />
                  <span>
                    {qrPreviewBooking.status === 'confirmed'
                      ? 'Scan & Auto Check-In'
                      : 'Scan & Check-Out'}
                  </span>
                </Button>
              </div>
            </div>
          )}
        </Modal>
      </div>
    </DashboardLayout>
  );
};

export default AdminScanner;
