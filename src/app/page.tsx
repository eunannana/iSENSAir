"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import MonitoringHeader, { MonitoringBrand } from "@/components/MonitoringHeader";
import LoadingScreen from "@/components/LoadingScreen";
import NavigationIcon from "@/components/NavigationIcon";
import AboutProject from "@/components/AboutProject";
import UserManual from "@/components/UserManual";
import { useAppearance } from "@/components/AppearanceProvider";
import WeconTable, { type StationView } from "@/components/WeconTable";
import { gatewayLabels, type MonitoringStation } from "@/lib/monitoringStations";
import useStationNetwork, { sampleTime, stationStatusLabels } from "@/lib/useStationNetwork";
import styles from "./page.module.css";

const MapSelector = dynamic(() => import("@/components/MapSelector"), {
  ssr: false,
});

const titles = {
  about: "About",
  dashboard: "Dashboard",
  readings: "Latest readings",
  trends: "Historical trends",
  records: "Data table",
  ai: "AI Analysis",
  alerts: "Alerts",
  reports: "Reports",
  settings: "Settings",
  manual: "User Manual",
};

type PageView = keyof typeof titles;

const stationViews = ["readings", "trends", "records", "ai", "reports"] as const;
const defaultStationKey = "eastwater-preferred-station";
const sidebarPreferenceKey = "isens-air-sidebar-collapsed";
const lastViewKey = "isens-air-last-view";

