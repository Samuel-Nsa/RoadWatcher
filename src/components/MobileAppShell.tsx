import React, { useState } from 'react';
import {
  GitBranch,
  Globe,
  List,
  LogIn,
  LogOut,
  Map as MapIcon,
  Moon,
  PlusCircle,
  Radio,
  Sparkles,
  Sun,
} from 'lucide-react';
import {
  getRegionConfig,
  GLOBAL_REGIONS,
  type RegionId,
} from '../data/regions';
import type { ConnectionState } from '../hooks/useIncidentStream';
import type {
  Incident,
  IncidentFilterState,
  IncidentMetrics,
  IncidentStatus,
  NewIncidentInput,
} from '../types/incident';
import { formatRelativeTime, SEVERITY_LABELS, STATUS_LABELS } from '../utils/incidents';
import type { EvaluatedGraphEdge, EvasionRouteResult } from '../utils/roadGraph';
import { AccidentMap } from './AccidentMap';
import { AnalyticsView } from './AnalyticsView';
import { DeepResearchPanel } from './DeepResearchPanel';
import { FilterBar } from './FilterBar';
import {
  IncidentDetailPanel,
  type DispatchCoordinationPayload,
} from './IncidentDetailPanel';
import { IncidentLogList } from './IncidentLogList';
import { PWAInstallButton } from './PWAInstallButton';
import {
  ReportIncidentModal,
  type IncidentDraftPrefill,
} from './ReportIncidentModal';
import { RouteEvasionPanel } from './RouteEvasionPanel';
import { RoadAccessibilityPrompter } from './RoadAccessibilityPrompter';
import { SmartTriagePanel } from './SmartTriagePanel';

export type MobileTab = 'map' | 'detour' | 'log' | 'ai' | 'report';

interface MobileAppShellProps {
  incidents: Incident[];
  allIncidentsCount: number;
  metrics: IncidentMetrics;
  filters: IncidentFilterState;
  onChangeFilters: (next: IncidentFilterState) => void;
  onResetFilters: () => void;
  corridors: string[];
  selectedIncidentId: string | null;
  onSelectIncident: (id: string | null) => void;
  mapTheme: 'light' | 'dark';
  onToggleMapTheme: () => void;
  connectionState: ConnectionState;
  liveStreamEnabled: boolean;
  onToggleLiveStream: () => void;
  onEmitSample: () => void;
  onReportIncident: (input: NewIncidentInput) => Promise<void>;
  onUpdateStatus: (id: string, status: IncidentStatus) => Promise<void>;
  onCoordinateDispatch?: (
    id: string,
    payload: DispatchCoordinationPayload,
  ) => Promise<void>;
  onVerifyIncident: (id: string) => Promise<void>;
  loading: boolean;
  isEmbeddedPreview?: boolean;
  regionId: RegionId;
  onChangeRegion: (id: RegionId) => void;
  originId: string;
  destinationId: string;
  onChangeOrigin: (id: string) => void;
  onChangeDestination: (id: string) => void;
  avoidBlocked: boolean;
  onToggleAvoidBlocked: (val: boolean) => void;
  showGraphNetwork: boolean;
  onToggleShowGraphNetwork: (val: boolean) => void;
  evaluatedEdges: EvaluatedGraphEdge[];
  evasionRoute: EvasionRouteResult | null;
  userId: string | null;
  userDisplayName: string | null;
  onSignIn: () => void;
  onSignOut: () => void;
}

