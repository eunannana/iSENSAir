"use client";

import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { useEffect, useRef, useState } from "react";
import { gatewayLabels, type MonitoringStation } from "@/lib/monitoringStations";
import { findRealtimeSensor } from "@/lib/realtimeReadings";
import { getOverallNWQSClass, toNumber } from "@/lib/nwqs";
import { getRiskLevel, getRiskScore } from "@/lib/aiInsights";
import { stationStatusLabels, type StationDirectoryWait, type StationSummary } from "@/lib/useStationNetwork";
import LoadingScreen from "./LoadingScreen";
import StationBrief from "./StationBrief";
import styles from "./MapSelector.module.css";

type Props = {
  stations: MonitoringStation[];
  onSelect: (station: MonitoringStation) => void;
  onOpenDetails: (station: MonitoringStation) => void;
  summaries: Record<string, StationSummary>;
  connection: "checking" | "connected" | "unavailable";
  directoryWait: StationDirectoryWait;
  onRefresh: () => void;
};

function allowsMapMotion() {
  return !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function fitMapToStations(map: L.Map, stations: MonitoringStation[], animate = false) {
  const stationBounds = stations.map(({ lat, lng }): L.LatLngTuple => [lat, lng]);
  const options: L.FitBoundsOptions = { padding: [52, 46], maxZoom: 12 };
  if (animate && allowsMapMotion()) {
    map.stop().flyToBounds(stationBounds, { ...options, duration: 0.9 });
  } else {
    map.stop().fitBounds(stationBounds, { ...options, animate: false });
  }
}

function getRealtimeAssessment(readings: NonNullable<StationSummary["realtime"]>["readings"]) {
  const keys = ["pH_Sensor", "DO_Sensor", "BOD_Sensor", "COD_Sensor", "NH_Sensor"] as const;
  const row = Object.fromEntries(keys.flatMap((key) => {
    const tag = findRealtimeSensor(readings, key);
    if (key === "NH_Sensor" && tag?.name.trim().toUpperCase() !== "NH4-N_SENSOR") return [];
    const value = toNumber(tag?.value);
    if (value === null || value < 0 || (key === "pH_Sensor" && value > 14)) return [];
    return [[key, value] as const];
  }));
  if (Object.keys(row).length < 2) return null;
  return { className: getOverallNWQSClass(row), riskLevel: getRiskLevel(getRiskScore(row, [row])) };
}

function getMarkerColor(riskLevel?: string, loading = false): string {
  if (loading) return "#3b82f6";
  switch (riskLevel) {
    case "Low":
      return "#10b981";
    case "Moderate":
      return "#f59e0b";
    case "High":
      return "#f97316";
    case "Critical":
      return "#ef4444";
    default:
      return "#9ca3af";
  }
}

const gatewayColors = { online: "#16a34a", offline: "#475569", unknown: "#94a3b8" };
const pinOutline = "M15 41C15 41 28 27.5 28 16C28 7.71573 22.2843 2 15 2C7.71573 2 2 7.71573 2 16C2 27.5 15 41 15 41Z";
const riskLegend = [
  { label: "Low Risk", color: getMarkerColor("Low") },
  { label: "Moderate Risk", color: getMarkerColor("Moderate") },
  { label: "High Risk", color: getMarkerColor("High") },
  { label: "Critical Risk", color: getMarkerColor("Critical") },
  { label: "Risk not assessed", color: getMarkerColor() },
  { label: "Checking readings", color: getMarkerColor(undefined, true) },
];

function createPinIcon(station: MonitoringStation, color: string) {

  const svg = `
    <svg width="30" height="42" viewBox="0 0 30 42" fill="none" xmlns="http://www.w3.org/2000/svg" style="filter: drop-shadow(0 2px 2px rgb(0 0 0 / 0.4))">
      <ellipse cx="15" cy="38" rx="9" ry="3.5" fill="#000000" opacity="0.26" />
      <path d="${pinOutline}" fill="${color}" stroke="white" stroke-width="2"/>
      <circle cx="15" cy="16" r="5" fill="white"/>
      <circle cx="15" cy="16" r="3.5" fill="${gatewayColors[station.gatewayStatus]}"/>
    </svg>
  `;

  const content = document.createElement("span");
  content.setAttribute("aria-hidden", "true");
  content.innerHTML = svg;

  const label = document.createElement("span");
  label.className = styles.stationLabel;
  label.dataset.station = station.name;
  label.textContent = station.label;
  content.append(label);

  return L.divIcon({
    className: "custom-pin-icon",
    html: content,
    iconSize: [30, 42],
    iconAnchor: [15, 42],
    popupAnchor: [0, -42],
  });
}

type StationMapProps = Pick<Props, "onSelect" | "stations" | "summaries"> & {
  selectedStation: MonitoringStation | null;
  highlightedStation: string | null;
  onResetSelection: () => void;
};

function StationMap({ onSelect, stations, summaries, selectedStation, highlightedStation, onResetSelection }: StationMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const previousView = useRef<{ center: L.LatLng; zoom: number } | null>(null);
  const satelliteSelected = useRef(false);
  const markersRef = useRef(new Map<string, L.Marker>());
  const selectRef = useRef(onSelect);
  const resetSelectionRef = useRef(onResetSelection);
  const previousSelection = useRef<MonitoringStation | null>(null);

  useEffect(() => {
    selectRef.current = onSelect;
    resetSelectionRef.current = onResetSelection;
  }, [onSelect, onResetSelection]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    // Leaflet owns the canvas and layers for the same React effect lifetime.
    const map = L.map(container, {
      scrollWheelZoom: false,
      minZoom: 2,
      maxZoom: 18,
      maxBounds: [[-90, -180], [90, 180]],
      maxBoundsViscosity: 1,
    });
    mapRef.current = map;
    if (previousView.current) {
      map.setView(previousView.current.center, previousView.current.zoom, { animate: false });
    } else {
      fitMapToStations(map, stations);
    }

    const zoomControls = map.zoomControl.getContainer();
    const resetControl = L.DomUtil.create("a", styles.resetView, zoomControls) as HTMLAnchorElement;
    resetControl.href = "#";
    resetControl.role = "button";
    resetControl.ariaLabel = "Reset map view";
    resetControl.title = "Reset view to fit all stations";
    resetControl.textContent = "↻";
    resetControl.setAttribute("aria-controls", container.id);
    const resetView = (event: Event) => {
      L.DomEvent.stop(event);
      if (previousSelection.current) resetSelectionRef.current();
      else fitMapToStations(map, stations, true);
    };
    const resetOnSpace = (event: KeyboardEvent) => {
      if (event.key === " ") resetView(event);
    };
    resetControl.addEventListener("click", resetView);
    resetControl.addEventListener("keydown", resetOnSpace);

    const sizeObserver = new ResizeObserver(() => {
      map.invalidateSize({ debounceMoveend: true });
    });
    sizeObserver.observe(container);

    const updateLabelVisibility = () => {
      container.classList.toggle(styles.hideLabels, map.getZoom() < 7);
    };

    map.on("zoomend", updateLabelVisibility);
    updateLabelVisibility();

    const streetMap = L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
      noWrap: true,
    });
    const satelliteMap = L.tileLayer("https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/BlueMarble_NextGeneration/default/GoogleMapsCompatible_Level8/{z}/{y}/{x}.jpeg", {
      attribution: 'Satellite imagery: <a href="https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/">NASA Blue Marble</a> via GIBS',
      maxNativeZoom: 8,
      noWrap: true,
    });
    (satelliteSelected.current ? satelliteMap : streetMap).addTo(map);
    L.control.layers({ Map: streetMap, Satellite: satelliteMap }, undefined, {
      collapsed: false,
      position: "topright",
    }).addTo(map);

    const markers = new Map<string, L.Marker>();
    for (const station of stations) {
      const marker = L.marker([station.lat, station.lng], {
        icon: createPinIcon(station, getMarkerColor(undefined, true)),
        riseOnHover: true,
      });
      marker.bindTooltip("", {
        direction: "auto",
        offset: [17, -24],
        className: styles.stationTooltip,
        opacity: 1,
      });
      marker.on("click", () => selectRef.current(station));
      marker.addTo(map);
      marker.getElement()?.setAttribute("aria-label", station.label);
      markers.set(station.name, marker);
    }
    markersRef.current = markers;

    return () => {
      previousView.current = { center: map.getCenter(), zoom: map.getZoom() };
      satelliteSelected.current = map.hasLayer(satelliteMap);
      resetControl.removeEventListener("click", resetView);
      resetControl.removeEventListener("keydown", resetOnSpace);
      sizeObserver.disconnect();
      mapRef.current = null;
      markers.clear();
      map.off("zoomend", updateLabelVisibility);
      map.remove();
    };
  }, [stations]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    for (const [name, marker] of markersRef.current) {
      const selected = name === selectedStation?.name;
      marker.closeTooltip();
      marker.setZIndexOffset(selected ? 1000 : 0);
      marker.getElement()?.setAttribute("aria-pressed", String(selected));
    }

    const previous = previousSelection.current;
    if (previous?.name === selectedStation?.name
      && previous?.lat === selectedStation?.lat
      && previous?.lng === selectedStation?.lng) return;
    previousSelection.current = selectedStation;

    if (!selectedStation) {
      fitMapToStations(map, stations, true);
      return;
    }

    const position: L.LatLngTuple = [selectedStation.lat, selectedStation.lng];
    map.stop();
    if (!allowsMapMotion()) {
      map.setView(position, 12, { animate: false });
      return;
    }

    const selectedMarker = markersRef.current.get(selectedStation.name);
    const pulseOnArrival = () => {
      if (map.getZoom() !== 12 || !map.getCenter().equals(L.latLng(position), 0.0005)) return;
      map.off("moveend", pulseOnArrival);
      selectedMarker?.getElement()?.classList.add(styles.pinPulse);
    };

    map.on("moveend", pulseOnArrival);
    map.flyTo(position, 12, { duration: 0.9 });
    return () => {
      map.off("moveend", pulseOnArrival);
      selectedMarker?.getElement()?.classList.remove(styles.pinPulse);
    };
  }, [selectedStation, stations]);

  useEffect(() => {
    for (const station of stations) {
      const marker = markersRef.current.get(station.name);
      if (!marker) continue;

      const summary = summaries[station.name];
      const loading = !summary || (summary.status === "checking" && summary.realtime === undefined);
      const readings = summary?.realtime?.readings;
      const risk = readings ? getRealtimeAssessment(readings) : null;
      marker.setIcon(createPinIcon(station, getMarkerColor(risk?.riskLevel, loading)));

      const tooltip = document.createElement("div");
      const title = document.createElement("strong");
      title.textContent = station.label;
      tooltip.append(title);

      const tag = document.createElement("div");
      tag.className = styles.tooltipTag;
      tag.textContent = station.tag;
      tooltip.append(tag);

      const gateway = document.createElement("div");
      gateway.className = styles.tooltipTag;
      gateway.textContent = gatewayLabels[station.gatewayStatus];
      tooltip.append(gateway);

      const assessment = document.createElement("div");
      assessment.textContent = risk
        ? `Latest available readings · Class ${risk.className} · ${risk.riskLevel} risk`
        : loading ? "Checking readings…" : "Water quality risk not assessed";
      tooltip.append(assessment);
      marker.setTooltipContent(tooltip);
    }
  }, [stations, summaries]);

  useEffect(() => {
    for (const [name, marker] of markersRef.current) {
      marker.getElement()?.classList.toggle(styles.previewPin, name === highlightedStation);
    }
  }, [highlightedStation, stations, summaries]);

  return (
    <div className="network-map-frame relative isolate">
      <div id="station-map-canvas" ref={containerRef} className={`network-map-canvas ${styles.mapCanvas}`} role="group" aria-label="Monitoring station map" />
    </div>
  );
}

