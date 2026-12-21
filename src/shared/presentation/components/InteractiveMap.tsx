'use client';

import type { FeatureGroup, Map as LeafletMap } from 'leaflet';
import { Layers, MapPin } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  WORLD_STREET_MAP_ATTRIBUTION,
  WORLD_STREET_MAP_MAX_ZOOM,
  WORLD_STREET_MAP_TILE_URL,
} from '@/shared/presentation/map-tiles';

export interface MapReportItem {
  id: string;
  trackingCode: string;
  description: string;
  category: string;
  severityLevel: string;
  severityScore: number;
  locationText: string;
  status: string;
  departmentName?: string;
  priorityCode?: 'P1' | 'P2' | 'P3';
  estimatedSla?: string;
  repeatReportCount?: number;
  communityImpactEscalated?: boolean;
  submittedAt?: string;
  latitude?: number;
  longitude?: number;
}

interface InteractiveMapProps {
  reports: MapReportItem[];
  height?: string;
  selectedReportId?: string | null;
  onSelectReport?: (reportId: string) => void;
}

const MAHARASHTRA_CENTER: [number, number] = [19.7515, 75.7139];
const VIDARBHA_CENTER: [number, number] = [20.932, 77.7523];
const AMRAVATI_CENTER: [number, number] = [20.932, 77.7523];

function hasCoordinates(report: MapReportItem): report is MapReportItem & {
  latitude: number;
  longitude: number;
} {
  return (
    typeof report.latitude === 'number' &&
    Number.isFinite(report.latitude) &&
    report.latitude >= -90 &&
    report.latitude <= 90 &&
    typeof report.longitude === 'number' &&
    Number.isFinite(report.longitude) &&
    report.longitude >= -180 &&
    report.longitude <= 180
  );
}

function priorityFor(report: MapReportItem): 'P1' | 'P2' | 'P3' {
  if (report.priorityCode) return report.priorityCode;
  if (report.severityLevel === 'critical') return 'P1';
  if (report.severityLevel === 'low') return 'P3';
  return 'P2';
}

