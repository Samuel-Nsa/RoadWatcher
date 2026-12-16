import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  CloudUpload,
  FileAudio,
  Image as ImageIcon,
  Loader2,
  Plus,
  Scale,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  fetchMyTriageDecisions,
  saveTriageDecisionToFirestore,
} from '../lib/firebase';
import type { SavedTriageRecord, TriageEvaluationResult } from '../types/ai';
import type { IncidentSeverity, IncidentType } from '../types/incident';
import { INCIDENT_TYPE_LABELS, SEVERITY_LABELS } from '../utils/incidents';

interface SmartTriagePanelProps {
  userId: string | null;
  onApplyToReport: (draft: {
    title: string;
    type: IncidentType;
    severity: IncidentSeverity;
    corridor: string;
    description: string;
  }) => void;
  compact?: boolean;
}

const DISPATCH_LABELS: Record<string, string> = {
  immediate_ems: 'Immediate Fire / EMS',
  highway_patrol: 'Traffic Police / Highway Patrol',
  caltrans_maintenance: 'Road Maintenance & Bridge Crew',
  monitor_only: 'Monitor Only',
};

const SAMPLE_REPORTS = [
  {
    label: 'London Tunnel HGV Collision',
    corridor: 'A1203 Limehouse Link',
    text: 'Two vans and an articulated HGV collided inside the Limehouse Link eastbound tunnel bore. Heavy smoke reported, both travel lanes closed, fire & ambulance dispatched.',
  },
  {
    label: 'Tokyo Bridge Cargo Debris',
    corridor: 'Route 11 Rainbow Bridge',
    text: 'Fallen steel pallet and tire debris blocking the upper deck left lane approaching Odaiba. Traffic squeezing into one lane, no injuries reported.',
  },
  {
    label: 'Non-Incident Noise Check',
    corridor: 'Metro Transit Corridor',
    text: 'Just testing my mobile alerts while riding the underground metro train, surface streets outside looked completely clear earlier.',
  },
];

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Failed to read selected file.'));
    reader.readAsDataURL(file);
  });
}

