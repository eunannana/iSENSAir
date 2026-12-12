"use client";

import { useEffect, useState } from "react";
import { fetchSupportedLocations, fetchLatestData } from "@/lib/apiClient";
import { getAIInsightSummary } from "@/lib/aiInsights";
import { monitoringStations } from "@/lib/monitoringStations";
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
  const [supported, setSupported] = useState<string[] | null>(null);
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
        const locations = await fetchSupportedLocations(attempt > 0);
        if (cancelled) return;
        setSupported(locations);
        setConnection("connected");

        await Promise.all(monitoringStations.map(async (station) => {
          if (!station.dataKey || !locations.includes(station.dataKey)) {
            publish(station.name, { status: "unlinked" });
            return;
          }

          try {
            const record = await fetchLatestData(station.dataKey);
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
        for (const station of monitoringStations) {
          publish(station.name, { status: station.dataKey ? "unavailable" : "unlinked" });
        }
      }
    }

    void load();
    return () => { cancelled = true; };
  }, [attempt]);

  return {
    summaries,
    supported,
    connection,
    refresh: () => {
      setConnection("checking");
      setSummaries({});
      setAttempt((value) => value + 1);
    },
  };
}
