import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Download, SlidersHorizontal, CheckCircle2 } from 'lucide-react';
import { Contractor, Department, Issue, Ward } from '../../types';
import { fetchIssues, fetchReferenceData, updateIssueStatus } from '../../services/api';
import {
  LoadingState,
  ModalDialog,
  PriorityPill,
  ResponsiveTable,
  SeverityBadge,
  StatusBadge,
} from '../../components/ui/Primitives';

export const ComplaintManagementPage: React.FC = () => {
  const [params] = useSearchParams();
  const [issues, setIssues] = useState<Issue[]>([]);
  const [wards, setWards] = useState<Ward[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [contractors, setContractors] = useState<Contractor[]>([]);
  const [search, setSearch] = useState(params.get('search') || '');
  const [wardFilter, setWardFilter] = useState('');
  const [sevFilter, setSevFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [showDrafts, setShowDrafts] = useState(true);
  const [loading, setLoading] = useState(true);

  // Modal state
  const [editing, setEditing] = useState<Issue | null>(null);
  const [selDept, setSelDept] = useState('');
  const [selCtr, setSelCtr] = useState('');
  const [selStatus, setSelStatus] = useState('ASSIGNED');

  const load = () => {
    setLoading(true);
    Promise.all([
      fetchIssues({
        search: search || undefined,
        wardId: wardFilter || undefined,
        severity: sevFilter === 'ALL' ? undefined : sevFilter,
        status: statusFilter === 'ALL' ? undefined : statusFilter,
        includeDrafts: showDrafts ? 'true' : undefined,
      }),
      fetchReferenceData(),
    ])
      .then(([iss, ref]) => {
        setIssues(iss);
        setWards(ref.wards);
        setDepartments(ref.departments);
        setContractors(ref.contractors);
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, [search, wardFilter, sevFilter, statusFilter, showDrafts]);

  const exportCSV = () => {
    const header = ['ID', 'Title', 'Category', 'Ward', 'Severity', 'PriorityScore', 'Status', 'Reports', 'Department', 'Contractor'];
    const rows = issues.map((i) =>
      [i.id, `"${i.title.replace(/"/g, '""')}"`, i.category, i.wardName, i.severity, i.priorityScore, i.status, i.reports, i.department, i.contractorName || ''].join(',')
    );
    const blob = new Blob([[header.join(','), ...rows].join('\n')], { type: 'text/csv' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `civicsense-complaints-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
  };

  const handleSaveAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    await updateIssueStatus(editing.id, {
      departmentId: selDept,
      contractorId: selCtr || null,
      status: selStatus,
      isDraft: false,
      notes: 'Updated via Authority Complaint Management console.',
    });
    setEditing(null);
    load();
  };

  const approveDraft = async (issue: Issue) => {
    await updateIssueStatus(issue.id, { isDraft: false, status: 'UNDER_REVIEW', notes: 'Vehicle camera draft confirmed by authority.' });
    load();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Complaint Management</h1>
          <p className="text-xs text-slate-500">Search, filter, assign departments/contractors, approve camera drafts, and export CSV.</p>
        </div>
        <button type="button" onClick={exportCSV} className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-xs font-semibold">
          <Download className="h-4 w-4" /> Export CSV
        </button>
      </div>

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center gap-3">
        <SlidersHorizontal className="h-4 w-4 text-slate-400" />
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search ID, title, location..."
          className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg min-w-[200px]"
        />
        <select value={wardFilter} onChange={(e) => setWardFilter(e.target.value)} className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-white">
          <option value="">All Wards</option>
          {wards.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
        </select>
        <select value={sevFilter} onChange={(e) => setSevFilter(e.target.value)} className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-white">
          <option value="ALL">All Severities</option>
          <option value="CRITICAL">Critical</option>
          <option value="HIGH">High</option>
          <option value="MEDIUM">Medium</option>
          <option value="LOW">Low</option>
        </select>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-white">
          <option value="ALL">All Statuses</option>
          {['SUBMITTED', 'AI_ANALYSED', 'UNDER_REVIEW', 'ASSIGNED', 'WORK_SCHEDULED', 'IN_PROGRESS', 'RESOLVED', 'VERIFICATION_PENDING', 'VERIFIED', 'REOPENED'].map((s) => (
            <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>
          ))}
        </select>
        <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 ml-auto cursor-pointer">
          <input type="checkbox" checked={showDrafts} onChange={(e) => setShowDrafts(e.target.checked)} />
          Include AI Camera Drafts
        </label>
      </div>

      {loading ? (
        <LoadingState />
      ) : (
        <ResponsiveTable label="Municipal complaints table">
          <table className="text-left text-xs">
            <thead className="border-b border-slate-200 text-slate-600 uppercase text-[11px]">
              <tr>
                <th className="py-3 px-4">ID</th>
                <th className="py-3 px-4">Complaint</th>
                <th className="py-3 px-4">Ward</th>
                <th className="py-3 px-4">Severity</th>
                <th className="py-3 px-4">Priority</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Contractor</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {issues.map((i) => (
                <tr key={i.id} className={`hover:bg-slate-50 ${i.isDraft ? 'bg-amber-50/40' : ''}`}>
                  <td className="py-3 px-4 font-mono font-bold text-blue-600 whitespace-nowrap">
                    <Link to={`/issues/${i.id}`} className="hover:underline">{i.id}</Link>
                    {i.isDraft && <div className="text-[10px] text-amber-700">DRAFT</div>}
                  </td>
                  <td className="py-3 px-4 max-w-[260px]">
                    <div className="font-semibold text-slate-900 truncate">{i.title}</div>
                    <div className="text-slate-500 truncate">{i.category} • {i.reports} report(s)</div>
                  </td>
                  <td className="py-3 px-4 text-slate-700 whitespace-nowrap">{i.wardName}</td>
                  <td className="py-3 px-4"><SeverityBadge severity={i.severity} /></td>
                  <td className="py-3 px-4"><PriorityPill score={i.priorityScore} /></td>
                  <td className="py-3 px-4">
                    <StatusBadge status={i.status} />
                    {i.isOverdue && <div className="text-[10px] font-bold text-red-600 mt-0.5">OVERDUE</div>}
                  </td>
                  <td className="py-3 px-4 text-slate-600 whitespace-nowrap">{i.contractorName || <span className="text-slate-400">Unassigned</span>}</td>
                  <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                    {i.isDraft && (
                      <button type="button" onClick={() => approveDraft(i)} className="px-2 py-1 rounded bg-emerald-600 text-white text-[11px] font-semibold inline-flex items-center gap-1">
                        <CheckCircle2 className="h-3 w-3" /> Confirm
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setEditing(i);
                        setSelDept(i.departmentId);
                        setSelCtr(i.contractorId || '');
                        setSelStatus(i.status);
                      }}
                      className="px-2.5 py-1 rounded border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-[11px] font-semibold"
                    >
                      Assign
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </ResponsiveTable>
      )}

      <ModalDialog open={!!editing} onClose={() => setEditing(null)} title={editing ? `Assign Complaint ${editing.id}` : ''}>
        <form onSubmit={handleSaveAssign} className="space-y-4">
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
              {contractors.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEditing(null)} className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-semibold">Cancel</button>
            <button type="submit" className="px-5 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold">Save</button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
};
