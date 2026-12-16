import React from 'react';
import { Download } from 'lucide-react';
import type { Incident, IncidentMetrics, IncidentType } from '../types/incident';
import { exportIncidentsToCSV, INCIDENT_TYPE_LABELS } from '../utils/incidents';

interface AnalyticsViewProps {
  incidents: Incident[];
  metrics: IncidentMetrics;
  compact?: boolean;
}

export const AnalyticsView: React.FC<AnalyticsViewProps> = ({
  incidents,
  metrics,
  compact = false,
}) => {
  const typeCounts = (
    ['collision', 'hazard', 'closure', 'vehicle_fire', 'medical'] as IncidentType[]
  ).map((type) => ({
    type,
    label: INCIDENT_TYPE_LABELS[type],
    count: incidents.filter((i) => i.type === type).length,
  }));

  const maxTypeCount = Math.max(1, ...typeCounts.map((t) => t.count));
  const maxCorridorCount = Math.max(1, ...metrics.topCorridors.map((c) => c.count));

  const handleDownloadCSV = () => {
    const csv = exportIncidentsToCSV(incidents);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `roadwatch-summary-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className={`h-full overflow-y-auto bg-slate-50 dark:bg-slate-950 ${compact ? 'p-4 pb-20' : 'p-6'}`}>
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-lg font-bold text-slate-900 dark:text-slate-50">
              Corridor &amp; Severity Analytics
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Live regional breakdown computed from {metrics.total} tracked incidents
            </p>
          </div>
          {!compact && (
            <button
              type="button"
              onClick={handleDownloadCSV}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Export CSV
            </button>
          )}
        </div>

        {/* KPI Cards */}
        <div className={`grid gap-3 ${compact ? 'grid-cols-2' : 'grid-cols-2 lg:grid-cols-4'}`}>
          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="text-xs text-slate-500 dark:text-slate-400">Active &amp; Responding</div>
            <div className="mt-1 font-display text-2xl font-bold text-slate-900 tabular-nums dark:text-slate-50">
              {metrics.activeCount + metrics.respondingCount}
            </div>
            <div className="mt-1 text-xs text-slate-500 tabular-nums dark:text-slate-400">
              {metrics.activeCount} active · {metrics.respondingCount} responding
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="text-xs text-slate-500 dark:text-slate-400">Critical Severity</div>
            <div className="mt-1 font-display text-2xl font-bold text-red-600 tabular-nums dark:text-red-400">
              {metrics.criticalCount}
            </div>
            <div className="mt-1 text-xs text-slate-500 tabular-nums dark:text-slate-400">
              {metrics.majorCount} major · {metrics.minorCount} minor
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="text-xs text-slate-500 dark:text-slate-400">Lanes Blocked</div>
            <div className="mt-1 font-display text-2xl font-bold text-slate-900 tabular-nums dark:text-slate-50">
              {metrics.totalLanesBlocked}
            </div>
            <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Across open incidents
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="text-xs text-slate-500 dark:text-slate-400">Avg. Est. Clearance</div>
            <div className="mt-1 font-display text-2xl font-bold text-slate-900 tabular-nums dark:text-slate-50">
              {metrics.avgClearanceMinutes} min
            </div>
            <div className="mt-1 text-xs text-slate-500 tabular-nums dark:text-slate-400">
              {metrics.clearedCount} cleared today
            </div>
          </div>
        </div>

        {/* Breakdown Grid */}
        <div className={`grid gap-4 ${compact ? 'grid-cols-1' : 'grid-cols-1 md:grid-cols-2'}`}>
          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
              Busiest Corridors
            </h2>
            <div className="mt-4 space-y-3">
              {metrics.topCorridors.map((item) => (
                <div key={item.corridor} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-800 dark:text-slate-200">
                      {item.corridor}
                    </span>
                    <span className="font-mono text-slate-500 tabular-nums dark:text-slate-400">
                      {item.count}
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                    <div
                      className="h-full rounded-full bg-slate-900 dark:bg-slate-200"
                      style={{ width: `${Math.round((item.count / maxCorridorCount) * 100)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
              Incidents by Category
            </h2>
            <div className="mt-4 space-y-3">
              {typeCounts.map((item) => (
                <div key={item.type} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-800 dark:text-slate-200">
                      {item.label}
                    </span>
                    <span className="font-mono text-slate-500 tabular-nums dark:text-slate-400">
                      {item.count}
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                    <div
                      className="h-full rounded-full bg-amber-600 dark:bg-amber-500"
                      style={{ width: `${Math.round((item.count / maxTypeCount) * 100)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