export default function MapSelector({ stations, onSelect, onOpenDetails, summaries, connection, directoryWait, onRefresh }: Props) {
  const [selectedName, setSelectedName] = useState<string | null>(null);
  const selectedIndex = stations.findIndex((station) => station.name === selectedName);
  const selectedStation = stations[selectedIndex] ?? null;
  const canBrowse = selectedIndex >= 0 && stations.length > 1;
  const previousStation = canBrowse
    ? stations[(selectedIndex + stations.length - 1) % stations.length]
    : undefined;
  const nextStation = canBrowse ? stations[(selectedIndex + 1) % stations.length] : undefined;
  const [highlightedStation, setHighlightedStation] = useState<string | null>(null);
  const mapPanelRef = useRef<HTMLElement>(null);
  const briefHeaderRef = useRef<HTMLHeadingElement>(null);
  const focusBriefRef = useRef(false);
  const statuses = Object.values(summaries);
  const reporting = statuses.filter((summary) => summary.status === "reporting").length;
  const noData = statuses.filter((summary) => summary.status === "no-data").length;
  const unavailable = statuses.filter((summary) => summary.status === "unavailable" || summary.status === "unlinked").length;
  const complete = stations.length > 0 && statuses.length === stations.length
    && statuses.every(({ status }) => status !== "checking");
  const mapStatus = selectedStation
    ? summaries[selectedStation.name]?.status ?? "checking"
    : connection;
  const mapStatusLabel = mapStatus === "checking" ? "Checking station status"
    : mapStatus === "connected" ? "Station network connected"
    : stationStatusLabels[mapStatus];

  useEffect(() => {
    if (selectedStation && focusBriefRef.current) {
      briefHeaderRef.current?.focus({ preventScroll: true });
      focusBriefRef.current = false;
    }
  }, [selectedStation]);

  function showStation(station: MonitoringStation, scrollToMap = true) {
    setHighlightedStation(null);
    setSelectedName(station.name);
    onSelect(station);
    if (scrollToMap && window.matchMedia("(max-width: 640px)").matches) {
      mapPanelRef.current?.scrollIntoView({ block: "start" });
    }
  }

  return (
    <>
      <dl className={`workspace-metrics ${styles.metrics}`} aria-label="Station network summary">
        <div className={styles.totalMetric}><dt>Total stations</dt><dd>{stations.length || "—"}</dd></div>
        <div className={styles.reportingMetric}><dt>Historical data today</dt><dd key={complete ? reporting : "pending"}>{complete ? reporting : "—"}</dd></div>
        <div className={styles.noDataMetric}><dt>No historical data today</dt><dd key={complete ? noData : "pending"}>{complete ? noData : "—"}</dd></div>
        <div className={styles.unavailableMetric}><dt>Feed unavailable or unlinked</dt><dd key={complete ? unavailable : "pending"}>{complete ? unavailable : "—"}</dd></div>
      </dl>

      <div className="network-layout">
        <section ref={mapPanelRef} id="map-section" className={`monitoring-surface network-map ${styles.mapPanel}`} aria-labelledby="monitoring-map-title">
          <div className={`network-panel-heading ${styles.mapHeading}`}>
            <h2 id="monitoring-map-title">Station map</h2>
            <div className={styles.mapSelection} aria-live="polite">
              <span className={styles.liveView} data-status={mapStatus} title={mapStatusLabel}>
                <span aria-hidden="true" />
                Live view<span className="sr-only"> · {mapStatusLabel}</span>
              </span>
              <strong key={selectedStation?.name ?? "all"}>{selectedStation?.label ?? "All stations"}</strong>
            </div>
          </div>
          {stations.length > 0 ? (
            <StationMap
              onSelect={showStation}
              stations={stations}
              summaries={summaries}
              selectedStation={selectedStation}
              highlightedStation={highlightedStation}
              onResetSelection={() => setSelectedName(null)}
            />
          ) : (
            <div className="network-map-frame">
              <div className="network-map-canvas grid place-items-center">
                {directoryWait ? (
                  <LoadingScreen isVisible stage={directoryWait} />
                ) : connection !== "checking" ? (
                  <div className="network-message space-y-2 text-center">
                    <p role="status">Station locations are unavailable.</p>
                    <button className="workspace-secondary" type="button" onClick={onRefresh}>Retry</button>
                  </div>
                ) : null}
              </div>
            </div>
          )}
          <div className="network-legend">
            {riskLegend.map(({ label, color }) => (
              <span key={label} className="inline-flex items-center gap-2">
                <svg width="13" height="18" viewBox="0 0 30 42" aria-hidden="true">
                  <path d={pinOutline} fill={color} stroke="white" strokeWidth="2" />
                  <circle cx="15" cy="16" r="5" fill="white" />
                </svg>
                {label}
              </span>
            ))}
            <span>Center dot indicates gateway status</span>
          </div>
        </section>

        <section id="network-stations-panel" className={`monitoring-surface network-stations ${styles.stationsPanel}`} aria-labelledby="network-stations-title">
          <div className="network-panel-heading">
            <h2 ref={briefHeaderRef} id="network-stations-title" tabIndex={-1}>
              {selectedStation ? "Station brief" : "Monitoring stations"}
            </h2>
            {selectedStation ? (
              <div className={styles.stationNavigation} role="group" aria-label="Browse monitoring stations">
                <button
                  className={styles.backToStations}
                  type="button"
                  aria-label="Previous station"
                  disabled={!previousStation}
                  onClick={() => previousStation && showStation(previousStation, false)}
                >
                  <span aria-hidden="true">←</span> Prev
                </button>
                <button
                  className={styles.backToStations}
                  type="button"
                  aria-label="Next station"
                  disabled={!nextStation}
                  onClick={() => nextStation && showStation(nextStation, false)}
                >
                  Next <span aria-hidden="true">→</span>
                </button>
              </div>
            ) : (
              <button
                className="workspace-secondary network-refresh"
                type="button"
                onClick={onRefresh}
                disabled={connection === "checking"}
                aria-label={directoryWait ? "Checking station status" : "Refresh station status"}
              >
                <span aria-hidden="true">↻</span>{" "}
                {directoryWait ? "Checking…" : "Refresh"}
              </button>
            )}
          </div>
          {selectedStation ? (
            <StationBrief
              key={selectedStation.name}
              station={selectedStation}
              summary={summaries[selectedStation.name]}
              onBackToStations={() => {
                setSelectedName(null);
                briefHeaderRef.current?.focus({ preventScroll: true });
              }}
              onOpenDetails={() => onOpenDetails(selectedStation)}
            />
          ) : (
            <>
              {connection === "unavailable" && stations.length > 0 && (
                <p className="network-message" role="status">The telemetry API is temporarily unavailable.</p>
              )}
              <ul>
                {stations.map((location) => {
                  const summary = summaries[location.name];
                  const preview = summary?.realtime?.preview;

                  return (
                    <li key={location.name}>
                      <button
                        className="network-station"
                        onPointerEnter={() => setHighlightedStation(location.name)}
                        onPointerLeave={() => setHighlightedStation(null)}
                        onFocus={() => setHighlightedStation(location.name)}
                        onBlur={() => setHighlightedStation(null)}
                        onClick={() => {
                          focusBriefRef.current = true;
                          showStation(location);
                        }}
                      >
                        <span>
                          <strong>{location.label}</strong>
                          <span className="network-district">{location.tag}</span>
                          <span className="network-status">
                            <span className="network-dot" style={{ backgroundColor: gatewayColors[location.gatewayStatus] }} />
                            {gatewayLabels[location.gatewayStatus]}
                          </span>
                          {(preview?.pH != null || preview?.oxygen != null) && (
                            <span className="network-district">
                              pH {preview.pH ?? "—"} · DO {preview.oxygen ?? "—"}
                            </span>
                          )}
                        </span>
                        <span className="network-arrow" aria-hidden="true">›</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </section>
      </div>
    </>
  );
}
