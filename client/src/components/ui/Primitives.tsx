import React, { useEffect, useRef } from 'react';
import { LucideIcon, X, Inbox, RefreshCw } from 'lucide-react';
import { IssueSeverity, IssueStatus } from '../../types';

export const SeverityBadge: React.FC<{ severity: IssueSeverity | string; className?: string }> = ({
  severity,
  className = '',
}) => {
  const s = String(severity).toUpperCase();
  const styles =
    s === 'CRITICAL'
      ? 'bg-red-50 text-red-700 border-red-200'
      : s === 'HIGH'
      ? 'bg-amber-50 text-amber-700 border-amber-200'
      : s === 'MEDIUM'
      ? 'bg-blue-50 text-blue-700 border-blue-200'
      : 'bg-emerald-50 text-emerald-700 border-emerald-200';
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${styles} ${className}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${s === 'CRITICAL' ? 'bg-red-600' : s === 'HIGH' ? 'bg-amber-600' : s === 'MEDIUM' ? 'bg-blue-600' : 'bg-emerald-600'}`} />
      {s}
    </span>
  );
};

export const StatusBadge: React.FC<{ status: IssueStatus | string }> = ({ status }) => {
  const s = String(status).toUpperCase();
  const label = s.replace(/_/g, ' ');
  let styles = 'bg-slate-100 text-slate-700 border-slate-200';
  if (s === 'VERIFIED' || s === 'VERIFIED_APPROVED') styles = 'bg-emerald-50 text-emerald-700 border-emerald-200';
  else if (s === 'RESOLVED' || s === 'VERIFICATION_PENDING') styles = 'bg-teal-50 text-teal-700 border-teal-200';
  else if (s === 'IN_PROGRESS' || s === 'ASSIGNED' || s === 'WORK_SCHEDULED') styles = 'bg-blue-50 text-blue-700 border-blue-200';
  else if (s === 'REOPENED' || s === 'REJECTED') styles = 'bg-red-50 text-red-700 border-red-200';
  else if (s === 'UNDER_REVIEW' || s === 'PENDING') styles = 'bg-amber-50 text-amber-700 border-amber-200';
  else if (s === 'AI_ANALYSED') styles = 'bg-indigo-50 text-indigo-700 border-indigo-200';

  return (
    <span className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap ${styles}`}>
      {label}
    </span>
  );
};

export const PriorityPill: React.FC<{ score: number }> = ({ score }) => {
  const cls =
    score >= 80
      ? 'bg-red-600 text-white'
      : score >= 60
      ? 'bg-amber-500 text-white'
      : score >= 35
      ? 'bg-blue-600 text-white'
      : 'bg-emerald-600 text-white';
  return (
    <span className={`inline-flex items-center justify-center rounded-md px-2 py-0.5 text-xs font-bold font-mono tabular-nums ${cls}`}>
      {score}
    </span>
  );
};

export const StatCard: React.FC<{
  title: string;
  value: string | number;
  subtitle?: string;
  icon: LucideIcon;
  accent?: 'blue' | 'teal' | 'red' | 'amber' | 'emerald' | 'navy';
  badge?: string;
}> = ({ title, value, subtitle, icon: Icon, accent = 'blue', badge }) => {
  const iconBg = {
    blue: 'bg-blue-50 text-blue-600 border-blue-100',
    teal: 'bg-teal-50 text-teal-600 border-teal-100',
    red: 'bg-red-50 text-red-600 border-red-100',
    amber: 'bg-amber-50 text-amber-600 border-amber-100',
    emerald: 'bg-emerald-50 text-emerald-600 border-emerald-100',
    navy: 'bg-slate-900 text-white border-slate-800',
  }[accent];

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs hover:border-slate-300 transition-colors">
      <div className="flex items-start justify-between gap-3">
        <div className={`h-10 w-10 rounded-lg border flex items-center justify-center shrink-0 ${iconBg}`}>
          <Icon className="h-5 w-5" />
        </div>
        {badge && (
          <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 whitespace-nowrap">
            {badge}
          </span>
        )}
      </div>
      <div className="mt-4">
        <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">{title}</p>
        <p className="text-2xl font-extrabold text-slate-900 mt-1 tabular-nums">{value}</p>
        {subtitle && <p className="text-xs text-slate-500 mt-1">{subtitle}</p>}
      </div>
    </div>
  );
};

export const SectionCard: React.FC<{
  title?: string;
  subtitle?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}> = ({ title, subtitle, action, children, className = '' }) => (
  <div className={`bg-white border border-slate-200 rounded-xl shadow-xs ${className}`}>
    {(title || action) && (
      <div className="px-5 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
        <div>
          {title && <h3 className="text-sm font-bold text-slate-900">{title}</h3>}
          {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
        </div>
        {action && <div>{action}</div>}
      </div>
    )}
    <div className="p-5">{children}</div>
  </div>
);

export const LoadingState: React.FC<{ label?: string }> = ({ label = 'Loading CivicSense data...' }) => (
  <div className="py-16 flex flex-col items-center justify-center text-center gap-3">
    <RefreshCw className="h-7 w-7 text-blue-600 animate-spin" />
    <p className="text-sm font-medium text-slate-500">{label}</p>
  </div>
);

export const EmptyState: React.FC<{ title: string; description: string; action?: React.ReactNode }> = ({
  title,
  description,
  action,
}) => (
  <div className="py-12 px-4 flex flex-col items-center justify-center text-center gap-2 border border-dashed border-slate-200 rounded-xl bg-slate-50/60">
    <Inbox className="h-8 w-8 text-slate-400" />
    <h4 className="text-sm font-bold text-slate-800 mt-1">{title}</h4>
    <p className="text-xs text-slate-500 max-w-sm">{description}</p>
    {action && <div className="mt-3">{action}</div>}
  </div>
);

/**
 * Accessible native <dialog> modal (no redundant role="dialog" / aria-modal).
 */
export const ModalDialog: React.FC<{
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
}> = ({ open, onClose, title, children }) => {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby="cs-modal-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
    >
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden w-full">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 bg-slate-50">
          <h2 id="cs-modal-title" className="text-base font-bold text-slate-900">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="p-5 max-h-[75vh] overflow-y-auto">{children}</div>
      </div>
    </dialog>
  );
};

export const ResponsiveTable: React.FC<{ label: string; children: React.ReactNode }> = ({
  label,
  children,
}) => (
  <div tabIndex={0} role="region" aria-label={label} className="cs-table-wrapper rounded-xl border border-slate-200 bg-white">
    {children}
  </div>
);

export const formatINR = (amount: number): string => {
  if (amount >= 10000000) return `₹${(amount / 10000000).toFixed(2)} Cr`;
  if (amount >= 100000) return `₹${(amount / 100000).toFixed(1)} L`;
  return `₹${amount.toLocaleString('en-IN')}`;
};
