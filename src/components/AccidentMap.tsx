import React, { useEffect, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import { Compass, Globe, Layers, LocateFixed, Maximize2, Minus, Plus } from 'lucide-react';
import type { Incident } from '../types/incident';
import { incidentsToGeoJSON } from '../utils/incidents';
import {
  roadGraphToGeoJSON,
  type EvaluatedGraphEdge,
  type EvasionRouteResult,
} from '../utils/roadGraph';

interface AccidentMapProps {
  incidents: Incident[];
  selectedIncidentId: string | null;
  onSelectIncident: (id: string) => void;
  mapTheme: 'light' | 'dark';
  onToggleMapTheme: () => void;
  pickingLocation?: boolean;
  pickedCoordinates?: [number, number] | null;
  onPickCoordinates?: (coords: [number, number]) => void;
  compact?: boolean;
  evaluatedEdges?: EvaluatedGraphEdge[];
  evasionRoute?: EvasionRouteResult | null;
  showGraphNetwork?: boolean;
  regionCenter?: [number, number];
  regionZoom?: number;
}

const DEFAULT_CENTER: [number, number] = [-0.075, 51.505];
const DEFAULT_ZOOM = 10.3;
const DEFAULT_3D_PITCH = 50;
const DEFAULT_3D_BEARING = -16;
const GLOBE_ORBIT_PITCH = 8;

maplibregl.setWorkerUrl('/maplibre-gl-worker.mjs');

function getMapStyleUrl(theme: 'light' | 'dark'): string {
  return theme === 'dark'
    ? 'https://tiles.openfreemap.org/styles/dark'
    : 'https://tiles.openfreemap.org/styles/positron';
}

export const AccidentMap: React.FC<AccidentMapProps> = ({
  incidents,
  selectedIncidentId,
  onSelectIncident,
  mapTheme,
  onToggleMapTheme,
  pickingLocation = false,
  pickedCoordinates = null,
  onPickCoordinates,
  compact = false,
  evaluatedEdges = [],
  evasionRoute = null,
  showGraphNetwork = true,
  regionCenter = DEFAULT_CENTER,
  regionZoom = DEFAULT_ZOOM,
}) => {
  const [is3D, setIs3D] = useState(true);
  const [isGlobeOrbit, setIsGlobeOrbit] = useState(true);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const pickMarkerRef = useRef<maplibregl.Marker | null>(null);
  const styleReadyRef = useRef(false);

  const is3DRef = useRef(is3D);
  is3DRef.current = is3D;
  const isGlobeOrbitRef = useRef(isGlobeOrbit);
  isGlobeOrbitRef.current = isGlobeOrbit;
  const compactRef = useRef(compact);
  compactRef.current = compact;
  const mapThemeRef = useRef(mapTheme);
  mapThemeRef.current = mapTheme;
  const incidentsRef = useRef(incidents);
  incidentsRef.current = incidents;
  const selectedIdRef = useRef(selectedIncidentId);
  selectedIdRef.current = selectedIncidentId;
  const onSelectRef = useRef(onSelectIncident);
  onSelectRef.current = onSelectIncident;
  const pickingRef = useRef(pickingLocation);
  pickingRef.current = pickingLocation;
  const onPickRef = useRef(onPickCoordinates);
  onPickRef.current = onPickCoordinates;
  const edgesRef = useRef(evaluatedEdges);
  edgesRef.current = evaluatedEdges;
  const routeRef = useRef(evasionRoute);
  routeRef.current = evasionRoute;
  const showGraphRef = useRef(showGraphNetwork);
  showGraphRef.current = showGraphNetwork;
  const regionZoomRef = useRef(regionZoom);
  regionZoomRef.current = regionZoom;
  const prevFlyToIdRef = useRef<string | null>(null);

  const getGlobeOrbitZoom = () => (compactRef.current ? 1.42 : 2.05);

  const ensure3DLayers = (map: maplibregl.Map) => {
    const enabled = is3DRef.current;
    const theme = mapThemeRef.current;

    try {
      if (typeof map.setProjection === 'function') {
        map.setProjection({ type: enabled ? 'globe' : 'mercator' });
      }
    } catch {
      // Ignore if current style omits projection support
    }

    try {
      if (typeof map.setSky === 'function') {
        if (enabled) {
          map.setSky(
            theme === 'dark'
              ? {
                  'sky-color': '#050b16',
                  'horizon-color': '#1e293b',
                  'fog-color': '#0f172a',
                  'sky-horizon-blend': 0.55,
                  'horizon-fog-blend': 0.7,
                  'fog-ground-blend': 0.35,
                  'atmosphere-blend': [
                    'interpolate',
                    ['linear'],
                    ['zoom'],
                    0,
                    1,
                    5,
                    1,
                    7,
                    0,
                  ],
                }
              : {
                  'sky-color': [
                    'interpolate',
                    ['linear'],
                    ['zoom'],
                    4,
                    '#091020',
                    7,
                    '#93c5fd',
                  ],
                  'horizon-color': [
                    'interpolate',
                    ['linear'],
                    ['zoom'],
                    4,
                    '#38bdf8',
                    7,
                    '#e2e8f0',
                  ],
                  'fog-color': '#f1f5f9',
                  'sky-horizon-blend': 0.6,
                  'horizon-fog-blend': 0.65,
                  'fog-ground-blend': 0.3,
                  'atmosphere-blend': [
                    'interpolate',
                    ['linear'],
                    ['zoom'],
                    0,
                    1,
                    5,
                    1,
                    7,
                    0,
                  ],
                },
          );
        } else {
          map.setSky({});
        }
      }
    } catch {
      // Ignore if current style omits sky support
    }

    try {
      map.setLight({
        anchor: 'viewport',
        color: theme === 'dark' ? '#cbd5e1' : '#ffffff',
        intensity: theme === 'dark' ? 0.38 : 0.45,
        position: [1.35, 195, 35],
      });
    } catch {
      // Ignore if light cannot be applied
    }

    const style = map.getStyle();
    const sources = style?.sources ?? {};
    const vectorSourceId =
      'openmaptiles' in sources
        ? 'openmaptiles'
        : Object.keys(sources).find((key) => sources[key]?.type === 'vector');

    if (!vectorSourceId) return;

    const layers = style?.layers ?? [];
    const existingBuildingLayer = layers.find(
      (layer) => 'source-layer' in layer && layer['source-layer'] === 'building',
    );
    const buildingSourceLayer =
      existingBuildingLayer && 'source-layer' in existingBuildingLayer
        ? (existingBuildingLayer['source-layer'] as string)
        : 'building';

    const buildingColors =
      theme === 'dark'
        ? ([
            'interpolate',
            ['linear'],
            ['coalesce', ['get', 'render_height'], ['get', 'height'], 12],
            0,
            '#1e293b',
            40,
            '#334155',
            120,
            '#475569',
          ] as maplibregl.ExpressionSpecification)
        : ([
            'interpolate',
            ['linear'],
            ['coalesce', ['get', 'render_height'], ['get', 'height'], 12],
            0,
            '#dbe3ec',
            40,
            '#cbd5e1',
            120,
            '#94a3b8',
          ] as maplibregl.ExpressionSpecification);

    if (!map.getLayer('3d-buildings')) {
      const firstLabelLayerId = layers.find(
        (layer) =>
          layer.type === 'symbol' &&
          Boolean((layer.layout as Record<string, unknown> | undefined)?.['text-field']),
      )?.id;
      const beforeLayerId = map.getLayer('road-network-clear')
        ? 'road-network-clear'
        : firstLabelLayerId;

      map.addLayer(
        {
          id: '3d-buildings',
          type: 'fill-extrusion',
          source: vectorSourceId,
          'source-layer': buildingSourceLayer,
          minzoom: 12.5,
          layout: {
            visibility: enabled ? 'visible' : 'none',
          },
          paint: {
            'fill-extrusion-color': buildingColors,
            'fill-extrusion-height': [
              'interpolate',
              ['linear'],
              ['zoom'],
              12.5,
              0,
              13.5,
              ['coalesce', ['get', 'render_height'], ['get', 'height'], 12],
            ],
            'fill-extrusion-base': [
              'interpolate',
              ['linear'],
              ['zoom'],
              12.5,
              0,
              13.5,
              ['coalesce', ['get', 'render_min_height'], ['get', 'min_height'], 0],
            ],
            'fill-extrusion-opacity': enabled ? (theme === 'dark' ? 0.82 : 0.78) : 0,
            'fill-extrusion-vertical-gradient': true,
          },
        },
        beforeLayerId,
      );
    } else {
      map.setLayoutProperty('3d-buildings', 'visibility', enabled ? 'visible' : 'none');
      map.setPaintProperty('3d-buildings', 'fill-extrusion-color', buildingColors);
      map.setPaintProperty(
        '3d-buildings',
        'fill-extrusion-opacity',
        enabled ? (theme === 'dark' ? 0.82 : 0.78) : 0,
      );
    }
  };

  const ensureGraphLayers = (map: maplibregl.Map) => {
    const theme = mapThemeRef.current;
    const graphData = roadGraphToGeoJSON(
      showGraphRef.current ? edgesRef.current : [],
      routeRef.current,
    );

    if (!map.getSource('road-network')) {
      map.addSource('road-network', {
        type: 'geojson',
        data: graphData.network,
      });
    } else {
      (map.getSource('road-network') as maplibregl.GeoJSONSource).setData(
        graphData.network,
      );
    }

    if (!map.getSource('evasion-routes')) {
      map.addSource('evasion-routes', {
        type: 'geojson',
        data: graphData.routes,
      });
    } else {
      (map.getSource('evasion-routes') as maplibregl.GeoJSONSource).setData(
        graphData.routes,
      );
    }

    if (!map.getSource('route-endpoints')) {
      map.addSource('route-endpoints', {
        type: 'geojson',
        data: graphData.endpoints,
      });
    } else {
      (map.getSource('route-endpoints') as maplibregl.GeoJSONSource).setData(
        graphData.endpoints,
      );
    }

    const beforeIncidentLayer = map.getLayer('clusters') ? 'clusters' : undefined;

    if (!map.getLayer('road-network-clear')) {
      map.addLayer(
        {
          id: 'road-network-clear',
          type: 'line',
          source: 'road-network',
          filter: ['==', ['get', 'condition'], 'clear'],
          layout: { 'line-cap': 'round', 'line-join': 'round' },
          paint: {
            'line-color': '#64748b',
            'line-width': 2,
            'line-opacity': 0.25,
          },
        },
        beforeIncidentLayer,
      );
    }

    if (!map.getLayer('road-network-congested')) {
      map.addLayer(
        {
          id: 'road-network-congested',
          type: 'line',
          source: 'road-network',
          filter: ['in', ['get', 'condition'], ['literal', ['delayed', 'congested']]],
          layout: { 'line-cap': 'round', 'line-join': 'round' },
          paint: {
            'line-color': [
              'match',
              ['get', 'condition'],
              'congested',
              '#ea580c',
              '#f59e0b',
            ],
            'line-width': 4,
            'line-opacity': 0.72,
          },
        },
        beforeIncidentLayer,
      );
    }

    if (!map.getLayer('road-network-blocked')) {
      map.addLayer(
        {
          id: 'road-network-blocked',
          type: 'line',
          source: 'road-network',
          filter: ['==', ['get', 'condition'], 'blocked'],
          layout: { 'line-cap': 'round', 'line-join': 'round' },
          paint: {
            'line-color': '#dc2626',
            'line-width': 4.5,
            'line-opacity': 0.85,
            'line-dasharray': [2, 1.5],
          },
        },
        beforeIncidentLayer,
      );
    }

    if (!map.getLayer('evasion-route-baseline')) {
      map.addLayer(
        {
          id: 'evasion-route-baseline',
          type: 'line',
          source: 'evasion-routes',
          filter: ['==', ['get', 'kind'], 'baseline'],
          layout: { 'line-cap': 'round', 'line-join': 'round' },
          paint: {
            'line-color': '#475569',
            'line-width': 3,
            'line-opacity': 0.6,
            'line-dasharray': [1.5, 1.5],
          },
        },
        beforeIncidentLayer,
      );
    }

    if (!map.getLayer('evasion-route-casing')) {
      map.addLayer(
        {
          id: 'evasion-route-casing',
          type: 'line',
          source: 'evasion-routes',
          filter: ['!=', ['get', 'kind'], 'baseline'],
          layout: { 'line-cap': 'round', 'line-join': 'round' },
          paint: {
            'line-color': '#ffffff',
            'line-width': 8.5,
            'line-opacity': 0.9,
          },
        },
        beforeIncidentLayer,
      );
    }

    if (!map.getLayer('evasion-route-optimal')) {
      map.addLayer(
        {
          id: 'evasion-route-optimal',
          type: 'line',
          source: 'evasion-routes',
          filter: ['!=', ['get', 'kind'], 'baseline'],
          layout: { 'line-cap': 'round', 'line-join': 'round' },
          paint: {
            'line-color': [
              'match',
              ['get', 'kind'],
              'optimal',
              '#059669',
              '#d97706',
            ],
            'line-width': 5,
            'line-opacity': 0.96,
          },
        },
        beforeIncidentLayer,
      );
    }

    if (!map.getLayer('route-endpoint-circles')) {
      map.addLayer({
        id: 'route-endpoint-circles',
        type: 'circle',
        source: 'route-endpoints',
        paint: {
          'circle-radius': 8,
          'circle-color': [
            'match',
            ['get', 'role'],
            'origin',
            '#0f172a',
            '#059669',
          ],
          'circle-stroke-width': 2.5,
          'circle-stroke-color': '#ffffff',
        },
      });
    }

    if (!map.getLayer('route-endpoint-labels')) {
      map.addLayer({
        id: 'route-endpoint-labels',
        type: 'symbol',
        source: 'route-endpoints',
        layout: {
          'text-field': ['get', 'label'],
          'text-size': 11,
          'text-font': ['Noto Sans Bold'],
          'text-offset': [0, 1.35],
          'text-anchor': 'top',
        },
        paint: {
          'text-color': theme === 'dark' ? '#f8fafc' : '#0f172a',
          'text-halo-color': theme === 'dark' ? '#0f172a' : '#ffffff',
          'text-halo-width': 1.5,
        },
      });
    }
  };

  const ensureIncidentLayers = (map: maplibregl.Map) => {
    const geojson = incidentsToGeoJSON(incidentsRef.current);

    if (!map.getSource('incidents')) {
      map.addSource('incidents', {
        type: 'geojson',
        data: geojson,
        cluster: true,
        clusterMaxZoom: 12,
        clusterRadius: 42,
      });
    } else {
      const src = map.getSource('incidents') as maplibregl.GeoJSONSource;
      src.setData(geojson);
    }

    if (!map.getLayer('clusters')) {
      map.addLayer({
        id: 'clusters',
        type: 'circle',
        source: 'incidents',
        filter: ['has', 'point_count'],
        paint: {
          'circle-color': [
            'step',
            ['get', 'point_count'],
            '#1e293b',
            4,
            '#d97706',
            8,
            '#dc2626',
          ],
          'circle-radius': ['step', ['get', 'point_count'], 18, 4, 22, 8, 26],
          'circle-stroke-width': 2.5,
          'circle-stroke-color': '#ffffff',
        },
      });
    }

    if (!map.getLayer('cluster-count')) {
      map.addLayer({
        id: 'cluster-count',
        type: 'symbol',
        source: 'incidents',
        filter: ['has', 'point_count'],
        layout: {
          'text-field': ['get', 'point_count_abbreviated'],
          'text-size': 12,
          'text-font': ['Noto Sans Bold'],
        },
        paint: {
          'text-color': '#ffffff',
        },
      });
    }

    if (!map.getLayer('incident-halo')) {
      map.addLayer({
        id: 'incident-halo',
        type: 'circle',
        source: 'incidents',
        filter: ['all', ['!', ['has', 'point_count']], ['==', ['get', 'isCleared'], 0]],
        paint: {
          'circle-radius': [
            'match',
            ['get', 'severity'],
            'critical',
            18,
            'major',
            14,
            11,
          ],
          'circle-color': [
            'match',
            ['get', 'severity'],
            'critical',
            'rgba(220, 38, 38, 0.22)',
            'major',
            'rgba(217, 119, 6, 0.2)',
            'rgba(37, 99, 235, 0.16)',
          ],
        },
      });
    }

    if (!map.getLayer('incident-points')) {
      map.addLayer({
        id: 'incident-points',
        type: 'circle',
        source: 'incidents',
        filter: ['!', ['has', 'point_count']],
        paint: {
          'circle-color': [
            'case',
            ['==', ['get', 'isCleared'], 1],
            '#64748b',
            [
              'match',
              ['get', 'severity'],
              'critical',
              '#dc2626',
              'major',
              '#d97706',
              '#2563eb',
            ],
          ],
          'circle-radius': [
            'case',
            ['==', ['get', 'id'], selectedIdRef.current ?? ''],
            11,
            ['match', ['get', 'severity'], 'critical', 9, 'major', 8, 7],
          ],
          'circle-stroke-width': [
            'case',
            ['==', ['get', 'id'], selectedIdRef.current ?? ''],
            3,
            2,
          ],
          'circle-stroke-color': '#ffffff',
        },
      });
    }

    if (!map.getLayer('incident-selected-ring')) {
      map.addLayer({
        id: 'incident-selected-ring',
        type: 'circle',
        source: 'incidents',
        filter: ['==', ['get', 'id'], selectedIdRef.current ?? ''],
        paint: {
          'circle-radius': 20,
          'circle-color': 'transparent',
          'circle-stroke-width': 2.5,
          'circle-stroke-color':
            mapThemeRef.current === 'dark' ? '#f8fafc' : '#0f172a',
        },
      });
    }
  };

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: getMapStyleUrl(mapTheme),
      center: regionCenter,
      zoom: getGlobeOrbitZoom(),
      pitch: GLOBE_ORBIT_PITCH,
      bearing: 0,
      maxPitch: 75,
      dragRotate: true,
      pitchWithRotate: true,
      touchPitch: true,
      attributionControl: { compact: true },
    });

    if (!compact) {
      map.addControl(
        new maplibregl.NavigationControl({
          showCompass: true,
          visualizePitch: true,
        }),
        'bottom-right',
      );
    }

    const handleLoad = () => {
      styleReadyRef.current = true;
      ensure3DLayers(map);
      ensureIncidentLayers(map);
      ensureGraphLayers(map);
    };

    map.on('load', handleLoad);
    map.on('style.load', handleLoad);
    map.on('zoomend', () => {
      const orbitNow = is3DRef.current && map.getZoom() < 5.5;
      isGlobeOrbitRef.current = orbitNow;
      setIsGlobeOrbit(orbitNow);
    });

    map.on('click', (e: maplibregl.MapMouseEvent) => {
      if (pickingRef.current && onPickRef.current) {
        onPickRef.current([
          Number(e.lngLat.lng.toFixed(5)),
          Number(e.lngLat.lat.toFixed(5)),
        ]);
        return;
      }

      const features = map.queryRenderedFeatures(e.point, {
        layers: ['incident-points', 'clusters'].filter((l) => map.getLayer(l)),
      });
      if (!features.length) return;

      const top = features[0];
      if (top.layer.id === 'clusters') {
        const clusterId = top.properties?.cluster_id as number | undefined;
        const src = map.getSource('incidents') as maplibregl.GeoJSONSource | undefined;
        if (clusterId !== undefined && src) {
          src.getClusterExpansionZoom(clusterId).then((zoom: number) => {
            const geom = top.geometry as { coordinates?: [number, number] };
            if (geom.coordinates) {
              setIsGlobeOrbit(false);
              isGlobeOrbitRef.current = false;
              map.easeTo({
                center: geom.coordinates,
                zoom: Math.max(Math.min(zoom + 0.5, 16), regionZoomRef.current),
                pitch: is3DRef.current ? DEFAULT_3D_PITCH : 0,
              });
            }
          });
        }
      } else if (top.layer.id === 'incident-points') {
        const incId = top.properties?.id as string | undefined;
        if (incId) {
          onSelectRef.current(incId);
        }
      }
    });

    map.on('mousemove', (e: maplibregl.MapMouseEvent) => {
      if (pickingRef.current) {
        map.getCanvas().style.cursor = 'crosshair';
        return;
      }
      const features = map.queryRenderedFeatures(e.point, {
        layers: ['incident-points', 'clusters'].filter((l) => map.getLayer(l)),
      });
      map.getCanvas().style.cursor = features.length ? 'pointer' : '';
    });

    const resizeObserver = new ResizeObserver(() => {
      map.resize();
    });
    resizeObserver.observe(containerRef.current);

    mapRef.current = map;

    return () => {
      resizeObserver.disconnect();
      pickMarkerRef.current?.remove();
      pickMarkerRef.current = null;
      map.remove();
      mapRef.current = null;
    };
  }, []);

  const initialThemeRef = useRef(mapTheme);
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (initialThemeRef.current === mapTheme) {
      initialThemeRef.current = mapTheme;
      return;
    }
    initialThemeRef.current = mapTheme;
    styleReadyRef.current = false;
    map.setStyle(getMapStyleUrl(mapTheme));
  }, [mapTheme]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleReadyRef.current) return;
    ensureIncidentLayers(map);
  }, [incidents]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleReadyRef.current) return;
    ensure3DLayers(map);
    ensureGraphLayers(map);
  }, [evaluatedEdges, evasionRoute, showGraphNetwork, mapTheme]);

  const prevRegionKeyRef = useRef(`${regionCenter[0]},${regionCenter[1]},${regionZoom}`);
  useEffect(() => {
    const map = mapRef.current;
    const nextKey = `${regionCenter[0]},${regionCenter[1]},${regionZoom}`;
    if (!map || prevRegionKeyRef.current === nextKey) return;
    prevRegionKeyRef.current = nextKey;

    if (isGlobeOrbitRef.current && is3DRef.current) {
      map.flyTo({
        center: regionCenter,
        zoom: getGlobeOrbitZoom(),
        pitch: GLOBE_ORBIT_PITCH,
        bearing: 0,
        curve: 1.45,
        speed: 1.1,
        essential: true,
      });
    } else {
      map.flyTo({
        center: regionCenter,
        zoom: regionZoom,
        pitch: is3DRef.current ? DEFAULT_3D_PITCH : 0,
        bearing: is3DRef.current ? DEFAULT_3D_BEARING : 0,
        duration: 850,
        essential: true,
      });
    }
  }, [regionCenter, regionZoom]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (map.getLayer('incident-selected-ring')) {
      map.setFilter('incident-selected-ring', [
        '==',
        ['get', 'id'],
        selectedIncidentId ?? '',
      ]);
      map.setPaintProperty(
        'incident-selected-ring',
        'circle-stroke-color',
        mapTheme === 'dark' ? '#f8fafc' : '#0f172a',
      );
    }
    if (map.getLayer('incident-points')) {
      map.setPaintProperty('incident-points', 'circle-radius', [
        'case',
        ['==', ['get', 'id'], selectedIncidentId ?? ''],
        11,
        ['match', ['get', 'severity'], 'critical', 9, 'major', 8, 7],
      ]);
      map.setPaintProperty('incident-points', 'circle-stroke-width', [
        'case',
        ['==', ['get', 'id'], selectedIncidentId ?? ''],
        3,
        2,
      ]);
    }

    if (!selectedIncidentId) {
      prevFlyToIdRef.current = null;
      return;
    }

    if (prevFlyToIdRef.current !== selectedIncidentId) {
      const target = incidents.find((item) => item.id === selectedIncidentId);
      if (target) {
        prevFlyToIdRef.current = selectedIncidentId;
        setIsGlobeOrbit(false);
        isGlobeOrbitRef.current = false;
        map.flyTo({
          center: target.coordinates,
          zoom: Math.max(map.getZoom(), is3DRef.current ? 14.2 : 12.6),
          pitch: is3DRef.current ? 54 : 0,
          duration: 800,
          essential: true,
        });
      }
    }
  }, [selectedIncidentId, mapTheme, incidents]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (pickingLocation && pickedCoordinates) {
      if (!pickMarkerRef.current) {
        const el = document.createElement('div');
        el.className =
          'w-5 h-5 rounded-full bg-rose-600 border-2 border-white shadow-lg ring-4 ring-rose-500/30';
        pickMarkerRef.current = new maplibregl.Marker({ element: el })
          .setLngLat(pickedCoordinates)
          .addTo(map);
      } else {
        pickMarkerRef.current.setLngLat(pickedCoordinates);
      }
    } else if (pickMarkerRef.current) {
      pickMarkerRef.current.remove();
      pickMarkerRef.current = null;
    }
  }, [pickingLocation, pickedCoordinates]);

  const handleToggle3D = () => {
    const next3D = !is3D;
    setIs3D(next3D);
    is3DRef.current = next3D;
    const map = mapRef.current;
    if (!map) return;
    if (styleReadyRef.current) {
      ensure3DLayers(map);
    }
    if (!next3D && isGlobeOrbitRef.current) {
      setIsGlobeOrbit(false);
      isGlobeOrbitRef.current = false;
      map.easeTo({
        center: regionCenter,
        zoom: regionZoom,
        pitch: 0,
        bearing: 0,
        duration: 550,
        essential: true,
      });
      return;
    }
    map.easeTo({
      pitch: next3D
        ? isGlobeOrbitRef.current
          ? GLOBE_ORBIT_PITCH
          : DEFAULT_3D_PITCH
        : 0,
      bearing: next3D ? (isGlobeOrbitRef.current ? 0 : DEFAULT_3D_BEARING) : 0,
      duration: 550,
      essential: true,
    });
  };

  const handleToggleGlobeOrbit = () => {
    const map = mapRef.current;
    if (!map) return;
    const nextOrbit = !isGlobeOrbit;
    setIsGlobeOrbit(nextOrbit);
    isGlobeOrbitRef.current = nextOrbit;

    if (nextOrbit && !is3DRef.current) {
      setIs3D(true);
      is3DRef.current = true;
      if (styleReadyRef.current) {
        ensure3DLayers(map);
      }
    }

    if (nextOrbit) {
      map.flyTo({
        center: regionCenter,
        zoom: getGlobeOrbitZoom(),
        pitch: GLOBE_ORBIT_PITCH,
        bearing: 0,
        duration: 850,
        essential: true,
      });
    } else {
      map.flyTo({
        center: regionCenter,
        zoom: regionZoom,
        pitch: is3DRef.current ? DEFAULT_3D_PITCH : 0,
        bearing: is3DRef.current ? DEFAULT_3D_BEARING : 0,
        duration: 850,
        essential: true,
      });
    }
  };

  const handleFitBounds = () => {
    const map = mapRef.current;
    if (!map) return;
    setIsGlobeOrbit(false);
    isGlobeOrbitRef.current = false;
    if (incidents.length === 0 && !evasionRoute) {
      map.flyTo({
        center: regionCenter,
        zoom: regionZoom,
        pitch: is3DRef.current ? DEFAULT_3D_PITCH : 0,
        bearing: is3DRef.current ? DEFAULT_3D_BEARING : 0,
        duration: 600,
      });
      return;
    }
    const bounds = new maplibregl.LngLatBounds();
    for (const item of incidents) {
      bounds.extend(item.coordinates);
    }
    if (evasionRoute) {
      for (const pt of evasionRoute.routeCoordinates) {
        bounds.extend(pt);
      }
    }
    map.fitBounds(bounds, {
      padding: compact ? 44 : 72,
      maxZoom: 13.5,
      pitch: is3DRef.current ? DEFAULT_3D_PITCH : 0,
      bearing: is3DRef.current ? DEFAULT_3D_BEARING : 0,
      duration: 700,
    });
  };

  const handleRecenter = () => {
    setIsGlobeOrbit(false);
    isGlobeOrbitRef.current = false;
    mapRef.current?.flyTo({
      center: regionCenter,
      zoom: regionZoom,
      pitch: is3DRef.current ? DEFAULT_3D_PITCH : 0,
      bearing: is3DRef.current ? DEFAULT_3D_BEARING : 0,
      duration: 650,
    });
  };

  return (
    <div
      className={`relative h-full w-full overflow-hidden bg-slate-950 ${
        compact ? '[&_.maplibregl-ctrl-bottom-right]:bottom-28' : ''
      }`}
      data-testid="maplibre-container"
      data-incident-count={incidents.length}
      data-selected-id={selectedIncidentId ?? ''}
      data-detour-active={evasionRoute?.detourActive ? 'true' : 'false'}
      data-view-mode={is3D ? '3d' : '2d'}
      data-projection={is3D ? 'globe' : 'mercator'}
      data-globe-orbit={isGlobeOrbit ? 'true' : 'false'}
    >
      <div
        ref={containerRef}
        className="h-full w-full touch-pan-x touch-pan-y"
        data-testid="maplibre-canvas"
      />

      {pickingLocation && (
        <div className="pointer-events-none absolute top-3 left-1/2 z-20 -translate-x-1/2 rounded-lg border border-slate-900/10 bg-slate-900/90 px-3.5 py-2 text-xs font-medium text-white shadow-lg backdrop-blur-sm">
          Tap anywhere on the map to set incident coordinates
        </div>
      )}

      {/* Map Floating Controls */}
      <div className="absolute top-3 right-3 z-10 flex flex-col gap-1.5">
        <button
          type="button"
          onClick={handleToggleGlobeOrbit}
          data-testid="globe-orbit-btn"
          aria-pressed={isGlobeOrbit}
          aria-label={isGlobeOrbit ? 'Zoom to city corridor view' : 'View 3D Earth globe'}
          title={isGlobeOrbit ? 'Zoom into city corridor' : '3D Earth Globe view'}
          className={`flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border shadow-sm backdrop-blur-sm transition-colors ${
            isGlobeOrbit
              ? 'border-sky-500/40 bg-sky-600 text-white hover:bg-sky-700'
              : 'border-slate-200 bg-white/95 text-slate-700 hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-900/95 dark:text-slate-200 dark:hover:bg-slate-800'
          }`}
        >
          <Globe className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={handleToggle3D}
          data-testid="toggle-3d-btn"
          aria-pressed={is3D}
          aria-label={is3D ? 'Switch to 2D flat map' : 'Switch to 3D globe map'}
          title={is3D ? 'Switch to 2D flat map' : 'Switch to 3D globe & buildings'}
          className={`flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border text-xs font-bold tracking-tight shadow-sm backdrop-blur-sm transition-colors ${
            is3D
              ? 'border-emerald-600/40 bg-emerald-600 text-white hover:bg-emerald-700 dark:border-emerald-500/40 dark:bg-emerald-600 dark:hover:bg-emerald-500'
              : 'border-slate-200 bg-white/95 text-slate-700 hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-900/95 dark:text-slate-200 dark:hover:bg-slate-800'
          }`}
        >
          {is3D ? '3D' : '2D'}
        </button>
        <button
          type="button"
          onClick={onToggleMapTheme}
          aria-label={mapTheme === 'dark' ? 'Switch to light map' : 'Switch to dark map'}
          title={mapTheme === 'dark' ? 'Light map tiles' : 'Dark map tiles'}
          className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-slate-200 bg-white/95 text-slate-700 shadow-sm backdrop-blur-sm transition-colors hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-900/95 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <Layers className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={handleFitBounds}
          aria-label="Fit map to visible incidents"
          title="Fit all visible incidents"
          className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-slate-200 bg-white/95 text-slate-700 shadow-sm backdrop-blur-sm transition-colors hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-900/95 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <Maximize2 className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={handleRecenter}
          aria-label="Zoom to active city corridor"
          title="Zoom to city corridor"
          className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-slate-200 bg-white/95 text-slate-700 shadow-sm backdrop-blur-sm transition-colors hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-900/95 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <LocateFixed className="h-4 w-4" />
        </button>
        {compact && (
          <>
            <button
              type="button"
              onClick={() => mapRef.current?.zoomIn({ duration: 250 })}
              aria-label="Zoom in"
              className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-slate-200 bg-white/95 text-slate-700 shadow-sm backdrop-blur-sm transition-colors hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-900/95 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Plus className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => mapRef.current?.zoomOut({ duration: 250 })}
              aria-label="Zoom out"
              className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-slate-200 bg-white/95 text-slate-700 shadow-sm backdrop-blur-sm transition-colors hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-900/95 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Minus className="h-4 w-4" />
            </button>
          </>
        )}
      </div>

      {/* Compact Map Legend (desktop bottom-left) */}
      {!compact && (
        <div className="pointer-events-auto absolute bottom-3 left-3 z-10 flex flex-wrap items-center gap-3 rounded-lg border border-slate-200/90 bg-white/92 px-3 py-1.5 text-xs text-slate-700 shadow-sm backdrop-blur-sm dark:border-slate-700/80 dark:bg-slate-900/92 dark:text-slate-200">
          <span className="inline-flex items-center gap-1.5 font-medium">
            <span className="h-2.5 w-2.5 rounded-full bg-red-600" aria-hidden="true" />
            Critical
          </span>
          <span className="inline-flex items-center gap-1.5 font-medium">
            <span className="h-2.5 w-2.5 rounded-full bg-amber-600" aria-hidden="true" />
            Major
          </span>
          <span className="inline-flex items-center gap-1.5 font-medium">
            <span className="h-2.5 w-2.5 rounded-full bg-blue-600" aria-hidden="true" />
            Minor
          </span>
          <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700 dark:text-emerald-400">
            <span className="h-1 w-4 rounded-full bg-emerald-600" aria-hidden="true" />
            Accessible Route
          </span>
          <span className="hidden items-center gap-1.5 font-medium text-slate-500 sm:inline-flex dark:text-slate-400">
            <Compass className="h-3.5 w-3.5" aria-hidden="true" />
            Cleared
          </span>
        </div>
      )}
    </div>
  );
};
