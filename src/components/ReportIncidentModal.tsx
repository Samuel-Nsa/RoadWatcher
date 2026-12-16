import React, { useEffect, useState } from 'react';
import { Crosshair, Loader2, MapPin, Send, Sparkles, X } from 'lucide-react';
import { DEFAULT_REGION_ID, getRegionConfig } from '../data/regions';
import type { TriageEvaluationResult } from '../types/ai';
import type {
  IncidentSeverity,
  IncidentType,
  NewIncidentInput,
} from '../types/incident';
import { INCIDENT_TYPE_LABELS, SEVERITY_LABELS } from '../utils/incidents';

export interface IncidentDraftPrefill {
  title: string;
  type: IncidentType;
  severity: IncidentSeverity;
  corridor: string;
  description: string;
}

interface ReportIncidentModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (input: NewIncidentInput) => Promise<void>;
  pickingOnMap: boolean;
  onTogglePickOnMap: (picking: boolean) => void;
  pickedCoordinates: [number, number] | null;
  inlineMobile?: boolean;
  initialDraft?: IncidentDraftPrefill | null;
  corridorPresets?: { corridor: string; coordinates: [number, number] }[];
}

const TYPES: IncidentType[] = [
  'collision',
  'hazard',
  'closure',
  'vehicle_fire',
  'medical',
];
const SEVERITIES: IncidentSeverity[] = ['critical', 'major', 'minor'];

const DEFAULT_CORRIDORS = getRegionConfig(DEFAULT_REGION_ID).corridorPresets;

