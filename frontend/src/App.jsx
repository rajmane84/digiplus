import {
  Activity,
  AlertTriangle,
  BarChart3,
  RefreshCw,
  RadioTower,
  ShieldCheck,
  Wifi,
} from "lucide-react";

import { useDashboardData } from "./hooks/useDashboardData";

import MetricCard from "./components/MetricCard";
import TrafficChart from "./components/TrafficChart";
import IncidentTable from "./components/IncidentTable";
import SleepingCellsPanel from "./components/SleepingCellsPanel";
import CellInventory from "./components/CellInventory";
import ClusterOverview from "./components/ClusterOverview";

import "./App.css";

function formatNumber(value) {
  return Number(value || 0).toLocaleString("en-IN");
}

function App() {
  const {
    summary,
    incidents,
    sleepingCells,
    cells,
    selectedCell,
    setSelectedCell,
    readings,
    loading,
    readingsLoading,
    error,
    refresh,
  } = useDashboardData();

  if (loading) {
    return (
      <div className="loading-screen">
        <div className="loader" />
        <p>Loading network dashboard...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="error-screen">
        <AlertTriangle size={36} />
        <h2>Unable to load dashboard</h2>
        <p>{error}</p>
        <button className="primary-button" onClick={refresh}>
          Try again
        </button>
      </div>
    );
  }

  const totalTraffic = Number(summary?.totalTrafficGB || 0);
  const meanPrb = Number(summary?.meanPrbPercent || 0);

  return (
    <div className="app-layout">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-icon">
            <RadioTower size={23} />
          </div>

          <div>
            <h1>NetWatch</h1>
            <span>Network Operations</span>
          </div>
        </div>

        <div className="sidebar-section-label">WORKSPACE</div>

        <nav className="sidebar-nav">
          <a href="#overview" className="nav-link active">
            <BarChart3 size={18} />
            Overview
          </a>

          <a href="#incidents" className="nav-link">
            <AlertTriangle size={18} />
            Incidents
          </a>

          <a href="#sleeping-cells" className="nav-link">
            <Activity size={18} />
            Sleeping cells
          </a>

          <a href="#inventory" className="nav-link">
            <Wifi size={18} />
            Cell inventory
          </a>
        </nav>

        <div className="sidebar-bottom">
          <div className="connection-indicator">
            <span className="online-dot" />
            Backend connected
          </div>

          <div className="handover-reference">
            <span>Handover reference</span>
            <strong>NOC-3356</strong>
          </div>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div>
            <div className="breadcrumb">Workspace / Overview</div>
            <h2>Network overview</h2>
          </div>

          <div className="topbar-actions">
            <div className="live-indicator">
              <span className="online-dot" />
              Data available
            </div>

            <button
              className="refresh-button"
              onClick={refresh}
              title="Refresh dashboard"
            >
              <RefreshCw size={17} />
              <span>Refresh</span>
            </button>
          </div>
        </header>

        <div className="dashboard-content" id="overview">
          <section className="welcome-section">
            <div>
              <h1>Network performance</h1>
              <p>
                Monitor traffic, network availability, and
                operational incidents across your cells.
              </p>
            </div>

            <div className="dataset-label">
              <ShieldCheck size={17} />
              <span>Analysis results loaded</span>
            </div>
          </section>

          <section className="metrics-grid">
            <MetricCard
              title="Total traffic"
              value={`${totalTraffic.toLocaleString("en-IN", {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })} GB`}
              description="Combined dataset"
              icon={Activity}
              accent="blue"
            />

            <MetricCard
              title="Mean PRB utilization"
              value={`${meanPrb.toFixed(2)}%`}
              description="Valid PRB readings"
              icon={BarChart3}
              accent="purple"
            />

            <MetricCard
              title="Total incidents"
              value={formatNumber(summary?.totalIncidents)}
              description={`${formatNumber(
                summary?.plannedIncidents
              )} planned · ${formatNumber(
                summary?.unplannedIncidents
              )} unplanned`}
              icon={AlertTriangle}
              accent="orange"
            />

            <MetricCard
              title="Sleeping cell suspects"
              value={formatNumber(sleepingCells.length)}
              description="Detected by analysis"
              icon={RadioTower}
              accent="green"
            />
          </section>

          <section className="primary-grid">
            <TrafficChart
              readings={readings}
              selectedCell={selectedCell}
              onCellChange={setSelectedCell}
              cells={cells}
              loading={readingsLoading}
            />

            <ClusterOverview cells={cells} />
          </section>

          <section id="incidents" className="section-spacing">
            <IncidentTable incidents={incidents} />
          </section>

          <section id="sleeping-cells" className="section-spacing">
            <SleepingCellsPanel suspects={sleepingCells} />
          </section>

          <section id="inventory" className="section-spacing">
            <CellInventory cells={cells} />
          </section>

          <footer className="dashboard-footer">
            <span>NetWatch · Network Operations Dashboard</span>
            <span>Handover reference: NOC-3356</span>
          </footer>
        </div>
      </main>
    </div>
  );
}

export default App;