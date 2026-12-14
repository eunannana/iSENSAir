"use client";

import { useEffect, useRef, useState } from "react";
import { fetchStations, fetchLatestData, observeStationDirectoryRetry } from "@/lib/apiClient";
import { getAIInsightSummary } from "@/lib/aiInsights";
import type { MonitoringStation } from "@/lib/monitoringStations";
import { getRowNWQSResults, type SensorKey } from "@/lib/nwqs";
import { MALAYSIA_ZONE, malaysiaDay, parseTimestamp } from "@/lib/stationTime";

export type StationSummary = {
  status: "reporting" | "no-data" | "unavailable" | "unlinked";
  riskLevel?: string;
  overallClass?: string;
  timestamp?: string;
  readings?: Partial<Record<SensorKey, number | null>>;
  dominantParameters?: string[];
};

export type StationDirectoryWait = "connecting" | "booting" | null;

export const stationStatusLabels = {
  reporting: "Reporting today",
  "no-data": "No data today",
  unavailable: "Feed unavailable",
  unlinked: "Feed not linked",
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

    function publish(name: string, summary: StationSummary) {
      if (!cancelled) setSummaries((previous) => ({ ...previous, [name]: summary }));
    }

    async function load() {
      try {
        const directory = await fetchStations(attempt > 0).finally(finishDirectoryWait);
        if (cancelled) return;
        lastKnownStations.current = directory.stations;
        setStations(directory.stations);
        setConnection(directory.source === "unavailable" ? "unavailable" : "connected");

        await Promise.all(directory.stations.map(async (station) => {
          if (station.feedAvailable === null) {
            publish(station.name, { status: "unavailable" });
            return;
          }
          if (!station.feedAvailable) {
            publish(station.name, { status: "unlinked" });
            return;
          }

          try {
            const record = await fetchLatestData(station.name);
            const time = parseTimestamp(record?.Timestamp);
            const reporting = time && malaysiaDay(time) === malaysiaDay();
            const telemetry: Record<string, unknown> = record ?? {};
            const metrics = getRowNWQSResults(telemetry);
            const hasReadings = metrics.some(({ value }) => value !== null && value !== 0);
            const assessment = reporting && hasReadings ? getAIInsightSummary(record, [record]) : null;

            publish(station.name, {
              status: reporting ? "reporting" : "no-data",
              riskLevel: assessment?.overallClass !== "N/A" ? assessment?.riskLevel : undefined,
              overallClass: assessment?.overallClass,
              timestamp: time ? new Date(time).toISOString() : undefined,
              readings: hasReadings
                ? Object.fromEntries(metrics.map(({ sensorKey, value }) => [sensorKey, value]))
                : undefined,
              dominantParameters: assessment?.dominantParameters,
            });
          } catch {
            publish(station.name, { status: "unavailable" });
          }
        }));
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
