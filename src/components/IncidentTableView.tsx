import React from 'react';
import { Download, MapPin } from 'lucide-react';
import type { Incident, IncidentFilterState } from '../types/incident';
import {
  exportIncidentsToCSV,
  formatClockTime,
  formatRelativeTime,
  INCIDENT_TYPE_LABELS,
  SEVERITY_LABELS,
  STATUS_LABELS,
} from '../utils/incidents';
import { FilterBar } from './FilterBar';

interface IncidentTableViewProps {
  incidents: Incident[];
  totalCount: number;
  filters: IncidentFilterState;
  onChangeFilters: (next: IncidentFilterState) => void;
  corridors: string[];
  selectedIncidentId: string | null;
  onInspectOnMap: (id: string) => void;
  onSelectIncident: (id: string) => void;
  regionName?: string;
}

export const IncidentTableView: React.FC<IncidentTableViewProps> = ({
  incidents,
  totalCount,
  filters,
  onChangeFilters,
  corridors,
  selectedIncidentId,
  onInspectOnMap,
  onSelectIncident,
  regionName = 'regional',
}) => {
  const handleDownloadCSV = () => {
    const csv = exportIncidentsToCSV(incidents);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `roadwatch-incidents-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex h-full flex-col overflow-hidden bg-white dark:bg-slate-900">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 px-6 py-4 dark:border-slate-800">
        <div>
          <h1 className="font-display text-lg font-bold text-slate-900 dark:text-slate-50">
            Incident Dispatch Log
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Real-time tabular feed across monitored {regionName} corridors
          </p>
        </div>

        <button
          type="button"
          onClick={handleDownloadCSV}
          disabled={incidents.length === 0}
          className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold whitespace-nowrap text-slate-800 transition-colors hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
        >
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
          Export CSV
        </button>
      </div>

      <FilterBar
        filters={filters}
        onChange={onChangeFilters}
        corridors={corridors}
        totalCount={totalCount}
        filteredCount={incidents.length}
      />

      <div className="flex-1 overflow-auto">
        {incidents.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <p className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              No incidents match your active filters
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Adjust search or filter controls above to view records.
            </p>
          </div>
        ) : (
          <table className="w-full border-collapse text-left text-xs">
            <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">
              <tr>
                <th className="px-4 py-2.5 font-semibold">ID</th>
                <th className="px-4 py-2.5 font-semibold">Incident</th>
                <th className="px-4 py-2.5 font-semibold">Corridor</th>
                <th className="px-4 py-2.5 font-semibold">Type</th>
                <th className="px-4 py-2.5 font-semibold">Severity</th>
                <th className="px-4 py-2.5 font-semibold">Status</th>
                <th className="px-4 py-2.5 text-right font-semibold">Lanes</th>
                <th className="px-4 py-2.5 text-right font-semibold">Reported</th>
                <th className="px-4 py-2.5 text-right font-semibold">Map</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {incidents.map((inc) => {
                const isSelected = inc.id === selectedIncidentId;
                const sevClass =
                  inc.status === 'cleared'
                    ? 'text-slate-500 dark:text-slate-400'
                    : inc.severity === 'critical'
                      ? 'font-semibold text-red-700 dark:text-red-400'
                      : inc.severity === 'major'
                        ? 'font-semibold text-amber-700 dark:text-amber-400'
                        : 'font-semibold text-blue-700 dark:text-blue-400';

                return (
                  <tr
                    key={inc.id}
                    onClick={() => onSelectIncident(inc.id)}
                    className={`cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-slate-100 dark:bg-slate-800/80'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <td className="px-4 py-3 font-mono font-semibold text-slate-700 tabular-nums dark:text-slate-300">
                      {inc.id}
                    </td>
                    <td className="max-w-xs px-4 py-3">
                      <div className="truncate font-medium text-slate-900 dark:text-slate-100">
                        {inc.title}
                      </div>
                      <div className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                        {inc.locationName}
                      </div>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-slate-700 dark:text-slate-300">
                      {inc.corridor}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-slate-600 dark:text-slate-300">
                      {INCIDENT_TYPE_LABELS[inc.type]}
                    </td>
                    <td className={`px-4 py-3 whitespace-nowrap ${sevClass}`}>
                      {SEVERITY_LABELS[inc.severity]}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-slate-700 dark:text-slate-300">
                      {STATUS_LABELS[inc.status]}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {inc.lanesAffected}/{inc.totalLanes}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {formatClockTime(inc.reportedAt)} · {formatRelativeTime(inc.reportedAt)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onInspectOnMap(inc.id);
                        }}
                        aria-label={`Locate ${inc.id} on map`}
                        className="inline-flex min-h-[32px] items-center gap-1 rounded-md border border-slate-200 px-2.5 text-[11px] font-medium whitespace-nowrap text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-700"
                      >
                        <MapPin className="h-3 w-3" aria-hidden="true" />
                        Locate
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};
