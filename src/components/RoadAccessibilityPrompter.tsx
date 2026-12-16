import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Ambulance,
  ArrowRight,
  Ban,
  Car,
  CheckCircle2,
  Compass,
  Loader2,
  MapPin,
  Accessibility,
  Send,
  Sparkles,
  Trash2,
  Truck,
} from 'lucide-react';
import { DEFAULT_REGION_ID, getRegionConfig, type RegionId } from '../data/regions';
import type {
  AccessibilityRating,
  CorridorAccessAssessment,
  RoadAccessibilityAnalysis,
  VehicleAccessProfile,
} from '../types/ai';
import {
  getAccessibilityPresets,
  VEHICLE_PROFILE_LABELS,
} from '../utils/accessibilityPrompt';

interface RoadAccessibilityPrompterProps {
  regionId?: RegionId;
  originId: string;
  destinationId: string;
  onApplyRoute?: (originId: string, destinationId: string) => void;
  compact?: boolean;
}

const PROFILE_OPTIONS: {
  id: VehicleAccessProfile;
  shortLabel: string;
  icon: React.FC<{ className?: string }>;
}[] = [
  { id: 'passenger', shortLabel: 'Passenger', icon: Car },
  { id: 'emergency', shortLabel: 'EMS / Fire', icon: Ambulance },
  { id: 'freight', shortLabel: 'Freight', icon: Truck },
  { id: 'paratransit', shortLabel: 'ADA / Shuttle', icon: Accessibility },
];

const RATING_STYLES: Record<
  AccessibilityRating,
  { badge: string; label: string; bar: string }
> = {
  accessible: {
    badge:
      'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300',
    label: 'Accessible',
    bar: 'bg-emerald-600',
  },
  caution: {
    badge:
      'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-300',
    label: 'Caution',
    bar: 'bg-amber-500',
  },
  restricted: {
    badge:
      'border-orange-200 bg-orange-50 text-orange-800 dark:border-orange-800 dark:bg-orange-950/50 dark:text-orange-300',
    label: 'Restricted',
    bar: 'bg-orange-600',
  },
  severed: {
    badge:
      'border-red-200 bg-red-50 text-red-800 dark:border-red-800 dark:bg-red-950/50 dark:text-red-300',
    label: 'Severed',
    bar: 'bg-red-600',
  },
};

const CORRIDOR_STATUS_BADGE: Record<CorridorAccessAssessment['status'], string> = {
  open: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300',
  delayed: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
  congested: 'bg-orange-100 text-orange-800 dark:bg-orange-950/60 dark:text-orange-300',
  blocked: 'bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-300',
};

