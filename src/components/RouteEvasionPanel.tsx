import React from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  GitBranch,
  Navigation,
  RefreshCw,
  Route,
  ShieldAlert,
} from 'lucide-react';
import { DEFAULT_REGION_ID, getRegionConfig, type RegionId } from '../data/regions';
import type { Incident } from '../types/incident';
import type { EvasionRouteResult } from '../utils/roadGraph';

interface RouteEvasionPanelProps {
  regionId?: RegionId;
  originId: string;
  destinationId: string;
  onChangeOrigin: (id: string) => void;
  onChangeDestination: (id: string) => void;
  avoidBlocked: boolean;
  onToggleAvoidBlocked: (val: boolean) => void;
  showGraphNetwork: boolean;
  onToggleShowGraphNetwork: (val: boolean) => void;
  route: EvasionRouteResult | null;
  onSelectIncident?: (id: string) => void;
  compact?: boolean;
}

export const RouteEvasionPanel: React.FC<RouteEvasionPanelProps> = ({
  regionId = DEFAULT_REGION_ID,
  originId,
  destinationId,
  onChangeOrigin,
  onChangeDestination,
  avoidBlocked,
  onToggleAvoidBlocked,
  showGraphNetwork,
  onToggleShowGraphNetwork,
  route,
  onSelectIncident,
  compact = false,
}) => {
  const region = getRegionConfig(regionId);
  const handleSwap = () => {
    onChangeOrigin(destinationId);
    onChangeDestination(originId);
  };

  return (
    <div className={`flex flex-col gap-3 ${compact ? 'p-3.5' : 'p-4'}`}>
      {/* Header & Graph Status */}
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
            <GitBranch className="h-3.5 w-3.5" aria-hidden="true" />
            Graph Theory Incident Evasion
          </div>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Weighted shortest accessible path across {region.shortName} corridors
          </p>
        </div>

        <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-300">
          <input
            type="checkbox"
            checked={showGraphNetwork}
            onChange={(e) => onToggleShowGraphNetwork(e.target.checked)}
            className="h-3.5 w-3.5 rounded border-slate-300 accent-emerald-600"
          />
          Road Graph
        </label>
      </div>

      {/* Quick Corridor Presets */}
      <div className="flex flex-wrap gap-1.5">
        {region.routePresets.map((preset) => {
          const active =
            preset.originId === originId && preset.destinationId === destinationId;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => {
                onChangeOrigin(preset.originId);
                onChangeDestination(preset.destinationId);
              }}
              className={`inline-flex min-h-[30px] items-center rounded-md border px-2 text-[11px] font-medium transition-colors ${
                active
                  ? 'border-emerald-600 bg-emerald-50 text-emerald-800 dark:border-emerald-500 dark:bg-emerald-950/60 dark:text-emerald-300'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
              }`}
            >
              {preset.label}
            </button>
          );
        })}
      </div>

      {/* Origin / Destination Controls */}
      <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-800/50">
        <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-2">
          <div>
            <label
              htmlFor="graph-origin"
              className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300"
            >
              Origin Node (A)
            </label>
            <select
              id="graph-origin"
              value={originId}
              onChange={(e) => onChangeOrigin(e.target.value)}
              className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-2 text-xs font-medium text-slate-800 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            >
              {region.nodes.map((n) => (
                <option key={n.id} value={n.id} disabled={n.id === destinationId}>
                  {n.shortLabel}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={handleSwap}
            aria-label="Swap origin and destination"
            className="flex min-h-[38px] min-w-[34px] items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </button>

          <div>
            <label
              htmlFor="graph-destination"
              className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300"
            >
              Destination Node (B)
            </label>
            <select
              id="graph-destination"
              value={destinationId}
              onChange={(e) => onChangeDestination(e.target.value)}
              className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-2 text-xs font-medium text-slate-800 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            >
              {region.nodes.map((n) => (
                <option key={n.id} value={n.id} disabled={n.id === originId}>
                  {n.shortLabel}
                </option>
              ))}
            </select>
          </div>
        </div>

        <label className="flex cursor-pointer items-center justify-between pt-1 text-xs text-slate-700 dark:text-slate-300">
          <span className="font-medium">Strict evasion of blocked critical links</span>
          <input
            type="checkbox"
            checked={avoidBlocked}
            onChange={(e) => onToggleAvoidBlocked(e.target.checked)}
            className="h-4 w-4 rounded border-slate-300 accent-emerald-600"
          />
        </label>
      </div>

      {/* Route Verdict Card */}
      {route && (
        <div
          className={`rounded-xl border p-3.5 ${
            !route.accessible
              ? 'border-amber-300 bg-amber-50/70 dark:border-amber-800 dark:bg-amber-950/30'
              : route.detourActive
                ? 'border-emerald-300 bg-emerald-50/70 dark:border-emerald-800 dark:bg-emerald-950/30'
                : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900'
          }`}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2">
              {route.accessible ? (
                <CheckCircle2
                  className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400"
                  aria-hidden="true"
                />
              ) : (
                <AlertTriangle
                  className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400"
                  aria-hidden="true"
                />
              )}
              <span className="font-display text-xs font-bold text-slate-900 dark:text-white">
                {route.detourActive
                  ? 'Accessible Detour Computed'
                  : route.accessible
                    ? 'Direct Corridor Accessible'
                    : 'Severed Corridor Fallback'}
              </span>
            </div>
            <span className="font-mono text-xs font-bold text-slate-900 tabular-nums dark:text-white">
              {Number.isFinite(route.totalMinutes) ? `${route.totalMinutes}m` : '--'}
            </span>
          </div>

          <p className="mt-1.5 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
            {route.summary}
          </p>

          <div className="mt-2.5 grid grid-cols-3 gap-2 border-t border-slate-200/80 pt-2.5 text-center dark:border-slate-700/60">
            <div>
              <div className="text-[10px] font-medium text-slate-500 uppercase dark:text-slate-400">
                ETA
              </div>
              <div className="font-mono text-sm font-bold text-slate-900 tabular-nums dark:text-white">
                {Number.isFinite(route.totalMinutes) ? `${route.totalMinutes} min` : 'N/A'}
              </div>
            </div>
            <div>
              <div className="text-[10px] font-medium text-slate-500 uppercase dark:text-slate-400">
                Distance
              </div>
              <div className="font-mono text-sm font-bold text-slate-900 tabular-nums dark:text-white">
                {route.totalDistanceKm} km
              </div>
            </div>
            <div>
              <div className="text-[10px] font-medium text-slate-500 uppercase dark:text-slate-400">
                Evaded
              </div>
              <div className="font-mono text-sm font-bold text-emerald-700 tabular-nums dark:text-emerald-400">
                {route.evadedIncidents.length}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Evaded Incidents */}
      {route && route.evadedIncidents.length > 0 && (
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
            <ShieldAlert className="h-3.5 w-3.5 text-red-600" aria-hidden="true" />
            Bypassed Active Incidents ({route.evadedIncidents.length})
          </div>
          <div className="space-y-1.5">
            {route.evadedIncidents.map((inc: Incident) => (
              <button
                key={inc.id}
                type="button"
                onClick={() => onSelectIncident?.(inc.id)}
                className="flex w-full items-center justify-between gap-2 rounded-lg border border-red-200/80 bg-red-50/50 px-2.5 py-2 text-left text-xs transition-colors hover:bg-red-50 dark:border-red-900/40 dark:bg-red-950/20"
              >
                <div className="min-w-0">
                  <div className="truncate font-semibold text-slate-900 dark:text-slate-100">
                    {inc.id} · {inc.corridor}
                  </div>
                  <div className="truncate text-[11px] text-slate-600 dark:text-slate-400">
                    {inc.locationName}
                  </div>
                </div>
                <span className="shrink-0 font-mono text-[11px] font-semibold text-red-700 uppercase dark:text-red-400">
                  {inc.severity}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Segment-by-Segment Graph Path */}
      {route && route.steps.length > 0 && (
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
            <Route className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
            Accessible Corridor Sequence ({route.steps.length} links)
          </div>
          <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
            {route.steps.map((step, idx) => (
              <div
                key={`${step.edgeId}-${idx}`}
                className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1 font-medium text-slate-900 dark:text-slate-100">
                    <Navigation className="h-3 w-3 shrink-0 text-emerald-600" aria-hidden="true" />
                    <span className="truncate">{step.fromName}</span>
                    <ArrowRight className="h-3 w-3 shrink-0 text-slate-400" aria-hidden="true" />
                    <span className="truncate">{step.toName}</span>
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                    {step.corridor}
                    {step.condition !== 'clear' ? ` · ${step.condition}` : ''}
                  </div>
                </div>
                <div className="shrink-0 text-right font-mono text-[11px] text-slate-700 tabular-nums dark:text-slate-300">
                  <div>{step.minutes}m</div>
                  <div className="text-[10px] text-slate-400">{step.distanceKm} km</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
