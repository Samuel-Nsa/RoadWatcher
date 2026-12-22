import dotenv from 'dotenv';
dotenv.config();

import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import express from 'express';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocket, WebSocketServer } from 'ws';
import {
  DEFAULT_REGION_ID,
  getRegionConfig,
  isValidRegionId,
  type RegionId,
} from './src/data/regions.ts';
import type {
  DispatchPriority,
  ResearchProgressStep,
  TriageEvaluationResult,
  TriageInputMode,
} from './src/types/ai.ts';
import type {
  Incident,
  IncidentSeverity,
  IncidentStatus,
  IncidentType,
  WSServerMessage,
} from './src/types/incident.ts';
import {
  buildRoadNetworkSnapshot,
  normalizeAccessibilityAnalysis,
  validateAccessibilityPromptPayload,
  VEHICLE_PROFILE_LABELS,
} from './src/utils/accessibilityPrompt.ts';
import { validateNewIncidentPayload } from './src/utils/incidents.ts';
import {
  computeEvasionRoute,
  evaluateRoadGraphEdges,
} from './src/utils/roadGraph.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

let activeRegionId: RegionId = DEFAULT_REGION_ID;
let incidents: Incident[] = getRegionConfig(activeRegionId).createIncidents();
let nextIdCounter = 8422;
let liveStreamEnabled = false;
let streamInterval: ReturnType<typeof setInterval> | null = null;
let templateIndex = 0;

const app = express();
app.use('/api/triage', express.json({ limit: '16mb' }));
app.use(express.json({ limit: '256kb' }));

const server = http.createServer(app);
const wss = new WebSocketServer({ noServer: true });

server.on('upgrade', (req, socket, head) => {
  try {
    const reqUrl = new URL(req.url ?? '/', `http://${req.headers.host || 'localhost'}`);
    if (reqUrl.pathname === '/ws') {
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit('connection', ws, req);
      });
    } else {
      socket.destroy();
    }
  } catch {
    socket.destroy();
  }
});

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in server secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function getDecisionsClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in server secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function getConnectedCount(): number {
  let count = 0;
  for (const client of wss.clients) {
    if (client.readyState === WebSocket.OPEN) {
      count += 1;
    }
  }
  return count;
}

function broadcast(message: WSServerMessage): void {
  const payload = JSON.stringify(message);
  for (const client of wss.clients) {
    if (client.readyState === WebSocket.OPEN) {
      client.send(payload);
    }
  }
}

function emitLiveDispatchIncident(): Incident {
  const templates = getRegionConfig(activeRegionId).dispatchTemplates;
  const tpl = templates[templateIndex % templates.length];
  templateIndex += 1;

  const cycle = Math.floor((templateIndex - 1) / templates.length);
  const jitterLng = ((cycle % 3) - 1) * 0.0028;
  const jitterLat = (((cycle + 1) % 3) - 1) * 0.0021;

  const nowIso = new Date().toISOString();
  const created: Incident = {
    id: `INC-${nextIdCounter++}`,
    title: tpl.title,
    type: tpl.type,
    severity: tpl.severity,
    status: 'active',
    corridor: tpl.corridor,
    locationName: tpl.locationName,
    coordinates: [
      Number((tpl.coordinates[0] + jitterLng).toFixed(5)),
      Number((tpl.coordinates[1] + jitterLat).toFixed(5)),
    ],
    lanesAffected: tpl.lanesAffected,
    totalLanes: tpl.totalLanes,
    reportedAt: nowIso,
    updatedAt: nowIso,
    estimatedClearanceMinutes: tpl.estimatedClearanceMinutes,
    responderUnit: tpl.responderUnit,
    description: tpl.description,
    verifiedReports: 1,
    timeline: [
      {
        timestamp: nowIso,
        message: 'Ingested from live highway telemetry & dispatch CAD feed',
        actor: 'TMC Live Feed',
      },
    ],
  };

  incidents = [created, ...incidents].slice(0, 100);
  broadcast({
    type: 'incident:created',
    incident: created,
    connectedClients: getConnectedCount(),
  });
  return created;
}

function syncStreamTimer(): void {
  if (streamInterval) {
    clearInterval(streamInterval);
    streamInterval = null;
  }
  if (liveStreamEnabled) {
    streamInterval = setInterval(() => {
      emitLiveDispatchIncident();
    }, 9000);
  }
}

