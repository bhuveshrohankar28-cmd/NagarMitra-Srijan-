'use client';

import type { Map as LeafletMap, Marker } from 'leaflet';
import { useEffect, useRef } from 'react';
import type { ReportCoordinates } from '@/features/reporting/domain/vidarbha-coordinates';
import {
  WORLD_STREET_MAP_ATTRIBUTION,
  WORLD_STREET_MAP_MAX_ZOOM,
  WORLD_STREET_MAP_TILE_URL,
} from '@/shared/presentation/map-tiles';

interface LocationMapPickerProps {
  coordinates?: ReportCoordinates;
  onSelect: (coordinates: ReportCoordinates) => void;
}

export function LocationMapPicker({ coordinates, onSelect }: LocationMapPickerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const markerRef = useRef<Marker | null>(null);
  const leafletRef = useRef<typeof import('leaflet') | null>(null);
  const onSelectRef = useRef(onSelect);
  const coordinatesRef = useRef(coordinates);

  useEffect(() => {
    onSelectRef.current = onSelect;
  }, [onSelect]);

  useEffect(() => {
    coordinatesRef.current = coordinates;
  }, [coordinates]);

  useEffect(() => {
    let disposed = false;
    let map: LeafletMap | null = null;

    async function initializeMap() {
      if (!containerRef.current) return;
      const L = (await import('leaflet')).default;
      if (disposed || !containerRef.current) return;

      leafletRef.current = L;
      map = L.map(containerRef.current, { center: [20.932, 77.7523], zoom: 12 });
      mapRef.current = map;
      L.tileLayer(WORLD_STREET_MAP_TILE_URL, {
        attribution: WORLD_STREET_MAP_ATTRIBUTION,
        maxZoom: WORLD_STREET_MAP_MAX_ZOOM,
      }).addTo(map);
      const currentCoordinates = coordinatesRef.current;
      if (currentCoordinates) {
        markerRef.current = L.marker([currentCoordinates.latitude, currentCoordinates.longitude]).addTo(map);
        map.setView([currentCoordinates.latitude, currentCoordinates.longitude], 15);
      }
      map.on('click', (event) => {
        const selected = {
          latitude: event.latlng.lat,
          longitude: event.latlng.lng,
        };
        onSelectRef.current(selected);
      });
    }

    void initializeMap();

    return () => {
      disposed = true;
      map?.remove();
      mapRef.current = null;
      markerRef.current = null;
      leafletRef.current = null;
    };
  }, []);

  const latitude = coordinates?.latitude;
  const longitude = coordinates?.longitude;

  useEffect(() => {
    const map = mapRef.current;
    const L = leafletRef.current;
    if (!map || !L) return;
    if (latitude === undefined || longitude === undefined) {
      markerRef.current?.remove();
      markerRef.current = null;
      return;
    }

    if (!markerRef.current) {
      markerRef.current = L.marker([latitude, longitude]).addTo(map);
    } else {
      markerRef.current.setLatLng([latitude, longitude]);
    }
    map.setView([latitude, longitude], Math.max(map.getZoom(), 15));
  }, [latitude, longitude]);

  return (
    <div className="overflow-hidden rounded-xl border border-slate-300">
      <p className="bg-white px-3 py-2 text-xs text-slate-600">
        Click the map to pin the report location. The map opens on Amravati, Vidarbha.
      </p>
      <div
        ref={containerRef}
        className="h-64 w-full"
        role="application"
        aria-label="Choose a report location on the map"
      />
    </div>
  );
}
