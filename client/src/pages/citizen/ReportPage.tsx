import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Upload,
  Sparkles,
  MapPin,
  CheckCircle2,
  Mic,
  MicOff,
  WifiOff,
  RefreshCw,
  AlertTriangle,
  ArrowRight,
  ArrowLeft,
  Save,
  Trash2,
  Layers,
  ShieldAlert,
} from 'lucide-react';
import {
  AIAnalysisResult,
  ISSUE_CATEGORIES,
  Issue,
  IssueCategory,
  IssueSeverity,
  Ward,
} from '../../types';
import {
  analyzeImageFile,
  fetchReferenceData,
  getOfflineDrafts,
  OfflineDraft,
  previewPriorityApi,
  removeOfflineDraft,
  saveOfflineDraft,
  submitIssueReport,
  updateOfflineDraftStatus,
  uploadImagesApi,
} from '../../services/api';
import { MapComponent } from '../../components/MapComponent';
import { useAuth } from '../../context/AuthContext';
import { PriorityPill, SeverityBadge } from '../../components/ui/Primitives';

const PRESET_DEMOS = [
  {
    label: 'Pothole (Hospital Rd)',
    url: 'https://images.unsplash.com/photo-1515162816999-a0c47dc192f7?auto=format&fit=crop&w=800&q=80',
    hint: 'deep pothole near hospital',
    lat: 12.9718,
    lng: 77.5941,
    wardId: 'ward-central',
    address: 'MG Road Junction near St. Martha Hospital, Central Ward, Bengaluru',
  },
  {
    label: 'Drain Overflow',
    url: 'https://images.unsplash.com/photo-1541888946425-d0fbb186a5b7?auto=format&fit=crop&w=800&q=80',
    hint: 'drainage overflow blocked',
    lat: 12.9784,
    lng: 77.6408,
    wardId: 'ward-east',
    address: '100ft Road Indiranagar, East Ward, Bengaluru',
  },
  {
    label: 'Streetlight Outage',
    url: 'https://images.unsplash.com/photo-1509114397022-ed747cca3f65?auto=format&fit=crop&w=800&q=80',
    hint: 'broken streetlight dark road',
    lat: 12.9352,
    lng: 77.6245,
    wardId: 'ward-south',
    address: 'Koramangala 5th Block, South Ward, Bengaluru',
  },
];

