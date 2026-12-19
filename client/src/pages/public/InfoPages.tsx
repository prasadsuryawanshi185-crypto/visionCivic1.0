import React from 'react';
import { Link } from 'react-router-dom';
import {
  Cpu,
  Gauge,
  GitMerge,
  TrendingUp,
  CloudRain,
  ShieldCheck,
  Wallet,
  Bot,
  Mic,
  Award,
  Camera,
  Map,
  Calendar,
  AlertTriangle,
  ArrowRight,
} from 'lucide-react';

export const AboutPage: React.FC = () => (
  <div className="max-w-4xl mx-auto px-4 sm:px-6 py-16 space-y-10">
    <div className="space-y-3">
      <p className="text-xs font-bold uppercase tracking-widest text-teal-700">About CivicSense</p>
      <h1 className="text-4xl font-extrabold text-slate-900 tracking-tight">
        Moving Municipalities Beyond Ticket Queues.
      </h1>
      <p className="text-base text-slate-600 leading-relaxed">
        CivicSense evolves the original CivicAI monitoring foundation into a full-lifecycle,
        multi-role GovTech prototype. Traditional grievance portals stop at logging complaints —
        leading to duplicate work orders, arbitrary dispatching, unverified contractor closures,
        and recurring failures every monsoon.
      </p>
    </div>
    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-2">
        <h3 className="text-base font-bold text-slate-900">Transparent Intelligence</h3>
        <p className="text-sm text-slate-600 leading-relaxed">
          Every priority score, root-cause link, citizen impact estimate, and predictive failure risk
          exposes its underlying inputs and uncertainty notes. No unverified black-box claims.
        </p>
      </div>
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-2">
        <h3 className="text-base font-bold text-slate-900">Human-in-the-Loop Accountability</h3>
        <p className="text-sm text-slate-600 leading-relaxed">
          AI assists with image classification, duplicate clustering, before/after comparison, and
          data-grounded copilot summaries — while citizens review AI suggestions and officials
          retain final sign-off authority.
        </p>
      </div>
    </div>
    <div className="bg-slate-900 text-white rounded-xl p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
      <div>
        <h4 className="font-bold text-base">Honest Prototype Boundaries</h4>
        <p className="text-xs text-slate-300 mt-1 max-w-xl">
          Live Gemini Vision & Copilot run when `GEMINI_API_KEY` is configured on the server;
          otherwise clearly labeled demo fallback responses operate against the real SQLite database.
          Budget and simulated weather scenarios are explicitly marked.
        </p>
      </div>
      <Link to="/transparency" className="shrink-0 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold">
        View Transparency Data
      </Link>
    </div>
  </div>
);

