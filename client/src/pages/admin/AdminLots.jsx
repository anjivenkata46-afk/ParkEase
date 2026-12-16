import React, { useEffect, useState, useCallback } from 'react';
import DashboardLayout from '../../layouts/DashboardLayout';
import api from '../../services/api';
import { useSocket } from '../../context/SocketContext';
import Card from '../../components/Card';
import Button from '../../components/Button';
import Badge from '../../components/Badge';
import Modal from '../../components/Modal';
import Input from '../../components/Input';
import Select from '../../components/Select';
import Loader from '../../components/Loader';
import { CATEGORY_META, SLOT_STATUS_META, formatCurrency } from '../../constants/parking';
import { Building2, Plus, Edit2, Trash2, Grid3X3, MapPin } from 'lucide-react';

const DEFAULT_LOT_FORM = {
  name: '',
  address: '',
  city: 'Bengaluru',
  description: '',
  lat: '12.9716',
  lng: '77.5946',
  operatingHours: '24/7',
  amenitiesText: 'Covered, CCTV, EV Charging, 24/7 Security',
  pricing: {
    'two-wheeler': 20,
    'four-wheeler': 50,
    ev: 75,
    valet: 130,
  },
  slotConfig: {
    'two-wheeler': 4,
    'four-wheeler': 6,
    ev: 3,
    valet: 2,
  },
};

