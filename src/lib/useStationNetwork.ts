"use client";

import { useEffect, useRef, useState } from "react";
import { fetchStations, fetchLatestData, fetchRealtimeData, observeStationDirectoryRetry, type RealtimeResponse } from "@/lib/apiClient";
import { getAIInsightSummary } from "@/lib/aiInsights";
import type { MonitoringStation } from "@/lib/monitoringStations";
import { getRowNWQSResults, type SensorKey } from "@/lib/nwqs";
import { MALAYSIA_ZONE, malaysiaDay, parseTimestamp } from "@/lib/stationTime";

export type StationSummary = {
  status: "checking" | "reporting" | "no-data" | "unavailable" | "unlinked";
  riskLevel?: string;
  overallClass?: string;
  timestamp?: string;
  readings?: Partial<Record<SensorKey, number | null>>;
  dominantParameters?: string[];
  realtime?: RealtimeResponse | null;
  realtimeUnavailable?: boolean;
};

export type StationDirectoryWait = "connecting" | "booting" | null;

export const stationStatusLabels = {
  checking: "Checking historical data",
  reporting: "Historical data today",
  "no-data": "No historical data today",
  unavailable: "Historical feed unavailable",
  unlinked: "Historical feed not linked",
};

export const sampleTime = new Intl.DateTimeFormat("en-MY", {
  dateStyle: "medium", timeStyle: "short", timeZone: MALAYSIA_ZONE,
});

export default function useStationNetwork() {
  const [stations, setStations] = useState<MonitoringStation[]>([]);
  const lastKnownStations = useRef<MonitoringStation[]>([]);
  const [connection, setConnection] = useState<"checking" | "connected" | "unavailable">("checking");
  const [directoryWait, setDirectoryWait] = useState<StationDirectoryWait>(null);
  const [summaries, setSummaries] = useState<Record<string, StationSummary>>({});
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const realtimeRequests = new AbortController();
    let cancelled = false;
    let delayElapsed = false;
    let retrying = false;
    const stopWatchingRetries = observeStationDirectoryRetry(() => {
      retrying = true;
      if (delayElapsed && !cancelled) setDirectoryWait("booting");
    });
    const waitTimer = window.setTimeout(() => {
      delayElapsed = true;
      if (!cancelled) setDirectoryWait(retrying ? "booting" : "connecting");
    }, 2_500);

    function finishDirectoryWait() {
      window.clearTimeout(waitTimer);
      stopWatchingRetries();
      if (!cancelled) setDirectoryWait(null);
    }

    function publish(name: string, summary: Partial<StationSummary>) {
      if (!cancelled) setSummaries((previous) => ({
        ...previous,
        [name]: { ...(previous[name] ?? { status: "checking" }), ...summary },
      }));
    }

    async function loadHistorical(station: MonitoringStation): Promise<StationSummary> {
      if (station.feedAvailable === null) return { status: "unavailable" };
      if (!station.feedAvailable) return { status: "unlinked" };

      try {
        const sample = await fetchLatestData(station.name);
        const record = sample?.latest;
        const time = parseTimestamp(record?.Timestamp);
        const reporting = time && malaysiaDay(time) === malaysiaDay();
        const telemetry: Record<string, unknown> = record ?? {};
        const metrics = getRowNWQSResults(telemetry);
        const hasReadings = metrics.some(({ value }) => value !== null);
        const assessment = reporting && metrics.some(({ value }) => value !== null && value !== 0)
          ? getAIInsightSummary(record, [record])
          : null;
        return {
          status: reporting ? "reporting" : "no-data",
          riskLevel: assessment?.overallClass !== "N/A" ? assessment?.riskLevel : undefined,
          overallClass: assessment?.overallClass,
          timestamp: time ? new Date(time).toISOString() : undefined,
          readings: hasReadings
            ? Object.fromEntries(metrics.map(({ sensorKey, value }) => [sensorKey, value]))
            : undefined,
          dominantParameters: assessment?.dominantParameters,
        };
      } catch {
        return { status: "unavailable" };
      }
    }

    async function load() {
      try {
        const directory = await fetchStations(attempt > 0).finally(finishDirectoryWait);
        if (cancelled) return;
        lastKnownStations.current = directory.stations;
        setStations(directory.stations);
        setConnection(directory.source === "unavailable" ? "unavailable" : "connected");

        await Promise.all(directory.stations.flatMap((station) => [
          ...(directory.realtimeEnabled ? [
            fetchRealtimeData(station.name, realtimeRequests.signal)
              .then((realtime) => publish(station.name, { realtime }))
              .catch(() => publish(station.name, { realtime: null, realtimeUnavailable: true })),
          ] : []),
          loadHistorical(station).then((history) => publish(station.name, history)),
        ]));
      } catch {
        if (cancelled) return;
        setConnection("unavailable");
        setStations(lastKnownStations.current.map((station) => ({ ...station, gatewayStatus: "unknown" })));
        for (const station of lastKnownStations.current) {
          publish(station.name, { status: station.feedAvailable === false ? "unlinked" : "unavailable" });
        }
      }
    }

    void load();
    return () => {
      cancelled = true;
      realtimeRequests.abort();
      finishDirectoryWait();
    };
  }, [attempt]);

  return {
    summaries,
    stations,
    connection,
    directoryWait,
    refresh: () => {
      setConnection("checking");
      setSummaries({});
      setAttempt((value) => value + 1);
    },
  };
}
