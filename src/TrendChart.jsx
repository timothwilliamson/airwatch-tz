
import { classifyPM25 } from './airQuality'

function TrendChart({ data = [] }) {
  const values = data
    .map(item => item.pm25)
    .filter(value => value != null && Number.isFinite(Number(value)))
    .map(Number)

  if (data.length === 0 || values.length === 0) {
    return (
      <section className="trend-section">
        <h2>24-hour PM2.5 trend</h2>
        <p>Hourly forecast is unavailable.</p>
      </section>
    )
  }

  const maximum = Math.max(5, Math.ceil(Math.max(...values) / 5) * 5)

  const levels = [
    maximum,
    maximum * 0.75,
    maximum * 0.5,
    maximum * 0.25,
    0
  ]

  return (
    <section className="trend-section">
      <div className="trend-heading">
        <div>
          <h2>24-hour PM2.5 trend</h2>
          <p>Hourly forecast · μg/m³</p>
        </div>
      </div>

      <div className="bar-chart">
        <div className="chart-scale">
          {levels.map((level, index) => (
            <span key={index}>{Math.round(level)}</span>
          ))}
        </div>

        <div className="chart-content">
          <div className="chart-grid">
            {levels.map((level, index) => (
              <div key={index} className="grid-line" />
            ))}
          </div>

          <div className="chart-bars">
            {data.map((item, index) => {
              const value = item.pm25
              const valid = value != null && Number.isFinite(Number(value))
              const height = valid
                ? (Number(value) / maximum) * 100
                : 0

              return (
                <div className="chart-column" key={item.time}>
                  <div
                    className="chart-bar"
                    style={{
                      height: `${height}%`,
                      background: valid
                        ? classifyPM25(value).color
                        : '#cbd5e1'
                    }}
                    title={valid ? `${value} μg/m³` : 'Unavailable'}
                  />

                  <small>
                    {index % 3 === 0
                      ? item.time.slice(11, 16)
                      : ''}
                  </small>
                </div>
              )
            })}
          </div>
        </div>
      </div>
    </section>
  )
}

export default TrendChart