const AdminLots = () => {
  const { socket } = useSocket();
  const [lots, setLots] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [lotModalOpen, setLotModalOpen] = useState(false);
  const [editingLotId, setEditingLotId] = useState(null);
  const [lotForm, setLotForm] = useState(DEFAULT_LOT_FORM);
  const [savingLot, setSavingLot] = useState(false);

  const [slotsModalLot, setSlotsModalLot] = useState(null);
  const [newSlotForm, setNewSlotForm] = useState({
    prefix: 'FW',
    count: 2,
    category: 'four-wheeler',
    floor: 'Level 1',
    zone: 'Zone B',
  });

  const fetchLots = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/lots', { params: { includeInactive: 'true' } });
      setLots(res.data.data || []);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load parking lots');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchLots();
  }, [fetchLots]);

  const openLotDetailSlots = async (lotId) => {
    try {
      const res = await api.get(`/lots/${lotId}`);
      setSlotsModalLot(res.data.data);
    } catch (err) {
      setError(err.response?.data?.message || 'Could not load slots');
    }
  };

  useEffect(() => {
    if (!socket) return;
    const onSlotUpdated = (payload) => {
      setSlotsModalLot((prev) => {
        if (!prev || prev._id !== payload.lotId) return prev;
        return {
          ...prev,
          slots: prev.slots.map((s) => (s._id === payload.slot._id ? payload.slot : s)),
        };
      });
    };
    const onLotAvail = (payload) => {
      setLots((prev) =>
        prev.map((l) =>
          l._id === payload.lotId
            ? {
                ...l,
                totalSlots: payload.totalSlots,
                availableSlots: payload.availableSlots,
                occupiedSlots: payload.occupiedSlots,
                reservedSlots: payload.reservedSlots,
              }
            : l
        )
      );
    };
    socket.on('slot:updated', onSlotUpdated);
    socket.on('lot:availabilityUpdated', onLotAvail);
    return () => {
      socket.off('slot:updated', onSlotUpdated);
      socket.off('lot:availabilityUpdated', onLotAvail);
    };
  }, [socket]);

  const openCreateModal = () => {
    setEditingLotId(null);
    setLotForm(DEFAULT_LOT_FORM);
    setError('');
    setLotModalOpen(true);
  };

  const openEditModal = (lot) => {
    setEditingLotId(lot._id);
    setLotForm({
      name: lot.name,
      address: lot.address,
      city: lot.city,
      description: lot.description || '',
      lat: String(lot.lat ?? 12.9716),
      lng: String(lot.lng ?? 77.5946),
      operatingHours: lot.operatingHours || '24/7',
      amenitiesText: (lot.amenities || []).join(', '),
      pricing: { ...lot.pricing },
      slotConfig: DEFAULT_LOT_FORM.slotConfig,
    });
    setError('');
    setLotModalOpen(true);
  };

  const handleSaveLot = async (e) => {
    e.preventDefault();
    setSavingLot(true);
    setError('');
    try {
      const payload = {
        name: lotForm.name,
        address: lotForm.address,
        city: lotForm.city,
        description: lotForm.description,
        lat: Number(lotForm.lat),
        lng: Number(lotForm.lng),
        operatingHours: lotForm.operatingHours,
        amenities: lotForm.amenitiesText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        pricing: {
          'two-wheeler': Number(lotForm.pricing['two-wheeler']),
          'four-wheeler': Number(lotForm.pricing['four-wheeler']),
          ev: Number(lotForm.pricing.ev),
          valet: Number(lotForm.pricing.valet),
        },
        slotConfig: lotForm.slotConfig,
      };

      if (editingLotId) {
        await api.put(`/lots/${editingLotId}`, payload);
      } else {
        await api.post('/lots', payload);
      }
      setLotModalOpen(false);
      await fetchLots();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to save parking lot');
    } finally {
      setSavingLot(false);
    }
  };

  const handleDeleteLot = async (lotId) => {
    setError('');
    try {
      await api.delete(`/lots/${lotId}`);
      await fetchLots();
    } catch (err) {
      setError(err.response?.data?.message || 'Cannot delete parking lot');
    }
  };

  const handleSlotStatusChange = async (lotId, slotId, newStatus) => {
    try {
      await api.patch(`/lots/${lotId}/slots/${slotId}`, { status: newStatus });
      await openLotDetailSlots(lotId);
      await fetchLots();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update slot status');
    }
  };

  const handleAddSlots = async (e) => {
    e.preventDefault();
    if (!slotsModalLot) return;
    try {
      await api.post(`/lots/${slotsModalLot._id}/slots`, newSlotForm);
      await openLotDetailSlots(slotsModalLot._id);
      await fetchLots();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to add slots');
    }
  };

  const handleDeleteSlot = async (lotId, slotId) => {
    try {
      await api.delete(`/lots/${lotId}/slots/${slotId}`);
      await openLotDetailSlots(lotId);
      await fetchLots();
    } catch (err) {
      setError(err.response?.data?.message || 'Cannot delete slot');
    }
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-100">Manage Parking Lots & Slots</h1>
            <p className="text-slate-400 text-sm mt-1">
              Create facilities, configure category pricing, and manually control individual slot statuses
            </p>
          </div>
          <Button onClick={openCreateModal} className="flex items-center gap-2 self-start">
            <Plus size={18} />
            <span>Create Parking Lot</span>
          </Button>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-red-400 text-sm">
            {error}
          </div>
        )}

        {loading ? (
          <div className="py-16 flex justify-center">
            <Loader />
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {lots.map((lot) => (
              <Card key={lot._id} className="flex flex-col justify-between">
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="text-lg font-bold text-slate-100 flex items-center gap-2">
                        <Building2 size={18} className="text-indigo-400" />
                        <span>{lot.name}</span>
                      </h3>
                      <p className="text-xs text-slate-400 flex items-center gap-1 mt-1">
                        <MapPin size={12} />
                        <span>
                          {lot.address}, {lot.city}
                        </span>
                      </p>
                    </div>
                    <Badge variant={lot.availableSlots > 0 ? 'success' : 'danger'}>
                      {lot.availableSlots}/{lot.totalSlots} Free
                    </Badge>
                  </div>

                  <div className="grid grid-cols-4 gap-2 pt-2">
                    {['two-wheeler', 'four-wheeler', 'ev', 'valet'].map((cat) => (
                      <div
                        key={cat}
                        className="rounded-lg bg-slate-900 border border-slate-800 p-2 text-center"
                      >
                        <div className="text-[10px] text-slate-400 uppercase font-bold">
                          {CATEGORY_META[cat].shortLabel}
                        </div>
                        <div className="text-xs font-bold text-slate-100">
                          {formatCurrency(lot.pricing?.[cat])}/h
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="pt-4 mt-4 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => openLotDetailSlots(lot._id)}
                    className="flex items-center gap-1.5"
                  >
                    <Grid3X3 size={14} />
                    <span>Manage Slots ({lot.totalSlots})</span>
                  </Button>

                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => openEditModal(lot)}
                      className="flex items-center gap-1"
                    >
                      <Edit2 size={13} />
                      <span>Edit</span>
                    </Button>
                    <Button
                      size="sm"
                      variant="danger"
                      onClick={() => handleDeleteLot(lot._id)}
                      className="flex items-center gap-1"
                    >
                      <Trash2 size={13} />
                    </Button>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        )}

        {/* Create / Edit Parking Lot Modal */}
        <Modal
          isOpen={lotModalOpen}
          onClose={() => setLotModalOpen(false)}
          title={editingLotId ? 'Edit Parking Lot' : 'Create New Parking Lot'}
          size="lg"
        >
          <form onSubmit={handleSaveLot} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Facility Name"
                value={lotForm.name}
                onChange={(e) => setLotForm({ ...lotForm, name: e.target.value })}
                required
              />
              <Input
                label="City"
                value={lotForm.city}
                onChange={(e) => setLotForm({ ...lotForm, city: e.target.value })}
                required
              />
            </div>

            <Input
              label="Street Address"
              value={lotForm.address}
              onChange={(e) => setLotForm({ ...lotForm, address: e.target.value })}
              required
            />

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <Input
                label="Latitude"
                type="number"
                step="any"
                value={lotForm.lat}
                onChange={(e) => setLotForm({ ...lotForm, lat: e.target.value })}
                required
              />
              <Input
                label="Longitude"
                type="number"
                step="any"
                value={lotForm.lng}
                onChange={(e) => setLotForm({ ...lotForm, lng: e.target.value })}
                required
              />
              <Input
                label="Operating Hours"
                value={lotForm.operatingHours}
                onChange={(e) => setLotForm({ ...lotForm, operatingHours: e.target.value })}
              />
            </div>

            <div>
              <span className="block text-sm font-medium text-slate-300 mb-2">
                Hourly Category Pricing (₹/hr)
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {['two-wheeler', 'four-wheeler', 'ev', 'valet'].map((cat) => (
                  <Input
                    key={cat}
                    label={CATEGORY_META[cat].label}
                    type="number"
                    min="0"
                    value={lotForm.pricing[cat]}
                    onChange={(e) =>
                      setLotForm({
                        ...lotForm,
                        pricing: { ...lotForm.pricing, [cat]: e.target.value },
                      })
                    }
                    required
                  />
                ))}
              </div>
            </div>

            {!editingLotId && (
              <div>
                <span className="block text-sm font-medium text-slate-300 mb-2">
                  Initial Auto-Generated Slot Counts
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {['two-wheeler', 'four-wheeler', 'ev', 'valet'].map((cat) => (
                    <Input
                      key={cat}
                      label={`${CATEGORY_META[cat].shortLabel} Slots`}
                      type="number"
                      min="0"
                      max="50"
                      value={lotForm.slotConfig[cat]}
                      onChange={(e) =>
                        setLotForm({
                          ...lotForm,
                          slotConfig: { ...lotForm.slotConfig, [cat]: e.target.value },
                        })
                      }
                    />
                  ))}
                </div>
              </div>
            )}

            <Input
              label="Amenities (comma-separated)"
              value={lotForm.amenitiesText}
              onChange={(e) => setLotForm({ ...lotForm, amenitiesText: e.target.value })}
            />

            <div className="flex justify-end gap-3 pt-2">
              <Button variant="outline" onClick={() => setLotModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={savingLot}>
                {savingLot ? 'Saving...' : editingLotId ? 'Update Lot' : 'Create Lot'}
              </Button>
            </div>
          </form>
        </Modal>

        {/* Manage Individual Slots Modal */}
        <Modal
          isOpen={Boolean(slotsModalLot)}
          onClose={() => setSlotsModalLot(null)}
          title={`Slot Control — ${slotsModalLot?.name || ''}`}
          size="xl"
        >
          {slotsModalLot && (
            <div className="space-y-6">
              {/* Quick Add Batch Slots */}
              <form
                onSubmit={handleAddSlots}
                className="rounded-xl bg-slate-900 border border-slate-800 p-4 grid grid-cols-2 sm:grid-cols-6 gap-3 items-end"
              >
                <Input
                  label="Prefix"
                  value={newSlotForm.prefix}
                  onChange={(e) =>
                    setNewSlotForm({ ...newSlotForm, prefix: e.target.value.toUpperCase() })
                  }
                  required
                />
                <Input
                  label="Count"
                  type="number"
                  min="1"
                  max="20"
                  value={newSlotForm.count}
                  onChange={(e) => setNewSlotForm({ ...newSlotForm, count: e.target.value })}
                  required
                />
                <Select
                  label="Category"
                  value={newSlotForm.category}
                  onChange={(e) => setNewSlotForm({ ...newSlotForm, category: e.target.value })}
                  options={[
                    { value: 'two-wheeler', label: '2W' },
                    { value: 'four-wheeler', label: '4W' },
                    { value: 'ev', label: 'EV' },
                    { value: 'valet', label: 'Valet' },
                  ]}
                />
                <Input
                  label="Floor"
                  value={newSlotForm.floor}
                  onChange={(e) => setNewSlotForm({ ...newSlotForm, floor: e.target.value })}
                />
                <Input
                  label="Zone"
                  value={newSlotForm.zone}
                  onChange={(e) => setNewSlotForm({ ...newSlotForm, zone: e.target.value })}
                />
                <Button type="submit" size="sm" className="h-[42px]">
                  + Add Slots
                </Button>
              </form>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 max-h-[420px] overflow-y-auto pr-1">
                {(slotsModalLot.slots || []).map((slot) => {
                  const statusMeta = SLOT_STATUS_META[slot.status] || SLOT_STATUS_META.available;
                  return (
                    <div
                      key={slot._id}
                      className="rounded-xl bg-slate-900/90 border border-slate-800 p-3 space-y-2.5"
                    >
                      <div className="flex items-center justify-between">
                        <div>
                          <span className="font-mono font-bold text-sm text-slate-100">
                            {slot.slotNumber}
                          </span>
                          <span className="text-xs text-slate-400 ml-2">
                            {CATEGORY_META[slot.category]?.shortLabel} • {slot.floor}
                          </span>
                        </div>
                        <Badge variant={statusMeta.badgeVariant}>{statusMeta.label}</Badge>
                      </div>

                      <div className="flex items-center gap-2">
                        <select
                          value={slot.status}
                          onChange={(e) =>
                            handleSlotStatusChange(slotsModalLot._id, slot._id, e.target.value)
                          }
                          className="flex-1 bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-200"
                        >
                          <option value="available">Available</option>
                          <option value="reserved">Reserved</option>
                          <option value="occupied">Occupied</option>
                          <option value="maintenance">Maintenance</option>
                        </select>

                        <button
                          type="button"
                          onClick={() => handleDeleteSlot(slotsModalLot._id, slot._id)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-red-400 hover:bg-slate-800"
                          title="Delete Slot"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </Modal>
      </div>
    </DashboardLayout>
  );
};

export default AdminLots;
