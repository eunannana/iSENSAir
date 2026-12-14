import { gatewayLabels, type MonitoringStation } from "@/lib/monitoringStations";
import type { SensorKey } from "@/lib/nwqs";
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
  onOpenDetails: () => void;
};

export default function StationBrief({ station, summary, onOpenDetails }: Props) {
  const status = summary?.status ?? (
    station.feedAvailable === null ? "unavailable" : station.feedAvailable ? "checking" : "unlinked"
  );
  const readings = summary?.readings;
  const hasBriefReadings = briefSensors.some(({ key }) => readings?.[key] != null);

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
    insight = `${summary.riskLevel} risk · Class ${summary.overallClass}. ${drivers ? `Main indicators: ${drivers}. ` : ""}Based on one sample.`;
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
      {hasBriefReadings && (
        <dl className={styles.briefReadings} aria-label="Latest sensor readings">
          {briefSensors.map(({ key, label, unit }) => {
            const value = readings?.[key];
            return (
              <div key={key}>
                <dt>{label}</dt>
                <dd>
                  {value == null ? "—" : valueFormat.format(value)}
                  {value != null && unit && <span> {unit}</span>}
                </dd>
              </div>
            );
          })}
        </dl>
      )}
      <div className={styles.briefInsight}>
        <h4>AI in brief</h4>
        <p>{insight}</p>
      </div>
      <button className={styles.briefDetails} type="button" onClick={onOpenDetails}>
        See details <span aria-hidden="true">→</span>
      </button>
    </div>
  );
}