export const MobileAppShell: React.FC<MobileAppShellProps> = ({
  incidents,
  allIncidentsCount,
  metrics,
  filters,
  onChangeFilters,
  onResetFilters,
  corridors,
  selectedIncidentId,
  onSelectIncident,
  mapTheme,
  onToggleMapTheme,
  connectionState,
  liveStreamEnabled,
  onToggleLiveStream,
  onReportIncident,
  onUpdateStatus,
  onCoordinateDispatch,
  onVerifyIncident,
  loading,
  isEmbeddedPreview = false,
  regionId,
  onChangeRegion,
  originId,
  destinationId,
  onChangeOrigin,
  onChangeDestination,
  avoidBlocked,
  onToggleAvoidBlocked,
  showGraphNetwork,
  onToggleShowGraphNetwork,
  evaluatedEdges,
  evasionRoute,
  userId,
  userDisplayName,
  onSignIn,
  onSignOut,
}) => {
  const [activeTab, setActiveTab] = useState<MobileTab>('map');
  const [aiSubTab, setAiSubTab] = useState<'access' | 'triage' | 'research' | 'stats'>('access');
  const [detailSheetOpen, setDetailSheetOpen] = useState(false);
  const [reportDraft, setReportDraft] = useState<IncidentDraftPrefill | null>(null);
  const region = getRegionConfig(regionId);

  const selectedIncident =
    incidents.find((item) => item.id === selectedIncidentId) ?? incidents[0] ?? null;

  const hasFilters =
    filters.search.trim().length > 0 ||
    filters.severities.length > 0 ||
    filters.statuses.length > 0 ||
    filters.types.length > 0 ||
    filters.corridor !== 'all' ||
    filters.timeWindowMinutes !== null;

  const handleSelectFromMapOrLog = (id: string) => {
    onSelectIncident(id);
    setDetailSheetOpen(true);
  };

  const handleMobileReportSubmit = async (input: NewIncidentInput) => {
    await onReportIncident(input);
    setReportDraft(null);
    setActiveTab('map');
    setDetailSheetOpen(false);
  };

  return (
    <div
      className={`relative flex flex-col overflow-hidden bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100 ${
        isEmbeddedPreview ? 'h-full w-full' : 'h-dvh w-full'
      }`}
    >
      {/* Compact Sticky Mobile Top App Bar (52px) */}
      <header className="z-30 flex h-[52px] shrink-0 items-center justify-between gap-2 border-b border-slate-200 bg-white/95 px-3.5 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/95">
        <div className="flex min-w-0 items-center gap-1.5">
          <span className="font-display text-sm font-bold tracking-tight whitespace-nowrap text-slate-900 dark:text-white">
            RoadWatch
          </span>
          <span
            className={`h-2 w-2 shrink-0 rounded-full ${
              connectionState === 'connected'
                ? 'bg-emerald-500'
                : connectionState === 'reconnecting' || connectionState === 'connecting'
                  ? 'bg-amber-500'
                  : 'bg-red-500'
            }`}
            title={`WebSocket: ${connectionState}`}
            aria-label={`Feed status: ${connectionState}`}
          />
          <select
            aria-label="Monitoring region"
            value={regionId}
            onChange={(e) => onChangeRegion(e.target.value as RegionId)}
            className="min-h-[32px] max-w-[114px] truncate rounded-lg border border-slate-200 bg-slate-50 px-1.5 text-[11px] font-semibold text-slate-800 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          >
            {GLOBAL_REGIONS.map((r) => (
              <option key={r.id} value={r.id}>
                {r.shortName}
              </option>
            ))}
          </select>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <PWAInstallButton compact />
          <button
            type="button"
            onClick={onToggleLiveStream}
            aria-label={liveStreamEnabled ? 'Pause auto feed' : 'Start auto feed'}
            className={`inline-flex min-h-[34px] items-center gap-1 rounded-lg border px-2 text-[11px] font-semibold whitespace-nowrap transition-colors ${
              liveStreamEnabled
                ? 'border-emerald-600 bg-emerald-50 text-emerald-700 dark:border-emerald-500 dark:bg-emerald-950/60 dark:text-emerald-300'
                : 'border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
            }`}
          >
            <Radio className="h-3.5 w-3.5" aria-hidden="true" />
            {liveStreamEnabled ? 'On' : 'Feed'}
          </button>

          <button
            type="button"
            onClick={userId ? onSignOut : onSignIn}
            aria-label={userId ? 'Sign out of cloud sync' : 'Sign in with Google'}
            title={userDisplayName ?? 'Sign in for cloud sync'}
            className={`flex min-h-[34px] items-center gap-1 rounded-lg border px-2 text-[11px] font-semibold transition-colors ${
              userId
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'
                : 'border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
            }`}
          >
            {userId ? <LogOut className="h-3.5 w-3.5" /> : <LogIn className="h-3.5 w-3.5" />}
          </button>

          <button
            type="button"
            onClick={onToggleMapTheme}
            aria-label={mapTheme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            {mapTheme === 'dark' ? (
              <Sun className="h-4 w-4" />
            ) : (
              <Moon className="h-4 w-4" />
            )}
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="relative flex-1 overflow-hidden">
        {activeTab === 'map' && (
          <div className="relative h-full w-full">
            <AccidentMap
              incidents={incidents}
              selectedIncidentId={selectedIncidentId}
              onSelectIncident={handleSelectFromMapOrLog}
              mapTheme={mapTheme}
              onToggleMapTheme={onToggleMapTheme}
              evaluatedEdges={evaluatedEdges}
              evasionRoute={evasionRoute}
              showGraphNetwork={showGraphNetwork}
              regionCenter={region.center}
              regionZoom={region.zoom}
              compact
            />

            {/* Floating Quick Filter Row */}
            <div className="pointer-events-none absolute top-3 left-3 right-16 z-10 flex items-center gap-1.5 overflow-x-auto pb-1">
              {(['critical', 'major', 'minor'] as const).map((sev) => {
                const active = filters.severities.includes(sev);
                return (
                  <button
                    key={sev}
                    type="button"
                    onClick={() => {
                      const next = active
                        ? filters.severities.filter((s) => s !== sev)
                        : [...filters.severities, sev];
                      onChangeFilters({ ...filters, severities: next });
                    }}
                    className={`pointer-events-auto inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-lg border px-2 text-[11px] font-semibold whitespace-nowrap shadow-sm backdrop-blur-md transition-colors ${
                      active
                        ? 'border-slate-900 bg-slate-900 text-white dark:border-white dark:bg-white dark:text-slate-900'
                        : 'border-slate-200/90 bg-white/92 text-slate-800 dark:border-slate-700 dark:bg-slate-900/92 dark:text-slate-100'
                    }`}
                  >
                    <span
                      className={`h-2 w-2 rounded-full ${
                        sev === 'critical'
                          ? 'bg-red-600'
                          : sev === 'major'
                            ? 'bg-amber-600'
                            : 'bg-blue-600'
                      }`}
                      aria-hidden="true"
                    />
                    {SEVERITY_LABELS[sev]}
                  </button>
                );
              })}

              {evasionRoute && (
                <button
                  type="button"
                  onClick={() => setActiveTab('detour')}
                  className="pointer-events-auto inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-lg border border-emerald-600/40 bg-emerald-600 px-2 text-[11px] font-semibold whitespace-nowrap text-white shadow-sm"
                >
                  <GitBranch className="h-3 w-3" aria-hidden="true" />
                  {evasionRoute.detourActive
                    ? `Detour ${evasionRoute.totalMinutes}m`
                    : `${evasionRoute.totalMinutes}m Clear`}
                </button>
              )}
            </div>

            {/* Bottom Preview Card for Latest / Selected Incident */}
            {selectedIncident && !detailSheetOpen && (
              <div className="absolute right-3 bottom-3 left-3 z-10">
                <button
                  type="button"
                  onClick={() => setDetailSheetOpen(true)}
                  className="w-full rounded-2xl border border-slate-200 bg-white/95 p-3.5 text-left shadow-lg backdrop-blur-md transition-transform active:scale-[0.99] dark:border-slate-700 dark:bg-slate-900/95"
                >
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-mono font-semibold text-slate-700 tabular-nums dark:text-slate-300">
                      {selectedIncident.id} · {SEVERITY_LABELS[selectedIncident.severity]} ·{' '}
                      {STATUS_LABELS[selectedIncident.status]}
                    </span>
                    <span className="font-mono tabular-nums">
                      {formatRelativeTime(selectedIncident.reportedAt)}
                    </span>
                  </div>
                  <div className="mt-1 truncate font-display text-sm font-bold text-slate-900 dark:text-slate-50">
                    {selectedIncident.title}
                  </div>
                  <div className="mt-0.5 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                    <span className="truncate">
                      {selectedIncident.corridor} · {selectedIncident.locationName}
                    </span>
                    <span className="ml-2 shrink-0 font-semibold text-slate-900 dark:text-slate-200">
                      Details
                    </span>
                  </div>
                </button>
              </div>
            )}
          </div>
        )}

        {activeTab === 'detour' && (
          <div className="h-full overflow-y-auto bg-white dark:bg-slate-900">
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-3.5 py-2.5 text-xs dark:border-slate-800">
              <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-300">
                <Globe className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                Active Region
              </span>
              <span className="font-medium text-slate-600 dark:text-slate-300">
                {region.name}
              </span>
            </div>
            <RouteEvasionPanel
              regionId={regionId}
              originId={originId}
              destinationId={destinationId}
              onChangeOrigin={onChangeOrigin}
              onChangeDestination={onChangeDestination}
              avoidBlocked={avoidBlocked}
              onToggleAvoidBlocked={onToggleAvoidBlocked}
              showGraphNetwork={showGraphNetwork}
              onToggleShowGraphNetwork={onToggleShowGraphNetwork}
              route={evasionRoute}
              onSelectIncident={(id) => {
                onSelectIncident(id);
                setActiveTab('map');
                setDetailSheetOpen(true);
              }}
              compact
            />
            <div className="grid grid-cols-2 gap-2 px-3.5 pb-4">
              <button
                type="button"
                onClick={() => setActiveTab('map')}
                className="min-h-[44px] rounded-xl bg-emerald-700 px-3 text-xs font-semibold text-white hover:bg-emerald-800"
              >
                View Detour on Map
              </button>
              <button
                type="button"
                onClick={() => {
                  setAiSubTab('access');
                  setActiveTab('ai');
                }}
                className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                Ask Road Access AI
              </button>
            </div>
          </div>
        )}

        {activeTab === 'log' && (
          <div className="flex h-full flex-col overflow-hidden bg-white dark:bg-slate-900">
            <FilterBar
              filters={filters}
              onChange={onChangeFilters}
              corridors={corridors}
              totalCount={allIncidentsCount}
              filteredCount={incidents.length}
              compact
            />
            <div className="flex-1 overflow-y-auto">
              <IncidentLogList
                incidents={incidents}
                selectedIncidentId={selectedIncidentId}
                onSelectIncident={handleSelectFromMapOrLog}
                loading={loading}
                hasFilters={hasFilters}
                onResetFilters={onResetFilters}
              />
            </div>
          </div>
        )}

        {activeTab === 'ai' && (
          <div className="flex h-full flex-col overflow-hidden bg-slate-50 dark:bg-slate-950">
            <div className="grid shrink-0 grid-cols-4 gap-1 border-b border-slate-200 bg-white p-2 dark:border-slate-800 dark:bg-slate-900">
              {(
                [
                  { id: 'access', label: 'Access AI' },
                  { id: 'triage', label: 'Triage' },
                  { id: 'research', label: 'Research' },
                  { id: 'stats', label: 'Analytics' },
                ] as const
              ).map((sub) => (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => setAiSubTab(sub.id)}
                  className={`min-h-[36px] rounded-lg px-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                    aiSubTab === sub.id
                      ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                      : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300'
                  }`}
                >
                  {sub.label}
                </button>
              ))}
            </div>
            <div className="flex-1 overflow-y-auto">
              {aiSubTab === 'access' && (
                <RoadAccessibilityPrompter
                  regionId={regionId}
                  originId={originId}
                  destinationId={destinationId}
                  onApplyRoute={(o, d) => {
                    onChangeOrigin(o);
                    onChangeDestination(d);
                    setActiveTab('map');
                  }}
                  compact
                />
              )}
              {aiSubTab === 'triage' && (
                <SmartTriagePanel
                  userId={userId}
                  onApplyToReport={(draft) => {
                    setReportDraft(draft);
                    setActiveTab('report');
                  }}
                  compact
                />
              )}
              {aiSubTab === 'research' && <DeepResearchPanel userId={userId} compact />}
              {aiSubTab === 'stats' && (
                <AnalyticsView incidents={incidents} metrics={metrics} compact />
              )}
            </div>
          </div>
        )}

        {activeTab === 'report' && (
          <div className="h-full overflow-y-auto bg-white dark:bg-slate-900">
            <ReportIncidentModal
              isOpen
              onClose={() => setActiveTab('map')}
              onSubmit={handleMobileReportSubmit}
              pickingOnMap={false}
              onTogglePickOnMap={() => {}}
              pickedCoordinates={null}
              initialDraft={reportDraft}
              corridorPresets={region.corridorPresets}
              inlineMobile
            />
          </div>
        )}

        {/* Mobile Bottom Sheet for Incident Details */}
        {detailSheetOpen && selectedIncident && (
          <div className="absolute inset-0 z-40 flex flex-col justify-end bg-slate-950/45 backdrop-blur-xs">
            <div
              className="flex-1"
              onClick={() => setDetailSheetOpen(false)}
              aria-hidden="true"
            />
            <IncidentDetailPanel
              incident={selectedIncident}
              regionId={regionId}
              onClose={() => setDetailSheetOpen(false)}
              onUpdateStatus={onUpdateStatus}
              onCoordinateDispatch={onCoordinateDispatch}
              onVerify={onVerifyIncident}
              variant="sheet"
            />
          </div>
        )}
      </main>

      {/* Fixed Bottom Tab Bar (64px, 5 touch targets >= 44px) */}
      <nav
        aria-label="Mobile navigation"
        className="z-30 grid h-16 shrink-0 grid-cols-5 border-t border-slate-200 bg-white/95 pb-safe backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/95"
      >
        {(
          [
            { id: 'map', label: 'Map', icon: MapIcon },
            { id: 'detour', label: 'Detour', icon: GitBranch },
            { id: 'log', label: `Log (${incidents.length})`, icon: List },
            { id: 'ai', label: 'AI Tools', icon: Sparkles },
            { id: 'report', label: 'Report', icon: PlusCircle },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setDetailSheetOpen(false);
                setActiveTab(tab.id);
              }}
              aria-current={isActive ? 'page' : undefined}
              className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
                isActive
                  ? 'text-red-600 dark:text-red-400'
                  : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              <Icon className="h-5 w-5" aria-hidden="true" />
              <span className="whitespace-nowrap">{tab.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
};
