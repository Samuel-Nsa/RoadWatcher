import React from 'react';
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  ChevronRight,
  Flame,
  HeartPulse,
  RotateCcw,
  ShieldAlert,
} from 'lucide-react';
import type { Incident, IncidentType } from '../types/incident';
import {
  formatClockTime,
  formatRelativeTime,
  INCIDENT_TYPE_LABELS,
  SEVERITY_LABELS,
  STATUS_LABELS,
} from '../utils/incidents';

interface IncidentLogListProps {
  incidents: Incident[];
  selectedIncidentId: string | null;
  onSelectIncident: (id: string) => void;
  loading?: boolean;
  onResetFilters?: () => void;
  hasFilters?: boolean;
}

function TypeIcon({ type }: { type: IncidentType }) {
  switch (type) {
    case 'collision':
      return <AlertTriangle className="h-4 w-4" aria-hidden="true" />;
    case 'vehicle_fire':
      return <Flame className="h-4 w-4" aria-hidden="true" />;
    case 'closure':
      return <Ban className="h-4 w-4" aria-hidden="true" />;
    case 'medical':
      return <HeartPulse className="h-4 w-4" aria-hidden="true" />;
    case 'hazard':
    default:
      return <ShieldAlert className="h-4 w-4" aria-hidden="true" />;
  }
}

export const IncidentLogList: React.FC<IncidentLogListProps> = ({
  incidents,
  selectedIncidentId,
  onSelectIncident,
  loading = false,
  onResetFilters,
  hasFilters = false,
}) => {
  if (loading) {
    return (
      <div className="divide-y divide-slate-200 dark:divide-slate-800" aria-busy="true">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="flex gap-3 p-4">
            <div className="h-9 w-9 shrink-0 animate-pulse rounded-lg bg-slate-200 dark:bg-slate-800" />
            <div className="flex-1 space-y-2">
              <div className="h-4 w-3/4 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
              <div className="h-3 w-1/2 animate-pulse rounded bg-slate-100 dark:bg-slate-800/60" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (incidents.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
        <CheckCircle2
          className="h-9 w-9 text-slate-300 dark:text-slate-600"
          aria-hidden="true"
        />
        <h3 className="mt-3 font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
          {hasFilters ? 'No incidents match your filters' : 'No active incidents reported'}
        </h3>
        <p className="mt-1 max-w-xs text-xs text-slate-500 dark:text-slate-400">
          {hasFilters
            ? 'Adjust your severity, status, corridor, or search query to see incidents.'
            : 'Regional traffic corridors are currently clear.'}
        </p>
        {hasFilters && onResetFilters && (
          <button
            type="button"
            onClick={onResetFilters}
            className="mt-4 inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Filters
          </button>
        )}
      </div>
    );
  }

  return (
    <div
      className="divide-y divide-slate-200 dark:divide-slate-800"
      role="list"
      aria-label="Recent incidents log"
    >
      {incidents.map((incident) => {
        const isSelected = incident.id === selectedIncidentId;
        const isCleared = incident.status === 'cleared';

        const severityAccent = isCleared
          ? 'text-slate-500 bg-slate-100 dark:bg-slate-800 dark:text-slate-400'
          : incident.severity === 'critical'
            ? 'text-red-700 bg-red-50 dark:bg-red-950/60 dark:text-red-300'
            : incident.severity === 'major'
              ? 'text-amber-700 bg-amber-50 dark:bg-amber-950/60 dark:text-amber-300'
              : 'text-blue-700 bg-blue-50 dark:bg-blue-950/60 dark:text-blue-300';

        const severityTextClass = isCleared
          ? 'text-slate-500 dark:text-slate-400'
          : incident.severity === 'critical'
            ? 'text-red-700 dark:text-red-400'
            : incident.severity === 'major'
              ? 'text-amber-700 dark:text-amber-400'
              : 'text-blue-700 dark:text-blue-400';

        return (
          <button
            key={incident.id}
            type="button"
            onClick={() => onSelectIncident(incident.id)}
            aria-current={isSelected ? 'true' : undefined}
            className={`group flex min-h-[68px] w-full items-start gap-3 px-4 py-3.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-slate-900 dark:focus-visible:outline-slate-200 ${
              isSelected
                ? 'bg-slate-100/90 dark:bg-slate-800/80'
                : 'bg-white hover:bg-slate-50 dark:bg-slate-900 dark:hover:bg-slate-800/50'
            }`}
          >
            <div
              className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${severityAccent}`}
            >
              <TypeIcon type={incident.type} />
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-mono font-semibold text-slate-700 tabular-nums dark:text-slate-300">
                    {incident.id}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className={`font-semibold ${severityTextClass}`}>
                    {SEVERITY_LABELS[incident.severity]}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="truncate">{STATUS_LABELS[incident.status]}</span>
                </div>
                <span className="shrink-0 font-mono text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                  {formatRelativeTime(incident.reportedAt)}
                </span>
              </div>

              <p className="mt-1 line-clamp-2 text-sm leading-snug font-medium text-slate-900 dark:text-slate-100">
                {incident.title}
              </p>

              <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  {incident.corridor}
                </span>
                <span aria-hidden="true">·</span>
                <span className="truncate">{incident.locationName}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">
                  {incident.lanesAffected > 0
                    ? `${incident.lanesAffected}/${incident.totalLanes} lanes blocked`
                    : 'Shoulder only'}
                </span>
                <span aria-hidden="true">·</span>
                <span>{INCIDENT_TYPE_LABELS[incident.type]}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  {formatClockTime(incident.reportedAt)}
                </span>
              </div>
            </div>

            <ChevronRight
              className={`mt-2 h-4 w-4 shrink-0 transition-transform ${
                isSelected
                  ? 'translate-x-0.5 text-slate-900 dark:text-slate-100'
                  : 'text-slate-300 group-hover:text-slate-500 dark:text-slate-600'
              }`}
              aria-hidden="true"
            />
          </button>
        );
      })}
    </div>
  );
};
