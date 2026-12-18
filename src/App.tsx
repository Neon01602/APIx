/**
 * APIx — Real-Time Airfare Price Index
 * SIH 2026 PS 26056
 *
 * UI shell reconstruction only. Existing data flows, API calls, feature modules,
 * filters, charts, route selection and modal workflows are intentionally retained.
 */
import React, { useState, useEffect } from "react";
import { Header } from "./components/Header";
import { IndexOverview } from "./components/IndexOverview";
import { RouteBreakdown } from "./components/RouteBreakdown";
import { AlertsPanel } from "./components/AlertsPanel";
import { RouteHeatmap } from "./components/RouteHeatmap";
import { LeadTimeElasticity } from "./components/LeadTimeElasticity";
import { AirlineComparison } from "./components/AirlineComparison";
import { RouteDetailModal } from "./components/RouteDetailModal";
import { ComplianceModal } from "./components/ComplianceModal";
import { InstitutionalModal } from "./components/InstitutionalModal";
import { FlightComplianceModal } from "./components/FlightComplianceModal";
import { DailyIndexPoint, RouteSummary, ActiveAlert } from "./types";
import {
  BarChart3,
  Grid3X3,
  TrendingUp,
  Plane,
  ShieldCheck,
  Sparkles,
  Activity,
  ArrowUpRight,
} from "lucide-react";

type DashboardView = "overview" | "airlines" | "heatmap" | "elasticity";

const VIEW_META = {
  overview: {
    eyebrow: "MARKET OVERVIEW",
    title: "Airfare intelligence, at a glance.",
    description: "Track the domestic airfare index, inspect live route corridors and monitor emerging price anomalies.",
  },
  airlines: {
    eyebrow: "CARRIER INTELLIGENCE",
    title: "Compare airline performance.",
    description: "Explore carrier-level benchmarks, fleet signals and route coverage across the monitored network.",
  },
  heatmap: {
    eyebrow: "CORRIDOR ANALYSIS",
    title: "Read the fare landscape.",
    description: "Compare route-level fare behaviour across advance-purchase windows and identify high-pressure corridors.",
  },
  elasticity: {
    eyebrow: "BOOKING-WINDOW ANALYSIS",
    title: "Understand price movement over time.",
    description: "Inspect how fares evolve from early booking to departure and compare the shape of each route's curve.",
  },
} as const;

