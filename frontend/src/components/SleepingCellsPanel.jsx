import { Moon, ShieldAlert } from "lucide-react";
import Panel from "./Panel";

function formatLabel(key) {
  return key
    .replace(/([A-Z])/g, " $1")
    .replace(/_/g, " ")
    .replace(/^./, (char) => char.toUpperCase());
}

function formatValue(value) {
  if (value === null || value === undefined) return "—";

  if (typeof value === "number") {
    return Number.isInteger(value) ? value : value.toFixed(2);
  }

  if (typeof value === "object") {
    return JSON.stringify(value);
  }

  return String(value);
}

export default function SleepingCellsPanel({ suspects }) {
  return (
    <Panel
      title="Sleeping cell suspects"
      subtitle="Cells flagged for unusual traffic behaviour"
      action={
        <span className="suspect-count">
          {suspects.length} detected
        </span>
      }
    >
      {suspects.length === 0 ? (
        <div className="empty-state">
          <Moon size={25} />
          <h3>No suspects detected</h3>
          <p>
            The detector has not identified any sleeping cells.
            This does not necessarily mean there are none.
          </p>
        </div>
      ) : (
        <div className="suspect-list">
          {suspects.map((suspect) => (
            <div className="suspect-item" key={suspect.cellId}>
              <div className="suspect-heading">
                <div className="suspect-icon">
                  <ShieldAlert size={18} />
                </div>

                <div>
                  <strong>{suspect.cellId}</strong>
                  <span>Potential sleeping cell</span>
                </div>
              </div>

              {suspect.evidence && (
                <div className="evidence-grid">
                  {Object.entries(suspect.evidence).map(
                    ([key, value]) => (
                      <div className="evidence-item" key={key}>
                        <span>{formatLabel(key)}</span>
                        <strong>{formatValue(value)}</strong>
                      </div>
                    )
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </Panel>
  );
}