export const FeaturesPage: React.FC = () => {
  const feats = [
    { icon: Cpu, title: 'Gemini Vision Issue Classification', desc: 'Identifies 10 civic categories, visible damage, severity, and department suggestions — editable by citizens.' },
    { icon: Mic, title: 'Voice & Offline-First Reporting', desc: 'Speech-to-text in English, Hindi, and Marathi with local offline draft storage and retry sync.' },
    { icon: Gauge, title: '8-Factor Public Impact Priority', desc: 'Transparent 0–100 score factoring severity, cluster volume, hospital/school proximity, rain, age, and repeat risk.' },
    { icon: GitMerge, title: 'Duplicate & Repeat-Failure Engine', desc: 'Clusters nearby matching issues into one work order while preserving every citizen complaint ID & warranty check.' },
    { icon: TrendingUp, title: 'Predictive Failure & Root-Cause', desc: 'Rule-based hotspot risk scoring, confirmed vs. suspected root causes, and seasonal monsoon forecasting.' },
    { icon: Bot, title: 'Data-Grounded AI Copilot', desc: 'Answers official queries strictly from live SQLite records with complaint IDs, wards, and contractor metrics.' },
    { icon: ShieldCheck, title: 'Before/After Repair Verification', desc: 'Side-by-side comparison, AI advisory assessment, remaining concerns, and mandatory human approval/reopen.' },
    { icon: CloudRain, title: 'Monsoon & Emergency Route Mode', desc: 'Live Open-Meteo telemetry option or labeled rainfall scenarios highlighting flood basins & hospital corridors.' },
    { icon: Camera, title: 'Vehicle Camera Draft Detector', desc: 'Upload road patrol frames to generate draft issues for authority confirmation before publishing.' },
    { icon: Wallet, title: 'Civic Budget & Ward Health', desc: 'Interactive ward health scorecards with visible formulas and simulated expenditure tracking.' },
    { icon: Calendar, title: 'Maintenance Calendar & SLAs', desc: 'Calendar + list views for inspections, deadlines, warranties, and 4-level escalation ladders.' },
    { icon: Award, title: 'Civic Credits & Public Map', desc: 'Gamified participation rewards (no duplicate spam rewards) and privacy-safe public GIS map.' },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 space-y-10">
      <div className="max-w-2xl">
        <p className="text-xs font-bold uppercase tracking-widest text-blue-600">Platform Capabilities</p>
        <h1 className="text-4xl font-extrabold text-slate-900 mt-2 tracking-tight">
          Built for Modern Municipal Operations
        </h1>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {feats.map((f) => {
          const Icon = f.icon;
          return (
            <div key={f.title} className="bg-white border border-slate-200 rounded-xl p-6 space-y-3 hover:border-blue-300 transition-colors">
              <div className="h-10 w-10 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                <Icon className="h-5 w-5" />
              </div>
              <h3 className="text-sm font-bold text-slate-900">{f.title}</h3>
              <p className="text-xs text-slate-600 leading-relaxed">{f.desc}</p>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const HowItWorksPage: React.FC = () => {
  const steps = [
    { step: '1', title: 'Citizen Submits Report', body: 'Upload one or more photos, record voice in EN/HI/MR, auto-detect GPS with Leaflet pin adjustment, or save an offline draft.' },
    { step: '2', title: 'AI Analyses Damage', body: 'Gemini Vision returns structured JSON (category, severity, damage list, department, action). The citizen can review and override any field.' },
    { step: '3', title: 'Impact Scoring & Clustering', body: 'The backend checks hospital/school/corridor proximity, active rainfall, repeat failures, and nearby duplicates — merging work orders without losing individual IDs.' },
    { step: '4', title: 'Predictive & Root-Cause Insights', body: 'Officials view failure risk hotspots, dependency graphs (Drainage → Waterlogging → Road Damage), and ask the grounded AI Copilot.' },
    { step: '5', title: 'Repair Dispatch & SLA Ladder', body: 'Work orders are assigned to departments and contractors with SLA deadlines, accept/reject tracking, warranty links, and 4-level escalations.' },
    { step: '6', title: 'Before/After Verification & Credits', body: 'Contractors upload completion photos, AI runs advisory checks, officials approve or reopen, citizens earn Civic Credits, and ward health updates.' },
  ];
  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-16 space-y-10">
      <div className="text-center max-w-2xl mx-auto space-y-2">
        <p className="text-xs font-bold uppercase tracking-widest text-teal-700">How CivicSense Works</p>
        <h1 className="text-4xl font-extrabold text-slate-900 tracking-tight">
          REPORT → DETECT → PRIORITIZE → PREDICT → REPAIR → VERIFY
        </h1>
      </div>
      <div className="space-y-4">
        {steps.map((s) => (
          <div key={s.step} className="bg-white border border-slate-200 rounded-xl p-6 flex items-start gap-5">
            <div className="h-10 w-10 rounded-full bg-[#0B1220] text-white font-mono font-bold text-sm flex items-center justify-center shrink-0">
              {s.step}
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">{s.title}</h3>
              <p className="text-sm text-slate-600 mt-1 leading-relaxed">{s.body}</p>
            </div>
          </div>
        ))}
      </div>
      <div className="text-center">
        <Link to="/citizen/report" className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold">
          Try Reporting Workflow <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    </div>
  );
};