export default function App() {
  const [activeView, setActiveView] = useState<DashboardView>("overview");
  const [dailyIndex, setDailyIndex] = useState<DailyIndexPoint[]>([]);
  const [routes, setRoutes] = useState<RouteSummary[]>([]);
  const [alerts, setAlerts] = useState<ActiveAlert[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedRoute, setSelectedRoute] = useState<RouteSummary | null>(null);
  const [isComplianceOpen, setIsComplianceOpen] = useState<boolean>(false);
  const [isInstitutionalOpen, setIsInstitutionalOpen] = useState<boolean>(false);
  const [isFlightComplianceOpen, setIsFlightComplianceOpen] = useState<boolean>(false);

  const [scrapeStatus, setScrapeStatus] = useState<"starting" | "running" | "success" | "error">("starting");
  const [scrapeMessage, setScrapeMessage] = useState("Preparing automatic live fare collection...");

  useEffect(() => {
    let isMounted = true;

    const loadData = async (showLoader = false) => {
      try {
        if (showLoader && isMounted) setLoading(true);
        if (isMounted) setError(null);

        const [indexRes, routesRes, alertsRes] = await Promise.all([
          fetch("/api/index/daily"),
          fetch("/api/routes"),
          fetch("/api/alerts"),
        ]);

        if (!indexRes.ok || !routesRes.ok || !alertsRes.ok) {
          throw new Error("Failed to load one or more API endpoints.");
        }

        const [indexData, routesData, alertsData] = await Promise.all([
          indexRes.json(),
          routesRes.json(),
          alertsRes.json(),
        ]);

        if (isMounted) {
          setDailyIndex(indexData);
          setRoutes(routesData);
          setAlerts(alertsData);
        }
      } catch (err) {
        console.error("Data fetch error:", err);
        if (isMounted) setError("Error loading airfare data from backend.");
      } finally {
        if (showLoader && isMounted) setLoading(false);
      }
    };

    const triggerAutomaticScrape = async () => {
      const cooldownKey = "apix:last-auto-scrape-at";
      const lastAttempt = Number(window.sessionStorage.getItem(cooldownKey) || "0");
      // Prevent StrictMode duplicate triggers and rapid refresh loops.
      if (Date.now() - lastAttempt < 60_000) return;

      window.sessionStorage.setItem(cooldownKey, String(Date.now()));
      if (isMounted) {
        setScrapeStatus("running");
        setScrapeMessage("Fetching current fares from the permitted live source across the pilot routes...");
      }

      try {
        const response = await fetch("/api/scraper/trigger", { method: "POST" });
        const data = await response.json();
        if (!response.ok) {
          throw new Error(data.detail || data.error || `Scraper returned HTTP ${response.status}`);
        }

        if (data.status === "SCRAPE_IN_PROGRESS") {
          if (isMounted) {
            setScrapeStatus("running");
            setScrapeMessage("A live collection cycle is already running. Dashboard data will refresh when it completes.");
          }
          return;
        }

        const observed = Number(data.live_records || 0);
        const calibrated = Number(data.calibrated_records || 0);
        if (isMounted) {
          setScrapeStatus("success");
          setScrapeMessage(
            data.cached
              ? `Recent collection reused: ${observed} source-observed fares and ${calibrated} calibrated estimates.`
              : `Collection complete: ${observed} source-observed fares and ${calibrated} calibrated estimates. The index is refreshing.`
          );
        }
        await loadData(false);
      } catch (err) {
        console.error("Automatic live scrape failed:", err);
        if (isMounted) {
          setScrapeStatus("error");
          setScrapeMessage("Live collection could not complete. Previously stored dashboard data remains available.");
        }
      }
    };

    const initializeDashboard = async () => {
      await loadData(true);
      if (isMounted) await triggerAutomaticScrape();
    };

    void initializeDashboard();
    const refreshTimer = window.setInterval(() => {
      if (isMounted) void triggerAutomaticScrape();
    }, 15 * 60 * 1000);

    return () => {
      isMounted = false;
      window.clearInterval(refreshTimer);
    };
  }, []);

  const view = VIEW_META[activeView];
  const scrapeLabel =
    scrapeStatus === "running" || scrapeStatus === "starting"
      ? "Live collection in progress"
      : scrapeStatus === "error"
        ? "Live collection needs attention"
        : "Live collection enabled";

  const navItems = [
    { id: "overview" as const, label: "Index & corridors", short: "Overview", icon: BarChart3 },
    { id: "airlines" as const, label: "Airlines & fleet", short: "Airlines", icon: Plane },
    { id: "heatmap" as const, label: "Route heatmap", short: "Heatmap", icon: Grid3X3 },
    { id: "elasticity" as const, label: "Lead-time elasticity", short: "Elasticity", icon: TrendingUp },
  ];

  return (
    <div className="apix-app min-h-screen flex flex-col">
      <Header
        onOpenCompliance={() => setIsComplianceOpen(true)}
        onOpenInstitutional={() => setIsInstitutionalOpen(true)}
        onOpenFlightCompliance={() => setIsFlightComplianceOpen(true)}
      />

      <div className="apix-status-wrap">
        <div
          role="status"
          aria-live="polite"
          className={`apix-status apix-status--${scrapeStatus}`}
        >
          <span className={`apix-status__indicator apix-status__indicator--${scrapeStatus}`} />
          <div className="apix-status__copy">
            <span className="apix-status__eyebrow">DATA PIPELINE</span>
            <strong>{scrapeLabel}</strong>
            <p>{scrapeMessage}</p>
          </div>
          <span className="apix-status__state">
            <Activity size={15} />
            {scrapeStatus === "running" || scrapeStatus === "starting"
              ? "FETCHING"
              : scrapeStatus === "error"
                ? "RETRY SCHEDULED"
                : "AUTOMATED"}
          </span>
        </div>
      </div>

      <main className="apix-main">
        <section className="apix-page-intro" aria-labelledby="apix-page-title">
          <div className="apix-page-intro__copy">
            <div className="apix-kicker">
              <span className="apix-kicker__line" />
              <span>{view.eyebrow}</span>
              <Sparkles size={13} />
            </div>
            <h1 id="apix-page-title">{view.title}</h1>
            <p>{view.description}</p>
          </div>
          <div className="apix-network-summary" aria-label="Monitored network">
            <div className="apix-network-summary__icon"><Plane size={19} /></div>
            <div>
              <strong>India domestic network</strong>
              <span>10 monitored routes · 6 carriers</span>
            </div>
            <ArrowUpRight className="apix-network-summary__arrow" size={17} />
          </div>
        </section>

        <section className="apix-workspace" aria-label="Dashboard workspace">
          <div className="apix-workspace__topline">
            <div>
              <span className="apix-section-label">WORKSPACE</span>
              <span className="apix-workspace__hint">Choose an intelligence view</span>
            </div>
            <button
              id="open-flight-compliance-audit"
              type="button"
              aria-haspopup="dialog"
              aria-expanded={isFlightComplianceOpen}
              onClick={() => setIsFlightComplianceOpen(true)}
              className="apix-audit-button"
            >
              <ShieldCheck size={16} />
              <span>CAR Sec-3 & Rule 135 Audit</span>
            </button>
          </div>

          <nav className="apix-view-nav" aria-label="Dashboard views">
            {navItems.map(({ id, label, short, icon: Icon }) => (
              <button
                key={id}
                id={`view-tab-${id}`}
                type="button"
                aria-current={activeView === id ? "page" : undefined}
                onClick={() => setActiveView(id)}
                className={`apix-view-tab ${activeView === id ? "is-active" : ""}`}
              >
                <span className="apix-view-tab__icon"><Icon size={17} /></span>
                <span className="apix-view-tab__label">{label}</span>
                <span className="apix-view-tab__short">{short}</span>
              </button>
            ))}
          </nav>
        </section>

        {loading ? (
          <div className="apix-loading" role="status" aria-live="polite">
            <div className="apix-loading__mark"><Plane size={23} /></div>
            <span className="apix-loading__title">Preparing the intelligence workspace</span>
            <span className="apix-loading__detail">Loading index, route and alert data…</span>
          </div>
        ) : error ? (
          <div className="apix-error" role="alert">
            <div className="apix-error__icon"><Activity size={18} /></div>
            <div>
              <strong>Dashboard data could not be loaded</strong>
              <p>{error}</p>
            </div>
          </div>
        ) : (
          <div className="apix-view-content" key={activeView}>
            {activeView === "overview" && (
              <div className="apix-overview-stack">
                <IndexOverview initialData={dailyIndex} />
                <RouteBreakdown routes={routes} onSelectRoute={(route) => setSelectedRoute(route)} />
                <AlertsPanel alerts={alerts} />
              </div>
            )}

            {activeView === "airlines" && (
              <AirlineComparison routes={routes} onSelectRoute={(route) => setSelectedRoute(route)} />
            )}

            {activeView === "heatmap" && (
              <RouteHeatmap routes={routes} onSelectRoute={(route) => setSelectedRoute(route)} />
            )}

            {activeView === "elasticity" && (
              <LeadTimeElasticity routes={routes} onSelectRoute={(route) => setSelectedRoute(route)} />
            )}
          </div>
        )}
      </main>

      {selectedRoute && (
        <RouteDetailModal route={selectedRoute} onClose={() => setSelectedRoute(null)} />
      )}

      <ComplianceModal isOpen={isComplianceOpen} onClose={() => setIsComplianceOpen(false)} />
      <InstitutionalModal isOpen={isInstitutionalOpen} onClose={() => setIsInstitutionalOpen(false)} />
      <FlightComplianceModal isOpen={isFlightComplianceOpen} onClose={() => setIsFlightComplianceOpen(false)} />
    </div>
  );
}
