import { gatewayLabels, type MonitoringStation } from "@/lib/monitoringStations";
import type { SensorKey } from "@/lib/nwqs";
import { findRealtimeSensor } from "@/lib/realtimeReadings";
import { sampleTime, stationStatusLabels, type StationSummary } from "@/lib/useStationNetwork";
import styles from "./MapSelector.module.css";

const briefSensors = [
  { key: "pH_Sensor", label: "pH", unit: "" },
  { key: "DO_Sensor", label: "Dissolved oxygen", unit: "mg/L" },
  { key: "Tr_Sensor", label: "Turbidity", unit: "NTU" },
  { key: "TDS_Sensor", label: "TDS", unit: "mg/L" },
] satisfies { key: SensorKey; label: string; unit: string }[];

const valueFormat = new Intl.NumberFormat("en-MY", { maximumFractionDigits: 2 });

type Props = {
  station: MonitoringStation;
  summary?: StationSummary;
  onBackToStations: () => void;
  onOpenDetails: () => void;
};

export default function StationBrief({ station, summary, onBackToStations, onOpenDetails }: Props) {
  const status = summary?.status ?? (
    station.feedAvailable === null ? "unavailable" : station.feedAvailable ? "checking" : "unlinked"
  );
  const realtime = summary?.realtime;
  const hasRealtime = realtime != null && realtime.readings.some(({ value }) => value !== null);
  const briefValues = briefSensors.map(({ key, label, unit }) => {
    const value = hasRealtime ? findRealtimeSensor(realtime.readings, key)?.value : summary?.readings?.[key];
    return { key, label, unit, value: typeof value === "number" ? valueFormat.format(value) : value };
  });

  let insight: string;
  if (status === "checking") {
    insight = "Waiting for the latest sample.";
  } else if (status === "unlinked") {
    insight = "A telemetry feed is needed to assess this station.";
  } else if (status === "unavailable") {
    insight = "The station feed is currently unavailable.";
  } else if (status === "no-data") {
    insight = "No current assessment. A sample from today is needed.";
  } else if (summary?.riskLevel && summary.overallClass && summary.overallClass !== "N/A") {
    const drivers = summary.dominantParameters?.join(", ");
    insight = `${summary.riskLevel} risk · Class ${summary.overallClass}. ${drivers ? `Main indicators: ${drivers}. ` : ""}Based on the latest historical sample.`;
  } else {
    insight = "The latest sample has insufficient sensor values for an assessment.";
  }

  return (
    <div className={styles.brief}>
      <div>
        <h3>{station.label}</h3>
        <p className={styles.briefTag}>{station.tag}</p>
        <p className={styles.briefTag}>{gatewayLabels[station.gatewayStatus]}</p>
      </div>
      <div className={styles.briefSample} role="status">
        <strong>{status === "checking" ? "Checking latest data…" : stationStatusLabels[status]}</strong>
        {summary?.timestamp && (
          <p>
            {status === "no-data" ? "Historical sample" : "Latest sample"}{" "}
            <time dateTime={summary.timestamp}>{sampleTime.format(new Date(summary.timestamp))} MYT</time>
          </p>
        )}
      </div>
      {realtime !== undefined && (
        <div className={styles.briefSample}>
          <strong>{hasRealtime ? "Real-time readings" : summary?.realtimeUnavailable ? "Real-time feed temporarily unavailable" : "No real-time readings"}</strong>
          {hasRealtime && (
            <p>
              Retrieved{" "}
              <time dateTime={realtime.fetchedAt}>{sampleTime.format(new Date(realtime.fetchedAt))} MYT</time>
            </p>
          )}
        </div>
      )}
      {(hasRealtime || briefValues.some(({ value }) => value != null)) && (
        <div>
          {!hasRealtime && <p className={styles.briefTag}>Historical readings</p>}
          <dl className={styles.briefReadings} aria-label={hasRealtime ? "Real-time sensor overview" : "Historical sensor overview"}>
            {briefValues.map(({ key, label, unit, value }) => (
              <div key={key}>
                <dt>{label}</dt>
                <dd>
                  {value ?? "—"}
                  {value != null && unit && <span> {unit}</span>}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      )}
      <div className={styles.briefInsight}>
        <h4>AI in brief</h4>
        <p>{insight}</p>
      </div>
      <div className={styles.briefActions}>
        <button className={styles.backToStations} type="button" onClick={onBackToStations}>
          <span aria-hidden="true">←</span> All stations
        </button>
        <button className={styles.briefDetails} type="button" onClick={onOpenDetails}>
          See details <span aria-hidden="true">→</span>
        </button>
      </div>
    </div>
  );
}
