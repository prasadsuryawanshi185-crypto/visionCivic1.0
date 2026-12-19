import React from 'react';
import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
  Circle,
  useMapEvents,
  useMap,
} from 'react-leaflet';
import L from 'leaflet';
import { useNavigate } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { InfrastructureAsset, Issue } from '../types';

interface MapComponentProps {
  issues?: Issue[];
  assets?: InfrastructureAsset[];
  heightClass?: string;
  showHeatmap?: boolean;
  showAssets?: boolean;
  showFloodZones?: boolean;
  pickerMode?: boolean;
  pickedCoords?: { lat: number; lng: number };
  onPickCoords?: (lat: number, lng: number) => void;
  center?: [number, number];
  zoom?: number;
}

const createIssueIcon = (severity: string, priorityScore: number) => {
  let color = '#16A34A';
  let ring = 'rgba(22, 163, 74, 0.25)';
  if (severity === 'CRITICAL') {
    color = '#DC2626';
    ring = 'rgba(220, 38, 38, 0.35)';
  } else if (severity === 'HIGH') {
    color = '#D97706';
    ring = 'rgba(217, 119, 6, 0.3)';
  } else if (severity === 'MEDIUM') {
    color = '#2563EB';
    ring = 'rgba(37, 99, 235, 0.25)';
  }

  return L.divIcon({
    html: `
      <div style="position:relative;width:36px;height:36px;display:flex;align-items:center;justify-content:center;">
        <div style="position:absolute;width:36px;height:36px;border-radius:50%;background:${ring};${severity === 'CRITICAL' ? 'animation:pulse-ring 2s infinite ease-in-out;' : ''}"></div>
        <div style="position:relative;width:26px;height:26px;border-radius:50%;background:${color};border:2.5px solid #fff;box-shadow:0 3px 10px rgba(11,18,32,0.35);display:flex;align-items:center;justify-content:center;font-weight:800;font-size:10px;color:#fff;">
          ${priorityScore}
        </div>
      </div>
    `,
    className: 'custom-cs-marker',
    iconSize: [36, 36],
    iconAnchor: [18, 18],
    popupAnchor: [0, -18],
  });
};

const createAssetIcon = (type: string) => {
  const map: Record<string, { bg: string; label: string }> = {
    HOSPITAL: { bg: '#BE123C', label: 'H' },
    FIRE_STATION: { bg: '#EA580C', label: 'F' },
    SCHOOL: { bg: '#0D9488', label: 'S' },
    EMERGENCY_CORRIDOR: { bg: '#0B1220', label: 'E' },
  };
  const cfg = map[type] || { bg: '#475569', label: 'A' };
  return L.divIcon({
    html: `<div style="width:24px;height:24px;border-radius:6px;background:${cfg.bg};color:#fff;border:2px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,0.3);display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:800;">${cfg.label}</div>`,
    className: 'custom-asset-marker',
    iconSize: [24, 24],
    iconAnchor: [12, 12],
    popupAnchor: [0, -12],
  });
};

const pickerPinIcon = L.divIcon({
  html: `<div style="width:26px;height:26px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);background:#2563EB;border:3px solid #fff;box-shadow:0 4px 12px rgba(37,99,235,0.5);"></div>`,
  className: 'custom-picker-pin',
  iconSize: [26, 26],
  iconAnchor: [13, 24],
});

const ClickHandler: React.FC<{ onPick: (lat: number, lng: number) => void }> = ({ onPick }) => {
  useMapEvents({
    click(e) {
      onPick(Number(e.latlng.lat.toFixed(6)), Number(e.latlng.lng.toFixed(6)));
    },
  });
  return null;
};

const RecenterHelper: React.FC<{ lat: number; lng: number }> = ({ lat, lng }) => {
  const map = useMap();
  React.useEffect(() => {
    map.setView([lat, lng], map.getZoom());
  }, [lat, lng, map]);
  return null;
};

