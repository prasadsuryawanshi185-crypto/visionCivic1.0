import React, { useEffect, useState } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from 'recharts';
import { Activity, CheckCircle2, AlertTriangle, Clock, Wallet, MapPin, Shield } from 'lucide-react';
import { fetchPublicTransparency, fetchReferenceData } from '../../services/api';
import { InfrastructureAsset, Issue } from '../../types';
import { LoadingState, SectionCard, StatCard, formatINR, StatusBadge, SeverityBadge, ResponsiveTable } from '../../components/ui/Primitives';
import { MapComponent } from '../../components/MapComponent';
import { Link } from 'react-router-dom';

export const PublicTransparencyPage: React.FC<{ mapOnly?: boolean }> = ({ mapOnly = false }) => {
  const [data, setData] = useState<any>(null);
  const [assets, setAssets] = useState<InfrastructureAsset[]>([]);
  const [showAssets, setShowAssets] = useState(true);
  const [showFloodZones, setShowFloodZones] = useState(false);
  const [filterSeverity, setFilterSeverity] = useState('ALL');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([fetchPublicTransparency(), fetchReferenceData()])
      .then(([pub, ref]) => {
        setData(pub);
        setAssets(ref.assets);
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading || !data) return <LoadingState label="Loading public transparency records..." />;

  const issuesForMap: Issue[] = (data.publicIssues || [])
    .filter((i: any) => filterSeverity === 'ALL' || i.severity === filterSeverity)
    .map((i: any) => ({
      ...i,
      type: i.category,
      address: i.locationName,
      zone: i.wardName,
      priorityLevel: 'HIGH',
      priorityExplanation: '',
      priorityBreakdown: [],
      wardId: '',
      department: '',
      departmentId: '',
      confidence: 0.9,
      isRepeatFailure: false,
      warrantyFlag: false,
      escalationLevel: 1,
      slaDeadline: '',
      isOverdue: false,
      description: '',
      recommendedAction: '',
      riskFactors: [],
      visibleDamage: [],
      image: '',
      images: [],
      isDemo: true,
      updatedAt: i.createdAt,
      timeline: [],
    }));

  const budgetPct = Math.round((data.budgetUtilizedInr / Math.max(1, data.budgetAllocatedInr)) * 100);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700 bg-teal-50 border border-teal-200 px-2.5 py-0.5 rounded-full">
            <Shield className="h-3.5 w-3.5" /> Privacy-Protected Public Portal (No Citizen PII Exposed)
          </span>
          <h1 className="text-3xl font-extrabold text-slate-900 mt-2 tracking-tight">
            {mapOnly ? 'Public City Issue Map' : 'Public Transparency Dashboard'}
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Open infrastructure complaints, ward performance, resolution progress, and simulated municipal budget data.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={filterSeverity}
            onChange={(e) => setFilterSeverity(e.target.value)}
            className="text-xs font-semibold px-3 py-2 rounded-lg border border-slate-200 bg-white"
            aria-label="Filter by severity"
          >
            <option value="ALL">All Severities</option>
            <option value="CRITICAL">Critical</option>
            <option value="HIGH">High</option>
            <option value="MEDIUM">Medium</option>
            <option value="LOW">Low</option>
          </select>
          <button
            type="button"
            onClick={() => setShowAssets(!showAssets)}
            className={`text-xs font-semibold px-3 py-2 rounded-lg border ${showAssets ? 'bg-blue-50 border-blue-200 text-blue-700' : 'bg-white border-slate-200 text-slate-600'}`}
          >
            {showAssets ? 'Hide' : 'Show'} Facilities
          </button>
          <button
            type="button"
            onClick={() => setShowFloodZones(!showFloodZones)}
            className={`text-xs font-semibold px-3 py-2 rounded-lg border ${showFloodZones ? 'bg-sky-50 border-sky-200 text-sky-700' : 'bg-white border-slate-200 text-slate-600'}`}
          >
            {showFloodZones ? 'Hide' : 'Show'} Flood Zones
          </button>
        </div>
      </div>

      {!mapOnly && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          <StatCard title="Active Incidents" value={data.totalComplaints} subtitle={`${data.totalCitizenReports} citizen reports`} icon={MapPin} accent="blue" />
          <StatCard title="Open Complaints" value={data.openComplaints} subtitle="In triage or repair" icon={AlertTriangle} accent="amber" />
          <StatCard title="Resolved / Verified" value={data.resolvedComplaints} subtitle="Closed after review" icon={CheckCircle2} accent="emerald" />
          <StatCard title="Overdue SLAs" value={data.overdueComplaints} subtitle={`Avg ${data.avgResolutionDays}d repair`} icon={Clock} accent="red" />
          <StatCard title="Budget Utilized" value={`${budgetPct}%`} subtitle={`${formatINR(data.budgetUtilizedInr)} of ${formatINR(data.budgetAllocatedInr)} (Simulated)`} icon={Wallet} accent="teal" />
        </div>
      )}

      <SectionCard title="Interactive Public Issue Map" subtitle={`Showing ${issuesForMap.length} anonymized complaints across Bengaluru demo wards`}>
        <MapComponent
          issues={issuesForMap}
          assets={assets}
          heightClass={mapOnly ? 'h-[600px]' : 'h-[460px]'}
          showAssets={showAssets}
          showFloodZones={showFloodZones}
        />
      </SectionCard>

      {!mapOnly && (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <SectionCard title="Ward Infrastructure Health Comparison" subtitle="Higher score indicates healthier infrastructure (0–100)">
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.wardPerformance} margin={{ top: 10, right: 10, left: -15, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="wardName" tick={{ fontSize: 11, fill: '#475569' }} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#475569' }} />
                    <Tooltip />
                    <Bar dataKey="healthScore" name="Health Score" fill="#2563EB" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="resolutionRatePct" name="Resolution %" fill="#0D9488" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </SectionCard>

            <SectionCard title="Ward Performance Rankings" subtitle="Live SQLite metrics • Formula visible in Authority Portal">
              <div className="space-y-3">
                {data.wardPerformance.map((w: any) => (
                  <div key={w.wardId} className="p-3 rounded-lg border border-slate-100 bg-slate-50/60 flex items-center justify-between gap-4">
                    <div>
                      <div className="text-sm font-bold text-slate-900 flex items-center gap-2">
                        {w.wardName}
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-white border border-slate-200 text-slate-600">
                          {w.healthCategory}
                        </span>
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {w.openComplaints} open • {w.resolvedComplaints} resolved • {w.repeatFailures} repeat failures
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-xl font-extrabold font-mono text-slate-900 flex items-center gap-1">
                        <Activity className="h-4 w-4 text-teal-600" /> {w.healthScore}
                      </div>
                      <div className="text-[10px] text-slate-500">/100 health</div>
                    </div>
                  </div>
                ))}
              </div>
            </SectionCard>
          </div>

          <SectionCard title="Public Complaint Register" subtitle="Personal email, phone, and account details are never exposed">
            <ResponsiveTable label="Public complaint register">
              <table className="text-left text-xs">
                <thead className="border-b border-slate-200 text-slate-600 uppercase tracking-wider text-[11px]">
                  <tr>
                    <th className="py-3 px-4">ID</th>
                    <th className="py-3 px-4">Issue</th>
                    <th className="py-3 px-4">Ward</th>
                    <th className="py-3 px-4">Severity</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Reports</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.publicIssues.map((i: any) => (
                    <tr key={i.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4 font-mono font-bold text-blue-600">
                        <Link to={`/issues/${i.id}`} className="hover:underline">{i.id}</Link>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{i.title}</div>
                        <div className="text-slate-500">{i.category}</div>
                      </td>
                      <td className="py-3 px-4 text-slate-700">{i.wardName}</td>
                      <td className="py-3 px-4"><SeverityBadge severity={i.severity} /></td>
                      <td className="py-3 px-4"><StatusBadge status={i.status} /></td>
                      <td className="py-3 px-4 font-semibold text-slate-800">{i.reports}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </ResponsiveTable>
          </SectionCard>
        </>
      )}
    </div>
  );
};
