
import { useEffect, useMemo, useState } from 'react'
import { supabase } from './supabase'
import translations from './translations'
import './StationChart.css'

const ranges = {
  '24 Hours': 24,
  '7 Days': 24 * 7,
  '30 Days': 24 * 30
}

const rangeKeys = {
  '24 Hours': 'hours24',
  '7 Days': 'days7',
  '30 Days': 'days30'
}

export default function StationChart({ language = 'en' }) {
  const t = key => translations[language]?.[key] ?? translations.en[key] ?? key

  const [readings, setReadings] = useState([])
  const [range, setRange] = useState('24 Hours')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true

    async function loadHistory() {
      setLoading(true)
      setError('')

      const start = new Date(
        Date.now() - ranges[range] * 60 * 60 * 1000
      ).toISOString()

      const { data, error } = await supabase
        .from('air_quality_history')
        .select('station_id, station_name, value, unit, recorded_at')
        .eq('parameter', 'pm25')
        .gte('recorded_at', start)
        .order('recorded_at', { ascending: true })
        .limit(5000)

      if (!active) return

      if (error) {
        setError(error.message)
        setReadings([])
      } else {
        setReadings(data || [])
      }

      setLoading(false)
    }

    loadHistory()

    return () => {
      active = false
    }
  }, [range])

  const stations = useMemo(() => {
    const names = [...new Set(
      readings.map(reading => reading.station_name)
    )]

    return names.map(name => ({
      name,
      label: name,
      points: readings
        .filter(reading => reading.station_name === name)
        .map(reading => ({
          time: new Date(reading.recorded_at),
          value: Number(reading.value)
        }))
        .filter(point =>
          Number.isFinite(point.value) &&
          !Number.isNaN(point.time.getTime())
        )
        .sort((a, b) => a.time - b.time)
    }))
  }, [readings])

  const allPoints = stations.flatMap(s => s.points)

  const width = 800
  const height = 340
  const left = 65
  const right = 25
  const top = 25
  const bottom = 55
  const plotWidth = width - left - right
  const plotHeight = height - top - bottom

  const minTime = Date.now() - ranges[range] * 60 * 60 * 1000
  const maxTime = Date.now()

  const maxValue = Math.max(10, ...allPoints.map(p => p.value))
  const yMax = Math.ceil(maxValue / 5) * 5

  function xPosition(time) {
    return left +
      ((time.getTime() - minTime) / (maxTime - minTime)) * plotWidth
  }

  function yPosition(value) {
    return top + plotHeight - (value / yMax) * plotHeight
  }

  const colors = ['#2563eb', '#f97316', '#16a34a', '#9333ea']

  return (
    <section className="history-chart card">
      <div className="history-heading">
        <div>
          <h2>{t('historyTitle')}</h2>
          <p>{t('historyDescription')}</p>
        </div>

        <div className="history-filters">
          {Object.keys(ranges).map(option => (
            <button
              key={option}
              className={range === option ? 'active' : ''}
              onClick={() => setRange(option)}
            >
              {t(rangeKeys[option])}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <p className="history-message">{t('loadingHistory')}</p>
      ) : error ? (
        <p className="history-message history-error">
          {t('couldNotLoad')} {error}
        </p>
      ) : readings.length === 0 ? (
        <p className="history-message">{t('noHistory')}</p>
      ) : stations.length === 0 ? (
        <p className="history-message">{t('noMatchingStation')}</p>
      ) : (
        <>
          <div className="history-chart-scroll">
            <svg
              viewBox={`0 0 ${width} ${height}`}
              role="img"
              aria-label={t('historyTitle')}
            >
              {[0, 1, 2, 3, 4].map(i => {
                const value = (yMax / 4) * i
                const y = yPosition(value)

                return (
                  <g key={i}>
                    <line
                      x1={left}
                      x2={width - right}
                      y1={y}
                      y2={y}
                      stroke="currentColor"
                      opacity=".15"
                      strokeDasharray="4 5"
                    />
                    <text
                      x={left - 12}
                      y={y + 4}
                      textAnchor="end"
                      fontSize="12"
                      fill="currentColor"
                    >
                      {value.toFixed(0)}
                    </text>
                  </g>
                )
              })}

              <text
                x="16"
                y={height / 2}
                transform={`rotate(-90 16 ${height / 2})`}
                fontSize="12"
                fill="currentColor"
                textAnchor="middle"
              >
                PM2.5 (µg/m³)
              </text>

              {stations.map((station, index) => {
                const points = station.points
                  .map(p => `${xPosition(p.time)},${yPosition(p.value)}`)
                  .join(' ')

                return (
                  <g key={station.name}>
                    <polyline
                      points={points}
                      fill="none"
                      stroke={colors[index % colors.length]}
                      strokeWidth="3"
                      strokeLinejoin="round"
                      strokeLinecap="round"
                    />

                    {station.points.map((p, i) => (
                      <circle
                        key={`${p.time.toISOString()}-${i}`}
                        cx={xPosition(p.time)}
                        cy={yPosition(p.value)}
                        r="4"
                        fill={colors[index % colors.length]}
                      >
                        <title>
                          {station.label}: {p.value} µg/m³
                          {' — '}
                          {p.time.toLocaleString()}
                        </title>
                      </circle>
                    ))}
                  </g>
                )
              })}

              <text
                x={left}
                y={height - 15}
                fontSize="12"
                fill="currentColor"
              >
                {new Date(minTime).toLocaleDateString(
                  language === 'sw' ? 'sw-TZ' : 'en-TZ'
                )}
              </text>

              <text
                x={width - right}
                y={height - 15}
                fontSize="12"
                fill="currentColor"
                textAnchor="end"
              >
                {t('now')}
              </text>
            </svg>
          </div>

          <div className="history-legend">
            {stations.map((station, index) => (
              <span key={station.name}>
                <i style={{
                  background: colors[index % colors.length]
                }} />
                {station.label}
              </span>
            ))}
          </div>

          <p className="history-note">
            {allPoints.length} {t('readingsShown')}
          </p>
        </>
      )}
    </section>
  )
}