wss.on('connection', (socket) => {
  const initPayload: WSServerMessage = {
    type: 'sync:init',
    regionId: activeRegionId,
    incidents,
    liveStreamEnabled,
    connectedClients: getConnectedCount(),
  };
  socket.send(JSON.stringify(initPayload));

  broadcast({
    type: 'presence:count',
    connectedClients: getConnectedCount(),
  });

  socket.on('close', () => {
    broadcast({
      type: 'presence:count',
      connectedClients: getConnectedCount(),
    });
  });

  socket.on('message', (raw) => {
    try {
      const msg = JSON.parse(raw.toString()) as { type?: string };
      if (msg.type === 'sync:request') {
        const res: WSServerMessage = {
          type: 'sync:init',
          regionId: activeRegionId,
          incidents,
          liveStreamEnabled,
          connectedClients: getConnectedCount(),
        };
        socket.send(JSON.stringify(res));
      }
    } catch {
      // Ignore malformed client frames
    }
  });
});

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    regionId: activeRegionId,
    connectedClients: getConnectedCount(),
    incidentCount: incidents.length,
    liveStreamEnabled,
  });
});

app.get('/api/incidents', (_req, res) => {
  res.json({
    regionId: activeRegionId,
    incidents,
    liveStreamEnabled,
    connectedClients: getConnectedCount(),
  });
});

app.post('/api/region', (req, res) => {
  const body = (req.body ?? {}) as { regionId?: unknown };
  if (!isValidRegionId(body.regionId)) {
    res.status(400).json({ error: 'Unsupported region identifier.' });
    return;
  }
  activeRegionId = body.regionId;
  templateIndex = 0;
  incidents = getRegionConfig(activeRegionId).createIncidents();
  broadcast({
    type: 'sync:init',
    regionId: activeRegionId,
    incidents,
    liveStreamEnabled,
    connectedClients: getConnectedCount(),
  });
  res.json({ ok: true, regionId: activeRegionId, incidents });
});

app.post('/api/incidents', (req, res) => {
  const validation = validateNewIncidentPayload(req.body);
  if (!validation.valid) {
    res.status(400).json({ error: 'Validation failed', errors: validation.errors });
    return;
  }

  const nowIso = new Date().toISOString();
  const data = validation.data;
  const created: Incident = {
    id: `INC-${nextIdCounter++}`,
    title: data.title,
    type: data.type,
    severity: data.severity,
    status: 'active',
    corridor: data.corridor,
    locationName: data.locationName,
    coordinates: data.coordinates,
    lanesAffected: data.lanesAffected,
    totalLanes: data.totalLanes ?? Math.max(data.lanesAffected, 4),
    reportedAt: nowIso,
    updatedAt: nowIso,
    estimatedClearanceMinutes:
      data.severity === 'critical' ? 45 : data.severity === 'major' ? 30 : 15,
    responderUnit: 'Dispatch Pending Assignment',
    description:
      data.description && data.description.length > 0
        ? data.description
        : `${data.lanesAffected} lane(s) affected on ${data.corridor} near ${data.locationName}.`,
    verifiedReports: 1,
    timeline: [
      {
        timestamp: nowIso,
        message: 'Incident reported and broadcast to regional dispatch',
        actor: 'Field / App Report',
      },
    ],
  };

  incidents = [created, ...incidents].slice(0, 100);
  broadcast({
    type: 'incident:created',
    incident: created,
    connectedClients: getConnectedCount(),
  });

  res.status(201).json({ incident: created });
});

