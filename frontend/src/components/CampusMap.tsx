import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';

export interface CampusZoneOption {
  name: string;
  zone: string;
  lat: number;
  lng: number;
}

export const CAMPUS_LANDMARKS: CampusZoneOption[] = [
  { name: 'Campus Cafeteria — South Seating Area', zone: 'Central Campus & Dining', lat: 17.4449, lng: 78.3498 },
  { name: 'Main Library Study Hall', zone: 'Library & Student Union', lat: 17.4461, lng: 78.3484 },
  { name: 'Student Union Lost & Found Desk', zone: 'Library & Student Union', lat: 17.4455, lng: 78.3491 },
  { name: 'North Academic Quad', zone: 'North Academic Quad', lat: 17.4472, lng: 78.3492 },
  { name: 'Science Hall Entrance', zone: 'North Academic Quad', lat: 17.4468, lng: 78.3506 },
  { name: 'Arts Building Lecture Hall', zone: 'Central Campus & Dining', lat: 17.4442, lng: 78.3479 },
];

interface CampusMapProps {
  lat: number;
  lng: number;
  label: string;
  interactive?: boolean;
  onSelectCoordinates?: (lat: number, lng: number) => void;
  aspectClass?: string;
}

export const CampusMap: React.FC<CampusMapProps> = ({
  lat,
  lng,
  label,
  interactive = false,
  onSelectCoordinates,
  aspectClass = 'aspect-[16/9]',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.CircleMarker | null>(null);
  const [tileFailed, setTileFailed] = useState(false);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [lat, lng],
      zoom: 17,
      zoomControl: true,
      attributionControl: false,
    });

    const tileLayer = L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
      maxZoom: 19,
    });

    tileLayer.on('tileerror', () => {
      setTileFailed(true);
    });
    tileLayer.addTo(map);

    const marker = L.circleMarker([lat, lng], {
      radius: 9,
      color: '#2DD4BF',
      fillColor: '#2DD4BF',
      fillOpacity: 0.35,
      weight: 2.5,
    }).addTo(map);
    marker.bindTooltip(label, { direction: 'top', offset: [0, -8] });

    if (interactive && onSelectCoordinates) {
      map.on('click', (e: L.LeafletMouseEvent) => {
        onSelectCoordinates(Number(e.latlng.lat.toFixed(6)), Number(e.latlng.lng.toFixed(6)));
      });
    }

    mapRef.current = map;
    markerRef.current = marker;

    return () => {
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (mapRef.current && markerRef.current) {
      markerRef.current.setLatLng([lat, lng]);
      markerRef.current.setTooltipContent(label);
      mapRef.current.setView([lat, lng], mapRef.current.getZoom(), { animate: true });
    }
  }, [lat, lng, label]);

  return (
    <div className={`relative w-full ${aspectClass} rounded-md overflow-hidden border border-outline bg-surface-container-low`}>
      {tileFailed ? (
        <div className="relative w-full h-full">
          <img
            src="/assets/campus-map-preview.png"
            alt={`Campus map centered on ${label}`}
            className="w-full h-full object-cover opacity-90"
          />
          <div className="absolute bottom-2 left-2 px-2.5 py-1 rounded bg-surface/90 border border-outline text-body-sm text-on-surface font-mono">
            {label} ({lat.toFixed(4)}, {lng.toFixed(4)})
          </div>
        </div>
      ) : (
        <div ref={containerRef} className="w-full h-full z-10" aria-label={`Map showing ${label}`} />
      )}
    </div>
  );
};
