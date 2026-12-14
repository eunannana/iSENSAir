export type MonitoringStation = {
  name: string;
  label: string;
  tag: string;
  id: string;
  lat: number;
  lng: number;
  feedAvailable: boolean | null;
  gatewayStatus: "online" | "offline" | "unknown";
};

export const gatewayLabels = {
  online: "Gateway online",
  offline: "Gateway offline",
  unknown: "Gateway status unknown",
};
