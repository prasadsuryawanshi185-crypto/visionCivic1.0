import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  FilePlus2,
  ClipboardList,
  Bell,
  Award,
  User,
  Map,
  AlertTriangle,
  BrainCircuit,
  TrendingUp,
  GitBranch,
  Layers,
  CloudRain,
  Activity,
  Building2,
  Wrench,
  ShieldCheck,
  Clock,
  Wallet,
  Calendar,
  Bot,
  BarChart3,
  Shield,
  LogOut,
  Menu,
  X,
  Search,
  ChevronRight,
  ExternalLink,
  CheckCheck,
  Upload,
  FileBadge,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

interface NavItem {
  label: string;
  to: string;
  icon: React.FC<{ className?: string }>;
  group?: string;
}

const CITIZEN_NAV: NavItem[] = [
  { label: 'Citizen Dashboard', to: '/citizen', icon: LayoutDashboard, group: 'Portal' },
  { label: 'Report New Issue', to: '/citizen/report', icon: FilePlus2, group: 'Portal' },
  { label: 'My Complaints', to: '/citizen/complaints', icon: ClipboardList, group: 'Portal' },
  { label: 'Public City Map', to: '/map', icon: Map, group: 'Explore' },
  { label: 'Transparency', to: '/transparency', icon: BarChart3, group: 'Explore' },
  { label: 'Notifications', to: '/citizen/notifications', icon: Bell, group: 'Account' },
  { label: 'Civic Credits', to: '/citizen/credits', icon: Award, group: 'Account' },
  { label: 'Profile', to: '/citizen/profile', icon: User, group: 'Account' },
];

const AUTHORITY_NAV: NavItem[] = [
  { label: 'Command Overview', to: '/authority', icon: LayoutDashboard, group: 'Operations' },
  { label: 'Complaints', to: '/authority/complaints', icon: ClipboardList, group: 'Operations' },
  { label: 'Priority Queue', to: '/authority/priority', icon: AlertTriangle, group: 'Operations' },
  { label: 'Live City Map', to: '/authority/map', icon: Map, group: 'Operations' },
  { label: 'AI Intelligence', to: '/authority/intelligence', icon: BrainCircuit, group: 'Intelligence' },
  { label: 'Predictive Risk', to: '/authority/predictive', icon: TrendingUp, group: 'Intelligence' },
  { label: 'Root-Cause', to: '/authority/root-cause', icon: GitBranch, group: 'Intelligence' },
  { label: 'Clusters & Repeats', to: '/authority/clusters', icon: Layers, group: 'Intelligence' },
  { label: 'Monsoon Mode', to: '/authority/monsoon', icon: CloudRain, group: 'Intelligence' },
  { label: 'AI Copilot', to: '/authority/copilot', icon: Bot, group: 'Intelligence' },
  { label: 'Ward Health', to: '/authority/wards', icon: Activity, group: 'Governance' },
  { label: 'Departments', to: '/authority/departments', icon: Building2, group: 'Governance' },
  { label: 'Contractors', to: '/authority/contractors', icon: Wrench, group: 'Governance' },
  { label: 'Repair Verification', to: '/authority/verification', icon: ShieldCheck, group: 'Governance' },
  { label: 'Escalation Center', to: '/authority/escalations', icon: Clock, group: 'Governance' },
  { label: 'Budget Tracker', to: '/authority/budget', icon: Wallet, group: 'Governance' },
  { label: 'Maintenance Calendar', to: '/authority/calendar', icon: Calendar, group: 'Governance' },
  { label: 'Analytics & Reports', to: '/authority/analytics', icon: BarChart3, group: 'Governance' },
];

