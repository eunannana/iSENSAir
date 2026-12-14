export type MonitoringStation = {
  name: string;
  label: string;
  tag: string;
  id: string;
  lat: number;
  lng: number;
  feedAvailable: boolean | null;
};