export const ReportIncidentModal: React.FC<ReportIncidentModalProps> = ({
  isOpen,
  onClose,
  onSubmit,
  pickingOnMap,
  onTogglePickOnMap,
  pickedCoordinates,
  inlineMobile = false,
  initialDraft = null,
  corridorPresets = DEFAULT_CORRIDORS,
}) => {
  const [title, setTitle] = useState('');
  const [type, setType] = useState<IncidentType>('collision');
  const [severity, setSeverity] = useState<IncidentSeverity>('major');
  const [corridor, setCorridor] = useState(corridorPresets[0]?.corridor ?? '');
  const [locationName, setLocationName] = useState('');
  const [lanesAffected, setLanesAffected] = useState('1');
  const [lng, setLng] = useState(String(corridorPresets[0]?.coordinates[0] ?? 0));
  const [lat, setLat] = useState(String(corridorPresets[0]?.coordinates[1] ?? 0));
  const [description, setDescription] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [scoring, setScoring] = useState(false);
  const [scoreHint, setScoreHint] = useState<string | null>(null);

  useEffect(() => {
    if (corridorPresets.length > 0 && !pickedCoordinates) {
      const stillExists = corridorPresets.some((c) => c.corridor === corridor);
      if (!stillExists) {
        setCorridor(corridorPresets[0].corridor);
        setLng(String(corridorPresets[0].coordinates[0]));
        setLat(String(corridorPresets[0].coordinates[1]));
      }
    }
  }, [corridorPresets, corridor, pickedCoordinates]);

  useEffect(() => {
    if (initialDraft) {
      setTitle(initialDraft.title);
      setType(initialDraft.type);
      setSeverity(initialDraft.severity);
      const matched = corridorPresets.find((c) => c.corridor === initialDraft.corridor);
      if (matched) {
        setCorridor(matched.corridor);
        setLng(String(matched.coordinates[0]));
        setLat(String(matched.coordinates[1]));
      }
      setDescription(initialDraft.description);
      setScoreHint('Pre-filled from Decisions AI classification.');
    }
  }, [initialDraft, corridorPresets]);

  useEffect(() => {
    if (pickedCoordinates) {
      setLng(String(pickedCoordinates[0]));
      setLat(String(pickedCoordinates[1]));
      onTogglePickOnMap(false);
    }
  }, [pickedCoordinates, onTogglePickOnMap]);

  if (!isOpen && !inlineMobile) return null;

  const handleCorridorChange = (nextCorridor: string) => {
    setCorridor(nextCorridor);
    const preset = corridorPresets.find((c) => c.corridor === nextCorridor);
    if (preset && !pickedCoordinates) {
      setLng(String(preset.coordinates[0]));
      setLat(String(preset.coordinates[1]));
    }
  };

  const handleAutoScore = async () => {
    const combinedText = [title.trim(), description.trim(), locationName.trim()]
      .filter(Boolean)
      .join('. ');
    if (combinedText.length < 4) {
      setErrors((prev) => ({
        ...prev,
        form: 'Enter a brief summary or notes before running Decisions AI triage.',
      }));
      return;
    }
    setScoring(true);
    setScoreHint(null);
    setErrors((prev) => ({ ...prev, form: '' }));
    try {
      const res = await fetch('/api/triage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: combinedText, corridor }),
      });
      const body = (await res.json()) as {
        evaluation?: TriageEvaluationResult;
        error?: string;
      };
      if (!res.ok || !body.evaluation) {
        throw new Error(body.error || 'Decisions API scoring failed.');
      }
      setType(body.evaluation.incidentCategory);
      setSeverity(body.evaluation.severity);
      setScoreHint(
        `AI Scored: ${SEVERITY_LABELS[body.evaluation.severity]} ${INCIDENT_TYPE_LABELS[body.evaluation.incidentCategory]} (${Math.round(body.evaluation.categoryConfidence * 100)}% conf)`,
      );
    } catch (err) {
      setErrors((prev) => ({
        ...prev,
        form: err instanceof Error ? err.message : 'Unable to score report.',
      }));
    } finally {
      setScoring(false);
    }
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors: Record<string, string> = {};

    if (title.trim().length < 4) {
      nextErrors.title = 'Enter a brief summary (at least 4 characters).';
    }
    if (locationName.trim().length < 3) {
      nextErrors.locationName = 'Enter the cross-street, exit, or milepost.';
    }
    const parsedLng = Number(lng);
    const parsedLat = Number(lat);
    if (
      !Number.isFinite(parsedLng) ||
      !Number.isFinite(parsedLat) ||
      parsedLng < -180 ||
      parsedLng > 180 ||
      parsedLat < -90 ||
      parsedLat > 90
    ) {
      nextErrors.coordinates = 'Enter valid longitude and latitude values.';
    }
    const parsedLanes = Number(lanesAffected);
    if (!Number.isInteger(parsedLanes) || parsedLanes < 0 || parsedLanes > 12) {
      nextErrors.lanesAffected = 'Lanes affected must be between 0 and 12.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    setSubmitting(true);
    try {
      await onSubmit({
        title: title.trim(),
        type,
        severity,
        corridor,
        locationName: locationName.trim(),
        coordinates: [parsedLng, parsedLat],
        lanesAffected: parsedLanes,
        totalLanes: Math.max(parsedLanes, 4),
        description: description.trim(),
      });
      setTitle('');
      setLocationName('');
      setDescription('');
      setLanesAffected('1');
      setScoreHint(null);
      if (!inlineMobile) {
        onClose();
      }
    } catch (err) {
      const apiErr = err as { errors?: Record<string, string>; error?: string };
      if (apiErr?.errors) {
        setErrors(apiErr.errors);
      } else {
        setErrors({ form: apiErr?.error ?? 'Failed to submit incident.' });
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (pickingOnMap && !inlineMobile) {
    return (
      <div className="fixed bottom-6 left-1/2 z-50 flex -translate-x-1/2 items-center gap-3 rounded-xl border border-slate-700 bg-slate-900 px-4 py-3 text-white shadow-2xl">
        <Crosshair className="h-4 w-4 text-rose-400" aria-hidden="true" />
        <span className="text-xs font-medium">Click on the map to place the incident pin</span>
        <button
          type="button"
          onClick={() => onTogglePickOnMap(false)}
          className="rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-semibold hover:bg-slate-700"
        >
          Cancel
        </button>
      </div>
    );
  }

  const formContent = (
    <form onSubmit={handleFormSubmit} className="space-y-4" noValidate>
      {errors.form && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300"
        >
          {errors.form}
        </div>
      )}

      {scoreHint && (
        <div className="rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-medium text-indigo-800 dark:border-indigo-900/60 dark:bg-indigo-950/40 dark:text-indigo-300">
          {scoreHint}
        </div>
      )}

      <div>
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor="inc-title"
            className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
          >
            Incident Summary *
          </label>
          <button
            type="button"
            onClick={handleAutoScore}
            disabled={scoring}
            className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-700 hover:underline disabled:opacity-50 dark:text-indigo-400"
          >
            {scoring ? (
              <Loader2 className="h-3 w-3 animate-spin" />
            ) : (
              <Sparkles className="h-3 w-3" />
            )}
            Auto-Score (Decisions AI)
          </button>
        </div>
        <input
          id="inc-title"
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="e.g., Two-car collision blocking right lane"
          className="mt-1 min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
        />
        {errors.title && (
          <p className="mt-1 text-xs font-medium text-red-600 dark:text-red-400">
            {errors.title}
          </p>
        )}
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label
            htmlFor="inc-type"
            className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
          >
            Incident Type
          </label>
          <select
            id="inc-type"
            value={type}
            onChange={(e) => setType(e.target.value as IncidentType)}
            className="mt-1 min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          >
            {TYPES.map((t) => (
              <option key={t} value={t}>
                {INCIDENT_TYPE_LABELS[t]}
              </option>
            ))}
          </select>
        </div>

        <div>
          <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
            Severity
          </span>
          <div className="mt-1 grid grid-cols-3 gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
            {SEVERITIES.map((sev) => (
              <button
                key={sev}
                type="button"
                onClick={() => setSeverity(sev)}
                aria-pressed={severity === sev}
                className={`min-h-[34px] rounded-md text-xs font-semibold transition-colors ${
                  severity === sev
                    ? sev === 'critical'
                      ? 'bg-red-600 text-white shadow-sm'
                      : sev === 'major'
                        ? 'bg-amber-600 text-white shadow-sm'
                        : 'bg-blue-600 text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                }`}
              >
                {SEVERITY_LABELS[sev]}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label
            htmlFor="inc-corridor"
            className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
          >
            Road / Corridor *
          </label>
          <select
            id="inc-corridor"
            value={corridor}
            onChange={(e) => handleCorridorChange(e.target.value)}
            className="mt-1 min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          >
            {corridorPresets.map((c) => (
              <option key={c.corridor} value={c.corridor}>
                {c.corridor}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="inc-lanes"
            className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
          >
            Lanes Blocked
          </label>
          <input
            id="inc-lanes"
            type="number"
            min={0}
            max={12}
            value={lanesAffected}
            onChange={(e) => setLanesAffected(e.target.value)}
            className="mt-1 min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-sm text-slate-900 tabular-nums focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          />
          {errors.lanesAffected && (
            <p className="mt-1 text-xs font-medium text-red-600 dark:text-red-400">
              {errors.lanesAffected}
            </p>
          )}
        </div>
      </div>

      <div>
        <label
          htmlFor="inc-location"
          className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
        >
          Location / Exit / Cross-Street *
        </label>
        <input
          id="inc-location"
          type="text"
          value={locationName}
          onChange={(e) => setLocationName(e.target.value)}
          placeholder="e.g., Bridge eastbound approach / Junction 4"
          className="mt-1 min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
        />
        {errors.locationName && (
          <p className="mt-1 text-xs font-medium text-red-600 dark:text-red-400">
            {errors.locationName}
          </p>
        )}
      </div>

      <div>
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
            Coordinates (Lng, Lat)
          </span>
          {!inlineMobile && (
            <button
              type="button"
              onClick={() => onTogglePickOnMap(true)}
              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:underline dark:text-blue-400"
            >
              <MapPin className="h-3.5 w-3.5" />
              Pick on Map
            </button>
          )}
        </div>
        <div className="mt-1 grid grid-cols-2 gap-2">
          <input
            type="text"
            aria-label="Longitude"
            value={lng}
            onChange={(e) => setLng(e.target.value)}
            className="min-h-[40px] rounded-lg border border-slate-300 bg-slate-50 px-3 font-mono text-xs text-slate-900 tabular-nums focus:border-slate-900 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          />
          <input
            type="text"
            aria-label="Latitude"
            value={lat}
            onChange={(e) => setLat(e.target.value)}
            className="min-h-[40px] rounded-lg border border-slate-300 bg-slate-50 px-3 font-mono text-xs text-slate-900 tabular-nums focus:border-slate-900 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          />
        </div>
        {errors.coordinates && (
          <p className="mt-1 text-xs font-medium text-red-600 dark:text-red-400">
            {errors.coordinates}
          </p>
        )}
      </div>

      <div>
        <label
          htmlFor="inc-desc"
          className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
        >
          Additional Notes
        </label>
        <textarea
          id="inc-desc"
          rows={2}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Vehicles involved, debris notes, or responder access info..."
          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
        />
      </div>

      <div className="flex items-center justify-end gap-2 pt-2">
        {!inlineMobile && (
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            Cancel
          </button>
        )}
        <button
          type="submit"
          disabled={submitting}
          className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-red-600 px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-red-700 disabled:opacity-50 ${
            inlineMobile ? 'w-full' : ''
          }`}
        >
          <Send className="h-4 w-4" aria-hidden="true" />
          {submitting ? 'Broadcasting...' : 'Broadcast Incident'}
        </button>
      </div>
    </form>
  );

  if (inlineMobile) {
    return (
      <div className="p-4">
        <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-50">
          Report Traffic Incident
        </h2>
        <p className="mt-1 mb-4 text-xs text-slate-500 dark:text-slate-400">
          Broadcasts immediately to the live map and recalculates accessible routes.
        </p>
        {formContent}
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="report-modal-title"
    >
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h2
              id="report-modal-title"
              className="font-display text-lg font-bold text-slate-900 dark:text-slate-50"
            >
              Report Traffic Incident
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Publishes immediately over WebSocket to all web and mobile clients.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close report incident dialog"
            className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {formContent}
      </div>
    </div>
  );
};
