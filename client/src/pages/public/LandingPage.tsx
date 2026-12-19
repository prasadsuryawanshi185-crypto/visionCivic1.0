import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Camera,
  Cpu,
  Gauge,
  TrendingUp,
  Wrench,
  ShieldCheck,
  Users,
  Building2,
  HardHat,
  Eye,
  CheckCircle2,
  CloudRain,
  GitBranch,
  MapPin,
} from 'lucide-react';
import { fetchDashboardStats } from '../../services/api';
import { DashboardStats } from '../../types';

const STAGES = [
  { num: '01', label: 'REPORT', desc: 'Photo, voice (EN/HI/MR), GPS & offline draft submission.', icon: Camera },
  { num: '02', label: 'DETECT', desc: 'Gemini Vision identifies category, severity & damage.', icon: Cpu },
  { num: '03', label: 'PRIORITIZE', desc: 'Transparent 0–100 public impact & cluster scoring.', icon: Gauge },
  { num: '04', label: 'PREDICT', desc: 'Repeat-failure, monsoon & root-cause risk engine.', icon: TrendingUp },
  { num: '05', label: 'REPAIR', desc: 'Work orders, SLA escalations & warranty tracking.', icon: Wrench },
  { num: '06', label: 'VERIFY', desc: 'Before/after AI check + mandatory human sign-off.', icon: ShieldCheck },
];

