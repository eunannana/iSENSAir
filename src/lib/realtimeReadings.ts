import type { RealtimeResponse } from "./apiClient";

const sensorAliases = {
  Tr_Sensor: ["TUR_VALUE", "TR_SENSOR"],
  BOD_Sensor: ["BOD_SENSOR"],
  DO_Sensor: ["DO_SENSOR", "DO_VALUE"],
  COD_Sensor: ["COD_SENSOR"],
  NH_Sensor: ["NH4-N_SENSOR", "NH4_SENSOR"],
  TDS_Sensor: ["TDS_SENSOR"],
  CT_Sensor: ["CT_SENSOR"],
  ORP_Sensor: ["ORP_SENSOR"],
  pH_Sensor: ["PH_SENSOR", "PH_VALUE", "PH"],
} as const;

type Tag = RealtimeResponse["readings"][number];

export function findRealtimeSensor(readings: readonly Tag[], sensor: keyof typeof sensorAliases) {
  for (const alias of sensorAliases[sensor]) {
    const available = readings.filter(({ name, value }) =>
      value !== null && name.trim().toUpperCase().replace(/\s+/g, "_") === alias,
    );
    if (available.length && available.every(({ value }) => value === available[0].value)) {
      return available[0];
    }
  }
}
