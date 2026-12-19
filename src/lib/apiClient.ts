// API Client untuk backend isensair
import type { MonitoringStation } from "./monitoringStations";

const API_BASE =
  process.env.NEXT_PUBLIC_API_BASE_URL ||
  "https://isensair-backend.onrender.com";

// Callback untuk melacak status retry
export type RetryCallback = (attempt: number, totalRetries: number, isBootingError: boolean) => void;

let retryCallback: RetryCallback | null = null;

/**
 * Set callback untuk menangkap update retry status
 * Gunakan ini untuk update UI loading state
 */
export function setRetryCallback(callback: RetryCallback | null) {
  retryCallback = callback;
}

type RetryOptions = {
  retries?: number;
  backoff?: number;
  retryHtml?: boolean;
  onRetry?: RetryCallback;
};

function waitForRetry(delay: number, signal?: AbortSignal | null): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(signal.reason);
      return;
    }
    const abort = () => {
      clearTimeout(timer);
      reject(signal?.reason);
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", abort);
      resolve();
    }, delay);
    signal?.addEventListener("abort", abort, { once: true });
  });
}

async function fetchWithRetry(
  input: RequestInfo,
  init?: RequestInit,
  { retries = 5, backoff = 1000, retryHtml = false, onRetry }: RetryOptions = {},
): Promise<Response> {
  for (let attempt = 0; ; attempt++) {
    try {
      const res = await fetch(input, init);
      // Render can serve an HTML startup page while the JSON API is coming up.
      const startupPage = retryHtml && res.ok && res.headers.get("content-type")?.includes("text/html");
      const retryable = startupPage || [502, 503, 504].includes(res.status);
      if (!retryable || attempt >= retries) return res;
    } catch (err) {
      if (attempt >= retries || init?.signal?.aborted) throw err;
    }
    (onRetry ?? retryCallback)?.(attempt + 1, retries, true);
    await waitForRetry(backoff * (attempt + 1), init?.signal);
  }
}

type StationDirectory = {
  stations: MonitoringStation[];
  source: "vnet" | "sftp" | "unavailable";
  realtimeEnabled: boolean;
};

type StationResponse = {
  id: string;
  name: string;
  tag: string;
  gatewayId: string;
  latitude: number;
  longitude: number;
  feedAvailable: boolean | null;
  gatewayStatus?: MonitoringStation["gatewayStatus"];
};

let cachedDirectory: StationDirectory | null = null;
let directoryRequest: Promise<StationDirectory> | null = null;
let directoryRetrying = false;
const directoryRetryListeners = new Set<() => void>();

export function observeStationDirectoryRetry(listener: () => void) {
  directoryRetryListeners.add(listener);
  if (directoryRetrying) listener();
  return () => { directoryRetryListeners.delete(listener); };
}

async function loadStations(): Promise<StationDirectory> {
  const res = await fetchWithRetry(
    `${API_BASE}/stations`,
    { cache: "no-store", signal: AbortSignal.timeout(90_000) },
    {
      retries: 9,
      backoff: 1_500,
      retryHtml: true,
      onRetry: () => {
        directoryRetrying = true;
        directoryRetryListeners.forEach((listener) => listener());
      },
    },
  );
  if (!res.ok) {
    throw new Error(`Failed to load the station directory: ${res.status}`);
  }
  const data: { stations: StationResponse[]; source: StationDirectory["source"]; realtimeEnabled?: boolean } = await res.json();
  return {
    source: data.source,
    realtimeEnabled: data.realtimeEnabled ?? (data.source === "vnet"),
    stations: data.stations.map((station) => ({
      name: station.id,
      label: station.name,
      tag: station.tag,
      id: station.gatewayId,
      lat: station.latitude,
      lng: station.longitude,
      feedAvailable: station.feedAvailable,
      gatewayStatus: station.gatewayStatus ?? "unknown",
    })),
  };
}

export async function fetchStations(refresh = false): Promise<StationDirectory> {
  if (directoryRequest) return directoryRequest;
  if (cachedDirectory && !refresh) return cachedDirectory;
  directoryRequest = loadStations()
    .then((directory) => (cachedDirectory = directory))
    .finally(() => {
      directoryRequest = null;
      directoryRetrying = false;
    });
  return directoryRequest;
}

export interface SensorRecord {
  [key: string]: any;
  timestamp?: string;
  device_id?: string;
}

export type HistoricalSource = "vnet" | "sftp";

export interface HistoricalMetadata {
  kind: "historical";
  source: HistoricalSource;
  fallback?: boolean;
  servedAt: string;
}

export interface LatestResponse extends HistoricalMetadata {
  location: string;
  file: string;
  latest: SensorRecord;
  sampledAt: string;
  stale?: boolean;
}

export interface RealtimeResponse {
  kind: "realtime";
  source: "vnet";
  sampledAt: string | null;
  fetchedAt: string;
  readings: { name: string; value: string | null }[];
  preview: { pH: string | null; oxygen: string | null };
}

export interface DateRangeResponse extends HistoricalMetadata {
  location: string;
  start: string;
  end: string;
  files_used: string[];
  total_rows: number;
  data: SensorRecord[];
}

function normalizeRecord(record: SensorRecord) {
  if (record.timestamp && !record.Timestamp) record.Timestamp = record.timestamp;
}

async function fetchTelemetry<T>(
  path: string,
  params: Record<string, string>,
  signal?: AbortSignal,
): Promise<T | null> {
  const url = new URL(`${API_BASE}${path}`);
  url.search = new URLSearchParams(params).toString();
  const response = await fetchWithRetry(url.toString(), { signal, cache: "no-store" }, { retryHtml: true });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`Failed to load ${path}: ${response.status}`);
  return response.json();
}

export async function fetchRealtimeData(location: string, signal: AbortSignal, refresh = false) {
  return fetchTelemetry<RealtimeResponse>("/realtime", refresh ? { location, refresh: "true" } : { location }, signal);
}

export async function fetchLatestData(location: string) {
  const result = await fetchTelemetry<LatestResponse>("/latest", { location });
  if (result) normalizeRecord(result.latest);
  return result;
}

export async function fetchDataByDateRange(location: string, start: string, end: string, signal?: AbortSignal) {
  const result = await fetchTelemetry<DateRangeResponse>("/by-date-range", { location, start, end }, signal);
  result?.data.forEach(normalizeRecord);
  return result;
}
