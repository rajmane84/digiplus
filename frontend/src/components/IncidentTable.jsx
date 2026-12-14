import { useMemo, useState } from "react";
import Panel from "./Panel";
import StatusBadge from "./StatusBadge";

export default function IncidentTable({ incidents }) {
  const [filter, setFilter] = useState("all");

  const filteredIncidents = useMemo(() => {
    if (filter === "all") return incidents;

    return incidents.filter(
      (incident) =>
        incident.classification?.toLowerCase() === filter
    );
  }, [incidents, filter]);

  return (
    <Panel
      title="Network incidents"
      subtitle={`${filteredIncidents.length} incidents displayed`}
      action={
        <select
          className="cell-select"
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
        >
          <option value="all">All incidents</option>
          <option value="unplanned">Unplanned</option>
          <option value="planned">Planned</option>
        </select>
      }
    >
      <div className="table-wrapper">
        <table>
          <thead>
            <tr>
              <th>Site</th>
              <th>Cells</th>
              <th>Start time</th>
              <th>Duration</th>
              <th>Classification</th>
            </tr>
          </thead>

          <tbody>
            {filteredIncidents.length === 0 ? (
              <tr>
                <td colSpan="5" className="empty-cell">
                  No incidents found.
                </td>
              </tr>
            ) : (
              filteredIncidents.map((incident) => (
                <tr key={incident.incidentId}>
                  <td className="strong-cell">{incident.siteId}</td>

                  <td>
                    <span className="cell-count">
                      {incident.cellIds?.length || 0} cells
                    </span>
                  </td>

                  <td>
                    {incident.start
                      ? new Date(incident.start).toLocaleString("en-IN")
                      : "—"}
                  </td>

                  <td>{incident.durationMinutes} min</td>

                  <td>
                    <StatusBadge status={incident.classification} />
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}