app.patch('/api/incidents/:id', (req, res) => {
  const { id } = req.params;
  const idx = incidents.findIndex((item) => item.id === id);
  if (idx === -1) {
    res.status(404).json({ error: 'Incident not found' });
    return;
  }

  const body = (req.body ?? {}) as {
    status?: IncidentStatus;
    severity?: IncidentSeverity;
    responderUnit?: string;
    estimatedClearanceMinutes?: number | null;
    note?: string;
  };

  const validStatuses: IncidentStatus[] = ['active', 'responding', 'cleared'];
  const validSeverities: IncidentSeverity[] = ['critical', 'major', 'minor'];

  const current = incidents[idx];
  const nowIso = new Date().toISOString();

  const nextStatus =
    body.status && validStatuses.includes(body.status) ? body.status : current.status;
  const nextSeverity =
    body.severity && validSeverities.includes(body.severity)
      ? body.severity
      : current.severity;

  const statusChanged = nextStatus !== current.status;
  const severityChanged = nextSeverity !== current.severity;

  const timelineMessages: string[] = [];
  if (statusChanged) {
    timelineMessages.push(`Status updated to ${nextStatus}`);
  }
  if (severityChanged) {
    timelineMessages.push(`Severity changed to ${nextSeverity}`);
  }
  if (typeof body.note === 'string' && body.note.trim().length > 0) {
    timelineMessages.push(body.note.trim().slice(0, 280));
  }

  const updated: Incident = {
    ...current,
    status: nextStatus,
    severity: nextSeverity,
    responderUnit:
      typeof body.responderUnit === 'string' && body.responderUnit.trim().length > 0
        ? body.responderUnit.trim().slice(0, 100)
        : nextStatus === 'responding' &&
            current.responderUnit === 'Dispatch Pending Assignment'
          ? 'Traffic Patrol · Unit 11'
          : current.responderUnit,
    estimatedClearanceMinutes:
      nextStatus === 'cleared'
        ? null
        : body.estimatedClearanceMinutes === null
          ? null
          : typeof body.estimatedClearanceMinutes === 'number' &&
              Number.isFinite(body.estimatedClearanceMinutes) &&
              body.estimatedClearanceMinutes >= 0 &&
              body.estimatedClearanceMinutes <= 1440
            ? Math.round(body.estimatedClearanceMinutes)
            : current.estimatedClearanceMinutes,
    updatedAt: nowIso,
    timeline:
      timelineMessages.length > 0
        ? [
            ...current.timeline,
            {
              timestamp: nowIso,
              message: timelineMessages.join(' · '),
              actor: 'Dispatch Operator',
            },
          ]
        : current.timeline,
  };

  incidents = incidents.map((item, i) => (i === idx ? updated : item));
  broadcast({
    type: 'incident:updated',
    incident: updated,
    connectedClients: getConnectedCount(),
  });

  res.json({ incident: updated });
});

app.post('/api/incidents/:id/verify', (req, res) => {
  const { id } = req.params;
  const idx = incidents.findIndex((item) => item.id === id);
  if (idx === -1) {
    res.status(404).json({ error: 'Incident not found' });
    return;
  }

  const current = incidents[idx];
  const nowIso = new Date().toISOString();
  const updated: Incident = {
    ...current,
    verifiedReports: current.verifiedReports + 1,
    updatedAt: nowIso,
    timeline: [
      ...current.timeline,
      {
        timestamp: nowIso,
        message: `Verified on-scene sighting (#${current.verifiedReports + 1})`,
        actor: 'Commuter Confirmation',
      },
    ],
  };

  incidents = incidents.map((item, i) => (i === idx ? updated : item));
  broadcast({
    type: 'incident:updated',
    incident: updated,
    connectedClients: getConnectedCount(),
  });

  res.json({ incident: updated });
});

app.post('/api/stream/toggle', (req, res) => {
  const body = (req.body ?? {}) as { enabled?: boolean };
  liveStreamEnabled =
    typeof body.enabled === 'boolean' ? body.enabled : !liveStreamEnabled;
  syncStreamTimer();

  broadcast({
    type: 'stream:status',
    liveStreamEnabled,
    connectedClients: getConnectedCount(),
  });

  res.json({ liveStreamEnabled });
});

app.post('/api/stream/emit', (_req, res) => {
  const incident = emitLiveDispatchIncident();
  res.status(201).json({ incident });
});

app.post('/api/incidents/reset', (_req, res) => {
  templateIndex = 0;
  incidents = getRegionConfig(activeRegionId).createIncidents();
  liveStreamEnabled = false;
  syncStreamTimer();
  broadcast({
    type: 'sync:init',
    regionId: activeRegionId,
    incidents,
    liveStreamEnabled,
    connectedClients: getConnectedCount(),
  });
  res.json({ ok: true, regionId: activeRegionId, incidents });
});