export default function Page() {
  const { appearance, setAppearance } = useAppearance();
  const [view, setView] = useState<PageView>("dashboard");
  const [stationName, setStationName] = useState<string | null>(null);
  const [menuExpanded, setMenuExpanded] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [menuTooltip, setMenuTooltip] = useState<{ label: string; top: number; left: number } | null>(null);
  const [dashboardReset, setDashboardReset] = useState(0);
  const [preferredStation, setPreferredStation] = useState("semantan");
  const [alertStation, setAlertStation] = useState("all");
  const [alertType, setAlertType] = useState("all");
  const [noticeIndex, setNoticeIndex] = useState(0);
  const [noticesOpen, setNoticesOpen] = useState(false);
  const [showBackToTop, setShowBackToTop] = useState(false);
  const network = useStationNetwork();
  const { stations } = network;
  const defaultStation = stations.find((entry) => entry.name === preferredStation)
    ?? stations.find((entry) => entry.name === "semantan") ?? stations[0];
  const station = stations.find((entry) => entry.name === stationName) ?? defaultStation;
  const navRef = useRef<HTMLElement>(null);
  const indicatorRef = useRef<HTMLSpanElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const linkedView = new URLSearchParams(window.location.search).get("view");
    const explicitView = linkedView === "about" || linkedView === "manual" ? linkedView : null;
    if (explicitView) setView(explicitView);

    try {
      setSidebarCollapsed(localStorage.getItem(sidebarPreferenceKey) === "true");
      const preferred = localStorage.getItem(defaultStationKey);
      if (preferred) setPreferredStation(preferred);

      if (explicitView) {
        localStorage.setItem(lastViewKey, explicitView);
      } else {
        const savedView = localStorage.getItem(lastViewKey);
        if (savedView && Object.prototype.hasOwnProperty.call(titles, savedView)) setView(savedView as PageView);
      }
    } catch {
      // Direct links and in-page navigation work even without browser storage.
    }
  }, []);

  useLayoutEffect(() => {
    const nav = navRef.current;
    const indicator = indicatorRef.current;
    const active = nav?.querySelector<HTMLElement>('button[aria-current="page"]');
    if (!nav || !indicator || !active) return;

    function alignIndicator() {
      if (!nav || !indicator || !active) return;
      const menu = nav.getBoundingClientRect();
      const item = active.getBoundingClientRect();
      indicator.style.width = `${item.width}px`;
      indicator.style.height = `${item.height}px`;
      indicator.style.transform = `translate(${item.left - menu.left}px, ${item.top - menu.top - nav.clientTop}px)`;
      nav.dataset.indicatorReady = String(item.height > 0);
    }

    alignIndicator();
    const observer = new ResizeObserver(alignIndicator);
    observer.observe(nav);
    observer.observe(active);
    return () => observer.disconnect();
  }, [view, menuExpanded, sidebarCollapsed]);

  useLayoutEffect(() => {
    const content = contentRef.current;
    if (!content || view === "dashboard" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const fade = content.animate([{ opacity: .65 }, { opacity: 1 }], { duration: 220, easing: "ease-out" });
    return () => fade.cancel();
  }, [view]);

  useEffect(() => {
    const update = () => {
      setShowBackToTop(window.scrollY > 300);
      setMenuTooltip(null);
    };
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, []);

  function navigate(next: PageView) {
    if (new URLSearchParams(window.location.search).has("view")) {
      window.history.replaceState(null, "", "/");
    }
    setView(next);
    try {
      localStorage.setItem(lastViewKey, next);
    } catch {
      // Navigation still works for the current page.
    }
    if (next === "dashboard") setDashboardReset((value) => value + 1);
    setMenuExpanded(false);
    setMenuTooltip(null);
    setNoticesOpen(false);
    window.scrollTo(0, 0);
  }

  function openAlerts(stationName = "all", type = "all") {
    setAlertStation(stationName);
    setAlertType(type);
    navigate("alerts");
  }

  function selectStation(next: MonitoringStation) {
    setStationName(next.name);
    navigate("readings");
  }

  function showMenuTooltip(target: EventTarget) {
    if (!sidebarCollapsed || !(target instanceof Element)) return;
    const item = target.closest<HTMLElement>("[data-menu-label]");
    const label = item?.dataset.menuLabel;
    if (!item || !label) {
      setMenuTooltip(null);
      return;
    }
    const menu = item.closest("nav")?.parentElement;
    const bounds = item.getBoundingClientRect();
    setMenuTooltip({ label, top: bounds.top + bounds.height / 2, left: (menu?.getBoundingClientRect().right ?? bounds.right) + 8 });
  }

  function menuItem(target: PageView) {
    return (
      <button
        type="button"
        onClick={() => navigate(target)}
        aria-current={target === view ? "page" : undefined}
        aria-label={titles[target]}
        data-menu-label={titles[target]}
      >
        <NavigationIcon name={target} />
        <span className={styles.navLabel}>{titles[target]}</span>
      </button>
    );
  }

  const showDashboard = view === "dashboard";
  const stationView = stationViews.includes(view as StationView);
  const notices = stations.flatMap((entry) => {
    const sample = network.summaries[entry.name];
    if (!sample || sample.status === "checking") return [];
    const event = sample.status !== "reporting"
      ? { type: "Telemetry", message: stationStatusLabels[sample.status] }
      : sample.riskLevel === "High" || sample.riskLevel === "Critical"
        ? { type: "Water quality", message: `${sample.riskLevel} risk in latest assessment` }
        : null;
    if (!event) return [];
    return [{ entry, sample, ...event }];
  });
  const alertRows = notices.filter(({ entry, type }) =>
    (alertStation === "all" || alertStation === entry.name) &&
    (alertType === "all" || alertType === type),
  );
  const priorityNotice = notices.find(({ sample, type }) => type === "Water quality" && sample.riskLevel === "Critical")
    ?? notices.find(({ type }) => type === "Water quality")
    ?? notices.find(({ sample }) => sample.status !== "unlinked")
    ?? notices[0];
  const orderedNotices = priorityNotice
    ? [priorityNotice, ...notices.filter((notice) => notice !== priorityNotice)]
    : [];
  const featuredNotice = orderedNotices.length ? orderedNotices[noticeIndex % orderedNotices.length] : undefined;
  const checkingStations = network.connection === "checking"
    || stations.some(({ name }) => !network.summaries[name] || network.summaries[name].status === "checking");
  const noAlertsMessage = checkingStations ? (stations.length || network.directoryWait ? "Checking station status…" : "Station notifications")
    : network.connection === "unavailable" && !stations.length ? "Station directory unavailable" : "No current alerts";

  useEffect(() => {
    if (notices.length < 2 || noticesOpen) return;
    const timer = window.setInterval(() => {
      setNoticeIndex((index) => (index + 1) % notices.length);
    }, 6000);
    return () => window.clearInterval(timer);
  }, [notices.length, noticesOpen]);

  return (
    <div className={`monitoring-page ${styles.workspace}`} data-sidebar-collapsed={sidebarCollapsed}>
      <header className={styles.topBar}>
        <div className={`monitoring-frame ${styles.topBarInner}`}>
          <button type="button" onClick={() => navigate("dashboard")} aria-label="iSENS-Air dashboard">
            <MonitoringBrand />
          </button>
          <div
            className={styles.noticeDisclosure}
            onBlur={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget)) setNoticesOpen(false);
            }}
            onKeyDown={(event) => {
              if (event.key === "Escape" && noticesOpen) {
                setNoticesOpen(false);
                event.currentTarget.querySelector("button")?.focus();
              }
            }}
          >
            <button
              type="button"
              className={styles.topNotice}
              data-notice={Boolean(featuredNotice)}
              aria-expanded={noticesOpen}
              aria-controls="navbar-alerts"
              onClick={() => setNoticesOpen(!noticesOpen)}
            >
              <NavigationIcon name="alerts" />
              <span className={styles.noticeText} key={featuredNotice ? `${featuredNotice.entry.name}:${featuredNotice.message}` : "network-status"}>
                {featuredNotice ? `${featuredNotice.entry.label} · ${featuredNotice.message}` : noAlertsMessage}
              </span>
              {notices.length > 0 && <span className={styles.noticeCount} aria-label={`${notices.length} alerts`}>{notices.length}</span>}
            </button>
            <section id="navbar-alerts" className={styles.noticePanel} aria-label="Station notifications" hidden={!noticesOpen}>
              <h2>Notifications</h2>
              {orderedNotices.length ? (
                <ul>
                  {orderedNotices.map(({ entry, type, message }) => (
                    <li key={entry.name}>
                      <button type="button" onClick={() => openAlerts(entry.name, type)}>
                        <strong>{entry.label}</strong>
                        <span>{message}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : <p>{noAlertsMessage}</p>}
              <button type="button" className={styles.allAlerts} onClick={() => openAlerts()}>
                View all alerts <span aria-hidden="true">→</span>
              </button>
            </section>
          </div>
        </div>
      </header>
      <div className={`monitoring-frame workspace-layout${showDashboard ? ` ${styles.dashboardLayout}` : ""}`}>
        {showDashboard && <MonitoringHeader className={styles.dashboardHeading} />}
        <aside className={`workspace-sidebar ${styles.sidebar}`} onScroll={() => setMenuTooltip(null)}>
          <button
            type="button"
            className={styles.sidebarToggle}
            aria-controls="workspace-menu"
            aria-expanded={!sidebarCollapsed}
            aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            title={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            onClick={() => {
              const next = !sidebarCollapsed;
              setMenuTooltip(null);
              setSidebarCollapsed(next);
              try {
                localStorage.setItem(sidebarPreferenceKey, String(next));
              } catch {
                // Keep the selected state for the current page.
              }
            }}
          >
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
              <rect x="3" y="4" width="18" height="16" rx="2" />
              <path d="M9 4v16" />
              <path d={sidebarCollapsed ? "m13 9 3 3-3 3" : "m16 9-3 3 3 3"} />
            </svg>
          </button>
          <button
            className="workspace-menu-toggle"
            type="button"
            aria-controls="workspace-menu"
            aria-expanded={menuExpanded}
            onClick={() => setMenuExpanded(!menuExpanded)}
          >
            Dashboard menu <span aria-hidden="true">{menuExpanded ? "▴" : "▾"}</span>
          </button>
          <nav
            ref={navRef}
            id="workspace-menu"
            className="workspace-nav"
            data-expanded={menuExpanded}
            aria-label="Dashboard navigation"
            onPointerOver={(event) => showMenuTooltip(event.target)}
            onPointerLeave={() => setMenuTooltip(null)}
            onFocus={(event) => showMenuTooltip(event.target)}
            onBlur={() => setMenuTooltip(null)}
            onKeyDown={(event) => {
              if (event.key === "Escape") setMenuTooltip(null);
            }}
          >
            <span ref={indicatorRef} className={styles.navIndicator} aria-hidden="true" />
            <p>Monitoring</p>
            {menuItem("dashboard")}
            {menuItem("readings")}

            <p>Data Analytics</p>
            <div className="workspace-submenu">
              {menuItem("trends")}
              {menuItem("records")}
            </div>
            {menuItem("ai")}

            <p>Operations</p>
            {menuItem("alerts")}
            {menuItem("reports")}
            {menuItem("settings")}

            <div className="workspace-help">
              {menuItem("about")}
              {menuItem("manual")}
            </div>
          </nav>
        </aside>
        {menuTooltip && (
          <span className={styles.menuTooltip} style={{ top: menuTooltip.top, left: menuTooltip.left }} aria-hidden="true">
            {menuTooltip.label}
          </span>
        )}

        <div ref={contentRef} className={showDashboard ? `workspace-content ${styles.networkWorkspace}` : `workspace-content ${styles.sectionContent}`} data-view={view}>
          {view === "about" && <AboutProject />}
          {view === "manual" && <UserManual />}
          {showDashboard && (
            <MapSelector
              key={dashboardReset}
              stations={stations}
              onSelect={(selected) => setStationName(selected.name)}
              onOpenDetails={selectStation}
              summaries={network.summaries}
              connection={network.connection}
              directoryWait={network.directoryWait}
              onRefresh={network.refresh}
            />
          )}

          {stationView && !station && network.directoryWait && (
            <LoadingScreen isVisible stage={network.directoryWait} />
          )}
          {stationView && !station && network.connection !== "checking" && (
            <div className="station-panel workspace-empty" role="status">
              <h2>Station directory unavailable</h2>
              <button className="workspace-secondary" type="button" onClick={network.refresh}>Retry</button>
            </div>
          )}
          {stationView && station && (
            <section className="station-dashboard">
              <header className="station-heading workspace-station-heading">
                <div>
                  <button className="monitoring-back" onClick={() => navigate("dashboard")}>
                    <span aria-hidden="true">←</span> Back to dashboard
                  </button>
                  <h1>{titles[view]}</h1>
                  <p>{station.label} · {station.tag} · Gateway {station.id}</p>
                  <p>{gatewayLabels[station.gatewayStatus]}</p>
                </div>
                <label className="workspace-field">
                  <span>Monitoring station</span>
                  <select
                    value={station.name}
                    onChange={(event) => setStationName(event.target.value)}
                  >
                    {stations.map((entry) => (
                      <option key={entry.name} value={entry.name}>{entry.label}</option>
                    ))}
                  </select>
                </label>
              </header>
              {view !== "readings" && station.feedAvailable === null ? (
                <div className="station-panel workspace-empty">
                  <h2>Telemetry feed unavailable</h2>
                  <p>The current connection for {station.label} could not be checked.</p>
                  <button className="workspace-secondary" type="button" onClick={network.refresh}>Retry</button>
                </div>
              ) : view !== "readings" && !station.feedAvailable ? (
                <div className="station-panel workspace-empty">
                  <h2>Telemetry feed not linked</h2>
                  <p>Historical data and reports for {station.label} require a linked historical feed.</p>
                </div>
              ) : (
                <WeconTable key={station.name} initialArea={station.name} stationLabel={station.label} historicalFeed={station.feedAvailable} view={view as StationView} />
              )}
            </section>
          )}

          {view === "alerts" && (
            <section>
              <header className="workspace-heading">
                <h1>Alerts</h1>
                <p>Current telemetry and water-quality notices across the station network.</p>
              </header>
              <div className="station-panel workspace-panel">
                <div className="workspace-toolbar">
                  <label className="workspace-field">
                    <span>Station</span>
                    <select value={alertStation} onChange={(event) => setAlertStation(event.target.value)}>
                      <option value="all">All stations</option>
                      {stations.map((entry) => <option key={entry.name} value={entry.name}>{entry.label}</option>)}
                    </select>
                  </label>
                  <label className="workspace-field">
                    <span>Type</span>
                    <select value={alertType} onChange={(event) => setAlertType(event.target.value)}>
                      <option value="all">All types</option>
                      <option value="Telemetry">Telemetry</option>
                      <option value="Water quality">Water quality</option>
                    </select>
                  </label>
                  <button
                    type="button"
                    className={`workspace-secondary ${styles.alertRefresh}`}
                    onClick={network.refresh}
                    disabled={network.connection === "checking"}
                    aria-label="Refresh station status"
                    title="Refresh station status"
                  >
                    <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M20 4v6h-6" />
                      <path d="M20 10a8 8 0 1 0-.5 5" />
                    </svg>
                  </button>
                </div>
                <div className="workspace-notices" aria-live="polite">
                  {checkingStations && (
                    <p>Checking station readings…</p>
                  )}
                  {alertRows.length ? (
                    <ul>
                      {alertRows.map(({ entry, sample, type, message }) => (
                        <li key={entry.name}>
                          <div>
                            <strong>{message}</strong>
                            <p>{entry.label} · {type}{sample.timestamp ? ` · Sample ${sampleTime.format(new Date(sample.timestamp))} MYT` : ""}</p>
                          </div>
                          <button className="workspace-secondary" onClick={() => selectStation(entry)}>View station</button>
                        </li>
                      ))}
                    </ul>
                  ) : !checkingStations && <p>{!stations.length ? noAlertsMessage : "No current notices match these filters."}</p>}
                </div>
              </div>
            </section>
          )}

          {view === "settings" && (
            <section>
              <header className="workspace-heading">
                <h1>Settings</h1>
                <p>Customize your display, choose a default station, and check the telemetry connection.</p>
              </header>
              <div className="station-panel workspace-panel space-y-4">
                <h2>Display preferences</h2>
                <fieldset className={styles.appearanceChoices}>
                  <legend>Appearance</legend>
                  <div>
                    {([
                      { mode: "system", label: "System", icon: null },
                      { mode: "day", label: "Day", icon: "☀" },
                      { mode: "night", label: "Night", icon: "☾" },
                    ] as const).map(({ mode, label, icon }) => (
                      <label key={mode}>
                        <input type="radio" name="appearance" value={mode} checked={appearance === mode} onChange={() => setAppearance(mode)} />
                        {icon && <span aria-hidden="true">{icon}</span>}
                        {label}
                      </label>
                    ))}
                  </div>
                </fieldset>
                <label className="workspace-field">
                  <span>Default monitoring station</span>
                  <select
                    value={defaultStation?.name ?? ""}
                    disabled={!defaultStation}
                    onChange={(event) => {
                      const next = stations.find((entry) => entry.name === event.target.value);
                      if (!next) return;
                      setPreferredStation(next.name);
                      setStationName(next.name);
                      localStorage.setItem(defaultStationKey, next.name);
                    }}
                  >
                    {stations.map((entry) => <option key={entry.name} value={entry.name}>{entry.label}</option>)}
                  </select>
                </label>
                <p className="text-sm">Saved in this browser. Sample times are shown in Malaysia time (MYT).</p>
              </div>
              <div className="station-panel workspace-panel mt-4 space-y-4">
                <h2>Telemetry service</h2>
                <p role="status">
                  {network.connection === "connected" ? "Station directory API reachable" :
                    network.connection === "checking" ? "Checking connection…" : "Station directory API unavailable"}
                </p>
                <button className="workspace-secondary" onClick={network.refresh} disabled={network.connection === "checking"}>Check connection</button>
              </div>
            </section>
          )}
        </div>
      </div>
      {showBackToTop && (
        <button className="monitoring-to-top" aria-label="Back to top" onClick={() => window.scrollTo(0, 0)}>↑</button>
      )}
    </div>
  );
}
