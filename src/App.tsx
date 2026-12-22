import React, { useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Cloud,
  Compass,
  GitBranch,
  Globe,
  List,
  LogIn,
  LogOut,
  Moon,
  Plus,
  Radio,
  RefreshCw,
  RotateCcw,
  Smartphone,
  Sun,
  Zap,
} from 'lucide-react';
import {
  DEFAULT_REGION_ID,
  getRegionConfig,
  GLOBAL_REGIONS,
  type RegionId,
} from './data/regions';
import { AccidentMap } from './components/AccidentMap';
import { AnalyticsView } from './components/AnalyticsView';
import { DeepResearchPanel } from './components/DeepResearchPanel';
import { FilterBar } from './components/FilterBar';
import {
  IncidentDetailPanel,
  type DispatchCoordinationPayload,
} from './components/IncidentDetailPanel';
import { IncidentLogList } from './components/IncidentLogList';
import { IncidentTableView } from './components/IncidentTableView';
import { MobileAppShell } from './components/MobileAppShell';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import {
  ReportIncidentModal,
  type IncidentDraftPrefill,
} from './components/ReportIncidentModal';
import { RouteEvasionPanel } from './components/RouteEvasionPanel';
import { RoadAccessibilityPrompter } from './components/RoadAccessibilityPrompter';
import { SmartTriagePanel } from './components/SmartTriagePanel';
import { useIncidentStream } from './hooks/useIncidentStream';
import {
  saveIncidentToFirestore,
  signInWithGoogle,
  signOutOperator,
  subscribeToAuthState,
  updateIncidentStatusInFirestore,
} from './lib/firebase';
import type {
  IncidentFilterState,
  IncidentStatus,
  NewIncidentInput,
} from './types/incident';
import {
  computeIncidentMetrics,
  DEFAULT_FILTER_STATE,
  filterIncidents,
} from './utils/incidents';
import {
  computeEvasionRoute,
  evaluateRoadGraphEdges,
} from './utils/roadGraph';

type DesktopView = 'map' | 'log' | 'ai' | 'analytics' | 'mobile';
type SidebarTab = 'incidents' | 'routing' | 'access_ai';

function useIsMobileViewport(): boolean {
  const [isMobile, setIsMobile] = useState<boolean>(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(max-width: 767px)').matches
      : false,
  );

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 767px)');
    const onChange = (e: MediaQueryListEvent) => setIsMobile(e.matches);
    setIsMobile(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return isMobile;
}

