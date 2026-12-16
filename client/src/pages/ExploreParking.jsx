import React, { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import DashboardLayout from '../layouts/DashboardLayout';
import ParkingMap from '../components/ParkingMap';
import Card from '../components/Card';
import Button from '../components/Button';
import Badge from '../components/Badge';
import Loader from '../components/Loader';
import EmptyState from '../components/EmptyState';
import api from '../services/api';
import { useSocket } from '../context/SocketContext';
import { CATEGORY_META, formatCurrency } from '../constants/parking';
import {
  MapPin,
  Search,
  LocateFixed,
  List,
  Map as MapIcon,
  Clock,
  Navigation,
  X,
  ArrowRight,
} from 'lucide-react';

const DEFAULT_CITY_PIN = { lat: 12.9716, lng: 77.5946, label: 'Bengaluru Center' };

const ExploreParking = () => {
  const navigate = useNavigate();
  const { socket } = useSocket();

  const [lots, setLots] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchText, setSearchText] = useState('');
  const [addressQuery, setAddressQuery] = useState('');
  const [geocoding, setGeocoding] = useState(false);
  const [geoMessage, setGeoMessage] = useState('');

  const [searchCenter, setSearchCenter] = useState(null);
  const [radiusKm, setRadiusKm] = useState('0'); // '0' means All distances
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [selectedLotId, setSelectedLotId] = useState(null);
  const [viewMode, setViewMode] = useState('split'); // 'split' | 'map' | 'list'

  const fetchLots = useCallback(async () => {
    setLoading(true);
    try {
      const params = {};
      if (searchText.trim()) params.search = searchText.trim();
      if (categoryFilter !== 'all') params.category = categoryFilter;
      if (searchCenter) {
        params.lat = searchCenter.lat;
        params.lng = searchCenter.lng;
        if (Number(radiusKm) > 0) params.radius = radiusKm;
      }

      const res = await api.get('/lots', { params });
      setLots(res.data.data || []);
    } catch (error) {
      console.error('Failed to fetch parking lots', error);
    } finally {
      setLoading(false);
    }
  }, [searchText, categoryFilter, searchCenter, radiusKm]);

  useEffect(() => {
    fetchLots();
  }, [fetchLots]);

  // Real-time availability updates via Socket.IO
  useEffect(() => {
    if (!socket) return;

    const handleAvailabilityUpdate = (payload) => {
      setLots((prev) =>
        prev.map((lot) =>
          lot._id === payload.lotId
            ? {
                ...lot,
                totalSlots: payload.totalSlots,
                availableSlots: payload.availableSlots,
                reservedSlots: payload.reservedSlots,
                occupiedSlots: payload.occupiedSlots,
                maintenanceSlots: payload.maintenanceSlots,
                byCategory: payload.byCategory,
              }
            : lot
        )
      );
    };

    socket.on('lot:availabilityUpdated', handleAvailabilityUpdate);
    return () => {
      socket.off('lot:availabilityUpdated', handleAvailabilityUpdate);
    };
  }, [socket]);

  const handleUseMyLocation = () => {
    setGeoMessage('');
    if (!navigator.geolocation) {
      setSearchCenter(DEFAULT_CITY_PIN);
      setRadiusKm((prev) => (prev === '0' ? '10' : prev));
      setGeoMessage('Browser geolocation unavailable; centered on Bengaluru.');
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setSearchCenter({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
          label: 'My Current Location',
        });
        setRadiusKm((prev) => (prev === '0' ? '10' : prev));
      },
      () => {
        setSearchCenter(DEFAULT_CITY_PIN);
        setRadiusKm((prev) => (prev === '0' ? '10' : prev));
        setGeoMessage('Location permission denied; centered on Bengaluru.');
      },
      { timeout: 6000 }
    );
  };

  const handleAddressGeocode = async (e) => {
    e.preventDefault();
    if (!addressQuery.trim()) return;
    setGeocoding(true);
    setGeoMessage('');
    try {
      const response = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(
          addressQuery.trim()
        )}`
      );
      const results = await response.json();
      if (Array.isArray(results) && results.length > 0) {
        const hit = results[0];
        setSearchCenter({
          lat: Number(Number(hit.lat).toFixed(6)),
          lng: Number(Number(hit.lon).toFixed(6)),
          label: hit.display_name.split(',').slice(0, 2).join(', '),
        });
        setRadiusKm((prev) => (prev === '0' ? '10' : prev));
      } else {
        // Fall back to text search on lot name/address
        setSearchText(addressQuery.trim());
        setGeoMessage('No map coordinate found; filtering lots by keyword instead.');
      }
    } catch {
      setSearchText(addressQuery.trim());
      setGeoMessage('Address lookup offline; filtering lots by keyword.');
    } finally {
      setGeocoding(false);
    }
  };

  const handleMapPick = (coords) => {
    setSearchCenter({
      ...coords,
      label: `Pinned (${coords.lat.toFixed(3)}, ${coords.lng.toFixed(3)})`,
    });
    if (radiusKm === '0') setRadiusKm('5');
  };

  const clearLocationFilter = () => {
    setSearchCenter(null);
    setRadiusKm('0');
    setGeoMessage('');
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-100">Find & Reserve Parking</h1>
            <p className="text-slate-400 text-sm mt-1">
              Explore live parking availability by map pin, address, distance radius, or vehicle category
            </p>
          </div>

          <div className="inline-flex rounded-xl bg-slate-900 border border-slate-800 p-1 self-start">
            {[
              { id: 'split', label: 'Split', icon: MapPin },
              { id: 'map', label: 'Map', icon: MapIcon },
              { id: 'list', label: 'List', icon: List },
            ].map((mode) => {
              const Icon = mode.icon;
              return (
                <button
                  key={mode.id}
                  onClick={() => setViewMode(mode.id)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    viewMode === mode.id
                      ? 'bg-indigo-600 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Icon size={14} />
                  <span>{mode.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Search & Filter Toolbar */}
        <Card className="!p-4">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
            <div className="md:col-span-4">
              <label className="block text-xs font-medium text-slate-400 mb-1.5">
                Filter Lots by Name / Area
              </label>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
                <input
                  type="text"
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                  placeholder="MG Road, Indiranagar, UB City..."
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg pl-9 pr-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            </div>

            <form onSubmit={handleAddressGeocode} className="md:col-span-4">
              <label className="block text-xs font-medium text-slate-400 mb-1.5">
                Address / Landmark Search
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={addressQuery}
                  onChange={(e) => setAddressQuery(e.target.value)}
                  placeholder="Search any address on map..."
                  className="min-w-0 flex-1 bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
                <Button type="submit" size="sm" variant="secondary" disabled={geocoding}>
                  {geocoding ? '...' : 'Pin'}
                </Button>
              </div>
            </form>

            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-slate-400 mb-1.5">
                Radius Filter
              </label>
              <select
                value={radiusKm}
                onChange={(e) => {
                  const val = e.target.value;
                  setRadiusKm(val);
                  if (val !== '0' && !searchCenter) {
                    setSearchCenter(DEFAULT_CITY_PIN);
                  }
                }}
                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="0">Any Distance</option>
                <option value="1">Within 1 km</option>
                <option value="3">Within 3 km</option>
                <option value="5">Within 5 km</option>
                <option value="10">Within 10 km</option>
                <option value="25">Within 25 km</option>
              </select>
            </div>

            <div className="md:col-span-2 flex gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={handleUseMyLocation}
                className="w-full flex items-center justify-center gap-1.5 text-xs py-2.5"
              >
                <LocateFixed size={15} className="text-indigo-400" />
                <span>Near Me</span>
              </Button>
            </div>
          </div>

          <div className="mt-3 pt-3 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-slate-400 mr-1">Vehicle Category:</span>
              {['all', 'two-wheeler', 'four-wheeler', 'ev', 'valet'].map((cat) => (
                <button
                  key={cat}
                  onClick={() => setCategoryFilter(cat)}
                  className={`px-3 py-1 rounded-full text-xs font-semibold border transition-colors ${
                    categoryFilter === cat
                      ? 'bg-indigo-600/20 text-indigo-300 border-indigo-500/40'
                      : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-slate-200'
                  }`}
                >
                  {cat === 'all' ? 'All Categories' : CATEGORY_META[cat].label}
                </button>
              ))}
            </div>

            {searchCenter && (
              <div className="flex items-center gap-2 text-xs text-indigo-300 bg-indigo-500/10 border border-indigo-500/30 px-2.5 py-1 rounded-full">
                <Navigation size={12} />
                <span>
                  {searchCenter.label}
                  {Number(radiusKm) > 0 ? ` • ${radiusKm} km` : ''}
                </span>
                <button
                  onClick={clearLocationFilter}
                  className="hover:text-white"
                  title="Clear location filter"
                >
                  <X size={13} />
                </button>
              </div>
            )}
          </div>

          {geoMessage && (
            <p className="text-xs text-amber-400 mt-2">{geoMessage}</p>
          )}
        </Card>

        {/* Map & List Area */}
        <div
          className={`grid gap-6 ${
            viewMode === 'split'
              ? 'grid-cols-1 lg:grid-cols-12'
              : 'grid-cols-1'
          }`}
        >
          {(viewMode === 'split' || viewMode === 'map') && (
            <div className={viewMode === 'split' ? 'lg:col-span-7' : ''}>
              <ParkingMap
                lots={lots}
                searchCenter={searchCenter}
                radiusKm={Number(radiusKm) > 0 ? Number(radiusKm) : null}
                selectedLotId={selectedLotId}
                onSelectLot={(lot) => setSelectedLotId(lot._id)}
                onMapPickLocation={handleMapPick}
                onOpenLot={(id) => navigate(`/lots/${id}`)}
                heightClass={viewMode === 'map' ? 'h-[620px]' : 'h-[440px] lg:h-[620px]'}
              />
            </div>
          )}

          {(viewMode === 'split' || viewMode === 'list') && (
            <div
              className={`${
                viewMode === 'split' ? 'lg:col-span-5 max-h-[620px] overflow-y-auto pr-1' : ''
              } space-y-4`}
            >
              {loading ? (
                <div className="py-16 flex justify-center">
                  <Loader />
                </div>
              ) : lots.length === 0 ? (
                <EmptyState
                  icon={MapPin}
                  title="No parking lots match your filters"
                  description="Try increasing the search radius, clearing the keyword filter, or picking another area on the map."
                  action={
                    <Button
                      variant="outline"
                      onClick={() => {
                        setSearchText('');
                        setAddressQuery('');
                        setCategoryFilter('all');
                        clearLocationFilter();
                      }}
                    >
                      Reset Filters
                    </Button>
                  }
                />
              ) : (
                <div className={viewMode === 'list' ? 'grid grid-cols-1 md:grid-cols-2 gap-4' : 'space-y-4'}>
                  {lots.map((lot) => {
                    const isSelected = selectedLotId === lot._id;
                    const avail = lot.availableSlots ?? 0;
                    return (
                      <div
                        key={lot._id}
                        onClick={() => setSelectedLotId(lot._id)}
                        className={`glass rounded-xl p-5 border transition-all cursor-pointer ${
                          isSelected
                            ? 'border-indigo-500 ring-1 ring-indigo-500/40'
                            : 'border-slate-800 hover:border-slate-700'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <h3 className="text-base font-bold text-slate-100">{lot.name}</h3>
                            <p className="text-xs text-slate-400 mt-0.5 flex items-center gap-1">
                              <MapPin size={12} className="shrink-0 text-slate-500" />
                              <span>
                                {lot.address}, {lot.city}
                              </span>
                            </p>
                          </div>
                          <Badge variant={avail > 5 ? 'success' : avail > 0 ? 'warning' : 'danger'}>
                            {avail} / {lot.totalSlots} Free
                          </Badge>
                        </div>

                        <div className="grid grid-cols-4 gap-2 my-4">
                          {['two-wheeler', 'four-wheeler', 'ev', 'valet'].map((cat) => {
                            const info = lot.byCategory?.[cat] || { available: 0, total: 0 };
                            const meta = CATEGORY_META[cat];
                            return (
                              <div
                                key={cat}
                                className="rounded-lg bg-slate-900/80 border border-slate-800 px-2 py-1.5 text-center"
                              >
                                <div className="text-[10px] font-bold text-slate-400 uppercase">
                                  {meta.shortLabel}
                                </div>
                                <div className="text-xs font-bold text-slate-100">
                                  {formatCurrency(lot.pricing?.[cat])}/h
                                </div>
                                <div className="text-[10px] text-emerald-400">
                                  {info.available}/{info.total} free
                                </div>
                              </div>
                            );
                          })}
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-800/80">
                          <div className="flex items-center gap-3 text-xs text-slate-400">
                            <span className="flex items-center gap-1">
                              <Clock size={12} />
                              {lot.operatingHours}
                            </span>
                            {lot.distanceKm !== null && lot.distanceKm !== undefined && (
                              <span className="text-indigo-400 font-semibold">
                                {lot.distanceKm} km away
                              </span>
                            )}
                          </div>

                          <Button
                            size="sm"
                            onClick={(e) => {
                              e.stopPropagation();
                              navigate(`/lots/${lot._id}`);
                            }}
                            className="flex items-center gap-1"
                          >
                            <span>Reserve</span>
                            <ArrowRight size={14} />
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
};

export default ExploreParking;
