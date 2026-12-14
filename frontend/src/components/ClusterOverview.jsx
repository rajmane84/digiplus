import Panel from "./Panel";

export default function ClusterOverview({ cells }) {
  const clusterCounts = cells.reduce((result, cell) => {
    const cluster = cell.cluster || "Unknown";
    result[cluster] = (result[cluster] || 0) + 1;
    return result;
  }, {});

  const clusters = Object.entries(clusterCounts).sort(
    (a, b) => b[1] - a[1]
  );

  const maxCount = Math.max(
    ...clusters.map(([, count]) => count),
    1
  );

  return (
    <Panel
      title="Cell distribution"
      subtitle="Number of cells in each network cluster"
    >
      {clusters.length === 0 ? (
        <div className="chart-empty">No cluster data available.</div>
      ) : (
        <div className="cluster-list">
          {clusters.map(([cluster, count]) => (
            <div className="cluster-row" key={cluster}>
              <div className="cluster-label">
                <span>{cluster}</span>
                <strong>{count}</strong>
              </div>

              <div className="progress-track">
                <div
                  className="progress-fill"
                  style={{
                    width: `${(count / maxCount) * 100}%`,
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </Panel>
  );
}