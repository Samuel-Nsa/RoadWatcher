import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  CloudUpload,
  Globe,
  Loader2,
  Search,
  Sparkles,
} from 'lucide-react';
import {
  fetchMyResearchReports,
  saveResearchReportToFirestore,
} from '../lib/firebase';
import type {
  ResearchProgressStep,
  ResearchStatusResponse,
  SavedResearchRecord,
} from '../types/ai';

interface DeepResearchPanelProps {
  userId: string | null;
  compact?: boolean;
}

const PRESET_TOPICS = [
  {
    label: 'Bridge & Tunnel Closure Diversion',
    corridor: 'A1203 Limehouse Link / Blackwall',
    prompt:
      'Investigate international best practices from TfL, National Highways, and European/Asian tunnel operators for multi-lane tunnel closure diversion, overheight gantry holds, and emergency recovery staging.',
  },
  {
    label: 'Hazardous Cargo Spill Containment',
    corridor: 'Orbital Freight Expressway',
    prompt:
      'Research international transport agency hazardous goods rollover containment timelines, drainage protection, and arterial detour signal timing adjustments.',
  },
  {
    label: 'Bus & Paratransit Corridor Priority',
    corridor: 'Metropolitan Ring Road',
    prompt:
      'Analyze best practices for protecting accessible bus, ambulance, and paratransit lanes during major arterial collisions and bridge closures.',
  },
];

function renderSafeInline(text: string): React.ReactNode[] {
  const linkRegex = /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g;
  const nodes: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = linkRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }
    const label = match[1];
    const href = match[2];
    nodes.push(
      <a
        key={`${match.index}-${href}`}
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className="font-medium text-blue-700 underline hover:text-blue-900 dark:text-blue-400"
      >
        {label}
      </a>,
    );
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }
  return nodes;
}

const SafeMarkdownReport: React.FC<{ markdown: string }> = ({ markdown }) => {
  const lines = markdown.split('\n');
  return (
    <div className="space-y-2 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
      {lines.map((line, i) => {
        const trimmed = line.trim();
        if (!trimmed) return <div key={i} className="h-1" />;
        if (trimmed.startsWith('### ')) {
          return (
            <h4 key={i} className="pt-2 font-display text-sm font-bold text-slate-900 dark:text-white">
              {renderSafeInline(trimmed.slice(4))}
            </h4>
          );
        }
        if (trimmed.startsWith('## ')) {
          return (
            <h3 key={i} className="pt-3 font-display text-base font-bold text-slate-900 dark:text-white">
              {renderSafeInline(trimmed.slice(3))}
            </h3>
          );
        }
        if (trimmed.startsWith('# ')) {
          return (
            <h2 key={i} className="pt-3 font-display text-lg font-bold text-slate-900 dark:text-white">
              {renderSafeInline(trimmed.slice(2))}
            </h2>
          );
        }
        if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
          return (
            <div key={i} className="flex gap-2 pl-2">
              <span className="text-slate-400">•</span>
              <span className="flex-1">{renderSafeInline(trimmed.slice(2))}</span>
            </div>
          );
        }
        return <p key={i}>{renderSafeInline(trimmed)}</p>;
      })}
    </div>
  );
};

