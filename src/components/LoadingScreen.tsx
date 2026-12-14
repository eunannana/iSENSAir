export interface LoadingScreenProps {
  isVisible: boolean;
  message?: string;
  stage?: "connecting" | "booting" | "loading";
}

const stageMessages = {
  connecting: "Connecting to the station network…",
  booting: "The data server may be starting up…",
  loading: "Loading river monitoring data…",
};

export default function LoadingScreen({
  isVisible,
  message,
  stage = "loading",
}: LoadingScreenProps) {
  if (!isVisible) return null;

  return (
    <div className="station-panel mt-6 flex items-center gap-3 px-5 py-6 text-sm" role="status">
      <span
        className="h-4 w-4 shrink-0 rounded-full border-2 border-teal-200 border-t-teal-800 motion-safe:animate-spin"
        aria-hidden="true"
      />
      {message ?? stageMessages[stage]}
    </div>
  );
}
