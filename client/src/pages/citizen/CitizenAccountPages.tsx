import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Award, Bell, CheckCheck, Save } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { fetchCreditsApi, fetchIssues, fetchReferenceData, updateProfileApi } from '../../services/api';
import { Issue, Ward } from '../../types';
import {
  EmptyState,
  LoadingState,
  PriorityPill,
  ResponsiveTable,
  SectionCard,
  SeverityBadge,
  StatusBadge,
} from '../../components/ui/Primitives';

export const MyComplaintsPage: React.FC = () => {
  const [params] = useSearchParams();
  const [issues, setIssues] = useState<Issue[]>([]);
  const [search, setSearch] = useState(params.get('search') || '');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchIssues({ mine: 'true', search: search || undefined, status: statusFilter === 'ALL' ? undefined : statusFilter })
      .then(setIssues)
      .finally(() => setLoading(false));
  }, [search, statusFilter]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">My Complaints</h1>
          <p className="text-xs text-slate-500">All issues submitted under your citizen account.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search ID or location..."
            className="px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
          />
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
          >
            <option value="ALL">All Statuses</option>
            <option value="SUBMITTED">Submitted</option>
            <option value="AI_ANALYSED">AI Analysed</option>
            <option value="ASSIGNED">Assigned</option>
            <option value="IN_PROGRESS">In Progress</option>
            <option value="VERIFICATION_PENDING">Verification Pending</option>
            <option value="VERIFIED">Verified</option>
          </select>
        </div>
      </div>

      {loading ? (
        <LoadingState />
      ) : issues.length === 0 ? (
        <EmptyState
          title="No complaints match"
          description="Submit a new civic issue report or clear your active filter."
          action={<Link to="/citizen/report" className="px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold">Report Issue</Link>}
        />
      ) : (
        <ResponsiveTable label="My submitted complaints">
          <table className="text-left text-xs">
            <thead className="border-b border-slate-200 text-slate-600 uppercase text-[11px]">
              <tr>
                <th className="py-3 px-4">ID</th>
                <th className="py-3 px-4">Title & Category</th>
                <th className="py-3 px-4">Severity</th>
                <th className="py-3 px-4">Priority</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Department</th>
                <th className="py-3 px-4">Submitted</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {issues.map((i) => (
                <tr key={i.id} className="hover:bg-slate-50">
                  <td className="py-3 px-4 font-mono font-bold text-blue-600">
                    <Link to={`/issues/${i.id}`} className="hover:underline">{i.id}</Link>
                  </td>
                  <td className="py-3 px-4">
                    <div className="font-semibold text-slate-900">{i.title}</div>
                    <div className="text-slate-500">{i.category}</div>
                  </td>
                  <td className="py-3 px-4"><SeverityBadge severity={i.severity} /></td>
                  <td className="py-3 px-4"><PriorityPill score={i.priorityScore} /></td>
                  <td className="py-3 px-4"><StatusBadge status={i.status} /></td>
                  <td className="py-3 px-4 text-slate-600">{i.department}</td>
                  <td className="py-3 px-4 text-slate-500 whitespace-nowrap">{new Date(i.createdAt).toLocaleDateString('en-IN')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </ResponsiveTable>
      )}
    </div>
  );
};

export const NotificationsPage: React.FC = () => {
  const { notifications, markAllRead } = useAuth();
  return (
    <div className="max-w-3xl space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Notifications</h1>
          <p className="text-xs text-slate-500">Live updates generated from complaint lifecycle & verification events.</p>
        </div>
        <button type="button" onClick={markAllRead} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold hover:bg-slate-50">
          <CheckCheck className="h-4 w-4 text-blue-600" /> Mark All Read
        </button>
      </div>
      <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
        {notifications.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">No notifications yet.</div>
        ) : (
          notifications.map((n) => (
            <div key={n.id} className={`p-4 flex items-start gap-3 ${!n.isRead ? 'bg-blue-50/40' : ''}`}>
              <Bell className="h-4 w-4 text-blue-600 shrink-0 mt-0.5" />
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-slate-900">{n.title}</span>
                  <span className="text-[11px] text-slate-400">{new Date(n.createdAt).toLocaleDateString('en-IN')}</span>
                </div>
                <p className="text-xs text-slate-600 mt-1">{n.message}</p>
                {n.complaintId && (
                  <Link to={`/issues/${n.complaintId}`} className="inline-block text-xs font-semibold text-blue-600 hover:underline mt-1">
                    Open {n.complaintId} →
                  </Link>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};

export const CivicCreditsPage: React.FC = () => {
  const { user } = useAuth();
  const [data, setData] = useState<{ leaderboard: any[]; myHistory: any[] }>({ leaderboard: [], myHistory: [] });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchCreditsApi().then(setData).finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingState />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900">Civic Credits & Leaderboard</h1>
        <p className="text-xs text-slate-500">Rewards meaningful, verified participation — duplicate reports never earn duplicate credits.</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <SectionCard title="My Points & Badges" className="lg:col-span-1">
          <div className="space-y-4">
            <div className="p-5 rounded-xl bg-[#0B1220] text-white text-center">
              <div className="text-xs text-slate-400 uppercase font-semibold">Total Civic Credits</div>
              <div className="text-4xl font-extrabold font-mono text-teal-400 mt-1">{user?.civicCredits ?? 0}</div>
            </div>
            <div className="flex flex-wrap gap-2">
              {(user?.badges || []).map((b) => (
                <span key={b} className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-teal-50 border border-teal-200 text-teal-800 text-xs font-semibold">
                  <Award className="h-3.5 w-3.5" /> {b}
                </span>
              ))}
            </div>
            <div className="text-xs text-slate-500 space-y-1 border-t border-slate-100 pt-3">
              <div>• New non-duplicate issue report: <strong>+25 pts</strong></div>
              <div>• Verified resolved repair: <strong>+50 pts</strong></div>
              <div>• Duplicate/spam reports: <strong>0 pts</strong></div>
            </div>
          </div>
        </SectionCard>

        <SectionCard title="City Citizen Leaderboard" className="lg:col-span-2">
          <div className="divide-y divide-slate-100">
            {data.leaderboard.map((l) => (
              <div key={l.id} className="py-3 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <span className="h-7 w-7 rounded-full bg-slate-100 text-slate-700 font-mono text-xs font-bold flex items-center justify-center">
                    #{l.rank}
                  </span>
                  <div>
                    <div className="text-sm font-bold text-slate-900">{l.name}</div>
                    <div className="text-[11px] text-slate-500">{(l.badges || []).join(' • ')}</div>
                  </div>
                </div>
                <span className="font-mono text-sm font-extrabold text-teal-700">{l.civicCredits} pts</span>
              </div>
            ))}
          </div>
        </SectionCard>
      </div>

      <SectionCard title="My Reward History">
        {data.myHistory.length === 0 ? (
          <p className="text-xs text-slate-500">No rewards recorded yet.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {data.myHistory.map((h) => (
              <div key={h.id} className="py-2.5 flex items-center justify-between gap-4 text-xs">
                <div>
                  <div className="font-semibold text-slate-900">{h.reason}</div>
                  <div className="text-slate-500">{new Date(h.createdAt).toLocaleDateString('en-IN')} {h.badgeUnlocked ? `• Unlocked "${h.badgeUnlocked}"` : ''}</div>
                </div>
                <span className="font-mono font-bold text-emerald-700">+{h.points} pts</span>
              </div>
            ))}
          </div>
        )}
      </SectionCard>
    </div>
  );
};

export const CitizenProfilePage: React.FC = () => {
  const { user, refreshUser } = useAuth();
  const [name, setName] = useState(user?.name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [wardId, setWardId] = useState(user?.wardId || 'ward-central');
  const [wards, setWards] = useState<Ward[]>([]);
  const [preferredLanguage, setPreferredLanguage] = useState<'en' | 'hi' | 'mr'>(user?.preferredLanguage || 'en');
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    fetchReferenceData().then((d) => setWards(d.wards)).catch(() => {});
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateProfileApi({ name, phone, wardId, preferredLanguage });
    await refreshUser();
    setSaved(true);
    setTimeout(() => setSaved(false), 2500);
  };

  return (
    <div className="max-w-xl space-y-5">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900">Profile Settings</h1>
        <p className="text-xs text-slate-500">Your contact information is private and never shown on public dashboards.</p>
      </div>
      <form onSubmit={handleSave} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
          <input value={name} onChange={(e) => setName(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg" />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Email (read-only)</label>
          <input disabled value={user?.email || ''} className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-500" />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Phone</label>
          <input value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Home Ward</label>
            <select value={wardId} onChange={(e) => setWardId(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white">
              {wards.map((w) => (
                <option key={w.id} value={w.id}>{w.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Preferred Language</label>
            <select value={preferredLanguage} onChange={(e) => setPreferredLanguage(e.target.value as 'en' | 'hi' | 'mr')} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white">
              <option value="en">English</option>
              <option value="hi">Hindi</option>
              <option value="mr">Marathi</option>
            </select>
          </div>
        </div>
        <button type="submit" className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold">
          <Save className="h-4 w-4" /> Save Changes
        </button>
        {saved && <span className="ml-3 text-xs font-semibold text-emerald-700">Saved!</span>}
      </form>
    </div>
  );
};
