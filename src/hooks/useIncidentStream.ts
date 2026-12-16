import { useCallback, useEffect, useRef, useState } from 'react';
import { DEFAULT_REGION_ID, isValidRegionId, type RegionId } from '../data/regions';
import type {
  Incident,
  IncidentSeverity,
  IncidentStatus,
  NewIncidentInput,
  WSServerMessage,
} from '../types/incident';
import { upsertIncidentList } from '../utils/incidents';

export type ConnectionState = 'connecting' | 'connected' | 'reconnecting' | 'offline';

export function useIncidentStream() {
  const [regionId, setRegionId] = useState<RegionId>(DEFAULT_REGION_ID);
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [connectionState, setConnectionState] = useState<ConnectionState>('connecting');
  const [connectedClients, setConnectedClients] = useState(1);
  const [liveStreamEnabled, setLiveStreamEnabled] = useState(false);
  const [lastEventAt, setLastEventAt] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const retryCountRef = useRef(0);
  const unmountedRef = useRef(false);

  const fetchInitialSnapshot = useCallback(async () => {
    try {
      const res = await fetch('/api/incidents');
      if (!res.ok) throw new Error(`Server returned ${res.status}`);
      const data = (await res.json()) as {
        regionId?: RegionId;
        incidents: Incident[];
        liveStreamEnabled: boolean;
        connectedClients: number;
      };
      if (!unmountedRef.current) {
        if (isValidRegionId(data.regionId)) {
          setRegionId(data.regionId);
        }
        setIncidents(data.incidents);
        setLiveStreamEnabled(data.liveStreamEnabled);
        setConnectedClients(data.connectedClients);
        setLoading(false);
        setError(null);
      }
    } catch (err) {
      if (!unmountedRef.current) {
        setError(err instanceof Error ? err.message : 'Failed to load incidents');
        setLoading(false);
      }
    }
  }, []);

  const connectWebSocket = useCallback(() => {
    if (unmountedRef.current) return;
    if (
      wsRef.current &&
      (wsRef.current.readyState === WebSocket.OPEN ||
        wsRef.current.readyState === WebSocket.CONNECTING)
    ) {
      return;
    }

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws`;
    setConnectionState(retryCountRef.current > 0 ? 'reconnecting' : 'connecting');

    const socket = new WebSocket(wsUrl);
    wsRef.current = socket;

    socket.onopen = () => {
      if (unmountedRef.current) return;
      retryCountRef.current = 0;
      setConnectionState('connected');
      setError(null);
    };

    socket.onmessage = (event) => {
      if (unmountedRef.current) return;
      try {
        const msg = JSON.parse(event.data as string) as WSServerMessage;
        setLastEventAt(new Date().toISOString());

        if (msg.type === 'sync:init') {
          if (isValidRegionId(msg.regionId)) {
            setRegionId(msg.regionId);
          }
          setIncidents(msg.incidents);
          setLiveStreamEnabled(msg.liveStreamEnabled);
          setConnectedClients(msg.connectedClients);
          setLoading(false);
        } else if (msg.type === 'incident:created') {
          setIncidents((prev) => upsertIncidentList(prev, msg.incident));
          setConnectedClients(msg.connectedClients);
        } else if (msg.type === 'incident:updated') {
          setIncidents((prev) => upsertIncidentList(prev, msg.incident));
          setConnectedClients(msg.connectedClients);
        } else if (msg.type === 'incident:deleted') {
          setIncidents((prev) => prev.filter((item) => item.id !== msg.id));
          setConnectedClients(msg.connectedClients);
        } else if (msg.type === 'stream:status') {
          setLiveStreamEnabled(msg.liveStreamEnabled);
          setConnectedClients(msg.connectedClients);
        } else if (msg.type === 'presence:count') {
          setConnectedClients(msg.connectedClients);
        }
      } catch {
        // Ignore non-JSON frames
      }
    };

    socket.onclose = () => {
      if (unmountedRef.current) return;
      wsRef.current = null;
      if (!navigator.onLine) {
        setConnectionState('offline');
        return;
      }
      setConnectionState('reconnecting');
      const delay = Math.min(1000 * 2 ** retryCountRef.current, 10000);
      retryCountRef.current += 1;
      reconnectTimerRef.current = setTimeout(connectWebSocket, delay);
    };

    socket.onerror = () => {
      socket.close();
    };
  }, []);

  useEffect(() => {
    unmountedRef.current = false;
    fetchInitialSnapshot();
    connectWebSocket();

    const handleOnline = () => {
      retryCountRef.current = 0;
      connectWebSocket();
      fetchInitialSnapshot();
    };
    const handleOffline = () => {
      setConnectionState('offline');
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      unmountedRef.current = true;
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [connectWebSocket, fetchInitialSnapshot]);

  const switchRegion = useCallback(async (nextRegionId: RegionId) => {
    const res = await fetch('/api/region', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ regionId: nextRegionId }),
    });
    if (!res.ok) throw new Error('Failed to switch monitoring region');
    const body = (await res.json()) as {
      regionId: RegionId;
      incidents: Incident[];
    };
    setRegionId(body.regionId);
    setIncidents(body.incidents);
    return body.regionId;
  }, []);

  const reportIncident = useCallback(async (input: NewIncidentInput) => {
    const res = await fetch('/api/incidents', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    const body = (await res.json()) as {
      incident?: Incident;
      error?: string;
      errors?: Record<string, string>;
    };
    if (!res.ok) {
      throw body;
    }
    if (body.incident) {
      setIncidents((prev) => upsertIncidentList(prev, body.incident!));
    }
    return body.incident!;
  }, []);

  const updateIncident = useCallback(
    async (
      id: string,
      patch: {
        status?: IncidentStatus;
        severity?: IncidentSeverity;
        responderUnit?: string;
        estimatedClearanceMinutes?: number | null;
        note?: string;
      },
    ) => {
      const res = await fetch(`/api/incidents/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      if (!res.ok) {
        throw new Error('Failed to update incident');
      }
      const body = (await res.json()) as { incident: Incident };
      setIncidents((prev) => upsertIncidentList(prev, body.incident));
      return body.incident;
    },
    [],
  );

  const verifyIncident = useCallback(async (id: string) => {
    const res = await fetch(`/api/incidents/${encodeURIComponent(id)}/verify`, {
      method: 'POST',
    });
    if (!res.ok) throw new Error('Failed to verify incident');
    const body = (await res.json()) as { incident: Incident };
    setIncidents((prev) => upsertIncidentList(prev, body.incident));
    return body.incident;
  }, []);

  const toggleLiveStream = useCallback(async () => {
    const res = await fetch('/api/stream/toggle', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    if (!res.ok) throw new Error('Failed to toggle live feed');
    const body = (await res.json()) as { liveStreamEnabled: boolean };
    setLiveStreamEnabled(body.liveStreamEnabled);
    return body.liveStreamEnabled;
  }, []);

  const emitSampleIncident = useCallback(async () => {
    const res = await fetch('/api/stream/emit', { method: 'POST' });
    if (!res.ok) throw new Error('Failed to trigger incident dispatch');
    const body = (await res.json()) as { incident: Incident };
    setIncidents((prev) => upsertIncidentList(prev, body.incident));
    return body.incident;
  }, []);

  const resetIncidents = useCallback(async () => {
    const res = await fetch('/api/incidents/reset', { method: 'POST' });
    if (!res.ok) throw new Error('Failed to reset incidents');
    const body = (await res.json()) as { regionId?: RegionId; incidents: Incident[] };
    if (isValidRegionId(body.regionId)) {
      setRegionId(body.regionId);
    }
    setIncidents(body.incidents);
    setLiveStreamEnabled(false);
  }, []);

  return {
    regionId,
    incidents,
    loading,
    error,
    connectionState,
    connectedClients,
    liveStreamEnabled,
    lastEventAt,
    switchRegion,
    reportIncident,
    updateIncident,
    verifyIncident,
    toggleLiveStream,
    emitSampleIncident,
    resetIncidents,
    refresh: fetchInitialSnapshot,
  };
}
