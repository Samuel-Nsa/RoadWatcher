import React, { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Flame,
  HeartPulse,
  MapPin,
  Phone,
  PhoneCall,
  Radio,
  Send,
  Shield,
  ShieldCheck,
  Truck,
  X,
} from 'lucide-react';
import type { RegionId } from '../data/regions';
import type { Incident, IncidentStatus } from '../types/incident';
import {
  buildDispatchPayload,
  formatDispatchBrief,
  getEmergencyDirectory,
  getRecommendedServiceCategory,
  type EmergencyAgency,
  type EmergencyServiceCategory,
} from '../utils/emergencyServices';
import {
  formatClockTime,
  formatRelativeTime,
  INCIDENT_TYPE_LABELS,
  SEVERITY_LABELS,
  STATUS_LABELS,
} from '../utils/incidents';

export interface DispatchCoordinationPayload {
  responderUnit: string;
  status?: IncidentStatus;
  note: string;
}

interface IncidentDetailPanelProps {
  incident: Incident;
  regionId?: RegionId;
  onClose: () => void;
  onUpdateStatus: (id: string, status: IncidentStatus) => Promise<void>;
  onCoordinateDispatch?: (
    id: string,
    payload: DispatchCoordinationPayload,
  ) => Promise<void>;
  onVerify: (id: string) => Promise<void>;
  variant?: 'panel' | 'sheet';
}

const STATUS_OPTIONS: IncidentStatus[] = ['active', 'responding', 'cleared'];

const CATEGORY_ICONS: Record<
  EmergencyServiceCategory,
  React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>
> = {
  police: Shield,
  fire: Flame,
  ems: HeartPulse,
  highway: Radio,
};

