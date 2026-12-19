import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Shield, AlertCircle, CheckCircle2, ArrowRight, Users, Building2, HardHat, Eye } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { fetchReferenceData, forgotPasswordApi, resetPasswordApi } from '../../services/api';
import { Ward } from '../../types';

const DEMO_ACCOUNTS = [
  { role: 'Citizen', email: 'citizen@civicsense.demo', pass: 'Citizen@123', dest: '/citizen', icon: Users, desc: 'Report issues, voice/offline drafts, Civic Credits' },
  { role: 'Municipal Authority', email: 'authority@civicsense.demo', pass: 'Authority@123', dest: '/authority', icon: Building2, desc: 'Command center, AI Copilot, verification, budgets' },
  { role: 'Contractor', email: 'contractor@civicsense.demo', pass: 'Contractor@123', dest: '/contractor', icon: HardHat, desc: 'Work orders, after-photo upload, warranties' },
  { role: 'Public Viewer', email: 'public@civicsense.demo', pass: 'Public@123', dest: '/transparency', icon: Eye, desc: 'Privacy-safe transparency dashboard & maps' },
];

export const LoginPage: React.FC = () => {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const user = await login(email, password);
      if (user.role === 'AUTHORITY') navigate('/authority');
      else if (user.role === 'CONTRACTOR') navigate('/contractor');
      else if (user.role === 'CITIZEN') navigate('/citizen');
      else navigate('/transparency');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign in failed.');
    } finally {
      setBusy(false);
    }
  };

  const quickLogin = async (acct: typeof DEMO_ACCOUNTS[number]) => {
    setError('');
    setBusy(true);
    try {
      await login(acct.email, acct.pass);
      navigate(acct.dest);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Demo sign in failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-12 grid grid-cols-1 lg:grid-cols-2 gap-8 items-start">
      <div className="bg-white border border-slate-200 rounded-2xl p-8 shadow-sm space-y-6">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-blue-600 font-bold text-xs">
            <Shield className="h-4 w-4" /> CivicSense Secure Sign In
          </div>
          <h1 className="text-2xl font-extrabold text-slate-900">Access Your Role Portal</h1>
          <p className="text-xs text-slate-500">JWT-authenticated sessions with server-enforced role permissions.</p>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" /> {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Email Address</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@civicsense.demo"
              className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
            />
          </div>
          <div>
            <div className="flex justify-between mb-1">
              <label className="block text-xs font-semibold text-slate-700">Password</label>
              <Link to="/forgot-password" className="text-xs text-blue-600 hover:underline font-medium">Forgot password?</Link>
            </div>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
            />
          </div>
          <button
            type="submit"
            disabled={busy}
            className="w-full py-2.5 rounded-lg bg-[#0B1220] hover:bg-slate-800 text-white text-sm font-semibold transition-colors disabled:opacity-50"
          >
            {busy ? 'Signing in...' : 'Sign In'}
          </button>
        </form>

        <p className="text-xs text-center text-slate-500">
          New citizen? <Link to="/register" className="text-blue-600 font-semibold hover:underline">Create an account</Link>
        </p>
      </div>

      {/* Quick Demo Role Switcher */}
      <div className="space-y-4">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900">1-Click Hackathon Demo Access</h2>
          <p className="text-xs text-slate-500 mt-0.5">Select any seeded account to explore role-enforced views instantly.</p>
        </div>
        <div className="space-y-3">
          {DEMO_ACCOUNTS.map((acct) => {
            const Icon = acct.icon;
            return (
              <button
                key={acct.role}
                type="button"
                disabled={busy}
                onClick={() => quickLogin(acct)}
                className="w-full text-left bg-white hover:bg-blue-50/50 border border-slate-200 hover:border-blue-300 rounded-xl p-4 flex items-center gap-4 transition-all shadow-xs group"
              >
                <div className="h-10 w-10 rounded-lg bg-slate-100 group-hover:bg-blue-600 group-hover:text-white text-slate-700 flex items-center justify-center shrink-0 transition-colors">
                  <Icon className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-bold text-slate-900">{acct.role}</div>
                  <div className="text-xs text-slate-500">{acct.desc}</div>
                  <div className="text-[11px] font-mono text-slate-400 mt-1">{acct.email}</div>
                </div>
                <ArrowRight className="h-4 w-4 text-slate-400 group-hover:text-blue-600 shrink-0" />
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export const RegisterPage: React.FC = () => {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [wardId, setWardId] = useState('ward-central');
  const [wards, setWards] = useState<Ward[]>([]);
  const [preferredLanguage, setPreferredLanguage] = useState<'en' | 'hi' | 'mr'>('en');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetchReferenceData().then((d) => setWards(d.wards)).catch(() => {});
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await register({ name, email, password, phone, wardId, preferredLanguage });
      navigate('/citizen');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-12">
      <div className="bg-white border border-slate-200 rounded-2xl p-8 shadow-sm space-y-5">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Citizen Registration</h1>
          <p className="text-xs text-slate-500 mt-1">Earn 25 welcome Civic Credits and track every report you submit.</p>
        </div>
        {error && (
          <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs">{error}</div>
        )}
        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
            <input required value={name} onChange={(e) => setName(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Email</label>
            <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Password (min 6 chars)</label>
            <input type="password" minLength={6} required value={password} onChange={(e) => setPassword(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Ward</label>
              <select value={wardId} onChange={(e) => setWardId(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white">
                {wards.map((w) => (
                  <option key={w.id} value={w.id}>{w.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Language</label>
              <select value={preferredLanguage} onChange={(e) => setPreferredLanguage(e.target.value as 'en' | 'hi' | 'mr')} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white">
                <option value="en">English</option>
                <option value="hi">Hindi</option>
                <option value="mr">Marathi</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Phone (optional, kept private)</label>
            <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+91-..." className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg" />
          </div>
          <button type="submit" disabled={busy} className="w-full py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold disabled:opacity-50">
            {busy ? 'Creating Account...' : 'Create Citizen Account'}
          </button>
        </form>
        <p className="text-xs text-center text-slate-500">
          Already registered? <Link to="/login" className="text-blue-600 font-semibold hover:underline">Sign In</Link>
        </p>
      </div>
    </div>
  );
};

export const ForgotPasswordPage: React.FC = () => {
  const [email, setEmail] = useState('');
  const [token, setToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [step, setStep] = useState<1 | 2>(1);

  const handleRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    try {
      const res = await forgotPasswordApi(email);
      setMsg(res.message);
      if (res.demoResetToken) setToken(res.demoResetToken);
      setStep(2);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Failed');
    }
  };

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    try {
      const res = await resetPasswordApi(token, newPassword);
      setMsg(res.message);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Failed');
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-12">
      <div className="bg-white border border-slate-200 rounded-2xl p-8 shadow-sm space-y-4">
        <h1 className="text-xl font-extrabold text-slate-900">Reset Password</h1>
        {msg && <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex gap-2"><CheckCircle2 className="h-4 w-4 shrink-0" /> {msg}</div>}
        {err && <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs">{err}</div>}
        {step === 1 ? (
          <form onSubmit={handleRequest} className="space-y-3">
            <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Enter account email" className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg" />
            <button type="submit" className="w-full py-2.5 rounded-lg bg-[#0B1220] text-white text-sm font-semibold">Generate Reset Token</button>
          </form>
        ) : (
          <form onSubmit={handleReset} className="space-y-3">
            <input required value={token} onChange={(e) => setToken(e.target.value)} placeholder="Reset Token" className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg" />
            <input type="password" minLength={6} required value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="New password (min 6 chars)" className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg" />
            <button type="submit" className="w-full py-2.5 rounded-lg bg-blue-600 text-white text-sm font-semibold">Update Password</button>
          </form>
        )}
        <Link to="/login" className="block text-center text-xs text-blue-600 hover:underline font-semibold">Back to Sign In</Link>
      </div>
    </div>
  );
};
