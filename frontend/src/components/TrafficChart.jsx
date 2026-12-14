import {
    Area,
    AreaChart,
    CartesianGrid,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis,
  } from "recharts";
  
  import Panel from "./Panel";
  
  function formatTime(timestamp) {
    if (!timestamp) return "";
  
    return new Date(timestamp).toLocaleTimeString("en-IN", {
      hour: "2-digit",
      minute: "2-digit",
    });
  }
  
  export default function TrafficChart({
    readings,
    selectedCell,
    onCellChange,
    cells,
    loading,
  }) {
    const chartData = [...readings]
      .sort((a, b) => new Date(a.ts) - new Date(b.ts))
      .map((reading) => ({
        ...reading,
        time: formatTime(reading.ts),
        trafficMB: Number(reading.traffic_bytes || 0) / 1_000_000,
      }));
  
    return (
      <Panel
        title="Traffic overview"
        subtitle="Download traffic for the selected cell"
        action={
          <select
            className="cell-select"
            value={selectedCell}
            onChange={(event) => onCellChange(event.target.value)}
          >
            {cells.map((cell) => (
              <option key={cell.cell_id} value={cell.cell_id}>
                {cell.cell_id}
              </option>
            ))}
          </select>
        }
      >
        {loading ? (
          <div className="chart-empty">Loading readings...</div>
        ) : chartData.length === 0 ? (
          <div className="chart-empty">
            No readings available for this cell.
          </div>
        ) : (
          <div className="chart-container">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={chartData}
                margin={{ top: 10, right: 12, left: -15, bottom: 0 }}
              >
                <defs>
                  <linearGradient
                    id="trafficGradient"
                    x1="0"
                    y1="0"
                    x2="0"
                    y2="1"
                  >
                    <stop
                      offset="0%"
                      stopColor="#4778ed"
                      stopOpacity={0.25}
                    />
                    <stop
                      offset="100%"
                      stopColor="#4778ed"
                      stopOpacity={0.01}
                    />
                  </linearGradient>
                </defs>
  
                <CartesianGrid
                  stroke="#edf0f5"
                  strokeDasharray="4 4"
                  vertical={false}
                />
  
                <XAxis
                  dataKey="time"
                  tick={{ fill: "#8992a5", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  minTickGap={30}
                />
  
                <YAxis
                  tick={{ fill: "#8992a5", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(value) => `${value.toFixed(0)}`}
                />
  
                <Tooltip
                  contentStyle={{
                    border: "1px solid #edf0f5",
                    borderRadius: "10px",
                    boxShadow: "0 6px 20px rgba(20, 35, 70, 0.08)",
                  }}
                  formatter={(value) => [
                    `${Number(value).toFixed(3)} MB`,
                    "Traffic",
                  ]}
                  labelFormatter={(label) => `Time: ${label}`}
                />
  
                <Area
                  type="monotone"
                  dataKey="trafficMB"
                  stroke="#4778ed"
                  strokeWidth={2}
                  fill="url(#trafficGradient)"
                  activeDot={{ r: 4 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </Panel>
    );
  }