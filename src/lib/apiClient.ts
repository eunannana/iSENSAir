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
  const data: { stations: StationResponse[]; source: StationDirectory["source"] } = await res.json();
  return {
    source: data.source,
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

/**
 * Validasi lokasi, pastikan sudah didukung oleh backend.
 * akan fetch daftar kalau belum ada.
 */
export async function validateLocation(location: string) {
  if (!location) {
    throw new Error("Location parameter is required");
  }
  const norm = location.toLowerCase();
  const { stations } = await fetchStations();
  if (!stations.some((station) => station.name === norm && station.feedAvailable === true)) {
    throw new Error(`Unsupported location: ${location}`);
  }
}

export interface SensorRecord {
  [key: string]: any;
  timestamp?: string;
  device_id?: string;
}

/**
 * Response type untuk /latest endpoint
 */
export interface LatestResponse {
  location: string;
  file: string;
  latest: SensorRecord;
}

/**
 * Response type untuk /by-date-range endpoint
 */
export interface DateRangeResponse {
  location: string;
  start: string;
  end: string;
  files_used: string[];
  total_rows: number;
  data: SensorRecord[];
}

/**
 * Fetch latest sensor data dari lokasi tertentu
 * Endpoint: GET /latest?location={location}
 * Returns: LatestResponse dengan single sensor record di property 'latest'
 * Fields will be normalized: timestamp -> Timestamp
 */
export async function fetchLatestData(location: string): Promise<SensorRecord | null> {
  try {
    await validateLocation(location);

    const url = new URL(`${API_BASE}/latest`);
    url.searchParams.append("location", location);

    console.log("Fetching latest data from:", url.toString());

    const response = await fetchWithRetry(url.toString());
    
    if (!response.ok) {
      const errorText = await response.text();
      if (response.status === 404) {
        // no latest data
        return null;
      }
      console.error(`API Error ${response.status}:`, errorText);
      throw new Error(`Failed to fetch latest data: ${response.status} - ${errorText}`);
    }
    
    const data: LatestResponse = await response.json();
    const record = data.latest || null;
    
    // Normalize field names: timestamp -> Timestamp
    if (record) {
      if (record.timestamp && !record.Timestamp) {
        record.Timestamp = record.timestamp;
      }
    }
    
    return record;
  } catch (error: any) {
    if (error.message && error.message.includes("Unsupported location")) {
      // let caller handle
    } else {
      console.error("Error fetching latest data:", error);
    }
    throw error;
  }
}

/**
 * Fetch sensor data dalam range tanggal
 * Endpoint: GET /by-date-range?location={location}&start={start}&end={end}
 * Date format: YYYY-MM-DD
 * Returns: DateRangeResponse dengan array sensor records di property 'data'
 * Fields will be normalized: timestamp -> Timestamp
 */
export async function fetchDataByDateRange(
  location: string,
  startDate: string,
  endDate: string
): Promise<SensorRecord[]> {
  try {
    await validateLocation(location);

    const url = new URL(`${API_BASE}/by-date-range`);
    url.searchParams.append("location", location);
    url.searchParams.append("start", startDate);
    url.searchParams.append("end", endDate);

    console.log("Fetching data from:", url.toString());

    const response = await fetchWithRetry(url.toString());
    
    if (!response.ok) {
      const errorText = await response.text();
      if (response.status === 404) {
        // empty range -> return []
        return [];
      }
      console.error(`API Error ${response.status}:`, errorText);
      throw new Error(`Failed to fetch data by date range: ${response.status} - ${errorText}`);
    }
    
    const data: DateRangeResponse = await response.json();
    const records = data.data || [];
    
    // Normalize field names: timestamp -> Timestamp for all records
    records.forEach((record) => {
      if (record.timestamp && !record.Timestamp) {
        record.Timestamp = record.timestamp;
      }
    });
    
    console.log(`Fetched ${records.length} records from backend`);
    return records;
  } catch (error: any) {
    if (error.message && error.message.includes("Unsupported location")) {
      // caller already handles
    } else {
      console.error("Error fetching data by date range:", error);
    }
    throw error;
  }
}