// Graph-theory evasion routing endpoint
app.get('/api/route', (req, res) => {
  const originId = typeof req.query.origin === 'string' ? req.query.origin.trim() : '';
  const destinationId =
    typeof req.query.destination === 'string' ? req.query.destination.trim() : '';
  const avoidBlocked = req.query.avoidBlocked !== 'false';
  const regionParam = isValidRegionId(req.query.region) ? req.query.region : activeRegionId;

  const result = computeEvasionRoute(originId, destinationId, incidents, {
    avoidBlocked,
    regionId: regionParam,
  });
  if (!result) {
    res.status(400).json({ error: 'Select distinct valid origin and destination nodes.' });
    return;
  }
  res.json({ route: result });
});

// Gemini Decisions API ("Sort, score & decide") endpoint
const ALLOWED_IMAGE_MIME = new Set(['image/jpeg', 'image/png', 'image/webp']);
const ALLOWED_AUDIO_MIME = new Set([
  'audio/wav',
  'audio/mp3',
  'audio/mpeg',
  'audio/webm',
  'audio/ogg',
]);

app.post('/api/triage', async (req, res) => {
  try {
    const body = (req.body ?? {}) as {
      text?: unknown;
      corridor?: unknown;
      imageBase64?: unknown;
      imageMimeType?: unknown;
      audioBase64?: unknown;
      audioMimeType?: unknown;
    };

    const text = typeof body.text === 'string' ? body.text.trim().slice(0, 4000) : '';
    const corridor =
      typeof body.corridor === 'string' ? body.corridor.trim().slice(0, 80) : '';
    const imageBase64 =
      typeof body.imageBase64 === 'string' ? body.imageBase64.trim() : '';
    const imageMimeType =
      typeof body.imageMimeType === 'string' ? body.imageMimeType.trim() : 'image/jpeg';
    const audioBase64 =
      typeof body.audioBase64 === 'string' ? body.audioBase64.trim() : '';
    const audioMimeType =
      typeof body.audioMimeType === 'string' ? body.audioMimeType.trim() : 'audio/mp3';

    if (!text && !imageBase64 && !audioBase64) {
      res.status(400).json({
        error: 'Provide incident text, a scene photo, or a dispatch audio clip to evaluate.',
      });
      return;
    }

    if (imageBase64 && !ALLOWED_IMAGE_MIME.has(imageMimeType)) {
      res.status(400).json({
        error: 'Unsupported image format. Upload JPEG, PNG, or WebP.',
      });
      return;
    }

    if (audioBase64 && !ALLOWED_AUDIO_MIME.has(audioMimeType)) {
      res.status(400).json({
        error: 'Unsupported audio format. Upload WAV, MP3, WebM, or OGG.',
      });
      return;
    }

    const inputBlocks: Array<
      | { type: 'text'; text: string }
      | { type: 'image'; data: string; mime_type: string; resolution: 'medium' }
      | { type: 'audio'; data: string; mime_type: string }
    > = [];

    const contextPayload = {
      reportText: text || '(No text provided; inspect attached media.)',
      corridor: corridor || `${getRegionConfig(activeRegionId).name} Network`,
    };
    inputBlocks.push({
      type: 'text',
      text: `${JSON.stringify(contextPayload)}\n`,
    });

    if (imageBase64) {
      inputBlocks.push({
        type: 'image',
        data: imageBase64,
        mime_type: imageMimeType,
        resolution: 'medium',
      });
    }

    if (audioBase64) {
      inputBlocks.push({
        type: 'audio',
        data: audioBase64,
        mime_type: audioMimeType,
      });
    }

    const modeCount = (text ? 1 : 0) + (imageBase64 ? 1 : 0) + (audioBase64 ? 1 : 0);
    const inputMode: TriageInputMode =
      modeCount > 1 ? 'multimodal' : imageBase64 ? 'image' : audioBase64 ? 'audio' : 'text';

    const decisionsAi = getDecisionsClient();
    const severityRubric = [
      'Minor: shoulder or single-lane issue with minimal disruption (<15 min clearance).',
      'Major: 1-2 active travel lanes obstructed, vehicle fire, medical staging, or significant delay.',
      'Critical: multi-lane blockage, overturned commercial truck, bridge/tunnel closure, or severe crash.',
    ];

    const result = await decisionsAi.decisions.create({
      model: 'gemini-decision-1',
      input: inputBlocks,
      questions: {
        is_traffic_hazard: {
          type: 'noul',
          instructions:
            'Does the submitted text, image, or audio describe or depict a real traffic incident, crash, debris hazard, fire, flooding, lane closure, or roadway medical event?',
          criteria: {
            true_description:
              'Real roadway crash, stalled blocking vehicle, debris, fire, flood, signal outage, or EMS staging.',
            false_description:
              'Unrelated conversation, spam, normal clear traffic, or off-topic content.',
          },
        },
        incident_category: {
          type: 'choice',
          instructions: 'Classify the traffic incident into the closest operational category.',
          criteria: {
            collision: 'Vehicle crash, spinout, rear-end impact, or overturned truck.',
            hazard: 'Road debris, fallen tree limb, stalled vehicle, or loose cargo.',
            closure: 'Bridge/lane closure, signal outage, flooding, or emergency roadwork.',
            vehicle_fire: 'Vehicle smoke, engine fire, or roadside brush ignition.',
            medical: 'Medical emergency involving a driver, passenger, or transit coach.',
          },
        },
        dispatch_priority: {
          type: 'choice',
          instructions:
            'Select the optimal dispatch escalation unit based on life-safety risk and lane impact.',
          criteria: {
            immediate_ems: 'Life-safety hazard, fire, medical emergency, or severe multi-car crash.',
            highway_patrol: 'Lane-blocking crash, spinout, or traffic direction needed.',
            caltrans_maintenance: 'Debris removal, drainage pump, guardrail repair, or signal crew.',
            monitor_only: 'Cleared or shoulder-only incident requiring observation only.',
          },
        },
        severity_rubric: {
          type: 'score',
          instructions: 'Score the operational traffic severity on this ordered 3-level rubric.',
          criteria: severityRubric,
        },
      },
    });

    const answers = result.answers;
    if (!answers) {
      res.status(400).json({
        error: 'Decisions API did not return answers for this input (content may have been filtered).',
      });
      return;
    }

    const hazardAns = answers.is_traffic_hazard;
    const catAns = answers.incident_category;
    const priAns = answers.dispatch_priority;
    const sevAns = answers.severity_rubric;

    const hazardProbability = hazardAns?.type === 'noul' ? hazardAns.noul : 0.5;
    const hazardConfidence = hazardAns?.type === 'noul' ? hazardAns.confidence : 0.5;
    const isTrafficHazard = hazardProbability >= 0.5;

    const validCategories: IncidentType[] = [
      'collision',
      'hazard',
      'closure',
      'vehicle_fire',
      'medical',
    ];
    const incidentCategory: IncidentType =
      catAns?.type === 'choice' && validCategories.includes(catAns.choice as IncidentType)
        ? (catAns.choice as IncidentType)
        : 'hazard';

    const validPriorities: DispatchPriority[] = [
      'immediate_ems',
      'highway_patrol',
      'caltrans_maintenance',
      'monitor_only',
    ];
    const dispatchPriority: DispatchPriority =
      priAns?.type === 'choice' &&
      validPriorities.includes(priAns.choice as DispatchPriority)
        ? (priAns.choice as DispatchPriority)
        : 'highway_patrol';

    const rawScore = sevAns?.type === 'score' ? sevAns.score : 1;
    const severity: IncidentSeverity =
      rawScore >= 1.45 ? 'critical' : rawScore >= 0.65 ? 'major' : 'minor';
    const normalizedScore = Number(((rawScore / 2) * 3).toFixed(2));

    const evaluation: TriageEvaluationResult = {
      summary: text
        ? text.slice(0, 380)
        : `Multimodal ${inputMode} assessment (${corridor || 'Regional'})`,
      inputMode,
      isTrafficHazard,
      hazardProbability: Number(hazardProbability.toFixed(4)),
      hazardConfidence: Number(hazardConfidence.toFixed(4)),
      incidentCategory,
      categoryConfidence:
        catAns?.type === 'choice' ? Number(catAns.confidence.toFixed(4)) : 0,
      categoryProbabilities: catAns?.type === 'choice' ? catAns.probabilities : {},
      dispatchPriority,
      dispatchConfidence:
        priAns?.type === 'choice' ? Number(priAns.confidence.toFixed(4)) : 0,
      dispatchProbabilities: priAns?.type === 'choice' ? priAns.probabilities : {},
      severity,
      severityScore: normalizedScore,
      severityRawScore: Number(rawScore.toFixed(3)),
      severityConfidence:
        sevAns?.type === 'score' ? Number(sevAns.confidence.toFixed(4)) : 0,
      severityProbabilities: sevAns?.type === 'score' ? sevAns.probabilities : {},
      evaluatedAt: new Date().toISOString(),
    };

    res.json({ evaluation });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Decisions API evaluation failed.';
    const status =
      message.includes('not configured')
        ? 503
        : message.includes('403') || message.includes('PERMISSION_DENIED')
          ? 403
          : message.includes('429') || message.includes('RESOURCE_EXHAUSTED')
            ? 429
            : 500;
    res.status(status).json({ error: message });
  }
});