export const LandingPage: React.FC = () => {
  const [stats, setStats] = useState<DashboardStats | null>(null);

  useEffect(() => {
    fetchDashboardStats().then(setStats).catch(() => {});
  }, []);

  return (
    <div>
      {/* Hero Section */}
      <section className="bg-[#0B1220] text-white border-b border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-24 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-7 space-y-6">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-slate-800/90 border border-slate-700 text-xs font-semibold text-teal-300">
              <span className="h-2 w-2 rounded-full bg-teal-400" />
              Municipal Infrastructure Intelligence Platform
            </div>
            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight leading-[1.08]">
              From Reactive Complaints to{' '}
              <span className="text-blue-400">Predictive Civic Care.</span>
            </h1>
            <p className="text-base sm:text-lg text-slate-300 max-w-2xl leading-relaxed">
              CivicSense connects citizens, municipal authorities, contractors, and the public on
              one accountable platform — combining AI Vision, impact-based prioritization, repeat-failure
              prediction, monsoon readiness, and verified repairs.
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <Link
                to="/citizen/report"
                className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-semibold text-sm transition-colors shadow-sm"
              >
                Report an Issue <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/login"
                className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white font-semibold text-sm transition-colors"
              >
                Try Role Portals
              </Link>
              <Link
                to="/transparency"
                className="inline-flex items-center gap-2 px-5 py-3 rounded-lg text-slate-300 hover:text-white text-sm font-semibold"
              >
                Public Transparency
              </Link>
            </div>
          </div>

          {/* Live Platform Snapshot Card */}
          <div className="lg:col-span-5">
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-5 shadow-2xl">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <div>
                  <div className="text-xs font-mono text-teal-400 uppercase font-semibold">Live Demo Telemetry</div>
                  <div className="text-sm font-bold text-white mt-0.5">Bengaluru Municipal Dataset</div>
                </div>
                <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-emerald-950 text-emerald-300 border border-emerald-800">
                  SQLite Live
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="bg-slate-950 border border-slate-800 rounded-xl p-4">
                  <div className="text-[11px] text-slate-400 font-medium">Incident Clusters</div>
                  <div className="text-2xl font-extrabold text-white mt-1 tabular-nums">{stats?.totalIssues ?? '—'}</div>
                  <div className="text-[11px] text-teal-400 mt-0.5">{stats?.totalCitizenReports ?? '—'} citizen reports</div>
                </div>
                <div className="bg-slate-950 border border-slate-800 rounded-xl p-4">
                  <div className="text-[11px] text-slate-400 font-medium">City Health Score</div>
                  <div className="text-2xl font-extrabold text-white mt-1 tabular-nums">
                    {stats?.infrastructureHealth.overall ?? '—'}<span className="text-sm text-slate-500">/100</span>
                  </div>
                  <div className="text-[11px] text-amber-400 mt-0.5">{stats?.overdueIssues ?? 0} overdue SLAs</div>
                </div>
                <div className="bg-slate-950 border border-slate-800 rounded-xl p-4">
                  <div className="text-[11px] text-slate-400 font-medium">Duplicates Merged</div>
                  <div className="text-2xl font-extrabold text-blue-400 mt-1 tabular-nums">{stats?.duplicateReportsClustered ?? '—'}</div>
                  <div className="text-[11px] text-slate-400 mt-0.5">Work orders consolidated</div>
                </div>
                <div className="bg-slate-950 border border-slate-800 rounded-xl p-4">
                  <div className="text-[11px] text-slate-400 font-medium">Repeat Failures</div>
                  <div className="text-2xl font-extrabold text-red-400 mt-1 tabular-nums">{stats?.repeatFailuresCount ?? '—'}</div>
                  <div className="text-[11px] text-slate-400 mt-0.5">Flagged for root-cause</div>
                </div>
              </div>
              <div className="flex items-center justify-between text-xs text-slate-400 pt-1">
                <span className="flex items-center gap-1.5"><CloudRain className="h-3.5 w-3.5 text-sky-400" /> Monsoon scenario active</span>
                <Link to="/map" className="text-blue-400 hover:underline font-semibold flex items-center gap-1">
                  Live Map <MapPin className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 6-Stage Lifecycle */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20">
        <div className="max-w-2xl mb-12">
          <p className="text-xs font-bold uppercase tracking-widest text-teal-700">End-to-End Lifecycle</p>
          <h2 className="text-3xl font-extrabold text-slate-900 mt-2 tracking-tight">
            Six Connected Stages of Accountable Governance
          </h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-4">
          {STAGES.map((st) => {
            const Icon = st.icon;
            return (
              <div key={st.num} className="bg-white border border-slate-200 rounded-xl p-5 hover:border-blue-300 transition-colors flex flex-col">
                <div className="flex items-center justify-between mb-4">
                  <div className="h-9 w-9 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                    <Icon className="h-4.5 w-4.5" />
                  </div>
                  <span className="text-xs font-mono font-bold text-slate-400">{st.num}</span>
                </div>
                <h3 className="text-sm font-extrabold text-slate-900">{st.label}</h3>
                <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">{st.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* 4 Role Portals */}
      <section className="bg-white border-y border-slate-200 py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl mb-12">
            <p className="text-xs font-bold uppercase tracking-widest text-blue-600">Role-Based Workspaces</p>
            <h2 className="text-3xl font-extrabold text-slate-900 mt-2 tracking-tight">
              Purpose-Built Interfaces for Every Stakeholder
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {[
              { title: 'Citizen Portal', icon: Users, color: 'text-blue-600 bg-blue-50 border-blue-100', points: ['Multi-step issue report', 'Voice input (EN/HI/MR)', 'Offline draft sync', 'Civic Credits & badges'] },
              { title: 'Municipal Authority', icon: Building2, color: 'text-slate-900 bg-slate-100 border-slate-200', points: ['Priority & SLA queues', 'AI Predictive & Root-Cause', 'Data-grounded AI Copilot', 'Human repair sign-off'] },
              { title: 'Contractor Workspace', icon: HardHat, color: 'text-amber-700 bg-amber-50 border-amber-100', points: ['Accept / reject work orders', 'Progress tracking', 'Before/after photo upload', 'Warranty & scorecard view'] },
              { title: 'Public Transparency', icon: Eye, color: 'text-teal-700 bg-teal-50 border-teal-100', points: ['Privacy-safe public map', 'Ward health comparison', 'Resolution statistics', 'Simulated budget tracker'] },
            ].map((r) => {
              const Icon = r.icon;
              return (
                <div key={r.title} className="border border-slate-200 rounded-xl p-6 bg-[#F8FAFC] flex flex-col justify-between">
                  <div>
                    <div className={`h-10 w-10 rounded-lg border flex items-center justify-center mb-4 ${r.color}`}>
                      <Icon className="h-5 w-5" />
                    </div>
                    <h3 className="text-base font-bold text-slate-900">{r.title}</h3>
                    <ul className="mt-4 space-y-2">
                      {r.points.map((p) => (
                        <li key={p} className="flex items-start gap-2 text-xs text-slate-600">
                          <CheckCircle2 className="h-3.5 w-3.5 text-teal-600 shrink-0 mt-0.5" />
                          <span>{p}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <Link
                    to={r.title.includes('Public') ? '/transparency' : '/login'}
                    className="mt-6 inline-flex items-center gap-1 text-xs font-bold text-blue-600 hover:text-blue-700"
                  >
                    Open Workspace <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Differentiators Banner */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20">
        <div className="bg-[#0B1220] rounded-2xl p-8 sm:p-12 text-white grid grid-cols-1 lg:grid-cols-3 gap-8 items-center">
          <div className="lg:col-span-2 space-y-4">
            <div className="inline-flex items-center gap-1.5 text-xs font-mono text-teal-400 font-semibold">
              <GitBranch className="h-4 w-4" /> END-TO-END HACKATHON SCENARIO
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              Watch a Pothole near St. Martha&apos;s Hospital Travel Through Every Stage.
            </h2>
            <p className="text-sm text-slate-300 leading-relaxed max-w-2xl">
              Upload a photo → Gemini classifies it → GPS locks hospital proximity → Priority Engine
              scores public impact → Clustering merges duplicate citizen reports → Warranty engine flags
              a prior repair failure → Contractor submits before/after proof → Official verifies →
              Citizen earns Civic Credits & ward health updates in real time.
            </p>
          </div>
          <div className="flex flex-col gap-3">
            <Link
              to="/issues/CIV-1042"
              className="w-full text-center px-5 py-3 rounded-lg bg-teal-500 hover:bg-teal-400 text-[#0B1220] font-bold text-sm transition-colors"
            >
              Inspect Demo Incident #CIV-1042
            </Link>
            <Link
              to="/login"
              className="w-full text-center px-5 py-3 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white font-semibold text-sm transition-colors"
            >
              Launch Demo Accounts
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
};