export const RoadAccessibilityPrompter: React.FC<RoadAccessibilityPrompterProps> = ({
  regionId = DEFAULT_REGION_ID,
  originId,
  destinationId,
  onApplyRoute,
  compact = false,
}) => {
  const region = getRegionConfig(regionId);
  const presets = getAccessibilityPresets(regionId);

  const [prompt, setPrompt] = useState(presets[0].prompt);
  const [vehicleProfile, setVehicleProfile] = useState<VehicleAccessProfile>(presets[0].profile);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [analyses, setAnalyses] = useState<RoadAccessibilityAnalysis[]>([]);

  useEffect(() => {
    const nextPresets = getAccessibilityPresets(regionId);
    setPrompt(nextPresets[0].prompt);
    setVehicleProfile(nextPresets[0].profile);
    setError(null);
  }, [regionId]);

  const submitPrompt = async (
    overridePrompt?: string,
    overrideProfile?: VehicleAccessProfile,
  ) => {
    const query = (overridePrompt ?? prompt).trim();
    const activeProfile = overrideProfile ?? vehicleProfile;
    if (query.length < 3 || loading) return;

    setError(null);
    setLoading(true);

    try {
      const history = analyses
        .slice(0, 3)
        .reverse()
        .flatMap((item) => [
          { role: 'user' as const, text: item.prompt },
          {
            role: 'assistant' as const,
            text: `${item.headline} ${item.recommendedDetour}`,
          },
        ]);

      const res = await fetch('/api/accessibility/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: query,
          vehicleProfile: activeProfile,
          regionId,
          originId,
          destinationId,
          history,
        }),
      });

      const body = (await res.json()) as {
        analysis?: RoadAccessibilityAnalysis;
        error?: string;
      };

      if (!res.ok || !body.analysis) {
        throw new Error(body.error || `Accessibility analyzer returned HTTP ${res.status}`);
      }

      setAnalyses((prev) => [body.analysis!, ...prev]);
      if (!overridePrompt) {
        setPrompt('');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to analyze road accessibility.');
    } finally {
      setLoading(false);
    }
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void submitPrompt();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void submitPrompt();
    }
  };

  return (
    <section
      aria-label="Road Accessibility LLM Prompter"
      className={`space-y-3.5 ${compact ? 'p-3.5' : 'p-6'}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
            <Compass className="h-4 w-4" aria-hidden="true" />
            Road Accessibility AI Prompter
          </div>
          <h2 className="mt-1 font-display text-base font-bold text-slate-900 sm:text-lg dark:text-white">
            Live Corridor &amp; Mobility Accessibility Analyzer
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Ask about bridges, emergency clearance, freight restrictions, or accessible shuttles for {region.shortName} or any city worldwide.
          </p>
        </div>

        {analyses.length > 0 && (
          <button
            type="button"
            onClick={() => setAnalyses([])}
            aria-label="Clear accessibility prompt history"
            className="inline-flex min-h-[32px] shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
          >
            <Trash2 className="h-3 w-3" aria-hidden="true" />
            Clear
          </button>
        )}
      </div>

      {/* Vehicle / Mobility Profile Selector */}
      <div className="space-y-1.5">
        <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
          Vehicle / Accessibility Profile
        </div>
        <div
          role="group"
          aria-label="Vehicle accessibility profile"
          className={`grid gap-1.5 ${compact ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-4'}`}
        >
          {PROFILE_OPTIONS.map((opt) => {
            const Icon = opt.icon;
            const active = vehicleProfile === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                aria-pressed={active}
                onClick={() => setVehicleProfile(opt.id)}
                className={`inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors ${
                  active
                    ? 'border-emerald-600 bg-emerald-50 text-emerald-800 dark:border-emerald-500 dark:bg-emerald-950/60 dark:text-emerald-300'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">{opt.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Quick Accessibility Prompt Chips */}
      <div className="flex flex-wrap gap-1.5">
        {presets.map((preset) => (
          <button
            key={preset.label}
            type="button"
            disabled={loading}
            onClick={() => {
              setVehicleProfile(preset.profile);
              setPrompt(preset.prompt);
              void submitPrompt(preset.prompt, preset.profile);
            }}
            className="min-h-[32px] rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition-colors hover:border-emerald-400 hover:bg-emerald-50/50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-emerald-600"
          >
            {preset.label}
          </button>
        ))}
      </div>

      {/* Prompt Input Form */}
      <form
        onSubmit={handleFormSubmit}
        className="rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900"
      >
        <label htmlFor="road-accessibility-prompt" className="sr-only">
          Ask about road accessibility
        </label>
        <textarea
          id="road-accessibility-prompt"
          rows={3}
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={region.examplePromptPlaceholder}
          className="w-full resize-none rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-xs leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
        />

        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            Profile: <strong className="text-slate-700 dark:text-slate-200">{VEHICLE_PROFILE_LABELS[vehicleProfile]}</strong>
          </span>

          <button
            type="submit"
            disabled={loading || prompt.trim().length < 3}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-800 disabled:opacity-50"
          >
            {loading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {loading ? 'Analyzing Access...' : 'Analyze Road Access'}
          </button>
        </div>
      </form>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {/* Results Thread */}
      {analyses.length > 0 && (
        <div className="space-y-3" aria-live="polite">
          {analyses.map((item, idx) => {
            const style = RATING_STYLES[item.overallRating];
            return (
              <article
                key={`${item.analyzedAt}-${idx}`}
                className="space-y-3 rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
              >
                {/* Prompt Echo */}
                <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2 text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  <span className="truncate font-medium text-slate-700 dark:text-slate-300">
                    “{item.prompt}”
                  </span>
                  <span className="shrink-0 font-mono">
                    {VEHICLE_PROFILE_LABELS[item.vehicleProfile]}
                  </span>
                </div>

                {/* Rating & Accessibility Score */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-bold uppercase ${style.badge}`}
                    >
                      {item.overallRating === 'accessible' ? (
                        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                      ) : item.overallRating === 'severed' ? (
                        <Ban className="h-3 w-3" aria-hidden="true" />
                      ) : (
                        <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                      )}
                      {style.label}
                    </span>
                    <span className="font-mono text-xs font-bold text-slate-900 tabular-nums dark:text-white">
                      Score {item.accessibilityScore}/100
                    </span>
                  </div>

                  {item.applyOriginId && item.applyDestinationId && onApplyRoute && (
                    <button
                      type="button"
                      onClick={() =>
                        onApplyRoute(item.applyOriginId!, item.applyDestinationId!)
                      }
                      className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-slate-900 px-2.5 text-[11px] font-semibold text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900"
                    >
                      <MapPin className="h-3 w-3" aria-hidden="true" />
                      Apply Route on Map
                    </button>
                  )}
                </div>

                {/* Score Bar */}
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <div
                    className={`h-full rounded-full transition-all ${style.bar}`}
                    style={{ width: `${Math.max(4, item.accessibilityScore)}%` }}
                  />
                </div>

                {/* Headline & Assessment */}
                <div>
                  <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                    {item.headline}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    {item.analysis}
                  </p>
                </div>

                {/* Recommended Detour */}
                <div className="rounded-lg border border-emerald-200/80 bg-emerald-50/60 p-2.5 text-xs dark:border-emerald-900/50 dark:bg-emerald-950/30">
                  <div className="flex items-center gap-1.5 font-semibold text-emerald-800 dark:text-emerald-300">
                    <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    Recommended Accessible Path
                  </div>
                  <p className="mt-0.5 text-slate-700 dark:text-slate-300">
                    {item.recommendedDetour}
                  </p>
                </div>

                {/* Corridor Status Breakdown */}
                {item.corridorAssessments.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                      Corridor Passability Breakdown
                    </div>
                    <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                      {item.corridorAssessments.map((c, cIdx) => (
                        <div
                          key={`${c.corridor}-${cIdx}`}
                          className="rounded-lg border border-slate-100 bg-slate-50 px-2.5 py-2 text-xs dark:border-slate-800 dark:bg-slate-800/60"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate font-semibold text-slate-900 dark:text-slate-100">
                              {c.corridor}
                            </span>
                            <span
                              className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase ${CORRIDOR_STATUS_BADGE[c.status]}`}
                            >
                              {c.status}
                            </span>
                          </div>
                          {c.note && (
                            <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-400">
                              {c.note}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Precautions */}
                {item.precautions.length > 0 && (
                  <div className="space-y-1 border-t border-slate-100 pt-2 dark:border-slate-800">
                    <div className="flex items-center gap-1 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                      <Sparkles className="h-3 w-3 text-emerald-600" aria-hidden="true" />
                      Operational Precautions
                    </div>
                    <ul className="space-y-1 text-[11px] text-slate-600 dark:text-slate-400">
                      {item.precautions.map((p, pIdx) => (
                        <li key={pIdx} className="flex gap-1.5">
                          <span className="text-slate-400">•</span>
                          <span>{p}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
};