export const IncidentDetailPanel: React.FC<IncidentDetailPanelProps> = ({
  incident,
  regionId,
  onClose,
  onUpdateStatus,
  onCoordinateDispatch,
  onVerify,
  variant = 'panel',
}) => {
  const [updatingStatus, setUpdatingStatus] = useState<IncidentStatus | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [dispatchingAgencyId, setDispatchingAgencyId] = useState<string | null>(null);
  const [lastDispatchedAgency, setLastDispatchedAgency] = useState<{
    id: string;
    name: string;
  } | null>(null);
  const [copiedBrief, setCopiedBrief] = useState(false);

  const directory = getEmergencyDirectory(regionId, incident.id);
  const recommendedCategory = getRecommendedServiceCategory(incident.type);

  useEffect(() => {
    setLastDispatchedAgency(null);
    setCopiedBrief(false);
    setDispatchingAgencyId(null);
  }, [incident.id]);

  const handleStatusChange = async (next: IncidentStatus) => {
    if (next === incident.status || updatingStatus) return;
    setUpdatingStatus(next);
    try {
      await onUpdateStatus(incident.id, next);
    } finally {
      setUpdatingStatus(null);
    }
  };

  const handleVerify = async () => {
    if (verifying) return;
    setVerifying(true);
    try {
      await onVerify(incident.id);
    } finally {
      setVerifying(false);
    }
  };

  const handleCoordinateAgency = async (agency: EmergencyAgency) => {
    if (dispatchingAgencyId) return;
    setDispatchingAgencyId(agency.id);
    try {
      const payload = buildDispatchPayload(incident, agency);
      if (onCoordinateDispatch) {
        await onCoordinateDispatch(incident.id, payload);
      } else if (payload.status) {
        await onUpdateStatus(incident.id, payload.status);
      }
      setLastDispatchedAgency({ id: agency.id, name: agency.agencyName });
    } finally {
      setDispatchingAgencyId(null);
    }
  };

  const handleCopyBrief = async () => {
    const brief = formatDispatchBrief(incident, directory);
    let copied = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(brief);
        copied = true;
      }
    } catch {
      copied = false;
    }

    if (!copied) {
      try {
        const textarea = document.createElement('textarea');
        textarea.value = brief;
        textarea.setAttribute('readonly', '');
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        copied = document.execCommand('copy');
        document.body.removeChild(textarea);
      } catch {
        copied = false;
      }
    }

    if (copied) {
      setCopiedBrief(true);
      window.setTimeout(() => setCopiedBrief(false), 2000);
    }
  };

  const severityColor =
    incident.status === 'cleared'
      ? 'text-slate-600 dark:text-slate-300'
      : incident.severity === 'critical'
        ? 'text-red-700 dark:text-red-400'
        : incident.severity === 'major'
          ? 'text-amber-700 dark:text-amber-400'
          : 'text-blue-700 dark:text-blue-400';

  return (
    <section
      aria-label={`Incident ${incident.id} details`}
      className={
        variant === 'sheet'
          ? 'flex max-h-[82vh] flex-col rounded-t-3xl border-t border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900'
          : 'flex h-full flex-col border-l border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900'
      }
    >
      {variant === 'sheet' && (
        <div className="flex justify-center pt-2.5 pb-1">
          <div
            className="h-1.5 w-10 rounded-full bg-slate-300 dark:bg-slate-700"
            aria-hidden="true"
          />
        </div>
      )}

      {/* Header */}
      <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-4 py-3.5 dark:border-slate-800">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
            <span className="font-mono font-semibold text-slate-800 tabular-nums dark:text-slate-200">
              {incident.id}
            </span>
            <span aria-hidden="true">·</span>
            <span className={`font-semibold ${severityColor}`}>
              {SEVERITY_LABELS[incident.severity]}
            </span>
            <span aria-hidden="true">·</span>
            <span>{INCIDENT_TYPE_LABELS[incident.type]}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{formatRelativeTime(incident.reportedAt)}</span>
          </div>
          <h2 className="mt-1 font-display text-base leading-snug font-bold text-slate-900 dark:text-slate-50">
            {incident.title}
          </h2>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label={`Close details for ${incident.id}`}
          className="flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Scrollable body */}
      <div className="flex-1 space-y-5 overflow-y-auto px-4 py-4">
        <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
          {incident.description}
        </p>

        {/* Key metrics grid */}
        <div className="grid grid-cols-2 gap-3 border-y border-slate-200 py-3.5 dark:border-slate-800">
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">Corridor</div>
            <div className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
              {incident.corridor}
            </div>
            <div className="mt-0.5 flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
              <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span className="truncate">{incident.locationName}</span>
            </div>
          </div>

          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">Lane Impact</div>
            <div className="mt-0.5 text-sm font-semibold text-slate-900 tabular-nums dark:text-slate-100">
              {incident.lanesAffected} of {incident.totalLanes} lanes blocked
            </div>
            <div className="mt-1.5 flex gap-1" aria-hidden="true">
              {Array.from({ length: Math.max(incident.totalLanes, 1) }).map((_, i) => (
                <span
                  key={i}
                  className={`h-1.5 flex-1 rounded-sm ${
                    i < incident.lanesAffected
                      ? 'bg-red-600 dark:bg-red-500'
                      : 'bg-slate-200 dark:bg-slate-700'
                  }`}
                />
              ))}
            </div>
          </div>

          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">Responder Unit</div>
            <div className="mt-0.5 flex items-center gap-1.5 text-xs font-medium text-slate-800 dark:text-slate-200">
              <Truck className="h-3.5 w-3.5 shrink-0 text-slate-500" aria-hidden="true" />
              <span>{incident.responderUnit ?? 'Pending assignment'}</span>
            </div>
          </div>

          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              {incident.status === 'cleared' ? 'Cleared' : 'Est. Clearance'}
            </div>
            <div className="mt-0.5 flex items-center gap-1.5 text-xs font-medium text-slate-800 tabular-nums dark:text-slate-200">
              <Clock className="h-3.5 w-3.5 shrink-0 text-slate-500" aria-hidden="true" />
              <span>
                {incident.status === 'cleared'
                  ? `Updated ${formatClockTime(incident.updatedAt)}`
                  : incident.estimatedClearanceMinutes
                    ? `~${incident.estimatedClearanceMinutes} min`
                    : 'Evaluating'}
              </span>
            </div>
          </div>
        </div>

        {/* Live Dispatch Status Switcher */}
        <div>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              Dispatch Status
            </span>
            <span className="font-mono text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
              {incident.coordinates[1].toFixed(4)}, {incident.coordinates[0].toFixed(4)}
            </span>
          </div>
          <div
            className="mt-2 grid grid-cols-3 gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800"
            role="group"
            aria-label="Update incident status"
          >
            {STATUS_OPTIONS.map((st) => {
              const isCurrent = incident.status === st;
              return (
                <button
                  key={st}
                  type="button"
                  disabled={updatingStatus !== null}
                  onClick={() => handleStatusChange(st)}
                  aria-pressed={isCurrent}
                  className={`min-h-[40px] rounded-md px-2 text-xs font-semibold transition-colors ${
                    isCurrent
                      ? st === 'cleared'
                        ? 'bg-emerald-600 text-white shadow-sm'
                        : st === 'responding'
                          ? 'bg-amber-600 text-white shadow-sm'
                          : 'bg-red-600 text-white shadow-sm'
                      : 'text-slate-600 hover:bg-white/70 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-700'
                  }`}
                >
                  {updatingStatus === st ? 'Updating...' : STATUS_LABELS[st]}
                </button>
              );
            })}
          </div>
        </div>

        {/* Quick-Action Emergency Services Dialer */}
        <div
          data-testid="emergency-dialer-widget"
          className="rounded-xl border border-slate-200 bg-slate-50/80 p-2.5 dark:border-slate-800 dark:bg-slate-800/40"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
              <PhoneCall className="h-3.5 w-3.5 text-red-600 dark:text-red-400" aria-hidden="true" />
              <span>Emergency Dialer</span>
            </div>
            <span className="font-mono text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
              {directory.networkLabel}
            </span>
          </div>

          <div className="mt-2.5 flex items-center gap-2">
            <a
              href={directory.primaryTelHref}
              data-testid="primary-emergency-dial"
              aria-label={`Dial ${directory.primaryAgencyLabel}`}
              className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-2 rounded-lg bg-red-600 px-3 text-xs font-semibold text-white transition-colors hover:bg-red-700 dark:bg-red-600 dark:hover:bg-red-500"
            >
              <Phone className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="whitespace-nowrap">
                Dial {directory.primaryNumber} Emergency
              </span>
            </a>

            <button
              type="button"
              onClick={handleCopyBrief}
              data-testid="copy-cad-brief-btn"
              aria-label="Copy CAD dispatch brief"
              className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              {copiedBrief ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>CAD Brief</span>
                </>
              )}
            </button>
          </div>

          <div className="mt-2.5 grid grid-cols-2 gap-2">
            {directory.agencies.map((agency) => {
              const Icon = CATEGORY_ICONS[agency.category];
              const isRecommended = agency.category === recommendedCategory;
              const isDispatching = dispatchingAgencyId === agency.id;
              const isDispatched = lastDispatchedAgency?.id === agency.id;

              return (
                <div
                  key={agency.id}
                  data-testid={`dialer-agency-${agency.category}`}
                  className={`flex min-w-0 flex-col justify-between rounded-lg border bg-white p-2 dark:bg-slate-900 ${
                    isRecommended
                      ? 'border-red-300 dark:border-red-800/80'
                      : 'border-slate-200 dark:border-slate-700/80'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center justify-between gap-1">
                      <span className="inline-flex min-w-0 items-center gap-1 text-[11px] font-semibold text-slate-800 dark:text-slate-100">
                        <Icon
                          className={`h-3 w-3 shrink-0 ${
                            isRecommended
                              ? 'text-red-600 dark:text-red-400'
                              : 'text-slate-500 dark:text-slate-400'
                          }`}
                          aria-hidden={true}
                        />
                        <span className="truncate">{agency.shortLabel}</span>
                      </span>
                      {isRecommended && (
                        <span className="shrink-0 text-[10px] font-semibold text-red-600 dark:text-red-400">
                          Priority
                        </span>
                      )}
                    </div>
                    <div className="mt-1 truncate text-[11px] text-slate-500 dark:text-slate-400">
                      {agency.agencyName}
                    </div>
                    <div className="mt-0.5 truncate font-mono text-xs font-bold text-slate-900 tabular-nums dark:text-white">
                      {agency.phoneDisplay}
                    </div>
                  </div>

                  <div className="mt-2 grid grid-cols-[auto_1fr] gap-1.5">
                    <a
                      href={agency.telHref}
                      aria-label={`Call ${agency.agencyName} at ${agency.phoneDisplay}`}
                      className="inline-flex min-h-[40px] items-center justify-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 text-[11px] font-semibold text-slate-800 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
                    >
                      <Phone className="h-3 w-3 shrink-0" aria-hidden="true" />
                      <span>Call</span>
                    </a>

                    <button
                      type="button"
                      disabled={dispatchingAgencyId !== null}
                      onClick={() => handleCoordinateAgency(agency)}
                      data-testid={`dispatch-btn-${agency.category}`}
                      aria-label={`Dispatch and log ${agency.agencyName}`}
                      className={`inline-flex min-h-[40px] min-w-0 items-center justify-center gap-1 rounded-md px-2 text-[11px] font-semibold whitespace-nowrap transition-colors disabled:opacity-50 ${
                        isDispatched
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-900 text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white'
                      }`}
                    >
                      {isDispatched ? (
                        <Check className="h-3 w-3 shrink-0" aria-hidden="true" />
                      ) : (
                        <Send className="h-3 w-3 shrink-0" aria-hidden="true" />
                      )}
                      <span>
                        {isDispatching ? '...' : isDispatched ? 'Logged' : 'Dispatch'}
                      </span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {lastDispatchedAgency && (
            <div
              role="status"
              data-testid="dialer-dispatch-confirmation"
              className="mt-2 flex items-center gap-1.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-400"
            >
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">
                Logged dispatch to {lastDispatchedAgency.name} · Timeline updated
              </span>
            </div>
          )}
        </div>

        {/* Commuter Verification */}
        <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-800/60">
          <div>
            <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              Field Verifications
            </div>
            <div className="text-xs text-slate-500 tabular-nums dark:text-slate-400">
              {incident.verifiedReports} confirmed report
              {incident.verifiedReports === 1 ? '' : 's'}
            </div>
          </div>
          <button
            type="button"
            onClick={handleVerify}
            disabled={verifying}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
          >
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            {verifying ? 'Confirming...' : 'Confirm Sighting'}
          </button>
        </div>

        {/* Chronological Timeline */}
        <div>
          <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
            Incident Timeline
          </h3>
          <ol className="mt-2.5 space-y-3 border-l border-slate-200 pl-3.5 dark:border-slate-700">
            {[...incident.timeline].reverse().map((entry, idx) => (
              <li key={idx} className="relative text-xs">
                <span
                  className="absolute top-1.5 -left-[18px] h-2 w-2 rounded-full bg-slate-400 dark:bg-slate-500"
                  aria-hidden="true"
                />
                <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                  <span className="font-mono tabular-nums">
                    {formatClockTime(entry.timestamp)}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    {entry.actor}
                  </span>
                </div>
                <p className="mt-0.5 text-slate-800 dark:text-slate-200">
                  {entry.message}
                </p>
              </li>
            ))}
          </ol>
        </div>
      </div>

      {incident.status === 'cleared' && (
        <div className="flex items-center gap-2 border-t border-slate-200 bg-emerald-50/70 px-4 py-2.5 text-xs font-medium text-emerald-800 dark:border-slate-800 dark:bg-emerald-950/40 dark:text-emerald-300">
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>All lanes reopened · Archived in recent log</span>
        </div>
      )}
    </section>
  );
};
