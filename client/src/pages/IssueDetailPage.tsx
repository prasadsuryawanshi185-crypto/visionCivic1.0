import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  MapPin,
  Clock,
  Users,
  Building2,
  ShieldAlert,
  GitBranch,
  AlertTriangle,
  Wrench,
  TrendingUp,
} from 'lucide-react';
import { Contractor, Department, Issue } from '../types';
import { fetchIssueById, fetchReferenceData, updateIssueStatus } from '../services/api';
import {
  LoadingState,
  ModalDialog,
  PriorityPill,
  SectionCard,
  SeverityBadge,
  StatusBadge,
} from '../components/ui/Primitives';
import { RepairVerificationCard } from '../components/RepairVerificationCard';
import { useAuth } from '../context/AuthContext';

export const IssueDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [issue, setIssue] = useState<Issue | null>(null);
  const [loading, setLoading] = useState(true);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [contractors, setContractors] = useState<Contractor[]>([]);
  const [assignOpen, setAssignOpen] = useState(false);
  const [selDept, setSelDept] = useState('');
  const [selCtr, setSelCtr] = useState('');
  const [selStatus, setSelStatus] = useState('ASSIGNED');
  const [assignNotes, setAssignNotes] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    Promise.all([fetchIssueById(id), fetchReferenceData()])
      .then(([iss, ref]) => {
        setIssue(iss);
        setDepartments(ref.departments);
        setContractors(ref.contractors);
        setSelDept(iss.departmentId);
        setSelCtr(iss.contractorId || '');
        setSelStatus(iss.status);
      })
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) return <LoadingState label={`Loading complaint ${id}...`} />;
  if (!issue) {
    return (
      <div className="max-w-md mx-auto py-16 text-center space-y-3">
        <h2 className="text-xl font-bold text-slate-900">Complaint Not Found</h2>
        <button onClick={() => navigate(-1)} className="px-4 py-2 rounded-lg bg-[#0B1220] text-white text-xs font-semibold">Go Back</button>
      </div>
    );
  }

  const handleAssignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionError(null);
    try {
      const updated = await updateIssueStatus(issue.id, {
        departmentId: selDept,
        contractorId: selCtr || null,
        status: selStatus,
        notes: assignNotes || 'Updated assignment from issue workspace.',
      });
      setIssue(updated);
      setAssignOpen(false);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to update assignment.');
    }
  };

  const handleEscalate = async () => {
    setActionError(null);
    try {
      const nextLevel = Math.min(4, issue.escalationLevel + 1);
      const updated = await updateIssueStatus(issue.id, {
        escalationLevel: nextLevel,
        notes: `Escalated to Level ${nextLevel} authority via escalation ladder.`,
      });
      setIssue(updated);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to escalate complaint.');
    }
  };

  const hoursRemaining = Math.round((new Date(issue.slaDeadline).getTime() - Date.now()) / 3600000);

  return (
    <div className="max-w-6xl mx-auto py-4 px-2 sm:px-4 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button onClick={() => navigate(-1)} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50">
          <ArrowLeft className="h-4 w-4" /> Back
        </button>
        {user?.role === 'AUTHORITY' && (
          <div className="flex gap-2">
            <button onClick={handleEscalate} className="px-3.5 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold hover:bg-amber-100">
              Escalate (Lvl {issue.escalationLevel}/4)
            </button>
            <button onClick={() => setAssignOpen(true)} className="px-4 py-1.5 rounded-lg bg-[#0B1220] text-white text-xs font-semibold hover:bg-slate-800">
              Assign / Update Status
            </button>
          </div>
        )}
      </div>

      {actionError && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0" /> {actionError}
        </div>
      )}

      {/* Main Header Card */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-xs space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">{issue.id}</span>
              <SeverityBadge severity={issue.severity} />
              <StatusBadge status={issue.status} />
              {issue.warrantyFlag && (
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-red-600 text-white">WARRANTY BREACH</span>
              )}
              {issue.isRepeatFailure && (
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200">REPEAT FAILURE</span>
              )}
            </div>
            <h1 className="text-2xl font-extrabold text-slate-900 mt-1">{issue.title}</h1>
            <p className="text-xs text-slate-600 flex items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5 text-teal-600" /> {issue.address} ({issue.wardName})
            </p>
          </div>

          <div className="text-right">
            <div className="text-[11px] font-semibold uppercase text-slate-500">Public Impact Priority</div>
            <div className="flex items-center justify-end gap-2 mt-1">
              <PriorityPill score={issue.priorityScore} />
              <span className="text-sm font-bold text-slate-800">/100 ({issue.priorityLevel})</span>
            </div>
            <div className={`text-[11px] font-semibold mt-1 ${hoursRemaining < 0 ? 'text-red-600' : 'text-slate-500'}`}>
              {hoursRemaining < 0 ? `SLA Overdue by ${Math.abs(Math.round(hoursRemaining / 24))}d` : `SLA Due in ${hoursRemaining}h`}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div className="p-3 rounded-lg bg-slate-50 border border-slate-100">
            <div className="text-slate-500 font-medium flex items-center gap-1"><Users className="h-3.5 w-3.5" /> Clustered Reports</div>
            <div className="text-lg font-extrabold text-slate-900 mt-0.5">{issue.reports}</div>
          </div>
          <div className="p-3 rounded-lg bg-slate-50 border border-slate-100">
            <div className="text-slate-500 font-medium flex items-center gap-1"><Clock className="h-3.5 w-3.5" /> Pending Age</div>
            <div className="text-lg font-extrabold text-slate-900 mt-0.5">{issue.ageInDays} days</div>
          </div>
          <div className="p-3 rounded-lg bg-slate-50 border border-slate-100">
            <div className="text-slate-500 font-medium flex items-center gap-1"><Building2 className="h-3.5 w-3.5" /> Department</div>
            <div className="text-xs font-bold text-slate-900 mt-1 truncate">{issue.department}</div>
          </div>
          <div className="p-3 rounded-lg bg-slate-50 border border-slate-100">
            <div className="text-slate-500 font-medium flex items-center gap-1"><Wrench className="h-3.5 w-3.5" /> Contractor</div>
            <div className="text-xs font-bold text-slate-900 mt-1 truncate">{issue.contractorName || 'Unassigned'}</div>
          </div>
        </div>
      </div>

      {/* Priority Breakdown */}
      <SectionCard title="Transparent 8-Factor Priority Breakdown" subtitle={issue.priorityExplanation}>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {issue.priorityBreakdown.map((b) => (
            <div key={b.key} className="p-3 rounded-lg border border-slate-200 bg-slate-50/60 space-y-1.5">
              <div className="flex justify-between text-xs font-bold text-slate-800">
                <span>{b.label}</span>
                <span className="font-mono">{b.score}/{b.maxScore}</span>
              </div>
              <div className="h-1.5 rounded-full bg-slate-200 overflow-hidden">
                <div className="h-full bg-blue-600 rounded-full" style={{ width: `${Math.round((b.score / Math.max(1, b.maxScore)) * 100)}%` }} />
              </div>
              <p className="text-[11px] text-slate-500">{b.detail}</p>
            </div>
          ))}
        </div>
      </SectionCard>

      {/* Media + Root Cause + Impact */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <SectionCard title="Defect Evidence & Inspection Notes" subtitle={`AI Classification Confidence: ${Math.round(issue.confidence * 100)}%`}>
          <div className="space-y-4">
            <img src={issue.image} alt={issue.title} className="h-60 w-full object-cover rounded-xl border border-slate-200" />
            <p className="text-xs text-slate-700 leading-relaxed">{issue.description}</p>
            <div className="p-3 rounded-lg bg-teal-50 border border-teal-200 text-xs text-teal-900">
              <strong>Recommended Action:</strong> {issue.recommendedAction}
            </div>
            {issue.riskFactors.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-[11px] font-bold uppercase text-slate-500">Assessed Safety Risks</div>
                {issue.riskFactors.map((r, i) => (
                  <div key={i} className="text-xs text-red-800 bg-red-50 border border-red-100 rounded-lg px-3 py-1.5 flex items-center gap-2">
                    <ShieldAlert className="h-3.5 w-3.5 text-red-600 shrink-0" /> {r}
                  </div>
                ))}
              </div>
            )}
          </div>
        </SectionCard>

        <div className="space-y-6">
          {issue.citizenImpact && (
            <SectionCard title="Citizen Impact Estimator" subtitle="Modeled proxy estimate — not an exact census count">
              <div className="space-y-2 text-xs">
                <div className="flex items-baseline gap-2">
                  <TrendingUp className="h-4 w-4 text-blue-600" />
                  <span className="text-2xl font-extrabold text-slate-900">
                    {issue.citizenImpact.estimatedAffectedMin.toLocaleString()} – {issue.citizenImpact.estimatedAffectedMax.toLocaleString()}
                  </span>
                  <span className="text-slate-500">estimated citizens affected</span>
                </div>
                <p className="text-slate-600">{issue.citizenImpact.methodology}</p>
                <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2">{issue.citizenImpact.uncertaintyNote}</p>
              </div>
            </SectionCard>
          )}

          {issue.rootCause && (
            <SectionCard
              title="Root-Cause Intelligence"
              action={
                <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${issue.rootCause.status === 'Confirmed' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-amber-50 text-amber-700 border-amber-200'}`}>
                  {issue.rootCause.status} ({Math.round(issue.rootCause.confidence * 100)}%)
                </span>
              }
            >
              <div className="space-y-2 text-xs">
                <div className="font-bold text-slate-900 flex items-center gap-1.5">
                  <GitBranch className="h-4 w-4 text-teal-600" /> {issue.rootCause.suspectedCause}
                </div>
                <p className="text-slate-600"><strong>Inspection:</strong> {issue.rootCause.suggestedInspection}</p>
                <p className="text-slate-600"><strong>Preventive Action:</strong> {issue.rootCause.preventiveRecommendation}</p>
                <div className="text-[11px] text-slate-500 font-mono">
                  Supporting IDs: {issue.rootCause.supportingComplaintIds.join(', ')}
                </div>
              </div>
            </SectionCard>
          )}

          {issue.nearbyAssets && issue.nearbyAssets.length > 0 && (
            <SectionCard title="Nearby Critical Facilities">
              <div className="space-y-2">
                {issue.nearbyAssets.map((a) => (
                  <div key={a.name} className="flex items-center justify-between text-xs border border-slate-100 rounded-lg px-3 py-2 bg-slate-50">
                    <div>
                      <span className="font-bold text-slate-800">{a.name}</span>
                      <span className="ml-2 text-[10px] uppercase text-slate-500">{a.type.replace('_', ' ')}</span>
                    </div>
                    <span className="font-mono font-bold text-slate-700">{a.distanceMeters}m</span>
                  </div>
                ))}
              </div>
            </SectionCard>
          )}
        </div>
      </div>

      {/* Visual Status Timeline */}
      <SectionCard title="Complaint Status Timeline" subtitle={`${issue.timeline.length} logged audit events`}>
        <div className="relative border-l-2 border-slate-200 ml-3 pl-6 space-y-5">
          {issue.timeline.map((ev, idx) => (
            <div key={idx} className="relative">
              <div className="absolute -left-[31px] top-1 h-3.5 w-3.5 rounded-full bg-blue-600 border-2 border-white ring-2 ring-blue-100" />
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold text-slate-900">{ev.label}</span>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-100 text-slate-600">{ev.date}</span>
                {ev.actor && <span className="text-[10px] text-slate-500">by {ev.actor}</span>}
              </div>
              <p className="text-xs text-slate-600 mt-1">{ev.description}</p>
            </div>
          ))}
        </div>
      </SectionCard>

      {/* Repair Verification */}
      <RepairVerificationCard issue={issue} onUpdate={setIssue} />

      {/* Authority Assign Modal */}
      <ModalDialog open={assignOpen} onClose={() => setAssignOpen(false)} title={`Manage Assignment — ${issue.id}`}>
        <form onSubmit={handleAssignSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Status</label>
            <select value={selStatus} onChange={(e) => setSelStatus(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white">
              {['SUBMITTED', 'AI_ANALYSED', 'UNDER_REVIEW', 'ASSIGNED', 'WORK_SCHEDULED', 'IN_PROGRESS', 'RESOLVED', 'VERIFICATION_PENDING', 'VERIFIED', 'REOPENED', 'REJECTED'].map((s) => (
                <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Department</label>
            <select value={selDept} onChange={(e) => setSelDept(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white">
              {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Contractor</label>
            <select value={selCtr} onChange={(e) => setSelCtr(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white">
              <option value="">Unassigned</option>
              {contractors.map((c) => <option key={c.id} value={c.id}>{c.name} — {c.specialty}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Dispatch Notes</label>
            <textarea rows={2} value={assignNotes} onChange={(e) => setAssignNotes(e.target.value)} placeholder="Instructions for crew or contractor..." className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setAssignOpen(false)} className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-semibold">Cancel</button>
            <button type="submit" className="px-5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold">Save Update</button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
};
