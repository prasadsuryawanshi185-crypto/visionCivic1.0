import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ClipboardList, CheckCircle2, XCircle, Award, FileBadge, Wrench } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  fetchContractorScorecards,
  fetchIssues,
  fetchWarranties,
  fetchWorkOrders,
  respondWorkOrderApi,
} from '../../services/api';
import { ContractorScorecard, Issue, WarrantyRecord, WorkOrder } from '../../types';
import {
  LoadingState,
  PriorityPill,
  SectionCard,
  StatCard,
  StatusBadge,
} from '../../components/ui/Primitives';
import { RepairVerificationCard } from '../../components/RepairVerificationCard';

export const ContractorPortalPage: React.FC<{ section?: 'dashboard' | 'orders' | 'progress' | 'upload' | 'warranties' | 'scorecard' }> = ({
  section = 'dashboard',
}) => {
  const { user } = useAuth();
  const [orders, setOrders] = useState<WorkOrder[]>([]);
  const [issues, setIssues] = useState<Issue[]>([]);
  const [warranties, setWarranties] = useState<WarrantyRecord[]>([]);
  const [scorecard, setScorecard] = useState<ContractorScorecard | null>(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    const [wo, iss, war, scores] = await Promise.all([
      fetchWorkOrders(),
      fetchIssues({ contractorId: user?.contractorId }),
      fetchWarranties(),
      fetchContractorScorecards(),
    ]);
    setOrders(wo);
    setIssues(iss);
    setWarranties(war);
    setScorecard(scores.find((s) => s.contractorId === user?.contractorId) || scores[0] || null);
    setLoading(false);
  };

  useEffect(() => { load(); }, [user?.contractorId]);

  const handleOrderAction = async (woId: string, response: 'ACCEPTED' | 'REJECTED', progressPercent?: number) => {
    await respondWorkOrderApi(woId, { response, progressPercent });
    load();
  };

  if (loading) return <LoadingState label="Loading contractor workspace..." />;

  const breached = warranties.filter((w) => w.status === 'BREACHED').length;

  return (
    <div className="space-y-6">
      <div>
        <span className="text-[11px] font-mono font-bold uppercase px-2.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800">
          Contractor Workspace
        </span>
        <h1 className="text-2xl font-extrabold text-slate-900 mt-1">{user?.name}</h1>
        <p className="text-xs text-slate-500">Manage assigned repair work orders, upload before/after completion proof, and monitor warranty obligations.</p>
      </div>

      {(section === 'dashboard' || section === 'scorecard') && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard title="Assigned Work Orders" value={orders.length} subtitle="Active cluster tickets" icon={ClipboardList} accent="blue" />
          <StatCard title="Performance Score" value={`${scorecard?.overallScore ?? 0}/100`} subtitle={`Rank #${scorecard?.rank ?? '-'} city-wide`} icon={Award} accent="teal" />
          <StatCard title="On-Time Completion" value={`${scorecard?.onTimeRatePct ?? 0}%`} subtitle={`Avg ${scorecard?.avgCompletionDays ?? 0}d`} icon={Wrench} accent="emerald" />
          <StatCard title="Warranty Obligations" value={warranties.length} subtitle={`${breached} breached`} icon={FileBadge} accent={breached > 0 ? 'red' : 'navy'} />
        </div>
      )}

      {(section === 'dashboard' || section === 'orders' || section === 'progress') && (
        <SectionCard title="Assigned Work Orders" subtitle="Accept/reject assignments and update field repair progress">
          <div className="space-y-3">
            {orders.length === 0 ? (
              <p className="text-xs text-slate-500">No work orders currently assigned.</p>
            ) : (
              orders.map((wo) => (
                <div key={wo.id} className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-blue-600">{wo.id}</span>
                        <StatusBadge status={wo.status} />
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-white border border-slate-200">{wo.contractorResponse}</span>
                      </div>
                      <div className="text-sm font-bold text-slate-900 mt-1">{wo.title}</div>
                      <div className="text-xs text-slate-500">{wo.wardName} • {wo.totalReports} reports • Linked: {wo.complaintIds.join(', ')}</div>
                    </div>
                    <PriorityPill score={wo.priorityScore} />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200/70">
                    <div className="flex items-center gap-3 text-xs">
                      <span className="font-semibold text-slate-700">Progress: {wo.progressPercent}%</span>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={25}
                        value={wo.progressPercent}
                        onChange={(e) => handleOrderAction(wo.id, 'ACCEPTED', Number(e.target.value))}
                        aria-label={`Progress for ${wo.id}`}
                        className="accent-blue-600"
                      />
                    </div>
                    <div className="flex gap-2">
                      {wo.contractorResponse === 'PENDING' && (
                        <>
                          <button type="button" onClick={() => handleOrderAction(wo.id, 'ACCEPTED', 25)} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold">
                            <CheckCircle2 className="h-3.5 w-3.5" /> Accept
                          </button>
                          <button type="button" onClick={() => handleOrderAction(wo.id, 'REJECTED', 0)} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs font-semibold">
                            <XCircle className="h-3.5 w-3.5" /> Reject
                          </button>
                        </>
                      )}
                      {wo.complaintIds[0] && (
                        <Link to={`/issues/${wo.complaintIds[0]}`} className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-100">
                          Open Evidence
                        </Link>
                      )}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </SectionCard>
      )}

      {section === 'upload' && (
        <div className="space-y-6">
          {issues.map((i) => (
            <div key={i.id} className="space-y-2">
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs font-bold text-blue-600">{i.id}</span>
                <span className="text-sm font-bold text-slate-900">{i.title}</span>
              </div>
              <RepairVerificationCard issue={i} onUpdate={() => load()} />
            </div>
          ))}
        </div>
      )}

      {(section === 'dashboard' || section === 'warranties') && (
        <SectionCard title="Warranty Obligations" subtitle="Completed repairs under active quality warranty">
          <div className="divide-y divide-slate-100">
            {warranties.map((w) => (
              <div key={w.id} className="py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div>
                  <span className="font-mono font-bold text-slate-900">{w.id}</span>
                  <span className="ml-2 font-semibold text-slate-700">{w.repairType} — {w.locationName}</span>
                  <div className="text-slate-500">Valid until {new Date(w.endDate).toLocaleDateString('en-IN')}</div>
                </div>
                <span className={`px-2 py-0.5 rounded font-bold ${w.status === 'BREACHED' ? 'bg-red-600 text-white' : 'bg-emerald-50 text-emerald-700 border border-emerald-200'}`}>
                  {w.status}
                </span>
              </div>
            ))}
          </div>
        </SectionCard>
      )}
    </div>
  );
};
