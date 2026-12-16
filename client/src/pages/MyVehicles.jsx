import React, { useEffect, useState } from 'react';
import DashboardLayout from '../layouts/DashboardLayout';
import api from '../services/api';
import Card from '../components/Card';
import Button from '../components/Button';
import Badge from '../components/Badge';
import Modal from '../components/Modal';
import Input from '../components/Input';
import Select from '../components/Select';
import Loader from '../components/Loader';
import EmptyState from '../components/EmptyState';
import { CATEGORY_META } from '../constants/parking';
import { Car, Plus, Edit2, Trash2, Star } from 'lucide-react';

const EMPTY_FORM = {
  plateNumber: '',
  make: '',
  model: '',
  color: '',
  category: 'four-wheeler',
  isDefault: false,
};

const MyVehicles = () => {
  const [vehicles, setVehicles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const fetchVehicles = async () => {
    setLoading(true);
    try {
      const res = await api.get('/vehicles');
      setVehicles(res.data.data);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load vehicles');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchVehicles();
  }, []);

  const openAddModal = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setError('');
    setModalOpen(true);
  };

  const openEditModal = (v) => {
    setEditingId(v._id);
    setForm({
      plateNumber: v.plateNumber,
      make: v.make,
      model: v.model,
      color: v.color || '',
      category: v.category,
      isDefault: v.isDefault,
    });
    setError('');
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      if (editingId) {
        await api.put(`/vehicles/${editingId}`, form);
      } else {
        await api.post('/vehicles', form);
      }
      setModalOpen(false);
      await fetchVehicles();
    } catch (err) {
      setError(err.response?.data?.message || 'Could not save vehicle');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSetDefault = async (vehicle) => {
    try {
      await api.put(`/vehicles/${vehicle._id}`, { isDefault: true });
      await fetchVehicles();
    } catch (err) {
      setError(err.response?.data?.message || 'Could not set default vehicle');
    }
  };

  const handleDelete = async (id) => {
    try {
      await api.delete(`/vehicles/${id}`);
      await fetchVehicles();
    } catch (err) {
      setError(err.response?.data?.message || 'Could not delete vehicle');
    }
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-100">My Vehicles</h1>
            <p className="text-slate-400 text-sm mt-1">
              Manage your registered vehicles for fast parking slot matching and reservations
            </p>
          </div>
          <Button onClick={openAddModal} className="flex items-center gap-2 self-start sm:self-auto">
            <Plus size={18} />
            <span>Add Vehicle</span>
          </Button>
        </div>

        {error && !modalOpen && (
          <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-red-400 text-sm">
            {error}
          </div>
        )}

        {loading ? (
          <div className="py-16 flex justify-center">
            <Loader />
          </div>
        ) : vehicles.length === 0 ? (
          <EmptyState
            icon={Car}
            title="No vehicles registered"
            description="Add your car, two-wheeler, or EV so you can reserve matching parking slots in seconds."
            action={
              <Button onClick={openAddModal} className="flex items-center gap-2">
                <Plus size={16} />
                <span>Add Your First Vehicle</span>
              </Button>
            }
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {vehicles.map((vehicle) => {
              const cat = CATEGORY_META[vehicle.category] || CATEGORY_META['four-wheeler'];
              return (
                <Card key={vehicle._id} className="flex flex-col justify-between">
                  <div className="space-y-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="inline-block px-2.5 py-1 rounded-md bg-slate-800 border border-slate-700 font-mono text-sm font-bold text-slate-100 tracking-wider">
                          {vehicle.plateNumber}
                        </span>
                        <h3 className="text-lg font-bold text-slate-100 mt-3">
                          {vehicle.make} {vehicle.model}
                        </h3>
                        <p className="text-xs text-slate-400 mt-0.5">Color: {vehicle.color || 'N/A'}</p>
                      </div>
                      <Badge variant={cat.badgeVariant}>{cat.label}</Badge>
                    </div>

                    {vehicle.isDefault && (
                      <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-400">
                        <Star size={14} className="fill-amber-400" />
                        <span>Default Booking Vehicle</span>
                      </div>
                    )}
                  </div>

                  <div className="pt-4 mt-4 border-t border-slate-800 flex items-center justify-between gap-2">
                    {!vehicle.isDefault ? (
                      <button
                        onClick={() => handleSetDefault(vehicle)}
                        className="text-xs font-medium text-indigo-400 hover:text-indigo-300"
                      >
                        Set as Default
                      </button>
                    ) : (
                      <span className="text-xs text-slate-500">Primary</span>
                    )}

                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => openEditModal(vehicle)}
                        className="p-2 rounded-lg text-slate-400 hover:text-indigo-400 hover:bg-slate-800 transition-colors"
                        title="Edit Vehicle"
                      >
                        <Edit2 size={16} />
                      </button>
                      <button
                        onClick={() => handleDelete(vehicle._id)}
                        className="p-2 rounded-lg text-slate-400 hover:text-red-400 hover:bg-slate-800 transition-colors"
                        title="Delete Vehicle"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        )}

        <Modal
          isOpen={modalOpen}
          onClose={() => setModalOpen(false)}
          title={editingId ? 'Edit Vehicle' : 'Register New Vehicle'}
        >
          <form onSubmit={handleSave} className="space-y-4">
            {error && (
              <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-red-400 text-sm">
                {error}
              </div>
            )}

            <Input
              label="License Plate Number"
              placeholder="KA-01-AB-1234"
              value={form.plateNumber}
              onChange={(e) => setForm({ ...form, plateNumber: e.target.value.toUpperCase() })}
              required
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Make"
                placeholder="Hyundai, Tata, Ather..."
                value={form.make}
                onChange={(e) => setForm({ ...form, make: e.target.value })}
                required
              />
              <Input
                label="Model"
                placeholder="Creta, Nexon EV..."
                value={form.model}
                onChange={(e) => setForm({ ...form, model: e.target.value })}
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Color"
                placeholder="Silver"
                value={form.color}
                onChange={(e) => setForm({ ...form, color: e.target.value })}
              />
              <Select
                label="Category"
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                options={[
                  { value: 'four-wheeler', label: 'Four-Wheeler' },
                  { value: 'two-wheeler', label: 'Two-Wheeler' },
                  { value: 'ev', label: 'EV (Electric Vehicle)' },
                  { value: 'valet', label: 'Valet Preference' },
                ]}
              />
            </div>

            <label className="flex items-center space-x-2 text-sm text-slate-300 cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={form.isDefault}
                onChange={(e) => setForm({ ...form, isDefault: e.target.checked })}
                className="rounded border-slate-700 bg-slate-800 text-indigo-600 focus:ring-indigo-500"
              />
              <span>Set as default vehicle for reservations</span>
            </label>

            <div className="flex justify-end gap-3 pt-2">
              <Button variant="outline" onClick={() => setModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting ? 'Saving...' : editingId ? 'Update Vehicle' : 'Add Vehicle'}
              </Button>
            </div>
          </form>
        </Modal>
      </div>
    </DashboardLayout>
  );
};

export default MyVehicles;