// Gemini Deep Research Agent endpoints
app.post('/api/research', async (req, res) => {
  try {
    const body = (req.body ?? {}) as {
      prompt?: unknown;
      corridor?: unknown;
      includeActiveIncidents?: unknown;
    };
    const prompt = typeof body.prompt === 'string' ? body.prompt.trim().slice(0, 600) : '';
    const activeRegion = getRegionConfig(activeRegionId);
    const corridor =
      typeof body.corridor === 'string' && body.corridor.trim()
        ? body.corridor.trim().slice(0, 80)
        : activeRegion.name;

    if (prompt.length < 5) {
      res.status(400).json({ error: 'Enter a research question (at least 5 characters).' });
      return;
    }

    const activeSnapshot = incidents
      .filter((i) => i.status !== 'cleared')
      .slice(0, 6)
      .map((i) => ({
        id: i.id,
        corridor: i.corridor,
        severity: i.severity,
        type: i.type,
        lanesAffected: i.lanesAffected,
        locationName: i.locationName,
      }));

    const fullInput = [
      `Global Traffic Operations & Corridor Safety Research Request (${activeRegion.name} / ${corridor}):`,
      prompt,
      body.includeActiveIncidents !== false
        ? `\nCurrent Active Regional Incidents Context:\n${JSON.stringify(activeSnapshot)}`
        : '',
      `\nPlease investigate authoritative international and national transportation authorities (such as National Highways / TfL, national ministries of transport, FHWA / DOT, municipal traffic management centers, and emergency dispatch standards), and compile a structured, well-cited briefing with:\n1. Executive Summary\n2. Corridor Risk & Incident Mitigation Analysis\n3. Detour / Emergency Response Recommendations\n4. Cited Sources`,
    ]
      .filter(Boolean)
      .join('\n');

    const ai = getGeminiClient();
    const interaction = await ai.interactions.create({
      agent: 'deep-research-preview-04-2026',
      input: fullInput,
      background: true,
      agent_config: {
        type: 'deep-research',
        thinking_summaries: 'auto',
      },
    });

    res.status(202).json({
      interactionId: interaction.id,
      status: interaction.status ?? 'in_progress',
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to start Deep Research.';
    const status =
      message.includes('not configured')
        ? 503
        : message.includes('403') || message.includes('PERMISSION_DENIED')
          ? 403
          : message.includes('429') || message.includes('RESOURCE_EXHAUSTED')
            ? 429
            : 500;
    res.status(status).json({ error: message });
  }
});

app.get('/api/research/:id', async (req, res) => {
  try {
    const id = req.params.id?.trim() ?? '';
    if (!/^[a-zA-Z0-9_\-]+$/.test(id)) {
      res.status(400).json({ error: 'Invalid interaction ID.' });
      return;
    }

    const ai = getGeminiClient();
    const interaction = await ai.interactions.get(id);

    const progressSteps: ResearchProgressStep[] = [];
    let fullReport = '';

    const steps = Array.isArray(interaction.steps) ? interaction.steps : [];
    steps.forEach((step, idx) => {
      if (step.type === 'thought') {
        const summaryParts = Array.isArray(step.summary) ? step.summary : [];
        const text = summaryParts
          .map((c) => (c && typeof c === 'object' && 'text' in c ? String(c.text ?? '') : ''))
          .join('');
        if (text.trim()) {
          progressSteps.push({
            id: `thought-${idx}`,
            kind: 'thought',
            label: 'Reasoning',
            detail: text.trim(),
          });
        }
      } else if (step.type === 'google_search_call') {
        const args = step.arguments as { queries?: unknown } | undefined;
        const queries = Array.isArray(args?.queries) ? args.queries.join(', ') : '';
        progressSteps.push({
          id: `search-${idx}`,
          kind: 'search',
          label: 'Web Search',
          detail: queries || 'Searching public transportation & safety sources',
        });
      } else if (step.type === 'url_context_call') {
        const args = step.arguments as { urls?: unknown } | undefined;
        const urls = Array.isArray(args?.urls) ? args.urls.join(', ') : '';
        progressSteps.push({
          id: `url-${idx}`,
          kind: 'url',
          label: 'Reading Source',
          detail: urls || 'Inspecting cited reference page',
        });
      } else if (step.type === 'code_execution_result') {
        const detailText =
          typeof step.result === 'string'
            ? step.result.slice(0, 180)
            : 'Processed structured data';
        progressSteps.push({
          id: `code-${idx}`,
          kind: 'code',
          label: 'Analysis',
          detail: detailText,
        });
      } else if (step.type === 'model_output') {
        const contentList = Array.isArray(step.content) ? step.content : [];
        for (const item of contentList) {
          if (item && item.type === 'text' && typeof item.text === 'string') {
            fullReport += item.text;
          }
        }
        progressSteps.push({
          id: `out-${idx}`,
          kind: 'output',
          label: 'Compiled Section',
          detail: `Drafted report block (${fullReport.length} chars)`,
        });
      }
    });

    res.json({
      interactionId: interaction.id,
      status: interaction.status ?? 'in_progress',
      steps: progressSteps,
      reportMarkdown: fullReport,
      error:
        typeof (interaction as { error?: unknown }).error === 'string'
          ? (interaction as { error?: string }).error
          : undefined,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to poll Deep Research.';
    const status =
      message.includes('403') || message.includes('PERMISSION_DENIED')
        ? 403
        : message.includes('429') || message.includes('RESOURCE_EXHAUSTED')
          ? 429
          : 500;
    res.status(status).json({ error: message });
  }
});

// LLM Road Accessibility Prompter endpoint
app.post('/api/accessibility/analyze', async (req, res) => {
  try {
    const validation = validateAccessibilityPromptPayload(req.body, activeRegionId);
    if (!validation.valid) {
      res.status(400).json({ error: validation.error });
      return;
    }

    const { prompt, vehicleProfile, regionId, originId, destinationId, history } =
      validation.data;
    const regionConfig = getRegionConfig(regionId);
    const evaluatedEdges = evaluateRoadGraphEdges(incidents, regionId);
    const activeRoute =
      originId && destinationId && originId !== destinationId
        ? computeEvasionRoute(originId, destinationId, incidents, {
            avoidBlocked: true,
            regionId,
          })
        : null;
    const snapshot = buildRoadNetworkSnapshot(
      incidents,
      evaluatedEdges,
      activeRoute,
      regionId,
    );

    const historyText =
      history.length > 0
        ? `\nRecent Conversation History:\n${history
            .map((h) => `${h.role === 'user' ? 'Operator' : 'Analyst'}: ${h.text}`)
            .join('\n')}\n`
        : '';

    const fullPrompt = [
      `Active Monitored Region: ${regionConfig.name} (${regionConfig.country})`,
      `Vehicle / Mobility Profile: ${VEHICLE_PROFILE_LABELS[vehicleProfile]} (${vehicleProfile})`,
      `Live Regional Road Graph & Active Incident Telemetry (JSON):\n${JSON.stringify(snapshot)}`,
      historyText,
      `User Road Accessibility Question:\n${prompt}`,
    ]
      .filter(Boolean)
      .join('\n\n');

    const ai = getGeminiClient();
    const requestPayload = {
      model: 'gemini-4-hydrogen',
      contents: fullPrompt,
      config: {
        systemInstruction:
          `You are a global transportation operations & road accessibility analyst. Currently active map telemetry is for ${regionConfig.name} (${regionConfig.country}). ` +
          'When the user asks about the active region, analyze corridor accessibility strictly using the provided live road graph edges (open/delayed/congested/blocked), active incidents, and selected vehicle profile ' +
          '(emergency vehicle clearance & bypass priority, commercial freight/HGV height & lane restrictions, ADA/paratransit curb/step-free shuttle access, or passenger routing), citing exact corridor names and incident IDs from the telemetry. ' +
          'If the user asks about a city or highway outside the active telemetry (e.g., Lagos, Nairobi, Delhi, Mumbai, London, Tokyo, Paris, Toronto, Sydney, São Paulo, etc.), still provide a clear, practical, structured road accessibility and vehicle-profile assessment tailored to that city/corridor while noting that live sensor telemetry is currently scoped to ' +
          `${regionConfig.shortName}. ` +
          'Whenever the user asks about access between two places matching the active region telemetry `nodes[]`, ALWAYS populate applyOriginId and applyDestinationId with exact node IDs from `nodes[]` so the user can apply the route directly on the live map.',
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            overallRating: {
              type: Type.STRING,
              description:
                'One of: "accessible", "caution", "restricted", or "severed".',
            },
            accessibilityScore: {
              type: Type.INTEGER,
              description: 'Integer 0 to 100 representing current road accessibility (100 = fully open).',
            },
            headline: {
              type: Type.STRING,
              description: 'Short 1-sentence verdict summarizing corridor accessibility.',
            },
            analysis: {
              type: Type.STRING,
              description:
                'Clear 2-4 sentence operational assessment referencing live corridors, lane closures, and profile-specific impacts.',
            },
            recommendedDetour: {
              type: Type.STRING,
              description: 'Best accessible corridor sequence or bypass strategy.',
            },
            corridorAssessments: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  corridor: { type: Type.STRING },
                  status: {
                    type: Type.STRING,
                    description: 'One of: "open", "delayed", "congested", "blocked".',
                  },
                  note: { type: Type.STRING },
                },
                required: ['corridor', 'status', 'note'],
              },
            },
            precautions: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            applyOriginId: {
              type: Type.STRING,
              description: 'Optional exact node ID from telemetry nodes[] for map origin.',
            },
            applyDestinationId: {
              type: Type.STRING,
              description: 'Optional exact node ID from telemetry nodes[] for map destination.',
            },
          },
          required: [
            'overallRating',
            'accessibilityScore',
            'headline',
            'analysis',
            'recommendedDetour',
            'corridorAssessments',
            'precautions',
          ],
        },
      },
    };

    let response;
    const retryDelays = [600, 1400];
    for (let attempt = 0; attempt <= retryDelays.length; attempt += 1) {
      try {
        response = await ai.models.generateContent(requestPayload);
        break;
      } catch (retryErr) {
        const msg = retryErr instanceof Error ? retryErr.message : '';
        const isTransient503 =
          msg.includes('503') || msg.includes('UNAVAILABLE') || msg.includes('high demand');
        if (!isTransient503 || attempt === retryDelays.length) {
          throw retryErr;
        }
        await new Promise((r) => setTimeout(r, retryDelays[attempt]));
      }
    }

    const rawText = (response?.text ?? '{}').trim();
    const parsed = JSON.parse(rawText) as unknown;
    const result = normalizeAccessibilityAnalysis(parsed, {
      prompt,
      vehicleProfile,
      regionId,
    });

    res.json({ analysis: result });
  } catch (err) {
    let message =
      err instanceof Error ? err.message : 'Road accessibility analysis failed.';
    try {
      const parsedErr = JSON.parse(message) as { error?: { message?: string } };
      if (parsedErr?.error?.message) {
        message = parsedErr.error.message;
      }
    } catch {
      // keep raw message when not JSON
    }
    const status =
      message.includes('not configured') ||
      message.includes('503') ||
      message.includes('UNAVAILABLE') ||
      message.includes('high demand')
        ? 503
        : message.includes('403') || message.includes('PERMISSION_DENIED')
          ? 403
          : message.includes('429') || message.includes('RESOURCE_EXHAUSTED')
            ? 429
            : 500;
    res.status(status).json({ error: message });
  }
});

async function startServer() {
  if (!IS_PROD) {
    app.get('/@vite/client', (_req, res) => {
      res.type('application/javascript').send(`
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    accept() {},
    dispose() {},
    prune() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
    data: {},
  };
}
export function injectQuery(id) {
  return id;
}
export class ErrorOverlay {
  constructor() {}
}
`);
    });
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`RoadWatch server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
