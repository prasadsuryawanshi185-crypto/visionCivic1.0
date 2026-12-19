import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FilePlus2, ClipboardList, CheckCircle2, Award, Clock, ArrowRight, Bell } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { fetchIssues, getOfflineDrafts } from '../../services/api';
import { Issue } from '../../types';
import { LoadingState, PriorityPill, SectionCard, SeverityBadge, StatCard, StatusBadge } from '../../components/ui/Primitives';

export const CitizenDashboard: React.FC = () => {
  const { user, notifications } = useAuth();
  const [issues, setIssues] = useState<Issue[]>([]);
  const [loading, setLoading] = useState(true);
  const draftCount = getOfflineDrafts().length;

  useEffect(() => {
    fetchIssues({ mine: 'true' })
      .then(setIssues)
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingState />;

  const resolved = issues.filter((i) => i.status === 'VERIFIED' || i.status === 'RESOLVED').length;
  const active = issues.length - resolved;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Welcome back, {user?.name}</h1>
          <p className="text-xs text-slate-500 mt-1">Track your reported infrastructure issues, notifications, and Civic Credits.</p>
        </div>
        <Link
          to="/citizen/report"
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold shadow-sm"
        >
          <FilePlus2 className="h-4 w-4" /> Report New Issue
        </Link>
      </div>

      {draftCount > 0 && (
        <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800 flex items-center justify-between">
          <span>You have <strong>{draftCount}</strong> locally saved offline draft(s) pending submission.</span>
          <Link to="/citizen/report" className="font-bold underline">Sync Now</Link>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard title="My Complaints" value={issues.length} subtitle="Logged under your account" icon={ClipboardList} accent="blue" />
        <StatCard title="In Progress" value={active} subtitle="Being reviewed or repaired" icon={Clock} accent="amber" />
        <StatCard title="Verified Repairs" value={resolved} subtitle="Closed after approval" icon={CheckCircle2} accent="emerald" />
        <StatCard title="Civic Credits" value={user?.civicCredits ?? 0} subtitle={`${user?.badges?.length || 0} badges unlocked`} icon={Award} accent="teal" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <SectionCard
          title="Recent Complaints"
          subtitle="Click any item to view its visual tracking timeline"
          className="lg:col-span-2"
          action={<Link to="/citizen/complaints" className="text-xs font-semibold text-blue-600 hover:underline">View all</Link>}
        >
          <div className="divide-y divide-slate-100">
            {issues.slice(0, 5).map((issue) => (
              <Link key={issue.id} to={`/issues/${issue.id}`} className="py-3 flex items-center justify-between gap-4 hover:bg-slate-50 px-2 rounded-lg transition-colors">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-blue-600">{issue.id}</span>
                    <SeverityBadge severity={issue.severity} />
                  </div>
                  <div className="text-sm font-semibold text-slate-900 truncate mt-1">{issue.title}</div>
                  <div className="text-xs text-slate-500 truncate">{issue.locationName}</div>
                </div>
                <div className="flex flex-col items-end gap-1.5 shrink-0">
                  <StatusBadge status={issue.status} />
                  <div className="flex items-center gap-1 text-[11px] text-slate-500">
                    Priority <PriorityPill score={issue.priorityScore} />
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </SectionCard>

        <SectionCard
          title="Notifications & Badges"
          action={<Link to="/citizen/notifications" className="text-xs font-semibold text-blue-600 hover:underline">All</Link>}
        >
          <div className="space-y-4">
            <div className="flex flex-wrap gap-1.5">
              {(user?.badges || []).map((b) => (
                <span key={b} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-teal-50 border border-teal-200 text-teal-800 text-[11px] font-semibold">
                  <Award className="h-3 w-3" /> {b}
                </span>
              ))}
            </div>
            <div className="divide-y divide-slate-100">
              {notifications.slice(0, 4).map((n) => (
                <div key={n.id} className="py-2.5 text-xs">
                  <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                    <Bell className="h-3 w-3 text-blue-600" /> {n.title}
                  </div>
                  <p className="text-slate-500 mt-0.5 line-clamp-2">{n.message}</p>
                </div>
              ))}
            </div>
            <Link to="/citizen/credits" className="inline-flex items-center gap-1 text-xs font-bold text-teal-700 hover:underline">
              Explore Civic Credits Leaderboard <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </SectionCard>
      </div>
    </div>
  );
};
