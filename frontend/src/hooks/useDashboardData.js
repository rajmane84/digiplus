import { useCallback, useEffect, useState } from "react";
import { dashboardApi } from "../services/api";

export function useDashboardData() {
  const [summary, setSummary] = useState(null);
  const [incidents, setIncidents] = useState([]);
  const [sleepingCells, setSleepingCells] = useState([]);
  const [cells, setCells] = useState([]);

  const [selectedCell, setSelectedCell] = useState("");
  const [readings, setReadings] = useState([]);

  const [loading, setLoading] = useState(true);
  const [readingsLoading, setReadingsLoading] = useState(false);
  const [error, setError] = useState("");

  const loadDashboard = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const [summaryData, incidentData, sleepingData, cellData] =
        await Promise.all([
          dashboardApi.getSummary(),
          dashboardApi.getIncidents(),
          dashboardApi.getSleepingCells(),
          dashboardApi.getCells(),
        ]);

      setSummary(summaryData.summary);
      setIncidents(incidentData.incidents || []);
      setSleepingCells(sleepingData.suspects || []);
      setCells(cellData.cells || []);

      setSelectedCell((current) => {
        if (current && cellData.cells.some(
          (cell) => cell.cell_id === current
        )) {
          return current;
        }

        return cellData.cells[0]?.cell_id || "";
      });
    } catch (err) {
      setError(err.message || "Unable to load dashboard data.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  useEffect(() => {
    if (!selectedCell) {
      setReadings([]);
      return;
    }

    let cancelled = false;

    async function loadReadings() {
      try {
        setReadingsLoading(true);

        const data = await dashboardApi.getCellReadings(
          selectedCell,
          100
        );

        if (!cancelled) {
          setReadings(data.readings || []);
        }
      } catch (err) {
        if (!cancelled) {
          setReadings([]);
          console.error("Unable to load cell readings:", err);
        }
      } finally {
        if (!cancelled) {
          setReadingsLoading(false);
        }
      }
    }

    loadReadings();

    return () => {
      cancelled = true;
    };
  }, [selectedCell]);

  return {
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
    refresh: loadDashboard,
  };
}