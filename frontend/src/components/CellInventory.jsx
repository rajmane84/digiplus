import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import Panel from "./Panel";
import StatusBadge from "./StatusBadge";

export default function CellInventory({ cells }) {
  const [search, setSearch] = useState("");

  const filteredCells = useMemo(() => {
    const query = search.toLowerCase().trim();

    if (!query) return cells;

    return cells.filter((cell) =>
      [
        cell.cell_id,
        cell.site_id,
        cell.cluster,
        cell.vendor,
        cell.band_mhz,
      ]
        .join(" ")
        .toLowerCase()
        .includes(query)
    );
  }, [cells, search]);

  return (
    <Panel
      title="Cell inventory"
      subtitle={`${filteredCells.length} of ${cells.length} cells`}
      action={
        <div className="search-box">
          <Search size={16} />

          <input
            type="text"
            placeholder="Search cells..."
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>
      }
    >
      <div className="table-wrapper inventory-table">
        <table>
          <thead>
            <tr>
              <th>Cell ID</th>
              <th>Site ID</th>
              <th>Cluster</th>
              <th>Vendor</th>
              <th>Band</th>
              <th>Status</th>
            </tr>
          </thead>

          <tbody>
            {filteredCells.length === 0 ? (
              <tr>
                <td colSpan="6" className="empty-cell">
                  No matching cells found.
                </td>
              </tr>
            ) : (
              filteredCells.map((cell) => (
                <tr key={cell.cell_id}>
                  <td className="strong-cell">{cell.cell_id}</td>
                  <td>{cell.site_id}</td>
                  <td>{cell.cluster}</td>
                  <td>{cell.vendor}</td>
                  <td>{cell.band_mhz} MHz</td>
                  <td>
                    <StatusBadge status={cell.status} />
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