export const MapComponent: React.FC<MapComponentProps> = ({
  issues = [],
  assets = [],
  heightClass = 'h-[460px]',
  showHeatmap = false,
  showAssets = false,
  showFloodZones = false,
  pickerMode = false,
  pickedCoords,
  onPickCoords,
  center = [12.962, 77.62],
  zoom = 12,
}) => {
  const navigate = useNavigate();

  return (
    <div className={`relative ${heightClass} w-full rounded-xl overflow-hidden border border-slate-200 bg-slate-100`}>
      <MapContainer center={center} zoom={zoom} scrollWheelZoom className="h-full w-full">
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        {pickerMode && onPickCoords && <ClickHandler onPick={onPickCoords} />}
        {pickerMode && pickedCoords && <RecenterHelper lat={pickedCoords.lat} lng={pickedCoords.lng} />}
        {pickerMode && pickedCoords && (
          <Marker position={[pickedCoords.lat, pickedCoords.lng]} icon={pickerPinIcon} />
        )}

        {/* Flood zones */}
        {showFloodZones &&
          assets
            .filter((a) => a.type === 'FLOOD_ZONE')
            .map((z) => (
              <Circle
                key={z.id}
                center={[z.latitude, z.longitude]}
                radius={z.radiusMeters || 550}
                pathOptions={{ color: '#0284C7', fillColor: '#0EA5E9', fillOpacity: 0.22, weight: 2, dashArray: '6 4' }}
              >
                <Popup>
                  <div className="p-1 text-xs">
                    <div className="font-bold text-sky-700">{z.name}</div>
                    <p className="text-slate-600 mt-1">{z.details}</p>
                    <div className="text-[10px] font-semibold text-sky-800 mt-1">Flood Vulnerability: {z.importanceScore}/100</div>
                  </div>
                </Popup>
              </Circle>
            ))}

        {/* Risk Heatmap Circles */}
        {showHeatmap &&
          issues.map((i) => {
            const color =
              i.severity === 'CRITICAL' ? '#DC2626' : i.severity === 'HIGH' ? '#D97706' : '#2563EB';
            return (
              <Circle
                key={`heat-${i.id}`}
                center={[i.latitude, i.longitude]}
                radius={Math.max(250, i.priorityScore * 6)}
                pathOptions={{ color, fillColor: color, fillOpacity: 0.16, weight: 0 }}
              />
            );
          })}

        {/* Critical Facilities */}
        {showAssets &&
          assets
            .filter((a) => a.type !== 'FLOOD_ZONE')
            .map((a) => (
              <Marker key={a.id} position={[a.latitude, a.longitude]} icon={createAssetIcon(a.type)}>
                <Popup>
                  <div className="p-1 text-xs space-y-1">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-teal-700">{a.type.replace('_', ' ')}</span>
                    <div className="font-bold text-slate-900">{a.name}</div>
                    <p className="text-slate-600">{a.details}</p>
                  </div>
                </Popup>
              </Marker>
            ))}

        {/* Issue Markers */}
        {issues.map((issue) => (
          <Marker
            key={issue.id}
            position={[issue.latitude, issue.longitude]}
            icon={createIssueIcon(issue.severity, issue.priorityScore)}
          >
            <Popup minWidth={250} maxWidth={300}>
              <div className="p-1.5 space-y-2">
                <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-1.5">
                  <span className="font-mono text-[11px] font-bold text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded">
                    {issue.id}
                  </span>
                  <span className="text-[10px] font-bold uppercase text-slate-600">
                    {issue.severity}
                  </span>
                </div>
                <div className="text-xs font-bold text-slate-900 leading-snug">{issue.title}</div>
                <div className="text-[11px] text-slate-500">{issue.locationName} • {issue.wardName}</div>
                <div className="grid grid-cols-3 gap-1.5 bg-slate-50 p-2 rounded-lg text-center border border-slate-100">
                  <div>
                    <div className="text-[9px] uppercase text-slate-500 font-semibold">Priority</div>
                    <div className="text-xs font-extrabold text-slate-900">{issue.priorityScore}/100</div>
                  </div>
                  <div>
                    <div className="text-[9px] uppercase text-slate-500 font-semibold">Reports</div>
                    <div className="text-xs font-bold text-slate-800">{issue.reports}</div>
                  </div>
                  <div>
                    <div className="text-[9px] uppercase text-slate-500 font-semibold">Status</div>
                    <div className="text-[10px] font-bold text-slate-700 truncate">{issue.status.replace(/_/g, ' ')}</div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => navigate(`/issues/${issue.id}`)}
                  className="w-full py-1.5 rounded-lg bg-[#0B1220] hover:bg-slate-800 text-white text-xs font-semibold flex items-center justify-center gap-1"
                >
                  Inspect Issue <ArrowUpRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </Popup>
          </Marker>
        ))}
      </MapContainer>

      {/* Legend */}
      {!pickerMode && (
        <div className="absolute bottom-3 left-3 z-[400] bg-white/95 backdrop-blur-sm px-3 py-2 rounded-lg border border-slate-200 shadow-sm text-[11px] flex flex-wrap items-center gap-3">
          <span className="flex items-center gap-1 font-semibold text-slate-700"><span className="h-2.5 w-2.5 rounded-full bg-red-600" /> Critical</span>
          <span className="flex items-center gap-1 font-semibold text-slate-700"><span className="h-2.5 w-2.5 rounded-full bg-amber-600" /> High</span>
          <span className="flex items-center gap-1 font-semibold text-slate-700"><span className="h-2.5 w-2.5 rounded-full bg-blue-600" /> Medium</span>
          <span className="flex items-center gap-1 font-semibold text-slate-700"><span className="h-2.5 w-2.5 rounded-full bg-emerald-600" /> Low</span>
          {showAssets && (
            <>
              <span className="text-slate-300">|</span>
              <span className="font-semibold text-rose-700">H Hospital</span>
              <span className="font-semibold text-orange-600">F Fire</span>
              <span className="font-semibold text-teal-700">S School</span>
            </>
          )}
        </div>
      )}
    </div>
  );
};