const CONTRACTOR_NAV: NavItem[] = [
  { label: 'Contractor Dashboard', to: '/contractor', icon: LayoutDashboard, group: 'Workspace' },
  { label: 'Assigned Work Orders', to: '/contractor/orders', icon: ClipboardList, group: 'Workspace' },
  { label: 'Repair Progress', to: '/contractor/progress', icon: Wrench, group: 'Workspace' },
  { label: 'Before/After Upload', to: '/contractor/upload', icon: Upload, group: 'Workspace' },
  { label: 'Warranties', to: '/contractor/warranties', icon: FileBadge, group: 'Accountability' },
  { label: 'Performance Scorecard', to: '/contractor/scorecard', icon: Award, group: 'Accountability' },
];

export const PortalLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, logout, notifications, unreadCount, markAllRead, activeWeather } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const navItems =
    user?.role === 'AUTHORITY'
      ? AUTHORITY_NAV
      : user?.role === 'CONTRACTOR'
      ? CONTRACTOR_NAV
      : CITIZEN_NAV;

  const groups = Array.from(new Set(navItems.map((n) => n.group || 'Menu')));
  const currentLabel = navItems.find((n) => n.to === location.pathname)?.label || 'Workspace';

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) return;
    if (q.toUpperCase().startsWith('CIV-')) {
      navigate(`/issues/${q.toUpperCase()}`);
    } else if (user?.role === 'AUTHORITY') {
      navigate(`/authority/complaints?search=${encodeURIComponent(q)}`);
    } else if (user?.role === 'CITIZEN') {
      navigate(`/citizen/complaints?search=${encodeURIComponent(q)}`);
    } else {
      navigate(`/transparency`);
    }
    setSearchQuery('');
  };

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full bg-[#0B1220] text-slate-300">
      {/* Brand */}
      <div className="h-16 px-5 flex items-center justify-between border-b border-slate-800/80 shrink-0">
        <Link to="/" className="flex items-center gap-2.5">
          <div className="h-8 w-8 rounded-lg bg-blue-600/20 border border-blue-500/40 flex items-center justify-center">
            <Shield className="h-4.5 w-4.5 text-teal-400" />
          </div>
          <div>
            <div className="text-white font-extrabold text-base tracking-tight">
              Civic<span className="text-blue-400">Sense</span>
            </div>
            <div className="text-[10px] font-mono uppercase text-slate-400">
              {user?.role || 'PORTAL'}
            </div>
          </div>
        </Link>
        <button
          type="button"
          className="lg:hidden p-1.5 rounded text-slate-400 hover:text-white"
          onClick={() => setSidebarOpen(false)}
          aria-label="Close sidebar"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto py-4 px-3 space-y-5">
        {groups.map((grp) => (
          <div key={grp}>
            <div className="px-3 mb-1.5 text-[10px] font-bold uppercase tracking-widest text-slate-500">
              {grp}
            </div>
            <div className="space-y-0.5">
              {navItems
                .filter((i) => (i.group || 'Menu') === grp)
                .map((item) => {
                  const active = location.pathname === item.to;
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.to}
                      to={item.to}
                      onClick={() => setSidebarOpen(false)}
                      className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] font-medium transition-colors ${
                        active
                          ? 'bg-blue-600 text-white shadow-sm'
                          : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                      }`}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </Link>
                  );
                })}
            </div>
          </div>
        ))}
      </nav>

      {/* Bottom User Card */}
      <div className="p-3 border-t border-slate-800/80 shrink-0 space-y-2">
        <Link
          to="/"
          className="flex items-center justify-between px-3 py-2 rounded-lg text-xs text-slate-400 hover:text-white hover:bg-slate-800/70 transition-colors"
        >
          <span>Public Website</span>
          <ExternalLink className="h-3.5 w-3.5" />
        </Link>
        <div className="flex items-center gap-2.5 px-3 py-2 rounded-lg bg-slate-900/90 border border-slate-800">
          <div className="h-8 w-8 rounded-full bg-teal-600 text-white flex items-center justify-center text-xs font-bold shrink-0">
            {user?.name?.charAt(0).toUpperCase() || 'U'}
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-semibold text-white truncate">{user?.name || 'Guest'}</div>
            <div className="text-[10px] text-slate-400 truncate">{user?.email}</div>
          </div>
          <button
            type="button"
            onClick={() => {
              logout();
              navigate('/');
            }}
            title="Sign out"
            className="p-1.5 rounded text-slate-400 hover:text-red-400 hover:bg-slate-800"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F8FAFC]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Drawer */}
      {sidebarOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div className="fixed inset-0 bg-slate-900/60" onClick={() => setSidebarOpen(false)} />
          <div className="relative w-72 max-w-[85vw] h-full z-10">{renderSidebarContent()}</div>
        </div>
      )}

      {/* Main Content Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="hidden sm:flex items-center gap-1.5 text-xs text-slate-500 min-w-0">
              <span className="font-semibold text-slate-700 capitalize">{user?.role?.toLowerCase()}</span>
              <ChevronRight className="h-3.5 w-3.5" />
              <span className="font-semibold text-blue-600 truncate">{currentLabel}</span>
            </div>
          </div>

          <form onSubmit={handleSearch} className="hidden md:flex items-center relative w-72 lg:w-80">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search ID (CIV-1042), location..."
              className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
            />
          </form>

          <div className="flex items-center gap-2 sm:gap-3">
            {activeWeather && (
              <Link
                to={user?.role === 'AUTHORITY' ? '/authority/monsoon' : '/transparency'}
                className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-semibold ${
                  activeWeather.alertLevel === 'CRITICAL'
                    ? 'bg-red-50 border-red-200 text-red-700'
                    : activeWeather.alertLevel === 'HIGH'
                    ? 'bg-amber-50 border-amber-200 text-amber-700'
                    : 'bg-slate-50 border-slate-200 text-slate-600'
                }`}
              >
                <CloudRain className="h-3.5 w-3.5" />
                {activeWeather.rainfallMmHr} mm/hr
                {!activeWeather.isLive && <span className="opacity-70">(Demo)</span>}
              </Link>
            )}

            {/* Notifications popover */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen(!notifOpen)}
                className="relative p-2 rounded-lg text-slate-600 hover:bg-slate-100 transition-colors"
                aria-label="Notifications"
              >
                <Bell className="h-5 w-5" />
                {unreadCount > 0 && (
                  <span className="absolute top-1 right-1 h-4 min-w-[16px] px-1 rounded-full bg-red-600 text-white text-[10px] font-bold flex items-center justify-center">
                    {unreadCount}
                  </span>
                )}
              </button>
              {notifOpen && (
                <>
                  <div className="fixed inset-0 z-10" onClick={() => setNotifOpen(false)} />
                  <div className="absolute right-0 mt-2 w-80 max-w-[90vw] bg-white rounded-xl shadow-xl border border-slate-200 z-20 overflow-hidden">
                    <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-900">Notifications</span>
                      {unreadCount > 0 && (
                        <button
                          type="button"
                          onClick={markAllRead}
                          className="text-[11px] font-semibold text-blue-600 hover:underline flex items-center gap-1"
                        >
                          <CheckCheck className="h-3.5 w-3.5" /> Mark all read
                        </button>
                      )}
                    </div>
                    <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                      {notifications.length === 0 ? (
                        <div className="p-6 text-center text-xs text-slate-500">No notifications yet.</div>
                      ) : (
                        notifications.slice(0, 6).map((n) => (
                          <div
                            key={n.id}
                            onClick={() => {
                              setNotifOpen(false);
                              if (n.complaintId) navigate(`/issues/${n.complaintId}`);
                            }}
                            className={`px-4 py-3 cursor-pointer hover:bg-slate-50 ${!n.isRead ? 'bg-blue-50/40' : ''}`}
                          >
                            <div className="text-xs font-bold text-slate-900">{n.title}</div>
                            <p className="text-[11px] text-slate-600 mt-0.5 line-clamp-2">{n.message}</p>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>

            {user?.role === 'CITIZEN' && (
              <Link
                to="/citizen/credits"
                className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-teal-50 border border-teal-200 text-teal-700 text-xs font-bold"
              >
                <Award className="h-3.5 w-3.5" /> {user.civicCredits} pts
              </Link>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
};
