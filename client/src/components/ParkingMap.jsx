import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

const DEFAULT_CENTER = [12.9716, 77.5946]; // Bengaluru City Center

const ParkingMap = ({
  lots = [],
  searchCenter = null,
  radiusKm = null,
  selectedLotId = null,
  onSelectLot,
  onMapPickLocation,
  onOpenLot,
  heightClass = 'h-[460px] lg:h-[600px]',
}) => {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const layerGroupRef = useRef(null);
  const onMapPickRef = useRef(onMapPickLocation);
  const onSelectLotRef = useRef(onSelectLot);
  const onOpenLotRef = useRef(onOpenLot);

  useEffect(() => {
    onMapPickRef.current = onMapPickLocation;
    onSelectLotRef.current = onSelectLot;
    onOpenLotRef.current = onOpenLot;
  }, [onMapPickLocation, onSelectLot, onOpenLot]);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: searchCenter ? [searchCenter.lat, searchCenter.lng] : DEFAULT_CENTER,
      zoom: 13,
      zoomControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    map.on('click', (e) => {
      if (onMapPickRef.current) {
        onMapPickRef.current({
          lat: Number(e.latlng.lat.toFixed(6)),
          lng: Number(e.latlng.lng.toFixed(6)),
        });
      }
    });

    layerGroupRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const layerGroup = layerGroupRef.current;
    if (!map || !layerGroup) return;

    layerGroup.clearLayers();

    if (searchCenter && typeof searchCenter.lat === 'number' && typeof searchCenter.lng === 'number') {
      const centerIcon = L.divIcon({
        className: 'parkease-div-icon',
        html: `<div style="width:18px;height:18px;border-radius:9999px;background:#6366f1;border:3px solid #ffffff;box-shadow:0 0 0 6px rgba(99,102,241,0.3);"></div>`,
        iconSize: [18, 18],
        iconAnchor: [9, 9],
      });

      L.marker([searchCenter.lat, searchCenter.lng], { icon: centerIcon })
        .bindTooltip('Search Location', { direction: 'top', offset: [0, -8] })
        .addTo(layerGroup);

      if (radiusKm && radiusKm > 0) {
        L.circle([searchCenter.lat, searchCenter.lng], {
          radius: radiusKm * 1000,
          color: '#6366f1',
          weight: 1.5,
          fillColor: '#6366f1',
          fillOpacity: 0.08,
          dashArray: '6 4',
        }).addTo(layerGroup);
      }
    }

    lots.forEach((lot) => {
      if (typeof lot.lat !== 'number' || typeof lot.lng !== 'number') return;

      const avail = lot.availableSlots ?? 0;
      const isSelected = selectedLotId === lot._id;
      const badgeColor =
        avail > 5 ? '#10b981' : avail > 0 ? '#f59e0b' : '#ef4444';

      const icon = L.divIcon({
        className: 'parkease-div-icon',
        html: `
          <div style="
            display:flex;align-items:center;gap:5px;
            padding:4px 9px;border-radius:9999px;
            background:${isSelected ? '#4f46e5' : '#0f172a'};
            border:2px solid ${isSelected ? '#a5b4fc' : badgeColor};
            color:#f8fafc;font-weight:700;font-size:12px;
            white-space:nowrap;box-shadow:0 6px 16px rgba(0,0,0,0.45);
            transform:translate(-50%,-50%);
          ">
            <span style="width:8px;height:8px;border-radius:9999px;background:${badgeColor};display:inline-block;"></span>
            <span>${avail} free</span>
          </div>
        `,
        iconSize: [0, 0],
      });

      const marker = L.marker([lot.lat, lot.lng], { icon });

      const popupNode = document.createElement('div');
      popupNode.className = 'min-w-[200px] space-y-2 p-1';
      popupNode.innerHTML = `
        <div style="font-weight:700;font-size:14px;color:#f8fafc;">${lot.name}</div>
        <div style="font-size:12px;color:#94a3b8;">${lot.address}</div>
        <div style="display:flex;justify-content:space-between;align-items:center;font-size:12px;padding-top:4px;">
          <span style="color:${badgeColor};font-weight:600;">${avail} / ${lot.totalSlots} slots free</span>
          ${lot.distanceKm !== null && lot.distanceKm !== undefined ? `<span style="color:#a5b4fc;">${lot.distanceKm} km</span>` : ''}
        </div>
        <button data-lot-btn="${lot._id}" style="
          width:100%;margin-top:6px;padding:6px 10px;border-radius:8px;
          background:#4f46e5;color:#fff;font-weight:600;font-size:12px;cursor:pointer;border:none;
        ">View Slots & Reserve</button>
      `;

      const btn = popupNode.querySelector(`[data-lot-btn="${lot._id}"]`);
      if (btn) {
        btn.addEventListener('click', (ev) => {
          ev.stopPropagation();
          if (onOpenLotRef.current) onOpenLotRef.current(lot._id);
        });
      }

      marker.bindPopup(popupNode);
      marker.on('click', () => {
        if (onSelectLotRef.current) onSelectLotRef.current(lot);
      });

      marker.addTo(layerGroup);
    });
  }, [lots, searchCenter, radiusKm, selectedLotId]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (selectedLotId) {
      const target = lots.find((l) => l._id === selectedLotId);
      if (target && typeof target.lat === 'number' && typeof target.lng === 'number') {
        map.flyTo([target.lat, target.lng], 14, { duration: 0.6 });
        return;
      }
    }

    if (searchCenter) {
      map.flyTo([searchCenter.lat, searchCenter.lng], radiusKm && radiusKm <= 3 ? 14 : 12, {
        duration: 0.6,
      });
    }
  }, [searchCenter, selectedLotId, radiusKm]);

  return (
    <div className={`relative w-full ${heightClass} rounded-xl overflow-hidden border border-slate-800 shadow-xl`}>
      <div ref={containerRef} className="w-full h-full z-10" />
      <div className="absolute bottom-3 left-3 z-[400] glass px-3 py-1.5 rounded-lg text-[11px] text-slate-300 pointer-events-none">
        Tip: Click anywhere on the map to search around that pin
      </div>
    </div>
  );
};

export default ParkingMap;
