"use client";

import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { useEffect, useRef, useState } from "react";
import { monitoringStations, type MonitoringStation } from "@/lib/monitoringStations";
import { sampleTime, stationStatusLabels, type StationSummary } from "@/lib/useStationNetwork";
import StationBrief from "./StationBrief";
import styles from "./MapSelector.module.css";

type Props = {
  onSelect: (station: MonitoringStation) => void;
  onOpenDetails: (station: MonitoringStation) => void;
  summaries: Record<string, StationSummary>;
  connection: "checking" | "connected" | "unavailable";
  onRefresh: () => void;
};

const stationBounds = monitoringStations.map(({ lat, lng }): L.LatLngTuple => [lat, lng]);

function fitMapToStations(map: L.Map) {
  map.fitBounds(stationBounds, { padding: [52, 46], maxZoom: 12, animate: false });
}

function getMarkerColor(riskLevel?: string, isActive = true): string {
  if (!isActive) return "#9ca3af";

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
      return "#3b82f6";
  }
}

function createPinIcon(station: MonitoringStation, color: string, isActive = true, isLoading = false) {
  const shadowOpacity = isActive ? 0.4 : 0.18;
  const pinOpacity = isActive ? 1 : 0.55;
  const badge = isActive
    ? ""
    : `
      <circle cx="24" cy="10" r="5.5" fill="#ef4444" stroke="white" stroke-width="1.5" />
      <path d="M24 7.8V11.8" stroke="white" stroke-width="1.4" stroke-linecap="round" />
      <circle cx="24" cy="13.2" r="0.9" fill="white" />
    `;
  const loadingPulse = isLoading
    ? `
      <circle cx="24" cy="10" r="3.5" fill="#3b82f6" opacity="0.95" />
      <circle cx="24" cy="10" r="4.5" stroke="#3b82f6" stroke-width="1.2" fill="none" opacity="0.7">
        <animate attributeName="r" values="4.5;8.5;4.5" dur="1.2s" repeatCount="indefinite" />
        <animate attributeName="opacity" values="0.7;0.05;0.7" dur="1.2s" repeatCount="indefinite" />
      </circle>
    `
    : "";

  const svg = `
    <svg width="30" height="42" viewBox="0 0 30 42" fill="none" xmlns="http://www.w3.org/2000/svg" style="filter: drop-shadow(0 2px 2px rgb(0 0 0 / ${shadowOpacity}))">
      <ellipse cx="15" cy="38" rx="9" ry="3.5" fill="#000000" opacity="${isActive ? 0.26 : 0.14}" />
      <path d="M15 41C15 41 28 27.5 28 16C28 7.71573 22.2843 2 15 2C7.71573 2 2 7.71573 2 16C2 27.5 15 41 15 41Z" fill="${color}" opacity="${pinOpacity}" stroke="white" stroke-width="2"/>
      <circle cx="15" cy="16" r="5" fill="white" opacity="${isActive ? 1 : 0.9}"/>
      ${badge}
      ${loadingPulse}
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

type StationMapProps = Pick<Props, "onSelect" | "summaries"> & {
  selectedStation: MonitoringStation | null;
  onResetSelection: () => void;
};

function StationMap({ onSelect, summaries, selectedStation, onResetSelection }: StationMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersRef = useRef(new Map<string, L.Marker>());
  const selectRef = useRef(onSelect);

  useEffect(() => {
    selectRef.current = onSelect;
  }, [onSelect]);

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
    fitMapToStations(map);

    const sizeObserver = new ResizeObserver(() => {
      map.invalidateSize({ debounceMoveend: true });
    });
    sizeObserver.observe(container);

    const updateLabelVisibility = () => {
      container.classList.toggle(styles.hideLabels, map.getZoom() < 7);
    };

    map.on("zoomend", updateLabelVisibility);
    updateLabelVisibility();

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
      noWrap: true,
    }).addTo(map);

    const markers = new Map<string, L.Marker>();
    for (const station of monitoringStations) {
      const marker = L.marker([station.lat, station.lng], {
        icon: createPinIcon(station, getMarkerColor(), true, true),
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
      sizeObserver.disconnect();
      mapRef.current = null;
      markers.clear();
      map.off("zoomend", updateLabelVisibility);
      map.remove();
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    for (const [name, marker] of markersRef.current) {
      const selected = name === selectedStation?.name;
      marker.closeTooltip();
      marker.setZIndexOffset(selected ? 1000 : 0);
      marker.getElement()?.setAttribute("aria-pressed", String(selected));
    }

    if (selectedStation) {
      map.setView([selectedStation.lat, selectedStation.lng], 12, { animate: false });
    } else {
      fitMapToStations(map);
    }
  }, [selectedStation]);

  useEffect(() => {
    for (const station of monitoringStations) {
      const marker = markersRef.current.get(station.name);
      if (!marker) continue;

      const summary = summaries[station.name];
      const active = !summary || summary.status === "reporting";
      marker.setIcon(createPinIcon(station, getMarkerColor(summary?.riskLevel, active), active, !summary));

      const tooltip = document.createElement("div");
      const title = document.createElement("strong");
      title.textContent = station.label;
      tooltip.append(title);

      const tag = document.createElement("div");
      tag.className = styles.tooltipTag;
      tag.textContent = station.tag;
      tooltip.append(tag);

      const status = document.createElement("div");
      status.className = styles.tooltipStatus;
      status.textContent = summary ? stationStatusLabels[summary.status] : "Checking latest data";
      tooltip.append(status);

      if (summary?.status === "reporting" && summary.riskLevel) {
        const assessment = document.createElement("div");
        assessment.textContent = `Class ${summary.overallClass} · ${summary.riskLevel} risk`;
        tooltip.append(assessment);
      }
      if (summary?.timestamp) {
        const sample = document.createElement("div");
        sample.className = styles.tooltipTag;
        sample.textContent = `Last sample: ${sampleTime.format(new Date(summary.timestamp))} MYT`;
        tooltip.append(sample);
      }
      marker.setTooltipContent(tooltip);
    }
  }, [summaries]);

  return (
    <div className="network-map-frame relative isolate">
      <div id="station-map-canvas" ref={containerRef} className={`network-map-canvas ${styles.mapCanvas}`} role="group" aria-label="Monitoring station map" />
      <button
        className="network-map-reset"
        type="button"
        aria-controls="station-map-canvas"
        onClick={() => {
          if (selectedStation) onResetSelection();
          else if (mapRef.current) fitMapToStations(mapRef.current);
        }}
      >
        Reset map view
      </button>
    </div>
  );
}

export default function MapSelector({ onSelect, onOpenDetails, summaries, connection, onRefresh }: Props) {
  const [selectedStation, setSelectedStation] = useState<MonitoringStation | null>(null);
  const pickerRef = useRef<HTMLSelectElement>(null);
  const mapPanelRef = useRef<HTMLElement>(null);
  const briefHeaderRef = useRef<HTMLHeadingElement>(null);
  const focusBriefRef = useRef(false);
  const statuses = Object.values(summaries);
  const reporting = statuses.filter((summary) => summary.status === "reporting").length;
  const noData = statuses.filter((summary) => summary.status === "no-data").length;
  const unavailable = statuses.filter((summary) => summary.status === "unavailable" || summary.status === "unlinked").length;
  const complete = statuses.length === monitoringStations.length;

  useEffect(() => {
    if (selectedStation && focusBriefRef.current) {
      briefHeaderRef.current?.focus({ preventScroll: true });
      focusBriefRef.current = false;
    }
  }, [selectedStation]);

  function showStation(station: MonitoringStation) {
    setSelectedStation(station);
    onSelect(station);
    if (window.matchMedia("(max-width: 640px)").matches) {
      mapPanelRef.current?.scrollIntoView({ block: "start" });
    }
  }

  return (
    <>
      <dl className={`workspace-metrics ${styles.metrics}`} aria-label="Station network summary">
        <div><dt>Total stations</dt><dd>{monitoringStations.length}</dd></div>
        <div className={styles.reportingMetric}><dt>Reporting today</dt><dd>{complete ? reporting : "—"}</dd></div>
        <div><dt>No data today</dt><dd>{complete ? noData : "—"}</dd></div>
        <div className={styles.unavailableMetric}><dt>Feed unavailable or unlinked</dt><dd>{complete ? unavailable : "—"}</dd></div>
      </dl>

      <div className="network-layout">
        <section ref={mapPanelRef} id="map-section" className={`monitoring-surface network-map ${styles.mapPanel}`} aria-labelledby="monitoring-map-title">
          <div className={`network-panel-heading ${styles.mapHeading}`}>
            <h2 id="monitoring-map-title">Station map</h2>
            <select
              ref={pickerRef}
              className={styles.stationPicker}
              aria-label="Choose a monitoring station"
              aria-controls="station-map-canvas network-stations-panel"
              value={selectedStation?.name ?? ""}
              onChange={(event) => {
                const station = monitoringStations.find((item) => item.name === event.target.value);
                if (station) showStation(station);
                else setSelectedStation(null);
              }}
            >
              <option value="">All stations</option>
              {monitoringStations.map((station) => (
                <option key={station.name} value={station.name}>{station.label}</option>
              ))}
            </select>
          </div>
          <StationMap
            onSelect={showStation}
            summaries={summaries}
            selectedStation={selectedStation}
            onResetSelection={() => setSelectedStation(null)}
          />
          <div className="network-legend">
            <span className="inline-flex items-center gap-2">
              <span className="inline-block h-3 w-3 rounded-full bg-emerald-500" />
              Low Risk
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="inline-block h-3 w-3 rounded-full bg-amber-500" />
              Moderate Risk
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="inline-block h-3 w-3 rounded-full bg-orange-500" />
              High Risk
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="inline-block h-3 w-3 rounded-full bg-red-500" />
              Critical Risk
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="inline-block h-3 w-3 rounded-full bg-gray-400" />
              No data today / Unavailable
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="inline-block h-3 w-3 rounded-full bg-blue-500" />
              Loading latest data
            </span>
          </div>
        </section>

        <section id="network-stations-panel" className={`monitoring-surface network-stations ${styles.stationsPanel}`} aria-labelledby="network-stations-title">
          <div className="network-panel-heading">
            <h2 ref={briefHeaderRef} id="network-stations-title" tabIndex={-1}>
              {selectedStation ? "Station brief" : "Monitoring stations"}
            </h2>
            {selectedStation ? (
              <button
                className={styles.backToStations}
                type="button"
                aria-label="Back to all stations"
                onClick={() => {
                  setSelectedStation(null);
                  pickerRef.current?.focus({ preventScroll: true });
                }}
              >
                <span aria-hidden="true">←</span> All stations
              </button>
            ) : (
              <button
                className="workspace-secondary network-refresh"
                type="button"
                onClick={onRefresh}
                disabled={connection === "checking"}
                aria-label={connection === "checking" ? "Checking station status" : "Refresh station status"}
              >
                <span aria-hidden="true">↻</span>{" "}
                {connection === "checking" ? "Checking…" : "Refresh"}
              </button>
            )}
          </div>
          {selectedStation ? (
            <StationBrief
              station={selectedStation}
              summary={summaries[selectedStation.name]}
              onOpenDetails={() => onOpenDetails(selectedStation)}
            />
          ) : (
            <>
              {connection === "unavailable" && (
                <p className="network-message" role="status">The telemetry API is temporarily unavailable.</p>
              )}
              <ul>
                {monitoringStations.map((location) => {
                  const summary = summaries[location.name];
                  const status = summary ? stationStatusLabels[summary.status] : "Checking latest data";
                  const active = !summary || summary.status === "reporting";

                  return (
                    <li key={location.name}>
                      <button
                        className="network-station"
                        onClick={() => {
                          focusBriefRef.current = true;
                          showStation(location);
                        }}
                      >
                        <span>
                          <strong>{location.label}</strong>
                          <span className="network-district">{location.tag}</span>
                          <span className="network-status">
                            <span className="network-dot" style={{ backgroundColor: getMarkerColor(summary?.riskLevel, active) }} />
                            {status}
                          </span>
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
