import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from 'recharts';
import {
  Building2,
  Award,
  AlertTriangle,
  RotateCcw,
  Plus,
  Calendar as CalIcon,
  List,
  ShieldCheck,
} from 'lucide-react';
import {
  createScheduleApi,
  fetchAuditLogsApi,
  fetchBudgets,
  fetchContractorScorecards,
  fetchDashboardStats,
  fetchIssues,
  fetchReferenceData,
  fetchSchedules,
  fetchWarranties,
  resetDemoDataApi,
  updateIssueStatus,
} from '../../services/api';
import { BudgetItem, ContractorScorecard, Department, Issue, WarrantyRecord } from '../../types';
import {
  LoadingState,
  ModalDialog,
  PriorityPill,
  ResponsiveTable,
  SectionCard,
  SeverityBadge,
  StatCard,
  StatusBadge,
  formatINR,
} from '../../components/ui/Primitives';
import { RepairVerificationCard } from '../../components/RepairVerificationCard';

export const DepartmentsPage: React.FC = () => {
  const [depts, setDepts] = useState<Department[]>([]);
  const [issues, setIssues] = useState<Issue[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([fetchReferenceData(), fetchIssues()])
      .then(([r, i]) => {
        setDepts(r.departments);
        setIssues(i);
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingState />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900">Department Management</h1>
        <p className="text-xs text-slate-500">Municipal department heads, SLA targets, and active workloads.</p>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {depts.map((d) => {
          const deptIssues = issues.filter((i) => i.departmentId === d.id);
          const open = deptIssues.filter((i) => !['VERIFIED', 'RESOLVED'].includes(i.status)).length;
          const overdue = deptIssues.filter((i) => i.isOverdue).length;
          return (
            <div key={d.id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 shadow-xs">
              <div className="flex items-start justify-between">
                <div className="h-9 w-9 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center"><Building2 className="h-5 w-5" /></div>
                <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700">{d.code}</span>
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">{d.name}</h3>
                <p className="text-xs text-slate-500">{d.head_officer} • {d.contact_email}</p>
              </div>
              <div className="grid grid-cols-3 gap-2 text-center bg-slate-50 p-2.5 rounded-lg text-xs border border-slate-100">
                <div><div className="text-[10px] text-slate-500">Total</div><div className="font-bold">{deptIssues.length}</div></div>
                <div><div className="text-[10px] text-slate-500">Open</div><div className="font-bold text-blue-700">{open}</div></div>
                <div><div className="text-[10px] text-slate-500">Overdue</div><div className="font-bold text-red-600">{overdue}</div></div>
              </div>
              <div className="text-[11px] text-slate-500">
                SLA Targets — Crit: {d.sla_hours_critical}h • High: {d.sla_hours_high}h • Med: {d.sla_hours_medium}h
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const ContractorsPage: React.FC = () => {
  const [scores, setScores] = useState<ContractorScorecard[]>([]);
  const [warranties, setWarranties] = useState<WarrantyRecord[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([fetchContractorScorecards(), fetchWarranties()])
      .then(([s, w]) => {
        setScores(s);
        setWarranties(w);
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingState />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900">Contractor Scorecards & Warranties</h1>
        <p className="text-xs text-slate-500">Transparent performance ranking based on completion time, verification pass rate, repeat failures & warranties.</p>
      </div>

      <ResponsiveTable label="Contractor scorecards">
        <table className="text-left text-xs">
          <thead className="border-b border-slate-200 text-slate-600 uppercase text-[11px]">
            <tr>
              <th className="py-3 px-4">Rank</th>
              <th className="py-3 px-4">Contractor</th>
              <th className="py-3 px-4">Score</th>
              <th className="py-3 px-4">Assigned / Done</th>
              <th className="py-3 px-4">On-Time %</th>
              <th className="py-3 px-4">Avg Days</th>
              <th className="py-3 px-4">Repeats</th>
              <th className="py-3 px-4">Warranty Breaches</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {scores.map((c) => (
              <tr key={c.contractorId} className="hover:bg-slate-50">
                <td className="py-3 px-4 font-mono font-bold text-slate-700">#{c.rank}</td>
                <td className="py-3 px-4">
                  <div className="font-bold text-slate-900">{c.name}</div>
                  <div className="text-slate-500">{c.specialty} • {c.licenseNo}</div>
                </td>
                <td className="py-3 px-4"><span className="font-mono font-extrabold text-sm text-teal-700 flex items-center gap-1"><Award className="h-3.5 w-3.5" /> {c.overallScore}</span></td>
                <td className="py-3 px-4 font-semibold">{c.totalAssigned} / {c.completedCount}</td>
                <td className="py-3 px-4">{c.onTimeRatePct}%</td>
                <td className="py-3 px-4">{c.avgCompletionDays > 0 ? `${c.avgCompletionDays}d` : '—'}</td>
                <td className="py-3 px-4">{c.repeatFailures}</td>
                <td className="py-3 px-4">
                  {c.warrantyBreaches > 0 ? (
                    <span className="px-2 py-0.5 rounded-full bg-red-100 text-red-700 font-bold">{c.warrantyBreaches} BREACHED</span>
                  ) : (
                    <span className="text-emerald-700 font-semibold">0</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </ResponsiveTable>

      <SectionCard title="Active & Breached Repair Warranties" subtitle="Automatic repeat-failure detection flags issues recurring during warranty periods">
        <ResponsiveTable label="Warranty obligations table">
          <table className="text-left text-xs">
            <thead className="border-b border-slate-200 text-slate-600 uppercase text-[11px]">
              <tr>
                <th className="py-2.5 px-3">Warranty</th>
                <th className="py-2.5 px-3">Contractor</th>
                <th className="py-2.5 px-3">Location</th>
                <th className="py-2.5 px-3">Repair Type</th>
                <th className="py-2.5 px-3">Valid Until</th>
                <th className="py-2.5 px-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {warranties.map((w) => (
                <tr key={w.id}>
                  <td className="py-2.5 px-3 font-mono font-bold">{w.id}</td>
                  <td className="py-2.5 px-3">{w.contractorName}</td>
                  <td className="py-2.5 px-3">{w.locationName} ({w.wardName})</td>
                  <td className="py-2.5 px-3">{w.repairType}</td>
                  <td className="py-2.5 px-3">{new Date(w.endDate).toLocaleDateString('en-IN')}</td>
                  <td className="py-2.5 px-3">
                    {w.status === 'BREACHED' ? (
                      <Link to={`/issues/${w.breachComplaintId || w.complaintId}`} className="px-2 py-0.5 rounded bg-red-600 text-white font-bold">
                        BREACHED ({w.breachComplaintId})
                      </Link>
                    ) : (
                      <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold">ACTIVE</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </ResponsiveTable>
      </SectionCard>
    </div>
  );
};

export const RepairVerificationQueuePage: React.FC = () => {
  const [issues, setIssues] = useState<Issue[]>([]);
  const [loading, setLoading] = useState(true);

  const load = () => {
    fetchIssues()
      .then((all) =>
        setIssues(all.filter((i) => i.status === 'VERIFICATION_PENDING' || i.status === 'RESOLVED' || i.afterImage))
      )
      .finally(() => setLoading(false));
  };
  useEffect(() => { load(); }, []);

  if (loading) return <LoadingState />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900 flex items-center gap-2">
          <ShieldCheck className="h-6 w-6 text-teal-600" /> Repair Verification Queue
        </h1>
        <p className="text-xs text-slate-500">Review before/after evidence, AI advisory checks, and issue official human approval or reopen.</p>
      </div>
      <div className="space-y-6">
        {issues.map((i) => (
          <div key={i.id} className="space-y-2">
            <div className="flex items-center gap-2 px-1">
              <Link to={`/issues/${i.id}`} className="font-mono text-xs font-bold text-blue-600 hover:underline">{i.id}</Link>
              <span className="text-sm font-bold text-slate-900">{i.title}</span>
              <StatusBadge status={i.status} />
            </div>
            <RepairVerificationCard issue={i} onUpdate={() => load()} />
          </div>
        ))}
      </div>
    </div>
  );
};

export const EscalationCenterPage: React.FC = () => {
  const [issues, setIssues] = useState<Issue[]>([]);
  const [loading, setLoading] = useState(true);

  const load = () => {
    fetchIssues()
      .then((all) => setIssues(all.filter((i) => !['VERIFIED', 'REJECTED'].includes(i.status))))
      .finally(() => setLoading(false));
  };
  useEffect(() => { load(); }, []);

  const escalate = async (issue: Issue) => {
    const next = Math.min(4, issue.escalationLevel + 1);
    await updateIssueStatus(issue.id, { escalationLevel: next, notes: `Escalated to Level ${next} authority.` });
    load();
  };

  if (loading) return <LoadingState />;
  const overdue = issues.filter((i) => i.isOverdue);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900">SLA Escalation Center</h1>
        <p className="text-xs text-slate-500">
          4-Level Ladder: L1 Assigned Dept → L2 Dept Supervisor → L3 Municipal Officer → L4 Senior Authority.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard title="SLA Overdue" value={overdue.length} subtitle="Require immediate escalation" icon={AlertTriangle} accent="red" />
        <StatCard title="Level 3+ Escalations" value={issues.filter((i) => i.escalationLevel >= 3).length} subtitle="Commissioner / Senior review" icon={AlertTriangle} accent="amber" />
        <StatCard title="Total Open Tracked" value={issues.length} subtitle="Active resolution timers" icon={AlertTriangle} accent="blue" />
      </div>

      <ResponsiveTable label="SLA escalation table">
        <table className="text-left text-xs">
          <thead className="border-b border-slate-200 text-slate-600 uppercase text-[11px]">
            <tr>
              <th className="py-3 px-4">ID</th>
              <th className="py-3 px-4">Complaint</th>
              <th className="py-3 px-4">Severity</th>
              <th className="py-3 px-4">Age / SLA Timer</th>
              <th className="py-3 px-4">Ladder Level</th>
              <th className="py-3 px-4">Responsible</th>
              <th className="py-3 px-4 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {issues.sort((a, b) => Number(b.isOverdue) - Number(a.isOverdue) || b.priorityScore - a.priorityScore).map((i) => {
              const hrsLeft = Math.round((new Date(i.slaDeadline).getTime() - Date.now()) / 3600000);
              const levelLabel = ['', 'L1 Dept', 'L2 Supervisor', 'L3 Municipal Officer', 'L4 Senior Authority'][i.escalationLevel] || 'L1 Dept';
              return (
                <tr key={i.id} className={i.isOverdue ? 'bg-red-50/40' : ''}>
                  <td className="py-3 px-4 font-mono font-bold text-blue-600"><Link to={`/issues/${i.id}`} className="hover:underline">{i.id}</Link></td>
                  <td className="py-3 px-4"><div className="font-semibold text-slate-900">{i.title}</div><div className="text-slate-500">{i.wardName}</div></td>
                  <td className="py-3 px-4"><SeverityBadge severity={i.severity} /></td>
                  <td className="py-3 px-4">
                    <div className="font-bold text-slate-800">{i.ageInDays}d old</div>
                    <div className={`text-[11px] font-semibold ${hrsLeft < 0 ? 'text-red-600' : 'text-emerald-700'}`}>
                      {hrsLeft < 0 ? `Overdue by ${Math.abs(hrsLeft)}h` : `${hrsLeft}h left`}
                    </div>
                  </td>
                  <td className="py-3 px-4"><span className="px-2 py-0.5 rounded bg-slate-100 font-bold text-slate-800">{levelLabel}</span></td>
                  <td className="py-3 px-4 text-slate-600">{i.assignedOfficer || i.department}</td>
                  <td className="py-3 px-4 text-right">
                    <button
                      type="button"
                      disabled={i.escalationLevel >= 4}
                      onClick={() => escalate(i)}
                      className="px-3 py-1 rounded bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-semibold disabled:opacity-40"
                    >
                      Escalate +1
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </ResponsiveTable>
    </div>
  );
};

export const BudgetTrackerPage: React.FC = () => {
  const [data, setData] = useState<{ summary: any; items: BudgetItem[] } | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchBudgets().then(setData).finally(() => setLoading(false));
  }, []);

  if (loading || !data) return <LoadingState />;

  return (
    <div className="space-y-6">
      <div>
        <span className="text-[11px] font-mono font-bold uppercase px-2.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800">
          Simulated Expenditure Data (Demo)
        </span>
        <h1 className="text-2xl font-extrabold text-slate-900 mt-1">Civic Budget Utilization Tracker</h1>
        <p className="text-xs text-slate-500">FY 2026-27 department & ward-wise infrastructure maintenance allocations (simulated figures).</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard title="Allocated Budget" value={formatINR(data.summary.totalAllocated)} subtitle="Simulated municipal pool" icon={Building2} accent="navy" />
        <StatCard title="Utilized Spend" value={formatINR(data.summary.totalUtilized)} subtitle={`${data.summary.overallPct}% utilized`} icon={Award} accent="blue" />
        <StatCard title="Remaining Balance" value={formatINR(data.summary.totalRemaining)} subtitle="Available for preventive works" icon={ShieldCheck} accent="teal" />
      </div>

      <SectionCard title="Allocated vs Utilized by Project (INR Lakhs)">
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data.items.map((b) => ({ name: b.category, allocated: Math.round(b.allocatedInr / 100000), utilized: Math.round(b.utilizedInr / 100000) }))}>
              <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" />
              <XAxis dataKey="name" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip />
              <Bar dataKey="allocated" name="Allocated (₹L)" fill="#CBD5E1" radius={[5, 5, 0, 0]} />
              <Bar dataKey="utilized" name="Utilized (₹L)" fill="#2563EB" radius={[5, 5, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </SectionCard>

      <ResponsiveTable label="Budget line items">
        <table className="text-left text-xs">
          <thead className="border-b border-slate-200 text-slate-600 uppercase text-[11px]">
            <tr>
              <th className="py-3 px-4">Project</th>
              <th className="py-3 px-4">Department</th>
              <th className="py-3 px-4">Ward</th>
              <th className="py-3 px-4">Allocated</th>
              <th className="py-3 px-4">Utilized</th>
              <th className="py-3 px-4">Utilization</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {data.items.map((b) => (
              <tr key={b.id}>
                <td className="py-3 px-4 font-bold text-slate-900">{b.projectName}</td>
                <td className="py-3 px-4 text-slate-600">{b.departmentName}</td>
                <td className="py-3 px-4">{b.wardName}</td>
                <td className="py-3 px-4 font-mono">{formatINR(b.allocatedInr)}</td>
                <td className="py-3 px-4 font-mono">{formatINR(b.utilizedInr)}</td>
                <td className="py-3 px-4">
                  <div className="flex items-center gap-2">
                    <div className="w-20 h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div className="h-full bg-blue-600 rounded-full" style={{ width: `${b.utilizationPct}%` }} />
                    </div>
                    <span className="font-mono font-bold">{b.utilizationPct}%</span>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </ResponsiveTable>
    </div>
  );
};

export const MaintenanceCalendarPage: React.FC = () => {
  const [schedules, setSchedules] = useState<any[]>([]);
  const [view, setView] = useState<'list' | 'calendar'>('list');
  const [monthOffset, setMonthOffset] = useState(0);
  const [openAdd, setOpenAdd] = useState(false);
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [type, setType] = useState('PREVENTIVE_MAINTENANCE');
  const [loading, setLoading] = useState(true);

  const load = () => fetchSchedules().then(setSchedules).finally(() => setLoading(false));
  useEffect(() => { load(); }, []);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    await createScheduleApi({ title, scheduledDate: new Date(date).toISOString(), type });
    setTitle('');
    setOpenAdd(false);
    load();
  };

  if (loading) return <LoadingState />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Infrastructure Maintenance Calendar</h1>
          <p className="text-xs text-slate-500">Scheduled inspections, preventive maintenance, contractor slots & warranty expirations.</p>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={() => setView('list')} className={`px-3 py-1.5 rounded-lg text-xs font-semibold border inline-flex items-center gap-1 ${view === 'list' ? 'bg-[#0B1220] text-white' : 'bg-white border-slate-200'}`}>
            <List className="h-3.5 w-3.5" /> List
          </button>
          <button type="button" onClick={() => setView('calendar')} className={`px-3 py-1.5 rounded-lg text-xs font-semibold border inline-flex items-center gap-1 ${view === 'calendar' ? 'bg-[#0B1220] text-white' : 'bg-white border-slate-200'}`}>
            <CalIcon className="h-3.5 w-3.5" /> Month Calendar
          </button>
          <button type="button" onClick={() => setOpenAdd(true)} className="px-3.5 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold inline-flex items-center gap-1">
            <Plus className="h-3.5 w-3.5" /> Schedule
          </button>
        </div>
      </div>

      {view === 'list' ? (
        <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
          {schedules.map((s) => (
            <div key={s.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-[10px] font-bold uppercase text-teal-700">{s.type.replace(/_/g, ' ')}</div>
                <div className="text-sm font-bold text-slate-900">{s.title}</div>
                <div className="text-xs text-slate-500">{s.wardName} • {s.departmentName} {s.contractorName ? `• ${s.contractorName}` : ''}</div>
              </div>
              <div className="text-right">
                <div className="font-mono text-xs font-bold text-slate-900">{new Date(s.scheduledDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</div>
                <StatusBadge status={s.status} />
              </div>
            </div>
          ))}
        </div>
      ) : (() => {
        const nowRef = new Date();
        const viewDate = new Date(nowRef.getFullYear(), nowRef.getMonth() + monthOffset, 1);
        const year = viewDate.getFullYear();
        const month = viewDate.getMonth();
        const firstDay = viewDate.getDay();
        const daysInMonth = new Date(year, month + 1, 0).getDate();
        const cells: Array<number | null> = [...Array(firstDay).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => i + 1)];
        const monthLabel = viewDate.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
        return (
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <button type="button" onClick={() => setMonthOffset((m) => m - 1)} className="px-2.5 py-1 rounded border border-slate-200 bg-white text-xs font-semibold hover:bg-slate-100">← Prev</button>
              <span className="font-bold text-sm text-slate-900">{monthLabel}</span>
              <button type="button" onClick={() => setMonthOffset((m) => m + 1)} className="px-2.5 py-1 rounded border border-slate-200 bg-white text-xs font-semibold hover:bg-slate-100">Next →</button>
            </div>
            <div className="grid grid-cols-7 border-b border-slate-200 text-center text-[11px] font-bold uppercase text-slate-500 bg-slate-50/60">
              {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => <div key={d} className="py-2">{d}</div>)}
            </div>
            <div className="grid grid-cols-7 divide-x divide-y divide-slate-100">
              {cells.map((day, idx) => {
                const dayEvents = day
                  ? schedules.filter((s) => {
                      const sd = new Date(s.scheduledDate);
                      return sd.getFullYear() === year && sd.getMonth() === month && sd.getDate() === day;
                    })
                  : [];
                return (
                  <div key={idx} className={`min-h-[86px] p-1.5 ${day ? 'bg-white' : 'bg-slate-50/50'}`}>
                    {day && <div className="text-[11px] font-mono font-bold text-slate-500 mb-1">{day}</div>}
                    <div className="space-y-1">
                      {dayEvents.map((ev) => (
                        <div key={ev.id} className="text-[10px] leading-tight p-1 rounded bg-blue-50 border border-blue-200 text-blue-900 font-semibold truncate" title={`${ev.title} (${ev.wardName})`}>
                          {ev.title}
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })()}

      <ModalDialog open={openAdd} onClose={() => setOpenAdd(false)} title="Schedule Maintenance Activity">
        <form onSubmit={handleAdd} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Title</label>
            <input required value={title} onChange={(e) => setTitle(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Date</label>
              <input type="date" required value={date} onChange={(e) => setDate(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Type</label>
              <select value={type} onChange={(e) => setType(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white">
                <option value="INSPECTION">Inspection</option>
                <option value="PREVENTIVE_MAINTENANCE">Preventive Maintenance</option>
                <option value="CONTRACTOR_WORK">Contractor Work</option>
                <option value="REPAIR_DEADLINE">Repair Deadline</option>
                <option value="WARRANTY_EXPIRATION">Warranty Audit</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setOpenAdd(false)} className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-semibold">Cancel</button>
            <button type="submit" className="px-5 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold">Add Schedule</button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
};

export const AnalyticsAndReportsPage: React.FC = () => {
  const [stats, setStats] = useState<any>(null);
  const [logs, setLogs] = useState<any[]>([]);
  const [resetOpen, setResetOpen] = useState(false);
  const [msg, setMsg] = useState('');
  const [loading, setLoading] = useState(true);

  const load = () => {
    Promise.all([fetchDashboardStats(), fetchAuditLogsApi()])
      .then(([s, l]) => {
        setStats(s);
        setLogs(l);
      })
      .finally(() => setLoading(false));
  };
  useEffect(() => { load(); }, []);

  const handleReset = async () => {
    const res = await resetDemoDataApi();
    setMsg(res.message);
    setResetOpen(false);
    load();
  };

  if (loading || !stats) return <LoadingState />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Analytics, Audit Logs & Demo Controls</h1>
          <p className="text-xs text-slate-500">Live platform metrics, immutable audit history, and safe demo data reset.</p>
        </div>
        <button type="button" onClick={() => setResetOpen(true)} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-semibold">
          <RotateCcw className="h-4 w-4" /> Reset Demo Data
        </button>
      </div>

      {msg && <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">{msg}</div>}

      <SectionCard title="Complaints by Lifecycle Status">
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={stats.analytics.byStatus}>
              <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" />
              <XAxis dataKey="name" tick={{ fontSize: 10 }} />
              <YAxis tick={{ fontSize: 10 }} />
              <Tooltip />
              <Bar dataKey="count" fill="#0D9488" radius={[5, 5, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </SectionCard>

      <SectionCard title="System Audit Trail" subtitle="Recent authenticated actions persisted to SQLite">
        <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
          {logs.map((l) => (
            <div key={l.id} className="py-2.5 flex flex-wrap justify-between gap-2 text-xs">
              <div>
                <span className="font-mono font-bold text-slate-900">{l.action}</span>
                <span className="ml-2 text-slate-500">[{l.user_role}] {l.entity_type} {l.entity_id || ''}</span>
                <div className="text-slate-600">{l.details}</div>
              </div>
              <span className="text-[11px] font-mono text-slate-400">{new Date(l.created_at).toLocaleString('en-IN')}</span>
            </div>
          ))}
        </div>
      </SectionCard>

      <ModalDialog open={resetOpen} onClose={() => setResetOpen(false)} title="Reset Demonstration Database?">
        <div className="space-y-4 text-xs text-slate-600">
          <p>This will restore all wards, complaints, work orders, warranties, budgets, and notifications to the initial Bengaluru demo dataset. Any custom demo submissions will be cleared.</p>
          <div className="flex justify-end gap-2">
            <button type="button" autoFocus onClick={() => setResetOpen(false)} className="px-4 py-2 rounded-lg border border-slate-200 font-semibold">Cancel</button>
            <button type="button" onClick={handleReset} className="px-4 py-2 rounded-lg bg-red-600 text-white font-semibold">Confirm Reset</button>
          </div>
        </div>
      </ModalDialog>
    </div>
  );
};
