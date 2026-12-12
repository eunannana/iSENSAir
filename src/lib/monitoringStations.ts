export const monitoringStations = [
  { name: "telum", label: "Ulu Telom", tag: "@Sg_Ulu Telom Station", id: "10027609", lat: 4.579, lng: 101.370, dataKey: null },
  { name: "semantan", label: "Semantan River", tag: "@Sg_Semantan _Station", id: "10007321", lat: 3.477, lng: 102.093, dataKey: "semantan" },
  { name: "lembing", label: "Sungai Lembing", tag: "@Sg_Lembing_Station1", id: "9576", lat: 3.934, lng: 103.087, dataKey: "lembing" },
  { name: "bilut", label: "Bilut River", tag: "SG_BILUT_STATION", id: "6151", lat: 3.762, lng: 101.832, dataKey: "bilut" },
  { name: "kechau", label: "Kechau River", tag: "SG_KECHAU_ST", id: "6131", lat: 4.301, lng: 102.052, dataKey: "kechau" },
] as const;

export type MonitoringStation = (typeof monitoringStations)[number];
