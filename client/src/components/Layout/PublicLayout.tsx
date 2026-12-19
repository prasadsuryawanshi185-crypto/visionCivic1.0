import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Shield,
  Menu,
  X,
  ArrowRight,
  LogOut,
  User,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

export const PublicLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  const navLinks = [
    { label: 'Home', to: '/' },
    { label: 'How It Works', to: '/how-it-works' },
    { label: 'Features', to: '/features' },
    { label: 'Transparency', to: '/transparency' },
    { label: 'Public Map', to: '/map' },
    { label: 'About', to: '/about' },
  ];

  const portalPath =
    user?.role === 'AUTHORITY'
      ? '/authority'
      : user?.role === 'CONTRACTOR'
      ? '/contractor'
      : user?.role === 'CITIZEN'
      ? '/citizen'
      : '/transparency';

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-slate-900">
      {/* Top Demo Banner */}
      <div className="bg-[#0B1220] text-slate-200 text-xs py-1.5 px-4 text-center">
        <span className="inline-flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-teal-400" />
          <strong>Demo Environment:</strong> Bengaluru municipal prototype dataset stored in live SQLite.
          Simulated weather/budget data is clearly labeled.
        </span>
      </div>

      {/* Main Header */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-2.5 shrink-0">
            <div className="h-9 w-9 rounded-lg bg-[#0B1220] flex items-center justify-center text-white shadow-sm">
              <Shield className="h-5 w-5 text-teal-400" />
            </div>
            <div className="leading-tight">
              <div className="font-extrabold text-lg tracking-tight text-[#0B1220]">
                Civic<span className="text-blue-600">Sense</span>
              </div>
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                Smart Infrastructure Platform
              </div>
            </div>
          </Link>

          <nav className="hidden lg:flex items-center gap-1">
            {navLinks.map((l) => {
              const active = location.pathname === l.to;
              return (
                <Link
                  key={l.to}
                  to={l.to}
                  className={`px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                    active ? 'bg-blue-50 text-blue-700' : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                  }`}
                >
                  {l.label}
                </Link>
              );
            })}
          </nav>

          <div className="hidden sm:flex items-center gap-2">
            {user ? (
              <>
                <Link
                  to={portalPath}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition-colors"
                >
                  <User className="h-4 w-4" />
                  {user.role === 'AUTHORITY'
                    ? 'Authority Portal'
                    : user.role === 'CONTRACTOR'
                    ? 'Contractor Portal'
                    : user.role === 'CITIZEN'
                    ? 'Citizen Portal'
                    : 'Dashboard'}
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    logout();
                    navigate('/');
                  }}
                  className="p-2 rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50 transition-colors"
                  title="Sign out"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </>
            ) : (
              <>
                <Link
                  to="/login"
                  className="px-3.5 py-2 rounded-lg text-sm font-semibold text-slate-700 hover:bg-slate-100 transition-colors"
                >
                  Sign In
                </Link>
                <Link
                  to="/register"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0B1220] hover:bg-slate-800 text-white text-sm font-semibold transition-colors"
                >
                  Report Issue <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => setMobileOpen(!mobileOpen)}
            className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100"
            aria-label="Toggle navigation"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {mobileOpen && (
          <div className="lg:hidden border-t border-slate-200 bg-white px-4 py-3 space-y-1">
            {navLinks.map((l) => (
              <Link
                key={l.to}
                to={l.to}
                onClick={() => setMobileOpen(false)}
                className="block px-3 py-2 rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-100"
              >
                {l.label}
              </Link>
            ))}
            <div className="pt-2 border-t border-slate-100 flex gap-2">
              {user ? (
                <Link to={portalPath} onClick={() => setMobileOpen(false)} className="flex-1 text-center py-2 rounded-lg bg-blue-600 text-white text-sm font-semibold">
                  Open Portal
                </Link>
              ) : (
                <>
                  <Link to="/login" onClick={() => setMobileOpen(false)} className="flex-1 text-center py-2 rounded-lg border border-slate-200 text-sm font-semibold">
                    Sign In
                  </Link>
                  <Link to="/register" onClick={() => setMobileOpen(false)} className="flex-1 text-center py-2 rounded-lg bg-[#0B1220] text-white text-sm font-semibold">
                    Register
                  </Link>
                </>
              )}
            </div>
          </div>
        )}
      </header>

      <main className="flex-1">{children}</main>

      <footer className="bg-[#0B1220] text-slate-400 border-t border-slate-800 mt-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 grid grid-cols-1 md:grid-cols-4 gap-8">
          <div className="md:col-span-2 space-y-3">
            <div className="flex items-center gap-2 text-white font-extrabold text-lg">
              <Shield className="h-5 w-5 text-teal-400" />
              CivicSense
            </div>
            <p className="text-sm text-slate-400 max-w-md leading-relaxed">
              Transforming public infrastructure management from reactive complaint logging into
              predictive, preventive, transparent, and accountable civic operations.
            </p>
            <p className="text-xs text-slate-500 font-mono">
              REPORT → DETECT → PRIORITIZE → PREDICT → REPAIR → VERIFY
            </p>
          </div>
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-white mb-3">Platform</h4>
            <ul className="space-y-2 text-sm">
              <li><Link to="/features" className="hover:text-white">Features</Link></li>
              <li><Link to="/how-it-works" className="hover:text-white">How It Works</Link></li>
              <li><Link to="/transparency" className="hover:text-white">Public Transparency</Link></li>
              <li><Link to="/map" className="hover:text-white">Public Issue Map</Link></li>
            </ul>
          </div>
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-white mb-3">Portals</h4>
            <ul className="space-y-2 text-sm">
              <li><Link to="/login" className="hover:text-white">Citizen Portal</Link></li>
              <li><Link to="/login" className="hover:text-white">Authority Command Center</Link></li>
              <li><Link to="/login" className="hover:text-white">Contractor Workspace</Link></li>
              <li><Link to="/about" className="hover:text-white">About CivicSense</Link></li>
            </ul>
          </div>
        </div>
        <div className="border-t border-slate-800 py-4 px-4 text-center text-xs text-slate-500">
          CivicSense Hackathon Prototype • Evolved from CivicAI • Bengaluru Demo Dataset
        </div>
      </footer>
    </div>
  );
};
