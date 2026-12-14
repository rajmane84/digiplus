export default function StatusBadge({ status }) {
    const normalized = String(status || "").toLowerCase();
  
    let className = "neutral";
  
    if (
      normalized === "planned" ||
      normalized === "active"
    ) {
      className = "success";
    } else if (
      normalized === "unplanned" ||
      normalized === "inactive"
    ) {
      className = "danger";
    } else if (normalized === "warning") {
      className = "warning";
    }
  
    return (
      <span className={`status-badge ${className}`}>
        {status || "Unknown"}
      </span>
    );
  }