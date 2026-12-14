"use client";

import { useEffect, useRef, useState } from "react";
import { fetchStations, fetchLatestData } from "@/lib/apiClient";
import { getAIInsightSummary } from "@/lib/aiInsights";
import type { MonitoringStation } from "@/lib/monitoringStations";
import { getRowNWQSResults, type SensorKey } from "@/lib/nwqs";

export type StationSummary = {
  status: "reporting" | "no-data" | "unavailable" | "unlinked";
  riskLevel?: string;
  overallClass?: string;
  timestamp?: string;
  readings?: Partial<Record<SensorKey, number | null>>;
  dominantParameters?: string[];
};

export const stationStatusLabels = {
  reporting: "Reporting today",
  "no-data": "No data today",
  unavailable: "Feed unavailable",
  unlinked: "Feed not linked",
};

const malaysiaDay = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kuala_Lumpur" });
export const sampleTime = new Intl.DateTimeFormat("en-MY", {
  dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kuala_Lumpur",
});

export default function useStationNetwork() {
  const [stations, setStations] = useState<MonitoringStation[]>([]);
  const lastKnownStations = useRef<MonitoringStation[]>([]);
  const [connection, setConnection] = useState<"checking" | "connected" | "unavailable">("checking");
  const [summaries, setSummaries] = useState<Record<string, StationSummary>>({});
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;

    function publish(name: string, summary: StationSummary) {
      if (!cancelled) setSummaries((previous) => ({ ...previous, [name]: summary }));
    }

    async function load() {
      try {
        const directory = await fetchStations(attempt > 0);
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
            const date = record?.Timestamp ? new Date(record.Timestamp) : null;
            const validDate = date && Number.isFinite(date.getTime()) ? date : null;
            const reporting = validDate && malaysiaDay.format(validDate) === malaysiaDay.format(new Date());
            const telemetry: Record<string, unknown> = record ?? {};
            const metrics = getRowNWQSResults(telemetry);
            const hasReadings = metrics.some(({ value }) => value !== null && value !== 0);
            const assessment = reporting && hasReadings ? getAIInsightSummary(record, [record]) : null;

            publish(station.name, {
              status: reporting ? "reporting" : "no-data",
              riskLevel: assessment?.overallClass !== "N/A" ? assessment?.riskLevel : undefined,
              overallClass: assessment?.overallClass,
              timestamp: validDate ? validDate.toISOString() : undefined,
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
        if (!cancelled) setConnection("unavailable");
        for (const station of lastKnownStations.current) {
          publish(station.name, { status: station.feedAvailable === false ? "unlinked" : "unavailable" });
        }
      }
    }

    void load();
    return () => { cancelled = true; };
  }, [attempt]);

  return {
    summaries,
    stations,
    connection,
    refresh: () => {
      setConnection("checking");
      setSummaries({});
      setAttempt((value) => value + 1);
    },
  };
}
