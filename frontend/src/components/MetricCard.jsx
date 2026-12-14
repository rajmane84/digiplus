export default function MetricCard({
    title,
    value,
    description,
    icon: Icon,
    accent = "blue",
  }) {
    return (
      <div className="metric-card">
        <div className={`metric-icon ${accent}`}>
          <Icon size={21} />
        </div>
  
        <div className="metric-content">
          <p className="metric-title">{title}</p>
          <h3>{value ?? "—"}</h3>
          <span>{description}</span>
        </div>
      </div>
    );
  }