export const ReportPage: React.FC = () => {
  const navigate = useNavigate();
  const { user, refreshUser, refreshNotifications } = useAuth();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [wards, setWards] = useState<Ward[]>([]);

  // Form state
  const [files, setFiles] = useState<File[]>([]);
  const [previews, setPreviews] = useState<string[]>([]);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<IssueCategory>('Potholes and Damaged Roads');
  const [severity, setSeverity] = useState<IssueSeverity>('HIGH');
  const [recommendedAction, setRecommendedAction] = useState('');
  const [riskFactors, setRiskFactors] = useState<string[]>([]);
  const [visibleDamage, setVisibleDamage] = useState<string[]>([]);
  const [confidence, setConfidence] = useState<number>(0.9);
  const [wardId, setWardId] = useState('ward-central');
  const [address, setAddress] = useState('MG Road Junction near St. Martha Hospital, Bengaluru');
  const [coords, setCoords] = useState({ lat: 12.9718, lng: 77.5941 });
  const [language, setLanguage] = useState<'en' | 'hi' | 'mr'>(user?.preferredLanguage || 'en');
  const [voiceTranscript, setVoiceTranscript] = useState('');
  const [recording, setRecording] = useState(false);
  const recognitionRef = useRef<any>(null);

  // AI & Preview state
  const [analyzing, setAnalyzing] = useState(false);
  const [aiResult, setAiResult] = useState<AIAnalysisResult | null>(null);
  const [previewData, setPreviewData] = useState<any>(null);
  const [gpsStatus, setGpsStatus] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [submittedResult, setSubmittedResult] = useState<{ issue: Issue; clustering: any; repeatFailure: any; creditsAwarded: number } | null>(null);
  const [offlineDrafts, setOfflineDrafts] = useState<OfflineDraft[]>(getOfflineDrafts());
  const [isOnline, setIsOnline] = useState(navigator.onLine);

  useEffect(() => {
    fetchReferenceData().then((d) => setWards(d.wards)).catch(() => {});
    const on = () => setIsOnline(true);
    const off = () => setIsOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);

  // Load live priority preview when entering Step 3
  useEffect(() => {
    if (step === 3) {
      previewPriorityApi({
        category,
        severity,
        latitude: coords.lat,
        longitude: coords.lng,
        wardId,
        title,
        description,
      })
        .then(setPreviewData)
        .catch(() => {});
    }
  }, [step, category, severity, coords, wardId, title, description]);

  const handleFiles = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files || []);
    if (!picked.length) return;
    setFiles((prev) => [...prev, ...picked].slice(0, 5));
    setPreviews((prev) => [...prev, ...picked.map((f) => URL.createObjectURL(f))].slice(0, 5));
  };

  const handlePreset = (p: (typeof PRESET_DEMOS)[number]) => {
    setFiles([]);
    setPreviews([p.url]);
    setCoords({ lat: p.lat, lng: p.lng });
    setWardId(p.wardId);
    setAddress(p.address);
    setTitle('');
    setDescription(p.hint);
    setAiResult(null);
  };

  const handleRunAI = async () => {
    setAnalyzing(true);
    try {
      const res = await analyzeImageFile(files[0], description || title);
      setAiResult(res);
      // Populate editable suggestions — user can review and override before submitting!
      setCategory(res.issueType);
      setSeverity(res.severity);
      if (!title.trim()) setTitle(res.title);
      if (!description.trim()) setDescription(res.description);
      setRecommendedAction(res.recommendedAction);
      setRiskFactors(res.riskFactors);
      setVisibleDamage(res.visibleDamage);
      setConfidence(res.confidence);
      if (res.uploadedUrl && files.length > 0) {
        setPreviews((prev) => [res.uploadedUrl!, ...prev.slice(1)]);
      }
    } catch (e) {
      setSubmitError(e instanceof Error ? e.message : 'AI analysis unavailable.');
    } finally {
      setAnalyzing(false);
    }
  };

  const detectGPS = () => {
    if (!navigator.geolocation) {
      setGpsStatus('Geolocation is not supported in this browser. Click directly on the map or enter the address manually.');
      return;
    }
    setGpsStatus('Detecting GPS coordinates...');
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        setCoords({ lat, lng });
        setGpsStatus(`GPS locked: ${lat}, ${lng} (±${Math.round(pos.coords.accuracy || 0)}m)`);
        try {
          const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`);
          const d = await r.json();
          if (d?.display_name) setAddress(d.display_name);
        } catch {
          // graceful fallback: retain manual address field
        }
      },
      (err) => {
        if (err.code === 1) {
          setGpsStatus('Location permission denied — please click directly on the map or enter the address manually.');
        } else if (err.code === 2) {
          setGpsStatus('GPS position unavailable on this device — click directly on the map to set the pin.');
        } else {
          setGpsStatus('GPS request timed out — click directly on the map or enter the address manually.');
        }
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 0 }
    );
  };

  const handlePickMap = async (lat: number, lng: number) => {
    setCoords({ lat, lng });
    setGpsStatus(`Pinned: ${lat}, ${lng}`);
    try {
      const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`);
      const d = await r.json();
      if (d?.display_name) setAddress(d.display_name);
    } catch {
      // keep existing address
    }
  };

  const toggleVoice = () => {
    if (recording && recognitionRef.current) {
      recognitionRef.current.stop();
      setRecording(false);
      return;
    }
    const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRec) {
      setSubmitError('Web Speech API is not supported in this browser (try Chrome/Edge for English, Hindi, or Marathi voice input). Please type your description.');
      return;
    }
    setSubmitError('');
    const rec = new SpeechRec();
    rec.lang = language === 'hi' ? 'hi-IN' : language === 'mr' ? 'mr-IN' : 'en-IN';
    rec.continuous = false;
    rec.interimResults = false;
    rec.onresult = (event: any) => {
      const text = event.results?.[0]?.[0]?.transcript || '';
      setVoiceTranscript(text);
      setDescription((prev) => (prev ? `${prev} ${text}` : text));
      if (!title.trim()) setTitle(text.slice(0, 60));
    };
    rec.onerror = (event: any) => {
      setRecording(false);
      const code = event?.error;
      if (code === 'not-allowed' || code === 'service-not-allowed') {
        setSubmitError('Microphone permission denied. Enable microphone access in browser settings or type your description.');
      } else if (code === 'no-speech') {
        setSubmitError('No speech detected — please try again closer to the microphone or type your description.');
      } else if (code === 'network') {
        setSubmitError('Voice recognition requires network connectivity in this browser. Saved text works offline.');
      } else {
        setSubmitError(`Voice input unavailable (${code || 'unknown error'}). Please type your description.`);
      }
    };
    rec.onend = () => setRecording(false);
    recognitionRef.current = rec;
    setRecording(true);
    try {
      rec.start();
    } catch {
      setRecording(false);
      setSubmitError('Could not start microphone capture. Please type your description.');
    }
  };

  const handleSaveOffline = () => {
    saveOfflineDraft({
      title: title || `${category} Report`,
      description,
      category,
      severity,
      latitude: coords.lat,
      longitude: coords.lng,
      locationName: address,
      address,
      wardId,
      voiceTranscript,
      language,
      images: previews.filter((p) => !p.startsWith('blob:')),
      aiAnalyzed: !!aiResult,
    });
    setOfflineDrafts(getOfflineDrafts());
    setSubmitError('');
  };

  const syncOfflineDraft = async (draft: OfflineDraft) => {
    updateOfflineDraftStatus(draft.localId, 'SYNCING');
    setOfflineDrafts(getOfflineDrafts());
    try {
      const res = await submitIssueReport({
        ...(draft.payload as Record<string, unknown>),
        clientSubmissionId: draft.clientSubmissionId,
      });
      removeOfflineDraft(draft.localId);
      setOfflineDrafts(getOfflineDrafts());
      setSubmittedResult({
        issue: res.data,
        clustering: res.clustering,
        repeatFailure: res.repeatFailure,
        creditsAwarded: res.creditsAwarded,
      });
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Server unreachable';
      updateOfflineDraftStatus(draft.localId, 'SYNC_FAILED', msg);
      setOfflineDrafts(getOfflineDrafts());
      setSubmitError(`Sync failed (${msg}) — draft remains safely stored locally. No duplicate submitted.`);
    }
  };

  const handleSubmit = async () => {
    if (submitting) return;
    setSubmitting(true);
    setSubmitError('');
    const clientSubmissionId = `cs-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    const payload: Record<string, unknown> = {
      clientSubmissionId,
      title: title.trim() || `${category} near ${address.split(',')[0]}`,
      description: description.trim() || 'Citizen-submitted infrastructure defect.',
      category,
      type: category,
      severity,
      latitude: coords.lat,
      longitude: coords.lng,
      locationName: address.split(',').slice(0, 2).join(', '),
      address,
      wardId,
      confidence,
      recommendedAction,
      riskFactors,
      visibleDamage,
      images: previews.filter((p) => !p.startsWith('blob:')),
      voiceTranscript,
      language,
      aiAnalyzed: !!aiResult,
    };

    // Never claim server submission when offline!
    if (!navigator.onLine) {
      saveOfflineDraft({
        ...(payload as any),
        images: (payload.images as string[]).length ? (payload.images as string[]) : [],
      });
      setOfflineDrafts(getOfflineDrafts());
      setSubmitError('You are offline. Report saved locally as a pending draft — it has NOT been submitted to the server yet.');
      setSubmitting(false);
      return;
    }

    try {
      let imageUrls = previews.filter((p) => !p.startsWith('blob:'));
      if (files.length > 0 && !aiResult?.uploadedUrl) {
        const uploaded = await uploadImagesApi(files);
        imageUrls = uploaded;
      }
      payload.images = imageUrls.length ? imageUrls : [PRESET_DEMOS[0].url];
      const res = await submitIssueReport(payload);
      setSubmittedResult({
        issue: res.data,
        clustering: res.clustering,
        repeatFailure: res.repeatFailure,
        creditsAwarded: res.creditsAwarded,
      });
      refreshUser();
      refreshNotifications();
    } catch (e) {
      saveOfflineDraft(payload as any);
      setOfflineDrafts(getOfflineDrafts());
      setSubmitError(
        `Could not confirm server submission (${e instanceof Error ? e.message : 'offline'}). Your report is safely saved locally with pending sync status.`
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (submittedResult) {
    const { issue, clustering, repeatFailure, creditsAwarded } = submittedResult;
    return (
      <div className="max-w-2xl mx-auto py-10 space-y-6">
        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-5 shadow-sm">
          <div className="h-16 w-16 mx-auto rounded-full bg-emerald-50 border-2 border-emerald-200 flex items-center justify-center text-emerald-600">
            <CheckCircle2 className="h-9 w-9" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold text-slate-900">Report Submitted Successfully</h1>
            <p className="text-xs text-slate-500 mt-1">Persisted in live SQLite database & routed to {issue.department}</p>
          </div>
          <div className="inline-block px-6 py-3 rounded-xl bg-slate-50 border border-slate-200 font-mono text-3xl font-extrabold text-blue-700">
            {issue.id}
          </div>
          <div className="grid grid-cols-3 gap-3 text-xs">
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-100">
              <div className="text-slate-500">Priority Score</div>
              <div className="text-lg font-extrabold text-slate-900">{issue.priorityScore}/100</div>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-100">
              <div className="text-slate-500">Severity</div>
              <div className="mt-1"><SeverityBadge severity={issue.severity} /></div>
            </div>
            <div className="p-3 rounded-lg bg-teal-50 border border-teal-100">
              <div className="text-teal-700">Civic Credits</div>
              <div className="text-lg font-extrabold text-teal-800">+{creditsAwarded}</div>
            </div>
          </div>

          {clustering && (
            <div className="p-3 rounded-lg bg-blue-50 border border-blue-200 text-left text-xs text-blue-900 flex gap-2">
              <Layers className="h-4 w-4 shrink-0 text-blue-600 mt-0.5" />
              <div>
                <strong>Duplicate Cluster Detected:</strong> Linked to cluster <span className="font-mono">{clustering.clusterId}</span> ({clustering.complaintId}, {clustering.distanceMeters}m away). Your individual complaint ID <strong>{issue.id}</strong> is preserved.
              </div>
            </div>
          )}

          {repeatFailure?.isRepeatFailure && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-left text-xs text-red-900 flex gap-2">
              <ShieldAlert className="h-4 w-4 shrink-0 text-red-600 mt-0.5" />
              <div>
                <strong>Repeat Failure Flagged:</strong> {repeatFailure.detail}
              </div>
            </div>
          )}

          <div className="flex flex-wrap gap-3 justify-center pt-2">
            <button onClick={() => navigate(`/issues/${issue.id}`)} className="px-5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5">
              Track Complaint <ArrowRight className="h-4 w-4" />
            </button>
            <button onClick={() => { setSubmittedResult(null); setStep(1); setPreviews([]); setFiles([]); setTitle(''); setDescription(''); setAiResult(null); }} className="px-5 py-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold">
              Report Another Issue
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">Report Civic Infrastructure Issue</h1>
          <p className="text-xs text-slate-500 mt-1">
            Multi-step guided reporting with Gemini Vision, voice-to-text (EN/HI/MR), GPS pin, and offline draft support.
          </p>
        </div>
        <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border ${isOnline ? 'bg-emerald-50 border-emerald-200 text-emerald-700' : 'bg-amber-50 border-amber-200 text-amber-700'}`}>
          {isOnline ? <CheckCircle2 className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
          {isOnline ? 'Server Connected' : 'Offline Mode (Drafts Local)'}
        </span>
      </div>

      {/* Offline Drafts Drawer */}
      {offlineDrafts.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-amber-900">
            <span>Pending Local Drafts ({offlineDrafts.length}) — Not Yet Submitted to Server</span>
            {isOnline && <span className="text-emerald-700">Back online — ready to sync</span>}
          </div>
          {offlineDrafts.map((d) => (
            <div key={d.localId} className="bg-white rounded-lg border border-amber-200 px-3 py-2 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-slate-900 truncate">{d.payload.title || d.payload.category}</span>
                  <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                    d.syncStatus === 'SYNC_FAILED' ? 'bg-red-100 text-red-700' : d.syncStatus === 'SYNCING' ? 'bg-blue-100 text-blue-700' : 'bg-amber-100 text-amber-800'
                  }`}>
                    {d.syncStatus === 'SYNC_FAILED' ? 'Sync Failed' : d.syncStatus === 'SYNCING' ? 'Syncing...' : 'Pending Local'}
                  </span>
                </div>
                <div className="text-[11px] text-slate-500">
                  Saved locally {new Date(d.savedAt).toLocaleTimeString()} • Idempotency key: <span className="font-mono">{d.clientSubmissionId?.slice(0, 14) || 'local'}</span>
                </div>
                {d.lastError && <div className="text-[11px] text-red-600 mt-0.5">{d.lastError}</div>}
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={!isOnline || d.syncStatus === 'SYNCING'}
                  onClick={() => syncOfflineDraft(d)}
                  className="px-2.5 py-1 rounded bg-blue-600 text-white font-semibold hover:bg-blue-700 disabled:opacity-50"
                >
                  {d.syncStatus === 'SYNCING' ? 'Syncing...' : 'Retry Sync'}
                </button>
                <button type="button" onClick={() => { removeOfflineDraft(d.localId); setOfflineDrafts(getOfflineDrafts()); }} className="p-1 text-slate-400 hover:text-red-600">
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Stepper */}
      <div className="grid grid-cols-3 gap-2">
        {[
          { n: 1, label: '1. Photo, Voice & AI' },
          { n: 2, label: '2. GPS Location & Ward' },
          { n: 3, label: '3. Review & Submit' },
        ].map((s) => (
          <button
            key={s.n}
            type="button"
            onClick={() => setStep(s.n as 1 | 2 | 3)}
            className={`py-2.5 px-3 rounded-lg text-xs font-bold border text-center transition-colors ${
              step === s.n
                ? 'bg-[#0B1220] text-white border-[#0B1220]'
                : step > s.n
                ? 'bg-teal-50 text-teal-800 border-teal-200'
                : 'bg-white text-slate-500 border-slate-200'
            }`}
          >
            {s.label}
          </button>
        ))}
      </div>

      {submitError && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0" /> {submitError}
        </div>
      )}

      {/* STEP 1 */}
      {step === 1 && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-6 shadow-xs">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                  Upload Photos (up to 5)
                </label>
                <label className="h-44 rounded-xl border-2 border-dashed border-slate-300 hover:border-blue-500 bg-slate-50 flex flex-col items-center justify-center cursor-pointer p-4 text-center transition-colors">
                  <Upload className="h-7 w-7 text-blue-600 mb-2" />
                  <span className="text-xs font-bold text-slate-800">Click to select infrastructure images</span>
                  <span className="text-[11px] text-slate-500 mt-1">JPG, PNG, WEBP up to 10MB</span>
                  <input type="file" accept="image/*" multiple onChange={handleFiles} className="hidden" />
                </label>
                {previews.length > 0 && (
                  <div className="grid grid-cols-3 gap-2 mt-3">
                    {previews.map((url, idx) => (
                      <div key={idx} className="relative rounded-lg overflow-hidden border border-slate-200 h-20">
                        <img src={url} alt={`Preview ${idx + 1}`} className="h-full w-full object-cover" />
                        <button
                          type="button"
                          onClick={() => {
                            setPreviews((p) => p.filter((_, i) => i !== idx));
                            setFiles((f) => f.filter((_, i) => i !== idx));
                          }}
                          className="absolute top-1 right-1 p-1 rounded bg-white/90 text-red-600"
                          aria-label="Remove image"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <span className="text-[11px] font-semibold text-slate-500 block mb-2">Quick Demo Presets:</span>
                <div className="grid grid-cols-3 gap-2">
                  {PRESET_DEMOS.map((p) => (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => handlePreset(p)}
                      className="rounded-lg border border-slate-200 hover:border-blue-500 overflow-hidden bg-white text-left"
                    >
                      <img src={p.url} alt={p.label} className="h-12 w-full object-cover" />
                      <span className="block text-[10px] font-semibold text-slate-700 p-1 text-center truncate">{p.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="space-y-4">
              {/* Voice Reporting */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-800">Voice-First Reporting</span>
                  <select
                    value={language}
                    onChange={(e) => setLanguage(e.target.value as 'en' | 'hi' | 'mr')}
                    className="text-[11px] font-semibold border border-slate-200 rounded px-2 py-1 bg-white"
                  >
                    <option value="en">English</option>
                    <option value="hi">हिंदी (Hindi)</option>
                    <option value="mr">मराठी (Marathi)</option>
                  </select>
                </div>
                <button
                  type="button"
                  onClick={toggleVoice}
                  className={`w-full py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-2 transition-colors ${
                    recording ? 'bg-red-600 text-white' : 'bg-white border border-slate-300 text-slate-800 hover:bg-slate-100'
                  }`}
                >
                  {recording ? <><MicOff className="h-4 w-4" /> Stop Recording...</> : <><Mic className="h-4 w-4 text-blue-600" /> Record Voice Description</>}
                </button>
                {voiceTranscript && (
                  <p className="text-[11px] text-slate-600 italic">Transcript: &ldquo;{voiceTranscript}&rdquo;</p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Issue Title</label>
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Large pothole near hospital gate"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Description</label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe visible damage, traffic impact, or hazards..."
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>

              <button
                type="button"
                disabled={analyzing || previews.length === 0}
                onClick={handleRunAI}
                className="w-full py-2.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {analyzing ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                {analyzing ? 'Analyzing with Gemini Vision...' : 'Analyse Photo with AI Vision'}
              </button>

              {aiResult && (
                <div className="p-3 rounded-lg bg-blue-50 border border-blue-200 text-xs text-blue-900 space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2 font-bold">
                    <span>
                      {aiResult.isDemoMode ? 'AI Fallback Suggestion' : 'Live Gemini Vision'} ({Math.round(aiResult.confidence * 100)}% conf.)
                    </span>
                    {aiResult.isDemoMode ? (
                      <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px]">
                        Fallback: {aiResult.fallbackReason || 'demo-mode'}
                      </span>
                    ) : (
                      <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px]">
                        Live API
                      </span>
                    )}
                  </div>
                  <div>{aiResult.issueType} • <strong>{aiResult.severity}</strong> • {aiResult.department}</div>
                  <div className="text-[11px] opacity-80">You can review & edit all AI suggestions in Step 3.</div>
                </div>
              )}
            </div>
          </div>

          <div className="flex justify-end pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setStep(2)}
              className="px-5 py-2.5 rounded-lg bg-[#0B1220] text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-slate-800"
            >
              Next: Location & GPS <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* STEP 2 */}
      {step === 2 && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Pin Exact Location</h3>
              <p className="text-xs text-slate-500">Use auto GPS detection or click directly on the map to adjust manually.</p>
            </div>
            <button
              type="button"
              onClick={detectGPS}
              className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <MapPin className="h-4 w-4" /> Detect Current GPS
            </button>
          </div>

          {gpsStatus && <div className="text-xs font-mono text-teal-700 bg-teal-50 border border-teal-200 px-3 py-1.5 rounded-lg">{gpsStatus}</div>}

          <MapComponent
            pickerMode
            pickedCoords={coords}
            onPickCoords={handlePickMap}
            center={[coords.lat, coords.lng]}
            zoom={14}
            heightClass="h-[340px]"
          />

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Address / Landmark</label>
              <input value={address} onChange={(e) => setAddress(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Municipal Ward</label>
              <select value={wardId} onChange={(e) => setWardId(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white">
                {wards.map((w) => (
                  <option key={w.id} value={w.id}>{w.name}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex justify-between pt-2 border-t border-slate-100">
            <button type="button" onClick={() => setStep(1)} className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-semibold inline-flex items-center gap-1.5">
              <ArrowLeft className="h-4 w-4" /> Back
            </button>
            <button type="button" onClick={() => setStep(3)} className="px-5 py-2.5 rounded-lg bg-[#0B1220] text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-slate-800">
              Next: Review & Submit <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* STEP 3 */}
      {step === 3 && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-6 shadow-xs">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Issue Category (Editable)</label>
              <select value={category} onChange={(e) => setCategory(e.target.value as IssueCategory)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white">
                {ISSUE_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Estimated Severity (Editable)</label>
              <select value={severity} onChange={(e) => setSeverity(e.target.value as IssueSeverity)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white">
                <option value="LOW">LOW</option>
                <option value="MEDIUM">MEDIUM</option>
                <option value="HIGH">HIGH</option>
                <option value="CRITICAL">CRITICAL</option>
              </select>
            </div>
          </div>

          {previewData && (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-xs font-bold text-slate-900">Transparent Public Impact Priority Preview</div>
                    <p className="text-[11px] text-slate-500">{previewData.priority.explanation}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <PriorityPill score={previewData.priority.priorityScore} />
                    <SeverityBadge severity={previewData.priority.priorityLevel} />
                  </div>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                  {previewData.priority.breakdown.map((b: any) => (
                    <div key={b.key} className="bg-white rounded-lg border border-slate-200 p-2">
                      <div className="text-slate-500 font-medium truncate">{b.label}</div>
                      <div className="font-mono font-bold text-slate-900 mt-0.5">{b.score}/{b.maxScore}</div>
                    </div>
                  ))}
                </div>
              </div>

              {previewData.duplicate && (
                <div className="p-3 rounded-lg bg-blue-50 border border-blue-200 text-xs text-blue-900 flex gap-2">
                  <Layers className="h-4 w-4 shrink-0 text-blue-600 mt-0.5" />
                  <div>
                    <strong>Possible Duplicate Cluster Found:</strong> {previewData.duplicate.complaintId} — {previewData.duplicate.reason} Submitting will preserve your individual complaint ID while consolidating repair work orders.
                  </div>
                </div>
              )}

              {previewData.repeat?.isRepeatFailure && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-900 flex gap-2">
                  <ShieldAlert className="h-4 w-4 shrink-0 text-red-600 mt-0.5" />
                  <div>
                    <strong>Repeat Failure Detected:</strong> {previewData.repeat.detail}
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100">
            <button type="button" onClick={() => setStep(2)} className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-semibold inline-flex items-center gap-1.5">
              <ArrowLeft className="h-4 w-4" /> Back
            </button>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleSaveOffline}
                className="px-4 py-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Save className="h-4 w-4" /> Save Offline Draft
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleSubmit}
                className="px-6 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                {submitting ? <RefreshCw className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                Submit Official Complaint
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
