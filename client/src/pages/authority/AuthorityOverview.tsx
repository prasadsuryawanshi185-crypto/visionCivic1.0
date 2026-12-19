import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  AreaChart,
  Area,
  CartesianGrid,
} from 'recharts';
import {
  Layers,
  ShieldAlert,
  Clock,
  CheckCircle2,
  AlertTriangle,
  CloudRain,
  ArrowRight,
  GitMerge,
  Bot,
} from 'lucide-react';
import { fetchDashboardStats, fetchIssues, fetchReferenceData } from '../../services/api';
import { DashboardStats, InfrastructureAsset, Issue } from '../../types';
import { LoadingState, PriorityPill, SectionCard, SeverityBadge, StatCard, StatusBadge } from '../../components/ui/Primitives';
import { MapComponent } from '../../components/MapComponent';
import { useAuth } from '../../context/AuthContext';

export const AuthorityOverview: React.FC = () => {
  const { activeWeather } = useAuth();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [issues, setIssues] = useState<Issue[]>([]);
  const [assets, setAssets] = useState<InfrastructureAsset[]>([]);
  const [severityFilter, setSeverityFilter] = useState('ALL');
  const [showHeatmap, setShowHeatmap] = useState(true);
  const [showAssets, setShowAssets] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([fetchDashboardStats(), fetchIssues(), fetchReferenceData()])
      .then(([s, iss, ref]) => {
        setStats(s);
        setIssues(iss);
        setAssets(ref.assets);
      })
      .catch((e) => setError(e instanceof Error ? e.message : 'Failed to load command center data.'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingState label="Loading Municipal Command Center..." />;
  if (error || !stats) {
    return (
      <div className="p-6 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm">
        <strong>Error loading dashboard:</strong> {error || 'Unable to fetch data from backend API.'}
      </div>
    );
  }

  const filteredIssues = issues.filter((i) => severityFilter === 'ALL' || i.severity === severityFilter);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="text-[11px] font-mono font-bold uppercase text-teal-700 bg-teal-50 border border-teal-200 px-2.5 py-0.5 rounded-full">
            Municipal Command Center • Live SQLite
          </span>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 mt-1 tracking-tight">
            CivicSense Infrastructure Overview
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">{stats.dataLabel}</p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link to="/authority/copilot" className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0B1220] text-white text-xs font-semibold hover:bg-slate-800">
            <Bot className="h-4 w-4 text-teal-400" /> Ask AI Copilot
          </Link>
          <Link to="/authority/monsoon" className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-sky-50 border border-sky-200 text-sky-800 text-xs font-semibold hover:bg-sky-100">
            <CloudRain className="h-4 w-4" /> Monsoon Mode
          </Link>
        </div>
      </div>

      {/* Weather Alert Strip */}
      {activeWeather && activeWeather.alertLevel !== 'LOW' && (
        <div className={`p-3.5 rounded-xl border flex flex-wrap items-center justify-between gap-3 text-xs ${
          activeWeather.alertLevel === 'CRITICAL' ? 'bg-red-50 border-red-200 text-red-900' : 'bg-amber-50 border-amber-200 text-amber-900'
        }`}>
          <div className="flex items-center gap-2 font-semibold">
            <CloudRain className="h-4 w-4 shrink-0" />
            <span>
              <strong>{activeWeather.scenario.replace('_', ' ')}:</strong> {activeWeather.conditionText} ({activeWeather.rainfallMmHr} mm/hr)
            </span>
          </div>
          <Link to="/authority/monsoon" className="font-bold underline">Manage Emergency Mode →</Link>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <StatCard title="Active Incidents" value={stats.totalIssues} subtitle={`${stats.totalCitizenReports} citizen reports`} icon={Layers} accent="blue" badge={`${stats.duplicateReportsClustered} merged`} />
        <StatCard title="Critical Issues" value={stats.criticalIssues} subtitle={`${stats.repeatFailuresCount} repeat failures`} icon={ShieldAlert} accent="red" />
        <StatCard title="SLA Overdue" value={stats.overdueIssues} subtitle="Require escalation" icon={AlertTriangle} accent="amber" />
        <StatCard title="Verified Repairs" value={stats.verifiedIssues} subtitle={`${stats.resolvedIssues} resolved total`} icon={CheckCircle2} accent="emerald" />
        <StatCard title="City Health Index" value={`${stats.infrastructureHealth.overall}/100`} subtitle={`Lowest: ${stats.infrastructureHealth.mostAffectedZone.name}`} icon={Clock} accent="teal" />
      </div>

      {/* Live Multi-Layer Map */}
      <SectionCard
        title="Live Geospatial Command Map"
        subtitle={`Showing ${filteredIssues.length} clustered incidents`}
        action={
          <div className="flex flex-wrap gap-2">
            <select
              value={severityFilter}
              onChange={(e) => setSeverityFilter(e.target.value)}
              className="text-xs font-semibold px-2.5 py-1 rounded-lg border border-slate-200 bg-white"
            >
              <option value="ALL">All Severities</option>
              <option value="CRITICAL">Critical</option>
              <option value="HIGH">High</option>
              <option value="MEDIUM">Medium</option>
              <option value="LOW">Low</option>
            </select>
            <button type="button" onClick={() => setShowHeatmap(!showHeatmap)} className={`text-xs font-semibold px-2.5 py-1 rounded-lg border ${showHeatmap ? 'bg-red-50 border-red-200 text-red-700' : 'bg-white border-slate-200 text-slate-600'}`}>
              Heatmap
            </button>
            <button type="button" onClick={() => setShowAssets(!showAssets)} className={`text-xs font-semibold px-2.5 py-1 rounded-lg border ${showAssets ? 'bg-blue-50 border-blue-200 text-blue-700' : 'bg-white border-slate-200 text-slate-600'}`}>
              Hospitals/Schools
            </button>
          </div>
        }
      >
        <MapComponent issues={filteredIssues} assets={assets} showHeatmap={showHeatmap} showAssets={showAssets} showFloodZones heightClass="h-[430px]" />
      </SectionCard>

      {/* Priority Queue + Sector Health */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <SectionCard
          title="Top Priority Queue"
          subtitle="Ranked by transparent 8-factor public impact score"
          action={<Link to="/authority/priority" className="text-xs font-semibold text-blue-600 hover:underline flex items-center gap-1">Full Queue <ArrowRight className="h-3.5 w-3.5" /></Link>}
        >
          <div className="divide-y divide-slate-100">
            {issues.slice(0, 5).map((i) => (
              <Link key={i.id} to={`/issues/${i.id}`} className="py-3 flex items-center justify-between gap-3 hover:bg-slate-50 px-2 rounded-lg transition-colors">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-blue-600">{i.id}</span>
                    <SeverityBadge severity={i.severity} />
                    {i.warrantyFlag && <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-red-600 text-white">WARRANTY</span>}
                  </div>
                  <div className="text-xs font-bold text-slate-900 truncate mt-1">{i.title}</div>
                  <div className="text-[11px] text-slate-500 truncate">{i.wardName} • {i.reports} reports</div>
                </div>
                <div className="flex flex-col items-end gap-1 shrink-0">
                  <PriorityPill score={i.priorityScore} />
                  <StatusBadge status={i.status} />
                </div>
              </Link>
            ))}
          </div>
        </SectionCard>

        <SectionCard
          title="Infrastructure Sector Health & Clustering"
          subtitle="Live sector integrity derived from open & critical complaints"
          action={<Link to="/authority/wards" className="text-xs font-semibold text-blue-600 hover:underline">Ward Details →</Link>}
        >
          <div className="space-y-4">
            {[
              { label: 'Roads & Footpaths', score: stats.infrastructureHealth.roads, color: 'bg-blue-600' },
              { label: 'Streetlighting Grid', score: stats.infrastructureHealth.streetlights, color: 'bg-teal-600' },
              { label: 'Drainage & Flood Safety', score: stats.infrastructureHealth.drainage, color: 'bg-amber-500' },
              { label: 'Water Supply Mains', score: stats.infrastructureHealth.waterManagement, color: 'bg-sky-600' },
              { label: 'Solid Waste / Sanitation', score: stats.infrastructureHealth.sanitation, color: 'bg-emerald-600' },
            ].map((s) => (
              <div key={s.label} className="space-y-1">
                <div className="flex justify-between text-xs font-semibold text-slate-700">
                  <span>{s.label}</span>
                  <span className="font-mono font-bold text-slate-900">{s.score}/100</span>
                </div>
                <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                  <div className={`h-full rounded-full ${s.color}`} style={{ width: `${s.score}%` }} />
                </div>
              </div>
            ))}
            <div className="p-3 rounded-lg bg-blue-50 border border-blue-100 flex items-center gap-3 text-xs text-blue-900 mt-2">
              <GitMerge className="h-5 w-5 text-blue-600 shrink-0" />
              <span>
                <strong>{stats.duplicateReportsClustered} duplicate citizen reports</strong> merged into consolidated work orders while preserving every citizen complaint ID.
              </span>
            </div>
          </div>
        </SectionCard>
      </div>

      {/* Analytics Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <SectionCard title="Incidents by Category">
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stats.analytics.byCategory} margin={{ top: 5, right: 5, left: -20, bottom: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" />
                <XAxis dataKey="name" tick={{ fontSize: 10 }} angle={-20} textAnchor="end" interval={0} />
                <YAxis tick={{ fontSize: 10 }} />
                <Tooltip />
                <Bar dataKey="count" fill="#2563EB" radius={[5, 5, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </SectionCard>

        <SectionCard title="Severity Distribution">
          <div className="h-48">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={stats.analytics.bySeverity} dataKey="count" nameKey="name" cx="50%" cy="50%" innerRadius={42} outerRadius={68} paddingAngle={3}>
                  {stats.analytics.bySeverity.map((e, idx) => <Cell key={idx} fill={e.color} />)}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="flex flex-wrap justify-center gap-3 text-[11px] font-semibold">
            {stats.analytics.bySeverity.map((s) => (
              <span key={s.name} className="flex items-center gap-1 text-slate-700">
                <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: s.color }} />
                {s.name} ({s.count})
              </span>
            ))}
          </div>
        </SectionCard>

        <SectionCard title="Resolution Efficiency Trend" subtitle="May–Aug: demo baseline • Sep: live SQLite report volume">
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={stats.analytics.resolutionTrend} margin={{ top: 5, right: 5, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" />
                <XAxis dataKey="month" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 10 }} />
                <Tooltip />
                <Area type="monotone" dataKey="reported" stroke="#64748B" fill="#E2E8F0" fillOpacity={0.5} />
                <Area type="monotone" dataKey="resolved" stroke="#0D9488" fill="#CCFBF1" fillOpacity={0.8} strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </SectionCard>
      </div>
    </div>
  );
};
