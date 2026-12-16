import React from 'react';
import { RotateCcw, Search, SlidersHorizontal, X } from 'lucide-react';
import type {
  IncidentFilterState,
  IncidentSeverity,
  IncidentSortBy,
  IncidentStatus,
  IncidentType,
} from '../types/incident';
import {
  DEFAULT_FILTER_STATE,
  INCIDENT_TYPE_LABELS,
  SEVERITY_LABELS,
  STATUS_LABELS,
} from '../utils/incidents';

interface FilterBarProps {
  filters: IncidentFilterState;
  onChange: (next: IncidentFilterState) => void;
  corridors: string[];
  totalCount: number;
  filteredCount: number;
  compact?: boolean;
}

const SEVERITIES: IncidentSeverity[] = ['critical', 'major', 'minor'];
const STATUSES: IncidentStatus[] = ['active', 'responding', 'cleared'];
const TYPES: IncidentType[] = [
  'collision',
  'hazard',
  'closure',
  'vehicle_fire',
  'medical',
];

export const FilterBar: React.FC<FilterBarProps> = ({
  filters,
  onChange,
  corridors,
  totalCount,
  filteredCount,
  compact = false,
}) => {
  const hasActiveFilters =
    filters.search.trim().length > 0 ||
    filters.severities.length > 0 ||
    filters.statuses.length > 0 ||
    filters.types.length > 0 ||
    filters.corridor !== 'all' ||
    filters.timeWindowMinutes !== null ||
    filters.sortBy !== 'newest';

  const toggleSeverity = (sev: IncidentSeverity) => {
    const exists = filters.severities.includes(sev);
    onChange({
      ...filters,
      severities: exists
        ? filters.severities.filter((s) => s !== sev)
        : [...filters.severities, sev],
    });
  };

  const toggleStatus = (st: IncidentStatus) => {
    const exists = filters.statuses.includes(st);
    onChange({
      ...filters,
      statuses: exists
        ? filters.statuses.filter((s) => s !== st)
        : [...filters.statuses, st],
    });
  };

  const toggleType = (tp: IncidentType) => {
    const exists = filters.types.includes(tp);
    onChange({
      ...filters,
      types: exists ? filters.types.filter((t) => t !== tp) : [...filters.types, tp],
    });
  };

  return (
    <div className="flex flex-col gap-3 border-b border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
      {/* Search row */}
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="search"
            value={filters.search}
            onChange={(e) => onChange({ ...filters, search: e.target.value })}
            placeholder="Search ID, highway, or landmark..."
            aria-label="Search incidents by ID, highway, or landmark"
            className="min-h-[42px] w-full rounded-lg border border-slate-200 bg-slate-50 pr-9 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-slate-400 dark:focus:bg-slate-900"
          />
          {filters.search.length > 0 && (
            <button
              type="button"
              onClick={() => onChange({ ...filters, search: '' })}
              aria-label="Clear search text"
              className="absolute top-1/2 right-1.5 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-md text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-slate-700 dark:hover:text-slate-200"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {hasActiveFilters && (
          <button
            type="button"
            onClick={() => onChange(DEFAULT_FILTER_STATE)}
            aria-label="Reset all filters"
            className="inline-flex min-h-[42px] shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium whitespace-nowrap text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset
          </button>
        )}
      </div>

      {/* Severity & Status segmented buttons */}
      <div className="flex flex-wrap items-center gap-2">
        <div
          className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800"
          role="group"
          aria-label="Filter by severity"
        >
          {SEVERITIES.map((sev) => {
            const active = filters.severities.includes(sev);
            const dotColor =
              sev === 'critical'
                ? 'bg-red-600'
                : sev === 'major'
                  ? 'bg-amber-600'
                  : 'bg-blue-600';
            return (
              <button
                key={sev}
                type="button"
                onClick={() => toggleSeverity(sev)}
                aria-pressed={active}
                className={`inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-950 dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                <span className={`h-2 w-2 rounded-full ${dotColor}`} aria-hidden="true" />
                {SEVERITY_LABELS[sev]}
              </button>
            );
          })}
        </div>

        <div
          className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800"
          role="group"
          aria-label="Filter by status"
        >
          {STATUSES.map((st) => {
            const active = filters.statuses.includes(st);
            return (
              <button
                key={st}
                type="button"
                onClick={() => toggleStatus(st)}
                aria-pressed={active}
                className={`inline-flex min-h-[34px] shrink-0 items-center rounded-md px-2.5 text-xs font-medium whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-slate-900 text-white shadow-sm dark:bg-slate-100 dark:text-slate-900'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                {STATUS_LABELS[st]}
              </button>
            );
          })}
        </div>
      </div>

      {/* Dropdown selectors: Type, Corridor, Time Window, Sort */}
      <div className={`grid gap-2 ${compact ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-4'}`}>
        <select
          aria-label="Filter by incident type"
          value={filters.types.length === 1 ? filters.types[0] : 'all'}
          onChange={(e) => {
            const val = e.target.value;
            onChange({
              ...filters,
              types: val === 'all' ? [] : [val as IncidentType],
            });
          }}
          className="min-h-[38px] rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
        >
          <option value="all">All Types</option>
          {TYPES.map((t) => (
            <option key={t} value={t}>
              {INCIDENT_TYPE_LABELS[t]}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by highway corridor"
          value={filters.corridor}
          onChange={(e) => onChange({ ...filters, corridor: e.target.value })}
          className="min-h-[38px] rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
        >
          <option value="all">All Corridors</option>
          {corridors.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by time window"
          value={filters.timeWindowMinutes === null ? 'all' : String(filters.timeWindowMinutes)}
          onChange={(e) => {
            const val = e.target.value;
            onChange({
              ...filters,
              timeWindowMinutes: val === 'all' ? null : Number(val),
            });
          }}
          className="min-h-[38px] rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
        >
          <option value="all">Any Time</option>
          <option value="30">Last 30 min</option>
          <option value="60">Last 1 hour</option>
          <option value="240">Last 4 hours</option>
          <option value="1440">Last 24 hours</option>
        </select>

        <select
          aria-label="Sort incidents"
          value={filters.sortBy}
          onChange={(e) =>
            onChange({ ...filters, sortBy: e.target.value as IncidentSortBy })
          }
          className="min-h-[38px] rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
        >
          <option value="newest">Sort: Newest</option>
          <option value="severity">Sort: Severity</option>
          <option value="impact">Sort: Lanes Blocked</option>
        </select>
      </div>

      {/* Quick type chips only when multiple types or active summary */}
      <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
        <span className="inline-flex items-center gap-1.5 tabular-nums">
          <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
          Showing <strong className="font-semibold text-slate-900 dark:text-slate-100">{filteredCount}</strong> of{' '}
          <strong className="font-semibold text-slate-900 dark:text-slate-100">{totalCount}</strong> incidents
        </span>
        {filters.types.length > 0 && (
          <button
            type="button"
            onClick={() => toggleType(filters.types[0])}
            className="text-xs font-medium text-slate-700 underline hover:text-slate-900 dark:text-slate-300"
          >
            Clear type
          </button>
        )}
      </div>
    </div>
  );
};
