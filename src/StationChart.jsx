function StationChart({ stations = [], loading = false }) {
  const readings = stations
    .map((station) => {
      const reading =
        station.latestMeasurements?.pm25 ??
        station.measurements?.find(
          (item) => item.parameterKey === 'pm25'
        )

      return reading
        ? {
            name: station.name,
            value: Number(reading.value),
            unit: reading.unit || 'µg/m³',
            isStale: reading.isStale
          }
        : null
    })
    .filter((item) => item && Number.isFinite(item.value))

  const maxValue = Math.max(10, ...readings.map((item) => item.value))

  return (
    <section className="station-chart card">
      <div className="section-heading">
        <div>
          <h2>Station PM2.5 Comparison</h2>
          <p>Latest measured PM2.5 levels across monitoring stations</p>
        </div>
        <span className="chart-unit">µg/m³</span>
      </div>

      {loading ? (
        <p>Loading station readings...</p>
      ) : readings.length === 0 ? (
        <p>No PM2.5 station readings are currently available.</p>
      ) : (
        <div className="station-chart-bars">
          {readings.map((item) => (
            <div className="station-bar-item" key={item.name}>
              <div className="station-bar-value">
                {item.value} {item.unit}
                {item.isStale && (
                  <span className="chart-stale">Older reading</span>
                )}
              </div>

              <div className="station-bar-track">
                <div
                  className="station-bar-fill"
                  style={{
                    height: `${(item.value / maxValue) * 100}%`
                  }}
                />
              </div>

              <strong>{item.name}</strong>
            </div>
          ))}
        </div>
      )}

      <p className="chart-note">
        Source: OpenAQ actual monitoring station measurements.
        This chart compares the latest available readings, not historical trends.
      </p>
    </section>
  )
}

export default StationChart