export default function App() {
  const isMobileViewport = useIsMobileViewport();
  const [desktopView, setDesktopView] = useState<DesktopView>('map');
  const [sidebarTab, setSidebarTab] = useState<SidebarTab>('incidents');
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [filters, setFilters] = useState<IncidentFilterState>(DEFAULT_FILTER_STATE);
  const [selectedIncidentId, setSelectedIncidentId] = useState<string | null>(null);
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [reportDraft, setReportDraft] = useState<IncidentDraftPrefill | null>(null);
  const [pickingOnMap, setPickingOnMap] = useState(false);
  const [pickedCoordinates, setPickedCoordinates] = useState<[number, number] | null>(
    null,
  );
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Graph-theory evasion routing state
  const defaultRegion = getRegionConfig(DEFAULT_REGION_ID);
  const [originId, setOriginId] = useState(defaultRegion.defaultOriginId);
  const [destinationId, setDestinationId] = useState(defaultRegion.defaultDestinationId);
  const [avoidBlocked, setAvoidBlocked] = useState(true);
  const [showGraphNetwork, setShowGraphNetwork] = useState(true);

  // Firebase Auth operator state
  const [authUser, setAuthUser] = useState<User | null>(null);

  const {
    regionId,
    incidents,
    loading,
    error,
    connectionState,
    connectedClients,
    liveStreamEnabled,
    switchRegion,
    reportIncident,
    updateIncident,
    verifyIncident,
    toggleLiveStream,
    emitSampleIncident,
    resetIncidents,
    refresh,
  } = useIncidentStream();

  useEffect(() => {
    return subscribeToAuthState((user) => {
      setAuthUser(user);
    });
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [theme]);

  useEffect(() => {
    if (!toastMessage) return;
    const t = setTimeout(() => setToastMessage(null), 3500);
    return () => clearTimeout(t);
  }, [toastMessage]);

  const activeRegion = useMemo(() => getRegionConfig(regionId), [regionId]);

  useEffect(() => {
    setOriginId(activeRegion.defaultOriginId);
    setDestinationId(activeRegion.defaultDestinationId);
    setSelectedIncidentId(null);
    setPickedCoordinates(null);
    setFilters(DEFAULT_FILTER_STATE);
  }, [activeRegion]);

  const corridors = useMemo(() => {
    const unique = new Set(incidents.map((item) => item.corridor));
    return Array.from(unique).sort();
  }, [incidents]);

  const filteredIncidents = useMemo(
    () => filterIncidents(incidents, filters),
    [incidents, filters],
  );

  const metrics = useMemo(() => computeIncidentMetrics(incidents), [incidents]);

  const evaluatedEdges = useMemo(
    () => evaluateRoadGraphEdges(incidents, regionId),
    [incidents, regionId],
  );

  const resolvedOriginId = useMemo(
    () =>
      activeRegion.nodes.some((n) => n.id === originId)
        ? originId
        : activeRegion.defaultOriginId,
    [activeRegion, originId],
  );

  const resolvedDestinationId = useMemo(
    () =>
      activeRegion.nodes.some((n) => n.id === destinationId)
        ? destinationId
        : activeRegion.defaultDestinationId,
    [activeRegion, destinationId],
  );

  const evasionRoute = useMemo(
    () =>
      computeEvasionRoute(resolvedOriginId, resolvedDestinationId, incidents, {
        avoidBlocked,
        regionId,
      }),
    [resolvedOriginId, resolvedDestinationId, incidents, avoidBlocked, regionId],
  );

  const selectedIncident = useMemo(
    () => incidents.find((item) => item.id === selectedIncidentId) ?? null,
    [incidents, selectedIncidentId],
  );

  const hasFilters =
    filters.search.trim().length > 0 ||
    filters.severities.length > 0 ||
    filters.statuses.length > 0 ||
    filters.types.length > 0 ||
    filters.corridor !== 'all' ||
    filters.timeWindowMinutes !== null;

  const verifiedUid =
    authUser && authUser.emailVerified ? authUser.uid : null;

  const handleToggleTheme = () => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  };

  const handleSignIn = async () => {
    try {
      const user = await signInWithGoogle();
      setToastMessage(`Signed in as ${user.displayName || 'Operator'}`);
    } catch (err) {
      setToastMessage(err instanceof Error ? err.message : 'Sign-in cancelled.');
    }
  };

  const handleSignOut = async () => {
    await signOutOperator();
    setToastMessage('Signed out of cloud sync');
  };

  const handleReportSubmit = async (input: NewIncidentInput) => {
    const created = await reportIncident(input);
    setSelectedIncidentId(created.id);
    setPickedCoordinates(null);
    setPickingOnMap(false);
    setReportDraft(null);
    if (verifiedUid) {
      void saveIncidentToFirestore(verifiedUid, created).catch(() => {
        // Non-blocking sync warning logged in firebase helper
      });
    }
    setToastMessage(`Broadcast ${created.id} on ${created.corridor}`);
  };

  const handleUpdateStatus = async (id: string, status: IncidentStatus) => {
    await updateIncident(id, { status });
    if (verifiedUid) {
      void updateIncidentStatusInFirestore(id, status).catch(() => {});
    }
    setToastMessage(`Updated ${id} status to ${status}`);
  };

  const handleCoordinateDispatch = async (
    id: string,
    payload: DispatchCoordinationPayload,
  ) => {
    await updateIncident(id, {
      responderUnit: payload.responderUnit,
      status: payload.status,
      note: payload.note,
    });
    if (verifiedUid && payload.status) {
      void updateIncidentStatusInFirestore(id, payload.status).catch(() => {});
    }
    setToastMessage(`Dispatched ${payload.responderUnit} on ${id}`);
  };

  const handleVerifyIncident = async (id: string) => {
    await verifyIncident(id);
    setToastMessage(`Confirmed sighting on ${id}`);
  };

  const handleEmitSample = async () => {
    const created = await emitSampleIncident();
    setSelectedIncidentId(created.id);
    setToastMessage(`Live dispatch received: ${created.id}`);
  };

  const handleResetDemo = async () => {
    await resetIncidents();
    setSelectedIncidentId(null);
    setFilters(DEFAULT_FILTER_STATE);
    setToastMessage(`Reset to ${activeRegion.shortName} baseline`);
  };

  const handleRegionChange = async (nextRegionId: RegionId) => {
    try {
      await switchRegion(nextRegionId);
      setToastMessage(`Switched telemetry to ${getRegionConfig(nextRegionId).name}`);
    } catch (err) {
      setToastMessage(err instanceof Error ? err.message : 'Unable to switch region');
    }
  };

  if (isMobileViewport) {
    return (
      <>
        <MobileAppShell
          incidents={filteredIncidents}
          allIncidentsCount={incidents.length}
          metrics={metrics}
          filters={filters}
          onChangeFilters={setFilters}
          onResetFilters={() => setFilters(DEFAULT_FILTER_STATE)}
          corridors={corridors}
          selectedIncidentId={selectedIncidentId}
          onSelectIncident={setSelectedIncidentId}
          mapTheme={theme}
          onToggleMapTheme={handleToggleTheme}
          connectionState={connectionState}
          liveStreamEnabled={liveStreamEnabled}
          onToggleLiveStream={toggleLiveStream}
          onEmitSample={handleEmitSample}
          onReportIncident={handleReportSubmit}
          onUpdateStatus={handleUpdateStatus}
          onCoordinateDispatch={handleCoordinateDispatch}
          onVerifyIncident={handleVerifyIncident}
          loading={loading}
          regionId={regionId}
          onChangeRegion={handleRegionChange}
          originId={originId}
          destinationId={destinationId}
          onChangeOrigin={setOriginId}
          onChangeDestination={setDestinationId}
          avoidBlocked={avoidBlocked}
          onToggleAvoidBlocked={setAvoidBlocked}
          showGraphNetwork={showGraphNetwork}
          onToggleShowGraphNetwork={setShowGraphNetwork}
          evaluatedEdges={evaluatedEdges}
          evasionRoute={evasionRoute}
          userId={verifiedUid}
          userDisplayName={authUser?.displayName ?? null}
          onSignIn={handleSignIn}
          onSignOut={handleSignOut}
        />
        <OfflineIndicator />
      </>
    );
  }

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* 3-Zone Top Bar Contract */}
      <header className="z-30 flex h-14 shrink-0 items-center justify-between gap-8 border-b border-slate-200 bg-white px-6 dark:border-slate-800 dark:bg-slate-900">
        {/* Zone 1: Single text element wordmark */}
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            setDesktopView('map');
          }}
          className="font-display text-lg font-bold tracking-tight whitespace-nowrap shrink-0 text-slate-900 dark:text-white"
        >
          RoadWatch
        </a>

        {/* Zone 2: 5 single-line navigation links */}
        <nav
          aria-label="Primary views"
          className="flex items-center gap-6 text-sm font-medium"
        >
          {(
            [
              { id: 'map', label: 'Live Map' },
              { id: 'log', label: 'Incident Log' },
              { id: 'ai', label: 'AI & Access' },
              { id: 'analytics', label: 'Analytics' },
              { id: 'mobile', label: 'Mobile App' },
            ] as const
          ).map((item) => {
            const active = desktopView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setDesktopView(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`relative py-4 whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'font-semibold text-slate-900 dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                {item.label}
                {active && (
                  <span
                    className="absolute right-0 bottom-0 left-0 h-0.5 bg-slate-900 dark:bg-white"
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={() => {
              setReportDraft(null);
              setPickedCoordinates(null);
              setPickingOnMap(false);
              setReportModalOpen(true);
            }}
            className="inline-flex min-h-[38px] items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0 text-white transition-colors hover:bg-red-700"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Report Incident
          </button>
        </div>
      </header>

      {/* Workspace Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 bg-slate-50 px-6 py-2 text-xs dark:border-slate-800 dark:bg-slate-950">
        <div
          className="flex flex-wrap items-center gap-2 text-slate-600 tabular-nums dark:text-slate-400"
          aria-label="Live incident metrics"
        >
          <span>
            <strong className="font-semibold text-slate-900 dark:text-slate-100">
              {metrics.total}
            </strong>{' '}
            Tracked
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <strong className="font-semibold text-red-600 dark:text-red-400">
              {metrics.activeCount}
            </strong>{' '}
            Active
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <strong className="font-semibold text-amber-600 dark:text-amber-400">
              {metrics.respondingCount}
            </strong>{' '}
            Responding
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <strong className="font-semibold text-slate-900 dark:text-slate-100">
              {metrics.criticalCount}
            </strong>{' '}
            Critical
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <strong className="font-semibold text-emerald-700 dark:text-emerald-400">
              {evasionRoute ? `${evasionRoute.totalMinutes}m` : '--'}
            </strong>{' '}
            Best Detour
          </span>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 dark:border-slate-700 dark:bg-slate-900">
            <Globe className="h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" />
            <label htmlFor="desktop-region-select" className="sr-only">
              Monitoring Region
            </label>
            <select
              id="desktop-region-select"
              aria-label="Monitoring region"
              value={regionId}
              onChange={(e) => void handleRegionChange(e.target.value as RegionId)}
              className="min-h-[32px] bg-transparent text-xs font-semibold text-slate-800 focus:outline-none dark:text-slate-100"
            >
              {GLOBAL_REGIONS.map((r) => (
                <option key={r.id} value={r.id} className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100">
                  {r.shortName}
                </option>
              ))}
            </select>
          </div>

          <div
            className="flex items-center gap-1.5 pr-1 text-xs text-slate-600 tabular-nums dark:text-slate-400"
            title="Real-time WebSocket feed status"
          >
            <span
              className={`h-2 w-2 rounded-full ${
                connectionState === 'connected'
                  ? 'bg-emerald-500'
                  : connectionState === 'reconnecting' || connectionState === 'connecting'
                    ? 'bg-amber-500'
                    : 'bg-red-500'
              }`}
              aria-hidden="true"
            />
            <span>
              {connectionState === 'connected'
                ? `Live Sync (${connectedClients})`
                : connectionState === 'offline'
                  ? 'Offline'
                  : 'Reconnecting'}
            </span>
          </div>

          <button
            type="button"
            onClick={toggleLiveStream}
            aria-pressed={liveStreamEnabled}
            className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border px-3 text-xs font-medium whitespace-nowrap transition-colors ${
              liveStreamEnabled
                ? 'border-emerald-600 bg-emerald-50 text-emerald-800 dark:border-emerald-500 dark:bg-emerald-950/60 dark:text-emerald-300'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
            }`}
          >
            <Radio className="h-3.5 w-3.5" aria-hidden="true" />
            {liveStreamEnabled ? 'Auto-Feed On' : 'Auto-Feed Off'}
          </button>

          <button
            type="button"
            onClick={handleEmitSample}
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium whitespace-nowrap text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Zap className="h-3.5 w-3.5" aria-hidden="true" />
            Simulate Alert
          </button>

          <button
            type="button"
            onClick={authUser ? handleSignOut : handleSignIn}
            className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border px-3 text-xs font-medium whitespace-nowrap transition-colors ${
              authUser
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
            }`}
          >
            {authUser ? (
              <>
                <Cloud className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{authUser.displayName?.split(' ')[0] || 'Synced'}</span>
                <LogOut className="ml-0.5 h-3 w-3 opacity-70" aria-hidden="true" />
              </>
            ) : (
              <>
                <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Cloud Sign In</span>
              </>
            )}
          </button>

          <PWAInstallButton />

          <button
            type="button"
            onClick={handleToggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            className="flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            {theme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>

      {/* Error banner if API unreachable */}
      {error && (
        <div
          role="alert"
          className="flex items-center justify-between border-b border-red-200 bg-red-50 px-6 py-2 text-xs text-red-800 dark:border-red-900 dark:bg-red-950/60 dark:text-red-200"
        >
          <span>Unable to reach dispatch feed: {error}</span>
          <button
            type="button"
            onClick={refresh}
            className="inline-flex items-center gap-1 font-semibold underline"
          >
            <RefreshCw className="h-3 w-3" />
            Retry
          </button>
        </div>
      )}

      {/* Main Desktop Viewport */}
      <main className="relative flex flex-1 overflow-hidden">
        {desktopView === 'map' && (
          <>
            {/* Left Sidebar: Toggle between Incidents, Graph Detour Routing & Road Access AI */}
            <aside className="flex w-[400px] shrink-0 flex-col border-r border-slate-200 bg-white xl:w-[440px] dark:border-slate-800 dark:bg-slate-900">
              <div className="grid grid-cols-3 gap-1 border-b border-slate-200 bg-slate-50 p-2 dark:border-slate-800 dark:bg-slate-950">
                <button
                  type="button"
                  onClick={() => setSidebarTab('incidents')}
                  className={`inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-semibold whitespace-nowrap transition-colors ${
                    sidebarTab === 'incidents'
                      ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
                  }`}
                >
                  <List className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Incidents ({filteredIncidents.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSidebarTab('routing')}
                  className={`inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-semibold whitespace-nowrap transition-colors ${
                    sidebarTab === 'routing'
                      ? 'bg-white text-emerald-700 shadow-sm dark:bg-slate-800 dark:text-emerald-400'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
                  }`}
                >
                  <GitBranch className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Graph Evasion</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSidebarTab('access_ai')}
                  className={`inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-semibold whitespace-nowrap transition-colors ${
                    sidebarTab === 'access_ai'
                      ? 'bg-white text-emerald-700 shadow-sm dark:bg-slate-800 dark:text-emerald-400'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
                  }`}
                >
                  <Compass className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Access AI</span>
                </button>
              </div>

              {sidebarTab === 'incidents' ? (
                <>
                  <FilterBar
                    filters={filters}
                    onChange={setFilters}
                    corridors={corridors}
                    totalCount={incidents.length}
                    filteredCount={filteredIncidents.length}
                    compact
                  />
                  <div className="flex-1 overflow-y-auto">
                    <IncidentLogList
                      incidents={filteredIncidents}
                      selectedIncidentId={selectedIncidentId}
                      onSelectIncident={(id) => setSelectedIncidentId(id)}
                      loading={loading}
                      hasFilters={hasFilters}
                      onResetFilters={() => setFilters(DEFAULT_FILTER_STATE)}
                    />
                  </div>
                </>
              ) : sidebarTab === 'routing' ? (
                <div className="flex-1 overflow-y-auto">
                  <RouteEvasionPanel
                    regionId={regionId}
                    originId={originId}
                    destinationId={destinationId}
                    onChangeOrigin={setOriginId}
                    onChangeDestination={setDestinationId}
                    avoidBlocked={avoidBlocked}
                    onToggleAvoidBlocked={setAvoidBlocked}
                    showGraphNetwork={showGraphNetwork}
                    onToggleShowGraphNetwork={setShowGraphNetwork}
                    route={evasionRoute}
                    onSelectIncident={(id) => setSelectedIncidentId(id)}
                  />
                </div>
              ) : (
                <div className="flex-1 overflow-y-auto">
                  <RoadAccessibilityPrompter
                    regionId={regionId}
                    originId={originId}
                    destinationId={destinationId}
                    onApplyRoute={(o, d) => {
                      setOriginId(o);
                      setDestinationId(d);
                      setSidebarTab('routing');
                      setToastMessage('Applied AI-recommended accessible route on map');
                    }}
                    compact
                  />
                </div>
              )}
            </aside>

            {/* Center: MapLibre GL JS Map with Live Graph Network & Detours */}
            <div className="relative flex-1">
              <AccidentMap
                incidents={filteredIncidents}
                selectedIncidentId={selectedIncidentId}
                onSelectIncident={(id) => setSelectedIncidentId(id)}
                mapTheme={theme}
                onToggleMapTheme={handleToggleTheme}
                pickingLocation={pickingOnMap}
                pickedCoordinates={pickedCoordinates}
                onPickCoordinates={(coords) => setPickedCoordinates(coords)}
                evaluatedEdges={evaluatedEdges}
                evasionRoute={evasionRoute}
                showGraphNetwork={showGraphNetwork}
                regionCenter={activeRegion.center}
                regionZoom={activeRegion.zoom}
              />

              {/* Compact Floating Route Verdict Banner on Map */}
              {evasionRoute && (
                <button
                  type="button"
                  onClick={() => setSidebarTab('routing')}
                  className="absolute top-3 left-3 z-10 max-w-md rounded-xl border border-slate-200/90 bg-white/94 px-3.5 py-2 text-left shadow-sm backdrop-blur-sm transition-colors hover:bg-white dark:border-slate-700/80 dark:bg-slate-900/94 dark:hover:bg-slate-900"
                >
                  <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                    <GitBranch className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>
                      {evasionRoute.origin.shortLabel} → {evasionRoute.destination.shortLabel}
                    </span>
                    <span className="ml-auto font-mono text-slate-900 tabular-nums dark:text-white">
                      {evasionRoute.totalMinutes} min · {evasionRoute.totalDistanceKm} km
                    </span>
                  </div>
                  <div className="mt-0.5 truncate text-[11px] text-slate-600 dark:text-slate-300">
                    {evasionRoute.summary}
                  </div>
                </button>
              )}
            </div>

            {/* Right Inspector Drawer when an incident is selected */}
            {selectedIncident && (
              <aside className="w-[360px] shrink-0 overflow-hidden">
                <IncidentDetailPanel
                  incident={selectedIncident}
                  regionId={regionId}
                  onClose={() => setSelectedIncidentId(null)}
                  onUpdateStatus={handleUpdateStatus}
                  onCoordinateDispatch={handleCoordinateDispatch}
                  onVerify={handleVerifyIncident}
                />
              </aside>
            )}
          </>
        )}

        {desktopView === 'log' && (
          <div className="flex flex-1 overflow-hidden">
            <div className="flex-1 overflow-hidden">
              <IncidentTableView
                incidents={filteredIncidents}
                totalCount={incidents.length}
                filters={filters}
                onChangeFilters={setFilters}
                corridors={corridors}
                selectedIncidentId={selectedIncidentId}
                onSelectIncident={(id) => setSelectedIncidentId(id)}
                onInspectOnMap={(id) => {
                  setSelectedIncidentId(id);
                  setDesktopView('map');
                }}
                regionName={activeRegion.shortName}
              />
            </div>
            {selectedIncident && (
              <aside className="w-[360px] shrink-0 overflow-hidden">
                <IncidentDetailPanel
                  incident={selectedIncident}
                  regionId={regionId}
                  onClose={() => setSelectedIncidentId(null)}
                  onUpdateStatus={handleUpdateStatus}
                  onCoordinateDispatch={handleCoordinateDispatch}
                  onVerify={handleVerifyIncident}
                />
              </aside>
            )}
          </div>
        )}

        {desktopView === 'ai' && (
          <div className="flex-1 overflow-y-auto bg-slate-50 dark:bg-slate-950">
            <div className="mx-auto max-w-7xl divide-y divide-slate-200 dark:divide-slate-800">
              <RoadAccessibilityPrompter
                regionId={regionId}
                originId={originId}
                destinationId={destinationId}
                onApplyRoute={(o, d) => {
                  setOriginId(o);
                  setDestinationId(d);
                  setDesktopView('map');
                  setSidebarTab('routing');
                  setToastMessage('Applied AI-recommended accessible route on map');
                }}
              />
              <div className="grid grid-cols-1 divide-y divide-slate-200 lg:grid-cols-2 lg:divide-x lg:divide-y-0 dark:divide-slate-800">
                <SmartTriagePanel
                  userId={verifiedUid}
                  onApplyToReport={(draft) => {
                    setReportDraft(draft);
                    setReportModalOpen(true);
                  }}
                />
                <DeepResearchPanel userId={verifiedUid} />
              </div>
            </div>
          </div>
        )}

        {desktopView === 'analytics' && (
          <div className="flex-1 overflow-hidden">
            <AnalyticsView incidents={filteredIncidents} metrics={metrics} />
          </div>
        )}

        {desktopView === 'mobile' && (
          <div className="flex flex-1 items-center justify-center overflow-y-auto bg-slate-100 p-8 dark:bg-slate-950">
            <div className="grid w-full max-w-5xl items-center gap-10 lg:grid-cols-2">
              <div className="space-y-5">
                <div className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-400">
                  <Smartphone className="h-4 w-4" aria-hidden="true" />
                  <span>Responsive Mobile App &amp; Installable PWA</span>
                </div>
                <h1 className="font-display text-3xl font-bold tracking-tight text-balance text-slate-900 dark:text-white">
                  Synchronized web dispatch, cloud storage, and mobile detour routing
                </h1>
                <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                  Every incident update streams over WebSockets to mobile and desktop views,
                  recomputing accessible Dijkstra detour corridors in real time while syncing
                  saved reports, triage evaluations, and research briefings to Firestore.
                </p>

                <div className="space-y-3 border-t border-slate-200 pt-4 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-400">
                  <div className="flex justify-between">
                    <span>Active WebSocket Clients</span>
                    <strong className="font-mono text-slate-900 tabular-nums dark:text-slate-100">
                      {connectedClients}
                    </strong>
                  </div>
                  <div className="flex justify-between">
                    <span>Evaded Incidents on Selected Route</span>
                    <strong className="font-mono text-emerald-700 tabular-nums dark:text-emerald-400">
                      {evasionRoute?.evadedIncidents.length ?? 0}
                    </strong>
                  </div>
                  <div className="flex justify-between">
                    <span>Cloud Persistence</span>
                    <strong className="text-slate-900 dark:text-slate-100">
                      {authUser ? 'Firestore Connected' : 'Sign In Available'}
                    </strong>
                  </div>
                </div>

                <div className="flex flex-wrap gap-3 pt-2">
                  <button
                    type="button"
                    onClick={handleEmitSample}
                    className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white"
                  >
                    <Zap className="h-3.5 w-3.5" aria-hidden="true" />
                    Send Live Alert to Mobile
                  </button>
                  <button
                    type="button"
                    onClick={handleResetDemo}
                    className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    Reset Baseline Data
                  </button>
                </div>
              </div>

              <div className="flex justify-center">
                <div className="h-[740px] w-[370px] overflow-hidden rounded-[36px] border-[8px] border-slate-900 bg-white shadow-2xl dark:border-slate-700">
                  <MobileAppShell
                    incidents={filteredIncidents}
                    allIncidentsCount={incidents.length}
                    metrics={metrics}
                    filters={filters}
                    onChangeFilters={setFilters}
                    onResetFilters={() => setFilters(DEFAULT_FILTER_STATE)}
                    corridors={corridors}
                    selectedIncidentId={selectedIncidentId}
                    onSelectIncident={setSelectedIncidentId}
                    mapTheme={theme}
                    onToggleMapTheme={handleToggleTheme}
                    connectionState={connectionState}
                    liveStreamEnabled={liveStreamEnabled}
                    onToggleLiveStream={toggleLiveStream}
                    onEmitSample={handleEmitSample}
                    onReportIncident={handleReportSubmit}
                    onUpdateStatus={handleUpdateStatus}
                    onCoordinateDispatch={handleCoordinateDispatch}
                    onVerifyIncident={handleVerifyIncident}
                    loading={loading}
                    isEmbeddedPreview
                    regionId={regionId}
                    onChangeRegion={handleRegionChange}
                    originId={originId}
                    destinationId={destinationId}
                    onChangeOrigin={setOriginId}
                    onChangeDestination={setDestinationId}
                    avoidBlocked={avoidBlocked}
                    onToggleAvoidBlocked={setAvoidBlocked}
                    showGraphNetwork={showGraphNetwork}
                    onToggleShowGraphNetwork={setShowGraphNetwork}
                    evaluatedEdges={evaluatedEdges}
                    evasionRoute={evasionRoute}
                    userId={verifiedUid}
                    userDisplayName={authUser?.displayName ?? null}
                    onSignIn={handleSignIn}
                    onSignOut={handleSignOut}
                  />
                </div>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Report Incident Modal */}
      <ReportIncidentModal
        isOpen={reportModalOpen}
        onClose={() => {
          setReportModalOpen(false);
          setPickingOnMap(false);
        }}
        onSubmit={handleReportSubmit}
        pickingOnMap={pickingOnMap}
        onTogglePickOnMap={(picking) => {
          setPickingOnMap(picking);
          if (picking && desktopView !== 'map') {
            setDesktopView('map');
          }
        }}
        pickedCoordinates={pickedCoordinates}
        initialDraft={reportDraft}
        corridorPresets={activeRegion.corridorPresets}
      />

      {/* Non-intrusive real-time broadcast toast */}
      {toastMessage && (
        <div
          role="status"
          className="fixed right-6 bottom-6 z-50 rounded-xl border border-slate-800 bg-slate-900 px-4 py-2.5 text-xs font-medium text-white shadow-xl dark:border-slate-700 dark:bg-slate-800"
        >
          {toastMessage}
        </div>
      )}

      <OfflineIndicator />
    </div>
  );
}
