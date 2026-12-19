import React, { useEffect, useState } from 'react';
import {
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from 'recharts';
import { CloudRain, RefreshCw, Droplets, Wind, Thermometer, Activity } from 'lucide-react';
import {
  fetchIntelligenceOverview,
  fetchIssues,
  fetchReferenceData,
  fetchWeatherApi,
  switchWeatherScenarioApi,
  syncLiveWeatherApi,
} from '../../services/api';
import { InfrastructureAsset, Issue, WeatherData } from '../../types';
import { LoadingState, SectionCard, SeverityBadge, StatCard } from '../../components/ui/Primitives';
import { MapComponent } from '../../components/MapComponent';
import { useAuth } from '../../context/AuthContext';

export const MonsoonModePage: React.FC = () => {
  const { refreshWeather } = useAuth();
  const [weather, setWeather] = useState<WeatherData | null>(null);
  const [scenarios, setScenarios] = useState<WeatherData[]>([]);
  const [issues, setIssues] = useState<Issue[]>([]);
  const [assets, setAssets] = useState<InfrastructureAsset[]>([]);
  const [emergencyRoutes, setEmergencyRoutes] = useState<any[]>([]);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    const [wx, iss, ref, intel] = await Promise.all([
      fetchWeatherApi(),
      fetchIssues(),
      fetchReferenceData(),
      fetchIntelligenceOverview(),
    ]);
    setWeather(wx.active);
    setScenarios(wx.scenarios);
    setIssues(iss.filter((i) => ['Waterlogging', 'Drainage Problems', 'Open Manholes', 'Potholes and Damaged Roads'].includes(i.category)));
    setAssets(ref.assets);
    setEmergencyRoutes(intel.emergencyRoutes || []);
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  const handleScenario = async (scenario: string) => {
    setBusy(true);
    try {
      const res = await switchWeatherScenarioApi(scenario);
      setWeather(res.active);
      setScenarios(res.scenarios);
      setMsg(`Switched to ${scenario.replace('_', ' ')} scenario. Risk scores & priorities updated on next evaluation.`);
      refreshWeather();
    } finally {
      setBusy(false);
    }
  };

  const handleSyncLive = async () => {
    setBusy(true);
    try {
      const res = await syncLiveWeatherApi();
      setWeather(res.weather);
      setScenarios(res.scenarios);
      setMsg(res.message);
      refreshWeather();
    } finally {
      setBusy(false);
    }
  };

  if (loading || !weather) return <LoadingState label="Initializing Monsoon Emergency Monitor..." />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="text-[11px] font-mono font-bold uppercase px-2.5 py-0.5 rounded-full bg-sky-50 border border-sky-200 text-sky-800">
            {weather.isLive ? 'Live Open-Meteo Telemetry' : 'Simulated Weather Scenario (Demo)'}
          </span>
          <h1 className="text-2xl font-extrabold text-slate-900 mt-1">Monsoon & Disaster Monitoring Mode</h1>
          <p className="text-xs text-slate-500">{weather.conditionText}</p>
        </div>
        <button type="button" disabled={busy} onClick={handleSyncLive} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold disabled:opacity-50">
          <RefreshCw className={`h-4 w-4 ${busy ? 'animate-spin' : ''}`} /> Sync Live Open-Meteo Weather
        </button>
      </div>

      {msg && <div className="p-3 rounded-lg bg-blue-50 border border-blue-200 text-xs text-blue-900 font-medium">{msg}</div>}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard title="Rainfall Rate" value={`${weather.rainfallMmHr} mm/hr`} subtitle={`Alert Level: ${weather.alertLevel}`} icon={CloudRain} accent={weather.alertLevel === 'CRITICAL' ? 'red' : 'blue'} />
        <StatCard title="Temperature" value={`${weather.temperatureC}°C`} subtitle={weather.scenario.replace('_', ' ')} icon={Thermometer} accent="amber" />
        <StatCard title="Humidity" value={`${weather.humidityPct}%`} subtitle="Surface evaporation proxy" icon={Droplets} accent="teal" />
        <StatCard title="Wind Speed" value={`${weather.windKmh} km/h`} subtitle="Tree/pole outage factor" icon={Wind} accent="navy" />
      </div>

      <SectionCard title="Simulate Weather Scenario" subtitle="Test how rainfall changes city-wide risk prioritization (clearly labeled demo scenarios)">
        <div className="flex flex-wrap gap-2">
          {scenarios.filter((s) => !s.isLive).map((s) => (
            <button
              key={s.id}
              type="button"
              disabled={busy}
              onClick={() => handleScenario(s.scenario)}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold border transition-colors ${
                weather.scenario === s.scenario && !weather.isLive
                  ? 'bg-[#0B1220] text-white border-[#0B1220]'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {s.scenario.replace('_', ' ')} ({s.rainfallMmHr} mm/hr)
            </button>
          ))}
        </div>
      </SectionCard>

      <SectionCard title="Flood Risk & Emergency Corridor Map" subtitle={`${issues.length} rain-sensitive complaints + historical flood basins + hospitals & fire stations`}>
        <MapComponent issues={issues} assets={assets} showFloodZones showHeatmap showAssets heightClass="h-[460px]" />
      </SectionCard>

      <SectionCard title="Emergency Route Protection Status" subtitle="Hospitals and fire stations monitored for critical road & waterlogging obstructions within 1.5km">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {emergencyRoutes.map((er) => (
            <div key={er.assetId} className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-1.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-slate-900">{er.assetName}</span>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                  er.riskLevel === 'CRITICAL' ? 'bg-red-100 text-red-700' : er.riskLevel === 'ELEVATED' ? 'bg-amber-100 text-amber-700' : 'bg-emerald-100 text-emerald-700'
                }`}>
                  {er.riskLevel}
                </span>
              </div>
              <p className="text-slate-600">{er.suggestedAlternateNote}</p>
              {er.obstructions.length > 0 && (
                <div className="text-[11px] font-mono text-red-700">
                  {er.obstructions.map((o: any) => `${o.id} (${o.distanceMeters}m)`).join(', ')}
                </div>
              )}
            </div>
          ))}
        </div>
      </SectionCard>
    </div>
  );
};

export const WardHealthPage: React.FC = () => {
  const [wards, setWards] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchIntelligenceOverview()
      .then((ov) => setWards(ov.wardHealth || []))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingState label="Calculating ward infrastructure health scores..." />;

  const trendData = ['May', 'Jun', 'Jul', 'Aug', 'Sep'].map((m, idx) => {
    const row: Record<string, any> = { month: m };
    wards.forEach((w) => {
      row[w.wardName] = w.trend?.[idx]?.score ?? w.healthScore;
    });
    return row;
  });

  const palette = ['#2563EB', '#0D9488', '#D97706', '#DC2626', '#6366F1'];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900">Ward Infrastructure Health & Comparison</h1>
        <p className="text-xs text-slate-500 mt-1">
          Transparent formula: <code className="bg-slate-100 px-1.5 py-0.5 rounded text-[11px]">{wards[0]?.scoringFormula}</code>
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <SectionCard title="Health Score vs Resolution Rate (%)">
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={wards} margin={{ top: 5, right: 10, left: -15, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" />
                <XAxis dataKey="wardName" tick={{ fontSize: 11 }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="healthScore" name="Health Score" fill="#2563EB" radius={[5, 5, 0, 0]} />
                <Bar dataKey="resolutionRatePct" name="Resolution %" fill="#0D9488" radius={[5, 5, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </SectionCard>

        <SectionCard title="5-Month Ward Health Trend">
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={trendData} margin={{ top: 5, right: 10, left: -15, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" />
                <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                <YAxis domain={[20, 100]} tick={{ fontSize: 11 }} />
                <Tooltip />
                {wards.map((w, i) => (
                  <Line key={w.wardId} type="monotone" dataKey={w.wardName} stroke={palette[i % palette.length]} strokeWidth={2} dot={{ r: 3 }} />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>
        </SectionCard>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {wards.map((w) => (
          <div key={w.wardId} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 shadow-xs">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">{w.wardName}</h3>
                <p className="text-xs text-slate-500">{w.zoneLabel}</p>
              </div>
              <div className="text-right">
                <div className="text-2xl font-extrabold font-mono text-slate-900 flex items-center gap-1">
                  <Activity className="h-4 w-4 text-blue-600" /> {w.healthScore}
                </div>
                <SeverityBadge severity={w.healthCategory === 'Good' ? 'LOW' : w.healthCategory === 'Moderate' ? 'MEDIUM' : w.healthCategory === 'At Risk' ? 'HIGH' : 'CRITICAL'} />
              </div>
            </div>
            <div className="grid grid-cols-4 gap-2 text-center bg-slate-50 rounded-lg p-2.5 text-[11px] border border-slate-100">
              <div><div className="text-slate-500">Open</div><div className="font-bold text-slate-900">{w.openComplaints}</div></div>
              <div><div className="text-slate-500">Overdue</div><div className="font-bold text-red-600">{w.overdueComplaints}</div></div>
              <div><div className="text-slate-500">Repeats</div><div className="font-bold text-amber-700">{w.repeatFailures}</div></div>
              <div><div className="text-slate-500">Res %</div><div className="font-bold text-teal-700">{w.resolutionRatePct}%</div></div>
            </div>
            <div className="text-xs text-slate-600">
              <strong>Top Problems:</strong> {w.topProblems.join(', ') || 'None open'}
            </div>
            <ul className="text-[11px] text-slate-600 list-disc list-inside space-y-0.5">
              {w.recommendedImprovements.map((r: string, idx: number) => <li key={idx}>{r}</li>)}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
};
