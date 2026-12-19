import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  TrendingUp,
  GitBranch,
  Layers,
  Camera,
  Radio,
  ShieldAlert,
  CloudRain,
  Plus,
  RefreshCw,
} from 'lucide-react';
import {
  addSignalApi,
  detectVehicleFrameApi,
  fetchIntelligenceOverview,
  fetchIssues,
  fetchSignalsApi,
  refreshIntelligenceApi,
} from '../../services/api';
import { Issue } from '../../types';
import { LoadingState, SectionCard, SeverityBadge } from '../../components/ui/Primitives';

type Tab = 'predictive' | 'root-cause' | 'clusters' | 'signals' | 'vehicle';

export const IntelligenceCenterPage: React.FC<{ defaultTab?: Tab }> = ({ defaultTab = 'predictive' }) => {
  const [tab, setTab] = useState<Tab>(defaultTab);
  const [data, setData] = useState<any>(null);
  const [issues, setIssues] = useState<Issue[]>([]);
  const [signals, setSignals] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshMsg, setRefreshMsg] = useState('');

  // Signal submission state
  const [sigText, setSigText] = useState('');
  const [sigLoc, setSigLoc] = useState('');

  // Vehicle cam state
  const [camFile, setCamFile] = useState<File | null>(null);
  const [camHint, setCamHint] = useState('pothole on main road');
  const [camLoc, setCamLoc] = useState('Outer Ring Road Patrol Segment #04');
  const [camBusy, setCamBusy] = useState(false);
  const [camResult, setCamResult] = useState<any>(null);

  useEffect(() => {
    setTab(defaultTab);
  }, [defaultTab]);

  const reloadAll = async () => {
    const [ov, iss, sigs] = await Promise.all([fetchIntelligenceOverview(), fetchIssues(), fetchSignalsApi()]);
    setData(ov);
    setIssues(iss);
    setSignals(sigs);
    setLoading(false);
  };

  useEffect(() => {
    reloadAll();
  }, []);

  const handleRefresh = async () => {
    setRefreshing(true);
    setRefreshMsg('');
    try {
      const res = await refreshIntelligenceApi();
      await reloadAll();
      setRefreshMsg(`Persisted ${res.data.clustersCount} clusters, ${res.data.risksCount} risks & ${res.data.rootCausesCount} root-cause records to SQLite.`);
    } finally {
      setRefreshing(false);
    }
  };

  if (loading || !data) return <LoadingState label="Computing predictive & root-cause intelligence..." />;

  const repeatIssues = issues.filter((i) => i.isRepeatFailure || i.warrantyFlag);
  const clusteredIssues = issues.filter((i) => i.clusterId || i.reports >= 5);

  const handleAddSignal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sigText.trim()) return;
    await addSignalApi({ rawText: sigText, locationText: sigLoc, sourceLabel: 'Manual Public Signal' });
    setSigText('');
    setSigLoc('');
    setSignals(await fetchSignalsApi());
  };

  const handleVehicleDetect = async (e: React.FormEvent) => {
    e.preventDefault();
    setCamBusy(true);
    try {
      const res = await detectVehicleFrameApi(camFile || undefined, camHint, camLoc, 'ward-east');
      setCamResult(res);
    } finally {
      setCamBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <span className="text-[11px] font-mono font-bold uppercase text-teal-700 bg-teal-50 border border-teal-200 px-2.5 py-0.5 rounded-full">
            Persisted in SQLite • Transparent Rule-Based & AI
          </span>
          <h1 className="text-2xl font-extrabold text-slate-900 mt-1">AI Intelligence Center</h1>
          <p className="text-xs text-slate-500">
            Predictive failure hotspots, root-cause tagging, live dependency mapping, duplicate clustering, signals & vehicle-camera detection.
          </p>
        </div>
        <button
          type="button"
          disabled={refreshing}
          onClick={handleRefresh}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          {refreshing ? 'Persisting...' : 'Recompute & Persist to DB'}
        </button>
      </div>
      {refreshMsg && (
        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 font-semibold">
          {refreshMsg}
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {[
          { id: 'predictive', label: 'Predictive Failure & Seasonal', icon: TrendingUp },
          { id: 'root-cause', label: 'Root-Cause & Dependency Graph', icon: GitBranch },
          { id: 'clusters', label: 'Clusters, Repeats & Hotspots', icon: Layers },
          { id: 'signals', label: 'Public & News Signals', icon: Radio },
          { id: 'vehicle', label: 'Vehicle Camera Detector', icon: Camera },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as Tab)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
                tab === t.id ? 'bg-[#0B1220] text-white' : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Icon className="h-3.5 w-3.5" /> {t.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: Predictive */}
      {tab === 'predictive' && (
        <div className="space-y-6">
          <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900">
            <strong>Methodology Note:</strong> Predictive failure scores (0–100) use a transparent rule-based heuristic combining historical complaints, repeat failures, flood vulnerability, density, and active weather — not a statistically validated black-box ML model.
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {data.predictiveRisks.map((r: any) => (
              <div key={r.id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 shadow-xs">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-[11px] font-bold uppercase text-slate-500">{r.wardName}</div>
                    <h3 className="text-sm font-bold text-slate-900">{r.predictedProblem}</h3>
                    <div className="text-xs text-slate-500">{r.locationName}</div>
                  </div>
                  <div className="text-right">
                    <div className="text-2xl font-extrabold font-mono text-slate-900">{r.riskScore}</div>
                    <SeverityBadge severity={r.riskCategory.toUpperCase()} />
                  </div>
                </div>
                <ul className="space-y-1 text-xs text-slate-600 list-disc list-inside">
                  {r.supportingFactors.map((f: string, idx: number) => <li key={idx}>{f}</li>)}
                </ul>
                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                  <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-semibold font-mono">
                    Confidence: {Math.round((r.confidence ?? 0.7) * 100)}% ({r.confidenceLevel || 'Medium'})
                  </span>
                  {r.isDemoFallback && (
                    <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-semibold">
                      Demo Weather Input
                    </span>
                  )}
                </div>
                <div className="p-2.5 rounded-lg bg-teal-50 border border-teal-100 text-xs text-teal-900">
                  <strong>Preventive Action:</strong> {r.recommendedPreventiveAction}
                </div>
              </div>
            ))}
          </div>

          <SectionCard title="Seasonal Infrastructure Risk Forecast" subtitle="Monsoon, Summer, and Winter vulnerability profiles">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {data.seasonalForecast.map((s: any) => (
                <div key={s.season} className={`p-4 rounded-xl border space-y-2 ${s.active ? 'bg-sky-50 border-sky-300' : 'bg-slate-50 border-slate-200'}`}>
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-sm text-slate-900 flex items-center gap-1.5">
                      <CloudRain className="h-4 w-4 text-sky-600" /> {s.season}
                    </span>
                    <span className="font-mono text-sm font-extrabold text-slate-900">{s.riskScore}/100</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5 text-[10px]">
                    <span className="px-2 py-0.5 rounded-full bg-white border border-slate-200 font-semibold text-slate-700">
                      Conf: {Math.round((s.confidence ?? 0.75) * 100)}%
                    </span>
                    {s.isDemoScenario && (
                      <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-semibold">Demo Weather</span>
                    )}
                  </div>
                  <p className="text-xs text-slate-600">{s.historicalPattern}</p>
                  <div className="text-[11px] font-semibold text-slate-700">Vulnerable: {s.vulnerableWards.join(', ')}</div>
                  <ul className="text-[11px] text-slate-600 list-disc list-inside space-y-0.5">
                    {s.preventiveActions.map((a: string, i: number) => <li key={i}>{a}</li>)}
                  </ul>
                </div>
              ))}
            </div>
          </SectionCard>
        </div>
      )}

      {/* TAB 2: Root Cause + Dependency Graph */}
      {tab === 'root-cause' && (
        <div className="space-y-6">
          <SectionCard title="Civic Issue Dependency Graph" subtitle="Visual cause-and-effect map (solid = Confirmed, dashed = Suspected)">
            <div className="overflow-x-auto">
              <svg viewBox="0 0 660 390" className="w-full min-w-[580px] h-auto bg-slate-50 rounded-xl border border-slate-200">
                <defs>
                  <marker id="arrow-conf" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
                    <path d="M0,0 L8,4 L0,8 Z" fill="#0B1220" />
                  </marker>
                  <marker id="arrow-susp" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
                    <path d="M0,0 L8,4 L0,8 Z" fill="#D97706" />
                  </marker>
                </defs>
                {data.dependencyGraph.edges.map((e: any, idx: number) => {
                  const from = data.dependencyGraph.nodes.find((n: any) => n.id === e.from);
                  const to = data.dependencyGraph.nodes.find((n: any) => n.id === e.to);
                  if (!from || !to) return null;
                  const confirmed = e.status === 'Confirmed';
                  const midX = (from.x + to.x) / 2;
                  const midY = (from.y + to.y) / 2;
                  return (
                    <g key={idx}>
                      <line
                        x1={from.x}
                        y1={from.y}
                        x2={to.x}
                        y2={to.y}
                        stroke={confirmed ? '#0B1220' : '#D97706'}
                        strokeWidth={confirmed ? 2.5 : 2}
                        strokeDasharray={confirmed ? undefined : '6 4'}
                        markerEnd={confirmed ? 'url(#arrow-conf)' : 'url(#arrow-susp)'}
                      />
                      <rect x={midX - 42} y={midY - 9} width={84} height={18} rx={4} fill="#FFFFFF" stroke="#E2E8F0" />
                      <text x={midX} y={midY + 3} textAnchor="middle" fontSize="9" fontWeight="600" fill={confirmed ? '#0B1220' : '#B45309'}>
                        {e.label}
                      </text>
                    </g>
                  );
                })}
                {data.dependencyGraph.nodes.map((n: any) => (
                  <g key={n.id} transform={`translate(${n.x - 68}, ${n.y - 26})`}>
                    <rect
                      width="136"
                      height="52"
                      rx="10"
                      fill="#FFFFFF"
                      stroke={n.risk === 'CRITICAL' ? '#DC2626' : '#2563EB'}
                      strokeWidth="2"
                    />
                    <text x="68" y="22" textAnchor="middle" fontSize="10" fontWeight="700" fill="#0F172A">
                      {n.label}
                    </text>
                    <text x="68" y="38" textAnchor="middle" fontSize="9" fill="#64748B">
                      {n.category} • {n.count} linked
                    </text>
                  </g>
                ))}
              </svg>
            </div>
          </SectionCard>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {data.rootCauses.patternInsights.map((p: any) => (
              <div key={p.id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-slate-900">{p.pattern}</h3>
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border shrink-0 ${p.status === 'Confirmed' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-amber-50 text-amber-700 border-amber-200'}`}>
                    {p.status} ({Math.round(p.confidence * 100)}%)
                  </span>
                </div>
                <p className="text-xs text-slate-600"><strong>Inspection:</strong> {p.suggestedInspection}</p>
                <p className="text-xs text-slate-600"><strong>Prevention:</strong> {p.preventiveRecommendation}</p>
                <div className="text-[11px] font-mono text-slate-500">
                  Records: {p.supportingComplaintIds.join(', ') || 'Historical pattern'}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: Clusters, Repeat Failures & Hotspots */}
      {tab === 'clusters' && (
        <div className="space-y-6">
          <SectionCard title="Repeat-Failure & Warranty Breach Flagged Issues" subtitle="Recurring defects matched against prior repairs">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {repeatIssues.map((i) => (
                <Link key={i.id} to={`/issues/${i.id}`} className="p-4 rounded-xl border border-red-200 bg-red-50/40 hover:bg-red-50 transition-colors space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-bold text-red-700">{i.id}</span>
                    {i.warrantyFlag && <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-red-600 text-white">WARRANTY BREACH</span>}
                  </div>
                  <div className="text-sm font-bold text-slate-900">{i.title}</div>
                  <div className="text-xs text-slate-600">{i.wardName} • Prior Repair: {i.previousRepairId || 'Historical record'}</div>
                </Link>
              ))}
            </div>
          </SectionCard>

          <SectionCard title="Duplicate Report Clusters" subtitle="Multiple citizen submissions merged into single work orders while retaining every complaint ID">
            <div className="divide-y divide-slate-100">
              {clusteredIssues.map((i) => (
                <div key={i.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <Link to={`/issues/${i.id}`} className="font-mono text-xs font-bold text-blue-600 hover:underline">{i.id}</Link>
                    <span className="ml-2 text-xs font-semibold text-slate-900">{i.title}</span>
                    <div className="text-[11px] text-slate-500">{i.wardName} • Cluster {i.clusterId || 'Single-site spike'}</div>
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-blue-50 border border-blue-200 text-blue-800 text-xs font-bold">
                    {i.reports} reports merged
                  </span>
                </div>
              ))}
            </div>
          </SectionCard>

          <SectionCard title="Unresolved Issue Concentration Hotspots">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {data.hotspots.map((h: any) => (
                <div key={h.id} className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-1.5">
                  <div className="flex justify-between items-center">
                    <span className="text-sm font-bold text-slate-900">{h.label}</span>
                    <span className="text-xs font-mono font-bold text-amber-700">{h.unresolvedCount} open</span>
                  </div>
                  <div className="text-xs text-slate-500">{h.wardName} • Avg pending: {h.avgPendingAgeDays} days</div>
                  <div className="text-xs text-slate-700">{h.suggestedAction}</div>
                  <div className="text-[11px] font-mono text-slate-500">{h.complaintIds.join(', ')}</div>
                </div>
              ))}
            </div>
          </SectionCard>

          <SectionCard title="Emergency Route Protection (Hospitals & Fire Stations)">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {data.emergencyRoutes.map((er: any) => (
                <div key={er.assetId} className="p-4 rounded-xl border border-slate-200 bg-white space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-slate-900">{er.assetName}</span>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${er.riskLevel === 'CRITICAL' ? 'bg-red-100 text-red-700' : er.riskLevel === 'ELEVATED' ? 'bg-amber-100 text-amber-700' : 'bg-emerald-100 text-emerald-700'}`}>
                      {er.riskLevel}
                    </span>
                  </div>
                  <div className="text-xs text-slate-600">{er.suggestedAlternateNote}</div>
                  {er.obstructions.length > 0 && (
                    <div className="text-[11px] text-red-700 flex items-center gap-1 font-medium">
                      <ShieldAlert className="h-3.5 w-3.5" /> {er.obstructions.length} nearby obstruction(s): {er.obstructions.map((o: any) => `${o.id} (${o.distanceMeters}m)`).join(', ')}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </SectionCard>
        </div>
      )}

      {/* TAB 4: Social / Public News Signals */}
      {tab === 'signals' && (
        <div className="space-y-6">
          <div className="p-3 rounded-lg bg-slate-100 border border-slate-200 text-xs text-slate-700">
            Extensible public-signal monitoring using manual submissions and sample news feeds only. CivicSense does not scrape private accounts.
          </div>
          <SectionCard title="Submit Public Signal / News Tip">
            <form onSubmit={handleAddSignal} className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <input required value={sigText} onChange={(e) => setSigText(e.target.value)} placeholder="Describe public news/citizen alert..." className="md:col-span-1 px-3 py-2 text-xs border border-slate-200 rounded-lg" />
              <input value={sigLoc} onChange={(e) => setSigLoc(e.target.value)} placeholder="Location (e.g., MG Road)" className="px-3 py-2 text-xs border border-slate-200 rounded-lg" />
              <button type="submit" className="px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5">
                <Plus className="h-4 w-4" /> Log Signal
              </button>
            </form>
          </SectionCard>
          <div className="space-y-3">
            {signals.map((s) => (
              <div key={s.id} className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap justify-between gap-3">
                <div className="space-y-1 max-w-2xl">
                  <div className="text-[11px] font-bold text-blue-700 uppercase">{s.sourceLabel} • {s.category}</div>
                  <p className="text-sm text-slate-900">{s.rawText}</p>
                  <div className="text-xs text-slate-500">{s.locationText} ({s.wardName}) • Confidence {Math.round(s.confidence * 100)}%</div>
                </div>
                <span className="h-fit px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 text-[11px] font-semibold">{s.status.replace('_', ' ')}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 5: Vehicle Camera Frame Detector */}
      {tab === 'vehicle' && (
        <SectionCard title="Camera-on-Vehicle Auto Detection (Prototype)" subtitle="Upload a survey vehicle frame to create an unverified DRAFT record for authority review">
          <form onSubmit={handleVehicleDetect} className="space-y-4 max-w-2xl">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Road Survey Frame (optional demo)</label>
                <input type="file" accept="image/*" onChange={(e) => setCamFile(e.target.files?.[0] || null)} className="text-xs block w-full" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Detection Hint</label>
                <input value={camHint} onChange={(e) => setCamHint(e.target.value)} className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg" />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Route / Frame Location</label>
              <input value={camLoc} onChange={(e) => setCamLoc(e.target.value)} className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg" />
            </div>
            <button type="submit" disabled={camBusy} className="px-5 py-2.5 rounded-lg bg-[#0B1220] text-white text-xs font-semibold inline-flex items-center gap-2 disabled:opacity-50">
              {camBusy ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />}
              Run Frame Detection & Create Draft
            </button>
          </form>

          {camResult && (
            <div className="mt-5 p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-2">
              <div className="font-bold">Draft Created: <span className="font-mono">{camResult.draftId}</span> (Unverified Draft — NOT auto-published)</div>
              <div>Detected: <strong>{camResult.analysis.issueType}</strong> ({camResult.analysis.severity}) — {camResult.analysis.description}</div>
              <Link to="/authority/complaints" className="inline-block font-bold text-blue-700 underline">Review & Confirm in Complaint Management →</Link>
            </div>
          )}
        </SectionCard>
      )}
    </div>
  );
};