export const SmartTriagePanel: React.FC<SmartTriagePanelProps> = ({
  userId,
  onApplyToReport,
  compact = false,
}) => {
  const [text, setText] = useState(SAMPLE_REPORTS[0].text);
  const [corridor, setCorridor] = useState(SAMPLE_REPORTS[0].corridor);
  const [imageFile, setImageFile] = useState<{
    name: string;
    mimeType: string;
    base64: string;
  } | null>(null);
  const [audioFile, setAudioFile] = useState<{
    name: string;
    mimeType: string;
    base64: string;
  } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [evaluation, setEvaluation] = useState<TriageEvaluationResult | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [history, setHistory] = useState<SavedTriageRecord[]>([]);

  useEffect(() => {
    if (!userId) {
      setHistory([]);
      return;
    }
    let active = true;
    fetchMyTriageDecisions(userId)
      .then((records) => {
        if (active) setHistory(records);
      })
      .catch(() => {
        // Handled cleanly if unauthenticated/offline
      });
    return () => {
      active = false;
    };
  }, [userId]);

  const handleImagePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('Upload a JPEG, PNG, or WebP scene photo.');
      return;
    }
    if (file.size > 6 * 1024 * 1024) {
      setError('Photo size must be under 6 MB.');
      return;
    }
    try {
      const base64 = await fileToBase64(file);
      setImageFile({ name: file.name, mimeType: file.type, base64 });
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to read image.');
    }
  };

  const handleAudioPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (
      !['audio/wav', 'audio/mp3', 'audio/mpeg', 'audio/webm', 'audio/ogg'].includes(
        file.type,
      )
    ) {
      setError('Upload a WAV, MP3, WebM, or OGG dispatch audio clip.');
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setError('Audio clip must be under 8 MB.');
      return;
    }
    try {
      const base64 = await fileToBase64(file);
      setAudioFile({ name: file.name, mimeType: file.type, base64 });
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to read audio.');
    }
  };

  const handleRunDecisions = async () => {
    setError(null);
    setSavedNotice(null);
    setLoading(true);
    try {
      const res = await fetch('/api/triage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text,
          corridor,
          imageBase64: imageFile?.base64,
          imageMimeType: imageFile?.mimeType,
          audioBase64: audioFile?.base64,
          audioMimeType: audioFile?.mimeType,
        }),
      });
      const body = (await res.json()) as {
        evaluation?: TriageEvaluationResult;
        error?: string;
      };
      if (!res.ok || !body.evaluation) {
        throw new Error(body.error || `Decisions API returned HTTP ${res.status}`);
      }
      setEvaluation(body.evaluation);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Triage scoring failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleSaveToCloud = async () => {
    if (!userId || !evaluation) return;
    setSaving(true);
    setError(null);
    try {
      await saveTriageDecisionToFirestore(userId, evaluation);
      setSavedNotice('Saved calibrated triage record to Firestore.');
      const next = await fetchMyTriageDecisions(userId);
      setHistory(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save to Firestore.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className={`space-y-4 ${compact ? 'p-3.5' : 'p-6'}`}>
      <div>
        <div className="flex items-center gap-2 text-xs font-semibold text-indigo-700 dark:text-indigo-400">
          <Scale className="h-4 w-4" aria-hidden="true" />
          Automated Sort, Score &amp; Decide
        </div>
        <h2 className="mt-1 font-display text-lg font-bold text-slate-900 dark:text-white">
          Multimodal Incident Triage &amp; Severity Grading
        </h2>
        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
          Evaluates field reports, dashcam photos, and dispatch audio against calibrated rules and an ordered severity rubric.
        </p>
      </div>

      {/* Quick Test Scenarios */}
      <div className="flex flex-wrap gap-1.5">
        {SAMPLE_REPORTS.map((sample) => (
          <button
            key={sample.label}
            type="button"
            onClick={() => {
              setText(sample.text);
              setCorridor(sample.corridor);
              setEvaluation(null);
              setError(null);
            }}
            className="min-h-[32px] rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            {sample.label}
          </button>
        ))}
      </div>

      {/* Input Form */}
      <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div>
          <label
            htmlFor="triage-corridor"
            className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
          >
            Corridor Context
          </label>
          <input
            id="triage-corridor"
            type="text"
            value={corridor}
            onChange={(e) => setCorridor(e.target.value)}
            className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          />
        </div>

        <div>
          <label
            htmlFor="triage-text"
            className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
          >
            Incident Text / Witness Report
          </label>
          <textarea
            id="triage-text"
            rows={3}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Describe vehicles involved, blocked lanes, debris, smoke, or injuries..."
            className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs leading-relaxed text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          />
        </div>

        {/* Multimodal Media Attachments */}
        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
            <ImageIcon className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{imageFile ? imageFile.name : 'Attach Scene Photo'}</span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleImagePick}
              className="sr-only"
            />
          </label>
          {imageFile && (
            <button
              type="button"
              onClick={() => setImageFile(null)}
              aria-label="Remove attached photo"
              className="inline-flex min-h-[38px] items-center rounded-lg border border-slate-200 px-2.5 text-xs text-slate-500 hover:text-red-600 dark:border-slate-700"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}

          <label className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
            <FileAudio className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{audioFile ? audioFile.name : 'Attach Audio Clip'}</span>
            <input
              type="file"
              accept="audio/wav,audio/mp3,audio/mpeg,audio/webm,audio/ogg"
              onChange={handleAudioPick}
              className="sr-only"
            />
          </label>
          {audioFile && (
            <button
              type="button"
              onClick={() => setAudioFile(null)}
              aria-label="Remove attached audio"
              className="inline-flex min-h-[38px] items-center rounded-lg border border-slate-200 px-2.5 text-xs text-slate-500 hover:text-red-600 dark:border-slate-700"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}

          <button
            type="button"
            onClick={handleRunDecisions}
            disabled={loading}
            className="ml-auto inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-slate-900 px-4 text-xs font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-50 dark:bg-slate-100 dark:text-slate-900"
          >
            {loading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {loading ? 'Scoring...' : 'Sort & Score Submission'}
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {savedNotice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-medium text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-300">
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{savedNotice}</span>
        </div>
      )}

      {/* Calibrated Decisions Results */}
      {evaluation && (
        <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-lg bg-slate-50 p-2.5 dark:bg-slate-800/70">
              <div className="text-[10px] font-semibold text-slate-500 uppercase">
                Hazard Gate
              </div>
              <div
                className={`mt-1 font-display text-sm font-bold ${
                  evaluation.isTrafficHazard
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {evaluation.isTrafficHazard ? 'Verified Hazard' : 'Non-Incident'}
              </div>
              <div className="font-mono text-[11px] text-slate-500 tabular-nums">
                P={Math.round(evaluation.hazardProbability * 100)}%
              </div>
            </div>

            <div className="rounded-lg bg-slate-50 p-2.5 dark:bg-slate-800/70">
              <div className="text-[10px] font-semibold text-slate-500 uppercase">
                Category
              </div>
              <div className="mt-1 font-display text-sm font-bold text-slate-900 dark:text-white">
                {INCIDENT_TYPE_LABELS[evaluation.incidentCategory]}
              </div>
              <div className="font-mono text-[11px] text-slate-500 tabular-nums">
                Conf {Math.round(evaluation.categoryConfidence * 100)}%
              </div>
            </div>

            <div className="rounded-lg bg-slate-50 p-2.5 dark:bg-slate-800/70">
              <div className="text-[10px] font-semibold text-slate-500 uppercase">
                Severity Rubric
              </div>
              <div
                className={`mt-1 font-display text-sm font-bold ${
                  evaluation.severity === 'critical'
                    ? 'text-red-600 dark:text-red-400'
                    : evaluation.severity === 'major'
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-blue-600 dark:text-blue-400'
                }`}
              >
                {SEVERITY_LABELS[evaluation.severity]}
              </div>
              <div className="font-mono text-[11px] text-slate-500 tabular-nums">
                Score {evaluation.severityScore}/3.0
              </div>
            </div>

            <div className="rounded-lg bg-slate-50 p-2.5 dark:bg-slate-800/70">
              <div className="text-[10px] font-semibold text-slate-500 uppercase">
                Dispatch Routing
              </div>
              <div className="mt-1 font-display text-xs font-bold text-slate-900 dark:text-white">
                {DISPATCH_LABELS[evaluation.dispatchPriority] ?? evaluation.dispatchPriority}
              </div>
              <div className="font-mono text-[11px] text-slate-500 tabular-nums">
                Conf {Math.round(evaluation.dispatchConfidence * 100)}%
              </div>
            </div>
          </div>

          {/* Calibrated Category Probabilities */}
          <div className="space-y-1.5 border-t border-slate-100 pt-3 dark:border-slate-800">
            <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
              Calibrated Category Probability Distribution
            </div>
            {Object.entries(evaluation.categoryProbabilities)
              .sort(([, a], [, b]) => b - a)
              .map(([key, prob]) => (
                <div key={key} className="flex items-center gap-2 text-xs">
                  <span className="w-32 shrink-0 text-slate-600 dark:text-slate-400">
                    {INCIDENT_TYPE_LABELS[key as IncidentType] ?? key}
                  </span>
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                    <div
                      className="h-full rounded-full bg-indigo-600 dark:bg-indigo-400"
                      style={{ width: `${Math.max(2, Math.round(prob * 100))}%` }}
                    />
                  </div>
                  <span className="w-10 text-right font-mono text-[11px] text-slate-700 tabular-nums dark:text-slate-300">
                    {Math.round(prob * 100)}%
                  </span>
                </div>
              ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-2">
            {evaluation.isTrafficHazard && (
              <button
                type="button"
                onClick={() =>
                  onApplyToReport({
                    title: text.slice(0, 120) || 'AI-Verified Traffic Incident',
                    type: evaluation.incidentCategory,
                    severity: evaluation.severity,
                    corridor,
                    description: text,
                  })
                }
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-red-600 px-3.5 text-xs font-semibold text-white hover:bg-red-700"
              >
                <Plus className="h-3.5 w-3.5" />
                Create Incident from Triage
              </button>
            )}

            <button
              type="button"
              onClick={handleSaveToCloud}
              disabled={!userId || saving}
              title={userId ? 'Persist triage record to Firestore' : 'Sign in with Google to save'}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <CloudUpload className="h-3.5 w-3.5" />
              {saving
                ? 'Saving...'
                : userId
                  ? 'Save Triage to Cloud'
                  : 'Sign In to Save'}
            </button>
          </div>
        </div>
      )}

      {/* Saved Firestore Triage History */}
      {userId && history.length > 0 && (
        <div className="space-y-2">
          <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
            Saved Cloud Triage Evaluations ({history.length})
          </div>
          <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
            {history.slice(0, 5).map((item) => (
              <div key={item.id} className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs">
                <div className="min-w-0">
                  <div className="truncate font-medium text-slate-900 dark:text-slate-100">
                    {item.summary}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500">
                    {INCIDENT_TYPE_LABELS[item.incidentCategory]} ·{' '}
                    {DISPATCH_LABELS[item.dispatchPriority] ?? item.dispatchPriority}
                  </div>
                </div>
                <span className="shrink-0 font-mono text-[11px] font-semibold text-slate-700 uppercase tabular-nums dark:text-slate-300">
                  {item.severity} ({item.severityScore})
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
