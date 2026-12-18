/**
 * APIx — Real-Time Airfare Price Index Prototype
 * SIH 2026 PS 26056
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
import { BarChart3, Grid3X3, TrendingUp, Plane, ShieldCheck, Sparkles } from "lucide-react";

type DashboardView = "overview" | "airlines" | "heatmap" | "elasticity";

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
      // React StrictMode can mount effects twice in development; this also prevents rapid refresh loops.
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

  return (
    <div className="min-h-screen bg-[#f8fafc] text-slate-900 flex flex-col font-sans">
      {/* 1. Header Bar with Top-Right Logo and Flight Compliance Badges */}
      <Header
        onOpenCompliance={() => setIsComplianceOpen(true)}
        onOpenInstitutional={() => setIsInstitutionalOpen(true)}
        onOpenFlightCompliance={() => setIsFlightComplianceOpen(true)}
      />

      <div
        role="status"
        aria-live="polite"
        className={`mx-auto mt-4 flex w-full max-w-7xl items-center gap-3 rounded-xl border px-4 py-3 text-sm shadow-sm ${scrapeStatus === "error" ? "border-amber-200 bg-amber-50 text-amber-900" : "border-blue-100 bg-blue-50 text-blue-900"}`}
      >
        <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${scrapeStatus === "running" || scrapeStatus === "starting" ? "animate-pulse bg-amber-500" : scrapeStatus === "error" ? "bg-amber-500" : "bg-emerald-500"}`} />
        <div className="min-w-0 flex-1">
          <p className="font-semibold">
            {scrapeStatus === "running" || scrapeStatus === "starting"
              ? "Automatic live price ingestion"
              : scrapeStatus === "error"
                ? "Live ingestion temporarily unavailable"
                : "Automatic live ingestion enabled"}
          </p>
          <p className="mt-0.5 text-xs opacity-80">{scrapeMessage}</p>
        </div>
        <span className="hidden shrink-0 text-[10px] font-bold uppercase tracking-wider sm:block">
          {scrapeStatus === "running" || scrapeStatus === "starting" ? "Fetching" : scrapeStatus === "error" ? "Retry scheduled" : "Auto"}
        </span>
      </div>

      {/* Main Dashboard Container */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {/* Navigation / View Switcher Tabs */}
        <div className="mb-6 flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-white p-2.5 rounded-2xl border border-slate-200 shadow-2xs">
          <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-xl overflow-x-auto">
            <button
              id="view-tab-overview"
              onClick={() => setActiveView("overview")}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-bold transition-all whitespace-nowrap ${
                activeView === "overview"
                  ? "bg-white text-[#1f6feb] shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <BarChart3 className="w-4 h-4" />
              <span>Index & Corridors</span>
            </button>

            <button
              id="view-tab-airlines"
              onClick={() => setActiveView("airlines")}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-bold transition-all whitespace-nowrap ${
                activeView === "airlines"
                  ? "bg-white text-[#1f6feb] shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Plane className="w-4 h-4 text-[#1f6feb]" />
              <span>Airlines & Fleet Matrix (6E, AI, QP, IX, SG, UK)</span>
            </button>

            <button
              id="view-tab-heatmap"
              onClick={() => setActiveView("heatmap")}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-bold transition-all whitespace-nowrap ${
                activeView === "heatmap"
                  ? "bg-white text-[#1f6feb] shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Grid3X3 className="w-4 h-4" />
              <span>Route Heatmap</span>
            </button>

            <button
              id="view-tab-elasticity"
              onClick={() => setActiveView("elasticity")}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-bold transition-all whitespace-nowrap ${
                activeView === "elasticity"
                  ? "bg-white text-[#1f6feb] shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <TrendingUp className="w-4 h-4" />
              <span>Lead-Time Elasticity</span>
            </button>
          </div>

          {/* Right Indicator and Flight Compliance Trigger */}
          <div className="flex items-center gap-2 px-1">
            <button
              id="open-flight-compliance-audit"
              type="button"
              aria-haspopup="dialog"
              aria-expanded={isFlightComplianceOpen}
              onClick={() => setIsFlightComplianceOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 transition-colors"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
              <span>CAR Sec-3 & Rule 135 Audit</span>
            </button>

            <span className="hidden sm:inline-flex items-center gap-1.5 text-xs text-slate-500 font-medium pl-2">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
              10 Routes · 6 Carriers
            </span>
          </div>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-24 text-slate-500 text-sm">
            <div className="animate-pulse flex flex-col items-center gap-2">
              <div className="w-8 h-8 rounded-full border-2 border-[#1f6feb] border-t-transparent animate-spin"></div>
              <span>Loading APIx Airfare Index & Route Data...</span>
            </div>
          </div>
        ) : error ? (
          <div className="bg-red-50 border border-red-200 text-red-700 p-4 rounded-xl text-sm">
            {error}
          </div>
        ) : (
          <div>
            {/* View 1: Overview (Index Chart, 10 Route Cards, Alerts) */}
            {activeView === "overview" && (
              <div className="space-y-8 animate-in fade-in duration-200">
                <IndexOverview initialData={dailyIndex} />
                <RouteBreakdown
                  routes={routes}
                  onSelectRoute={(route) => setSelectedRoute(route)}
                />
                <AlertsPanel alerts={alerts} />
              </div>
            )}

            {/* View 2: Airline Carriers & Fleet Benchmark Matrix */}
            {activeView === "airlines" && (
              <div className="animate-in fade-in duration-200">
                <AirlineComparison
                  routes={routes}
                  onSelectRoute={(route) => setSelectedRoute(route)}
                />
              </div>
            )}

            {/* View 3: Route-Level Fare Heatmap (Route × Advance-Purchase Window) */}
            {activeView === "heatmap" && (
              <div className="animate-in fade-in duration-200">
                <RouteHeatmap
                  routes={routes}
                  onSelectRoute={(route) => setSelectedRoute(route)}
                />
              </div>
            )}

            {/* View 4: Lead-Time Fare Elasticity Curve (T+45 to T+1) */}
            {activeView === "elasticity" && (
              <div className="animate-in fade-in duration-200">
                <LeadTimeElasticity
                  routes={routes}
                  onSelectRoute={(route) => setSelectedRoute(route)}
                />
              </div>
            )}
          </div>
        )}
      </main>

      {/* Modal for Route Fare Inspection, 2-Component Breakdown & Forecasting */}
      {selectedRoute && (
        <RouteDetailModal
          route={selectedRoute}
          onClose={() => setSelectedRoute(null)}
        />
      )}

      {/* Modal for Source Robots.txt & Compliance Audit */}
      <ComplianceModal
        isOpen={isComplianceOpen}
        onClose={() => setIsComplianceOpen(false)}
      />

      {/* Modal for Institutional NSO/RBI Access Tier */}
      <InstitutionalModal
        isOpen={isInstitutionalOpen}
        onClose={() => setIsInstitutionalOpen(false)}
      />

      {/* Modal for DGCA Flight Regulatory & Rule 135 Compliance */}
      <FlightComplianceModal
        isOpen={isFlightComplianceOpen}
        onClose={() => setIsFlightComplianceOpen(false)}
      />
    </div>
  );
}
