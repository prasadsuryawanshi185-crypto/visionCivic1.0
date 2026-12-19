import React, { useEffect, useState } from 'react';
import { ShieldCheck, CheckCircle2, AlertTriangle, RefreshCw, Upload, RotateCcw, Info } from 'lucide-react';
import { Issue } from '../types';
import { updateIssueStatus, uploadImagesApi, verifyRepairDecisionApi } from '../services/api';
import { useAuth } from '../context/AuthContext';

interface RepairVerificationCardProps {
  issue: Issue;
  onUpdate?: (updated: Issue) => void;
}

export const RepairVerificationCard: React.FC<RepairVerificationCardProps> = ({ issue, onUpdate }) => {
  const { user } = useAuth();
  const [busy, setBusy] = useState(false);
  const [notes, setNotes] = useState('');
  const [afterFile, setAfterFile] = useState<File | null>(null);
  const [afterPreview, setAfterPreview] = useState<string>(issue.afterImage || '');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setAfterPreview(issue.afterImage || '');
    setAfterFile(null);
    setNotes('');
    setError(null);
  }, [issue.id, issue.afterImage]);

  const canUploadAfter = user?.role === 'CONTRACTOR' || user?.role === 'AUTHORITY';
  const canVerifyHuman = user?.role === 'AUTHORITY';
  const isVerified = issue.status === 'VERIFIED';

  const handleUploadAndRunAI = async () => {
    setBusy(true);
    setError(null);
    try {
      let afterUrl = afterPreview || 'https://images.unsplash.com/photo-1584467735871-8e85353a8413?auto=format&fit=crop&w=800&q=80';
      if (afterFile) {
        const urls = await uploadImagesApi([afterFile]);
        afterUrl = urls[0];
      }
      const updated = await updateIssueStatus(issue.id, {
        status: 'VERIFICATION_PENDING',
        afterImage: afterUrl,
        notes: notes || 'Contractor uploaded repair completion photo for verification.',
      });
      setAfterPreview(afterUrl);
      if (onUpdate) onUpdate(updated);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to upload repair evidence.');
    } finally {
      setBusy(false);
    }
  };

  const handleHumanDecision = async (decision: 'APPROVE' | 'REOPEN') => {
    setBusy(true);
    setError(null);
    try {
      const updated = await verifyRepairDecisionApi(
        issue.id,
        decision,
        notes || (decision === 'APPROVE' ? 'Approved after visual & field quality check.' : 'Defects remain visible — rework requested.')
      );
      if (onUpdate) onUpdate(updated);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Verification decision failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
      <div className="px-5 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="h-9 w-9 rounded-lg bg-teal-50 border border-teal-200 flex items-center justify-center text-teal-700">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
              Before / After Repair Verification
              <span className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                AI-Assisted + Human Review
              </span>
            </h3>
            <p className="text-xs text-slate-500">
              Visual comparison is advisory only — official human approval is mandatory to close.
            </p>
          </div>
        </div>
        {isVerified && (
          <span className="inline-flex items-center gap-1 text-xs font-bold px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
            <CheckCircle2 className="h-3.5 w-3.5" /> Officially Verified
          </span>
        )}
      </div>

      <div className="p-5 space-y-5">
        {/* Comparison Images */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="relative rounded-xl overflow-hidden border border-slate-200 bg-slate-50">
            <span className="absolute top-3 left-3 z-10 px-2.5 py-1 rounded-md bg-[#0B1220]/85 text-white text-[10px] font-bold uppercase tracking-wider">
              Before (Original Report)
            </span>
            <img src={issue.image} alt="Before repair" className="h-56 w-full object-cover" />
          </div>

          <div className="relative rounded-xl overflow-hidden border border-slate-200 bg-slate-50">
            <span className="absolute top-3 left-3 z-10 px-2.5 py-1 rounded-md bg-teal-700/90 text-white text-[10px] font-bold uppercase tracking-wider">
              After (Completion Evidence)
            </span>
            {issue.afterImage || afterPreview ? (
              <img src={issue.afterImage || afterPreview} alt="After repair" className="h-56 w-full object-cover" />
            ) : (
              <div className="h-56 flex flex-col items-center justify-center p-6 text-center text-slate-500">
                <Upload className="h-8 w-8 text-slate-400 mb-2" />
                <div className="text-xs font-bold text-slate-700">Awaiting Completion Photo</div>
                <p className="text-[11px] mt-1">Contractor or official can upload after-repair evidence below.</p>
              </div>
            )}
          </div>
        </div>

        {/* AI Verification Result Banner */}
        {issue.verification && (
          <div
            className={`p-4 rounded-xl border text-xs space-y-2 ${
              issue.verification.status === 'VERIFIED_APPROVED'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : issue.verification.status === 'REJECTED_REOPEN'
                ? 'bg-red-50 border-red-200 text-red-900'
                : 'bg-blue-50 border-blue-200 text-blue-900'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-bold flex items-center gap-1.5">
                <Info className="h-4 w-4 shrink-0" />
                Status: {issue.verification.status.replace(/_/g, ' ')}
                {issue.verification.isDemoMode && (
                  <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-semibold">
                    Demo Fallback
                  </span>
                )}
              </div>
              <span className="font-mono font-bold">
                AI Confidence: {Math.round(issue.verification.aiConfidence * 100)}%
              </span>
            </div>
            <p className="leading-relaxed">{issue.verification.aiSummary}</p>
            {issue.verification.remainingConcerns.length > 0 && (
              <ul className="list-disc list-inside space-y-0.5 opacity-90">
                {issue.verification.remainingConcerns.map((c, idx) => (
                  <li key={idx}>{c}</li>
                ))}
              </ul>
            )}
            {issue.verification.approvedBy && (
              <div className="pt-1 border-t border-emerald-200/70 font-semibold">
                Verified by {issue.verification.approvedBy}{' '}
                {issue.verification.approvedAt && `on ${new Date(issue.verification.approvedAt).toLocaleDateString('en-IN')}`}
              </div>
            )}
          </div>
        )}

        {error && (
          <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" /> {error}
          </div>
        )}

        {/* Controls for Contractor / Authority */}
        {canUploadAfter && !isVerified && (
          <div className="border-t border-slate-100 pt-4 space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">
                  Upload After-Repair Photo
                </label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) {
                      setAfterFile(f);
                      setAfterPreview(URL.createObjectURL(f));
                    }
                  }}
                  className="block w-full text-xs text-slate-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-slate-100 file:text-slate-800 file:font-semibold hover:file:bg-slate-200"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">
                  Verification / Work Notes
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Describe repair method, materials, or inspection findings..."
                  className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={handleUploadAndRunAI}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold disabled:opacity-50"
              >
                {busy ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
                Submit Evidence & Run AI Check
              </button>

              {canVerifyHuman && (
                <>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleHumanDecision('APPROVE')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" /> Approve & Verify Repair
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleHumanDecision('REOPEN')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-semibold disabled:opacity-50"
                  >
                    <RotateCcw className="h-3.5 w-3.5" /> Reject & Reopen
                  </button>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