export const DeepResearchPanel: React.FC<DeepResearchPanelProps> = ({
  userId,
  compact = false,
}) => {
  const [prompt, setPrompt] = useState(PRESET_TOPICS[0].prompt);
  const [corridor, setCorridor] = useState(PRESET_TOPICS[0].corridor);
  const [includeContext, setIncludeContext] = useState(true);
  const [status, setStatus] = useState<'idle' | 'starting' | 'in_progress' | 'completed' | 'failed'>('idle');
  const [interactionId, setInteractionId] = useState<string | null>(null);
  const [steps, setSteps] = useState<ResearchProgressStep[]>([]);
  const [reportMarkdown, setReportMarkdown] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [savedReports, setSavedReports] = useState<SavedResearchRecord[]>([]);

  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, []);

  useEffect(() => {
    if (!userId) {
      setSavedReports([]);
      return;
    }
    let active = true;
    fetchMyResearchReports(userId)
      .then((items) => {
        if (active) setSavedReports(items);
      })
      .catch(() => {
        // Ignored cleanly if unauthenticated
      });
    return () => {
      active = false;
    };
  }, [userId]);

  const stopPolling = () => {
    if (pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
  };

  const pollInteraction = async (id: string) => {
    try {
      const res = await fetch(`/api/research/${encodeURIComponent(id)}`);
      const body = (await res.json()) as ResearchStatusResponse & { error?: string };
      if (!res.ok) {
        throw new Error(body.error || `Research poll failed (HTTP ${res.status})`);
      }

      setSteps(body.steps ?? []);
      if (body.reportMarkdown) {
        setReportMarkdown(body.reportMarkdown);
      }

      if (body.status === 'completed') {
        stopPolling();
        setStatus('completed');
      } else if (body.status === 'failed' || body.status === 'cancelled') {
        stopPolling();
        setStatus('failed');
        setError(body.error || `Deep Research ended with status: ${body.status}`);
      }
    } catch (err) {
      stopPolling();
      setStatus('failed');
      setError(err instanceof Error ? err.message : 'Failed to poll research progress.');
    }
  };

  const handleStartResearch = async () => {
    stopPolling();
    setError(null);
    setSavedNotice(null);
    setReportMarkdown('');
    setSteps([]);
    setStatus('starting');

    try {
      const res = await fetch('/api/research', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt,
          corridor,
          includeActiveIncidents: includeContext,
        }),
      });
      const body = (await res.json()) as {
        interactionId?: string;
        status?: string;
        error?: string;
      };
      if (!res.ok || !body.interactionId) {
        throw new Error(body.error || `Research start failed (HTTP ${res.status})`);
      }

      setInteractionId(body.interactionId);
      setStatus('in_progress');
      void pollInteraction(body.interactionId);
      pollRef.current = setInterval(() => {
        void pollInteraction(body.interactionId!);
      }, 4500);
    } catch (err) {
      setStatus('failed');
      setError(err instanceof Error ? err.message : 'Unable to start Deep Research.');
    }
  };

  const handleSaveReport = async () => {
    if (!userId || !interactionId || !reportMarkdown) return;
    setSaving(true);
    setError(null);
    try {
      await saveResearchReportToFirestore(userId, {
        interactionId,
        prompt,
        corridor,
        reportMarkdown,
        stepCount: steps.length,
      });
      setSavedNotice('Saved research report to Firestore.');
      const next = await fetchMyResearchReports(userId);
      setSavedReports(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save report.');
    } finally {
      setSaving(false);
    }
  };

  const isRunning = status === 'starting' || status === 'in_progress';

  return (
    <div className={`space-y-4 ${compact ? 'p-3.5' : 'p-6'}`}>
      <div>
        <div className="flex items-center gap-2 text-xs font-semibold text-teal-700 dark:text-teal-400">
          <BookOpen className="h-4 w-4" aria-hidden="true" />
          Autonomous Deep Research Assistant
        </div>
        <h2 className="mt-1 font-display text-lg font-bold text-slate-900 dark:text-white">
          Corridor Safety &amp; Emergency Policy Investigation
        </h2>
        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
          Investigates national transport authorities, emergency dispatch standards, and corridor mitigation across live web sources.
        </p>
      </div>

      {/* Topic Presets */}
      <div className="flex flex-wrap gap-1.5">
        {PRESET_TOPICS.map((item) => (
          <button
            key={item.label}
            type="button"
            onClick={() => {
              setPrompt(item.prompt);
              setCorridor(item.corridor);
            }}
            className="min-h-[32px] rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Query Form */}
      <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div>
          <label
            htmlFor="research-corridor"
            className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
          >
            Target Corridor
          </label>
          <input
            id="research-corridor"
            type="text"
            value={corridor}
            onChange={(e) => setCorridor(e.target.value)}
            className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          />
        </div>

        <div>
          <label
            htmlFor="research-prompt"
            className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
          >
            Research Brief
          </label>
          <textarea
            id="research-prompt"
            rows={3}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs leading-relaxed text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
            <input
              type="checkbox"
              checked={includeContext}
              onChange={(e) => setIncludeContext(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 accent-teal-600"
            />
            Include active incident feed context
          </label>

          <button
            type="button"
            onClick={handleStartResearch}
            disabled={isRunning}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-teal-700 px-4 text-xs font-semibold text-white transition-colors hover:bg-teal-800 disabled:opacity-50"
          >
            {isRunning ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Search className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {isRunning ? 'Researching Web...' : 'Run Deep Research'}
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

      {/* Live Proof-of-Work Progress Steps */}
      {(isRunning || steps.length > 0) && (
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-200">
            <span className="inline-flex items-center gap-1.5">
              {isRunning ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-teal-600" />
              ) : (
                <Sparkles className="h-3.5 w-3.5 text-teal-600" />
              )}
              Agent Execution Trace ({steps.length} steps)
            </span>
            <span className="font-mono text-[11px] text-slate-500 uppercase">
              {status}
            </span>
          </div>

          <div className="mt-2.5 max-h-48 space-y-1.5 overflow-y-auto pr-1">
            {steps.length === 0 ? (
              <p className="text-xs text-slate-500">
                Initializing research plan and web search queries...
              </p>
            ) : (
              steps.map((s) => (
                <div
                  key={s.id}
                  className="flex items-start gap-2 rounded-lg bg-slate-50 px-2.5 py-1.5 text-[11px] dark:bg-slate-800/70"
                >
                  <Globe className="mt-0.5 h-3 w-3 shrink-0 text-teal-600" aria-hidden="true" />
                  <div className="min-w-0">
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      {s.label}:{' '}
                    </span>
                    <span className="break-words text-slate-600 dark:text-slate-400">
                      {s.detail}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Compiled Cited Report */}
      {reportMarkdown && (
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3 dark:border-slate-800">
            <div className="font-display text-sm font-bold text-slate-900 dark:text-white">
              Compiled Research Briefing
            </div>
            <button
              type="button"
              onClick={handleSaveReport}
              disabled={!userId || saving}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <CloudUpload className="h-3.5 w-3.5" />
              {saving ? 'Saving...' : userId ? 'Save Briefing' : 'Sign In to Save'}
            </button>
          </div>
          <SafeMarkdownReport markdown={reportMarkdown} />
        </div>
      )}

      {/* Saved Cloud Reports */}
      {userId && savedReports.length > 0 && (
        <div className="space-y-2">
          <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
            Saved Research Briefings ({savedReports.length})
          </div>
          <div className="space-y-1.5">
            {savedReports.slice(0, 5).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setPrompt(item.prompt);
                  setCorridor(item.corridor);
                  setReportMarkdown(item.reportMarkdown);
                  setInteractionId(item.interactionId);
                  setStatus('completed');
                }}
                className="flex w-full items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-left text-xs hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="min-w-0">
                  <div className="truncate font-semibold text-slate-900 dark:text-slate-100">
                    {item.corridor}
                  </div>
                  <div className="truncate text-[11px] text-slate-500">{item.prompt}</div>
                </div>
                <span className="shrink-0 font-mono text-[11px] text-teal-700 dark:text-teal-400">
                  Load
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