export function InteractiveMap({
  reports,
  height = 'h-[640px]',
  selectedReportId,
  onSelectReport,
}: InteractiveMapProps) {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<LeafletMap | null>(null);
  const markersLayerRef = useRef<FeatureGroup | null>(null);
  const [mapReady, setMapReady] = useState(false);
  const [showDensity, setShowDensity] = useState(false);
  const visibleReports = useMemo(() => reports.filter(hasCoordinates), [reports]);

  useEffect(() => {
    let active = true;
    let resizeTimer: ReturnType<typeof setTimeout> | undefined;
    let resizeObserver: ResizeObserver | undefined;

    async function initializeMap() {
      if (!mapContainerRef.current) return;
      const leaflet = (await import('leaflet')).default;
      if (!active || !mapContainerRef.current) return;

      const map = leaflet.map(mapContainerRef.current, {
        center: MAHARASHTRA_CENTER,
        zoom: 6,
        zoomControl: true,
        scrollWheelZoom: true,
      });
      mapInstanceRef.current = map;

      leaflet
        .tileLayer(WORLD_STREET_MAP_TILE_URL, {
          attribution: WORLD_STREET_MAP_ATTRIBUTION,
          maxZoom: WORLD_STREET_MAP_MAX_ZOOM,
        })
        .addTo(map);

      markersLayerRef.current = leaflet.featureGroup().addTo(map);
      resizeObserver = new ResizeObserver(() => map.invalidateSize({ pan: false }));
      resizeObserver.observe(mapContainerRef.current);
      resizeTimer = setTimeout(() => map.invalidateSize({ pan: false }), 100);
      setMapReady(true);
    }

    void initializeMap();

    return () => {
      active = false;
      if (resizeTimer) clearTimeout(resizeTimer);
      resizeObserver?.disconnect();
      markersLayerRef.current = null;
      mapInstanceRef.current?.remove();
      mapInstanceRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapInstanceRef.current;
    const layer = markersLayerRef.current;
    if (!mapReady || !map || !layer) return;

    void import('leaflet').then(({ default: leaflet }) => {
      if (mapInstanceRef.current !== map || markersLayerRef.current !== layer) return;
      layer.clearLayers();

      const clusters = new Map<string, typeof visibleReports>();
      for (const report of visibleReports) {
        const key = `${report.latitude.toFixed(3)}:${report.longitude.toFixed(3)}`;
        const cluster = clusters.get(key);
        if (cluster) cluster.push(report);
        else clusters.set(key, [report]);
      }

      for (const cluster of clusters.values()) {
        const leadReport = cluster[0];
        const latitude = leadReport.latitude;
        const longitude = leadReport.longitude;
        const priority = cluster.some((report) => priorityFor(report) === 'P1')
          ? 'P1'
          : cluster.some((report) => priorityFor(report) === 'P2')
            ? 'P2'
            : 'P3';
        const clusterHasSelection = cluster.some((report) => report.id === selectedReportId);
        const countLabel = cluster.length > 1 ? String(cluster.length) : priority;
        const markerIcon = leaflet.divIcon({
          className: 'incident-marker-shell',
          html: `<span class="incident-marker incident-marker--${priority.toLowerCase()}${clusterHasSelection ? ' incident-marker--selected' : ''}">${countLabel}</span>`,
          iconSize: [38, 38],
          iconAnchor: [19, 19],
        });

        if (showDensity) {
          const densityColor = priority === 'P1' ? '#e11d48' : priority === 'P2' ? '#d97706' : '#0284c7';
          leaflet
            .circle([latitude, longitude], {
              radius: 110 + cluster.length * 22,
              color: densityColor,
              fillColor: densityColor,
              fillOpacity: 0.16,
              weight: 1,
            })
            .addTo(layer);
        }

        const marker = leaflet.marker([latitude, longitude], { icon: markerIcon }).addTo(layer);
        marker.bindTooltip(
          `${cluster.length} report${cluster.length === 1 ? '' : 's'} · ${leadReport.trackingCode}`,
          { direction: 'top', offset: [0, -16] }
        );
        marker.on('click', () => {
          onSelectReport?.(leadReport.id);
          map.setView([latitude, longitude], Math.max(map.getZoom(), 15), { animate: true });
        });
      }

      const selectedReport = visibleReports.find((report) => report.id === selectedReportId);
      if (selectedReport) {
        map.setView(
          [selectedReport.latitude, selectedReport.longitude],
          Math.max(map.getZoom(), 15),
          { animate: true }
        );
      }
    });
  }, [mapReady, visibleReports, selectedReportId, onSelectReport, showDensity]);

  const zoomToVidarbha = () => {
    mapInstanceRef.current?.setView(VIDARBHA_CENTER, 8, { animate: true });
  };

  const zoomToMaharashtra = () => {
    mapInstanceRef.current?.setView(MAHARASHTRA_CENTER, 6, { animate: true });
  };

  const zoomToAmravati = () => {
    mapInstanceRef.current?.setView(AMRAVATI_CENTER, 12, { animate: true });
  };

  return (
    <section className={`relative flex w-full min-h-[540px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 ${height}`}>
      <div className="absolute inset-x-0 top-0 z-[500] flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white/95 p-3 backdrop-blur">
        <div className="flex items-center gap-2">
          <MapPin className="size-4 text-teal-700" />
          <span className="text-xs font-extrabold text-slate-900">Vidarbha civic incidents</span>
          <span className="rounded-full border border-teal-200 bg-teal-50 px-2 py-1 text-[10px] font-bold text-teal-900">
            {visibleReports.length} pins · {reports.length} reports
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowDensity((visible) => !visible)}
            aria-pressed={showDensity}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-2 text-[11px] font-bold ${
              showDensity ? 'border-teal-700 bg-teal-700 text-white' : 'border-slate-300 bg-white text-slate-700'
            }`}
          >
            <Layers className="size-3.5" />
            Density {showDensity ? 'On' : 'Off'}
          </button>
          <button
            type="button"
            onClick={zoomToVidarbha}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-[11px] font-bold text-slate-700 hover:bg-slate-50"
          >
            Vidarbha Region
          </button>
          <button
            type="button"
            onClick={zoomToAmravati}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-[11px] font-bold text-slate-700 hover:bg-slate-50"
          >
            Amravati City
          </button>
          <button
            type="button"
            onClick={zoomToMaharashtra}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-[11px] font-bold text-slate-700 hover:bg-slate-50"
          >
            India &amp; Maharashtra
          </button>
        </div>
      </div>
      <div ref={mapContainerRef} className="z-0 h-full min-h-[540px] w-full flex-1" />
      {visibleReports.length === 0 && (
        <p className="absolute bottom-4 left-1/2 z-[500] -translate-x-1/2 rounded-lg bg-white/95 px-3 py-2 text-xs font-semibold text-slate-700 shadow">
          No reports with verified coordinates are available in this view.
        </p>
      )}
    </section>
  );
}
