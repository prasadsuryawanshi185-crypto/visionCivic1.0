import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, AlertTriangle } from 'lucide-react';
import { fetchIssues } from '../../services/api';
import { Issue } from '../../types';
import { LoadingState, PriorityPill, SeverityBadge, StatusBadge } from '../../components/ui/Primitives';

export const PriorityQueuePage: React.FC = () => {
  const [issues, setIssues] = useState<Issue[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchIssues().then((list) => {
      setIssues(list.filter((i) => !['VERIFIED', 'REJECTED'].includes(i.status)));
    }).finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingState label="Ranking priority work queue..." />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900">Dynamic Priority Queue</h1>
        <p className="text-xs text-slate-500 mt-1">
          Transparent 0–100 public impact ranking: 80–100 Critical • 60–79 High • 35–59 Medium • 0–34 Low.
        </p>
      </div>

      <div className="space-y-4">
        {issues.map((issue, idx) => (
          <div key={issue.id} className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex items-start gap-3">
                <span className="h-8 w-8 rounded-lg bg-[#0B1220] text-white font-mono text-xs font-bold flex items-center justify-center shrink-0">
                  #{idx + 1}
                </span>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-blue-600">{issue.id}</span>
                    <SeverityBadge severity={issue.severity} />
                    <StatusBadge status={issue.status} />
                    {issue.warrantyFlag && <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-red-600 text-white">WARRANTY BREACH</span>}
                    {issue.isOverdue && <span className="text-[10px] font-bold text-red-600 flex items-center gap-0.5"><AlertTriangle className="h-3 w-3" /> OVERDUE</span>}
                  </div>
                  <h3 className="text-base font-bold text-slate-900 mt-1">{issue.title}</h3>
                  <p className="text-xs text-slate-500">{issue.wardName} • {issue.locationName} • {issue.reports} report(s)</p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <div className="text-right">
                  <div className="text-[10px] uppercase font-bold text-slate-400">Score</div>
                  <PriorityPill score={issue.priorityScore} />
                </div>
                <Link to={`/issues/${issue.id}`} className="px-3.5 py-2 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold inline-flex items-center gap-1">
                  Inspect <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>

            <p className="text-xs text-slate-700 bg-slate-50 border border-slate-100 rounded-lg px-3 py-2">{issue.priorityExplanation}</p>

            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
              {issue.priorityBreakdown.map((b) => (
                <div key={b.key} className="p-2 rounded-lg border border-slate-100 bg-white text-[10px]">
                  <div className="text-slate-500 font-semibold truncate">{b.label}</div>
                  <div className="font-mono font-bold text-slate-900 mt-0.5">{b.score}/{b.maxScore}</div>
                  <div className="h-1 bg-slate-100 rounded-full mt-1 overflow-hidden">
                    <div className="h-full bg-blue-600 rounded-full" style={{ width: `${Math.round((b.score / Math.max(1, b.maxScore)) * 100)}%` }} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
