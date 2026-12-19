
import { useCallback, useEffect, useState } from 'react'
import { classifyPM25 } from './airQuality'
import './App.css'
import MapView from './MapView'
import locations from './locations'
import TrendChart from './TrendChart'

function App() {
  const [airQuality, setAirQuality] = useState({})
  const [loading, setLoading] = useState(true)
  const [selectedCity, setSelectedCity] = useState('Dar es Salaam')
  const [lastUpdated, setLastUpdated] = useState(null)
  const [openaqStations, setOpenaqStations] = useState([])
  const [openaqLoading, setOpenaqLoading] = useState(true)

  const fetchData = useCallback(async () => {
    setLoading(true)

    try {
      const results = await Promise.all(
        locations.map(async (location) => {
          try {
            const [latitude, longitude] = location.position

            const params = new URLSearchParams({
              latitude,
              longitude,
              current: 'pm2_5,pm10',
              hourly: 'pm2_5,pm10',
              forecast_days: '1',
              timezone: 'Africa/Dar_es_Salaam'
            })

            const response = await fetch(
              `https://air-quality-api.open-meteo.com/v1/air-quality?${params}`
            )

            if (!response.ok) {
              throw new Error('API request failed')
            }

            const data = await response.json()

            return [
              location.name,
              {
                pm25: data.current?.pm2_5 ?? null,
                pm10: data.current?.pm10 ?? null,
                time: data.current?.time ?? null,
                hourly: (data.hourly?.time ?? [])
                  .slice(0, 24)
                  .map((time, index) => ({
                    time,
                    pm25: data.hourly.pm2_5?.[index] ?? null
                  }))
              }
            ]
          } catch {
            return [location.name, { error: true }]
          }
        })
      )

      setAirQuality(Object.fromEntries(results))
      setLastUpdated(new Date())
    } finally {
      setLoading(false)
    }
  }, [])
  const fetchOpenAQ = async () => {
    setOpenaqLoading(true)

    try {
      const response = await fetch('/api/openaq')

      if (!response.ok) {
        throw new Error('OpenAQ request failed')
      }

      const data = await response.json()
      setOpenaqStations(data.stations ?? [])
    } catch (error) {
      console.error('OpenAQ:', error)
      setOpenaqStations([])
    } finally {
      setOpenaqLoading(false)
    }
  }
  useEffect(() => {
    fetchData()
    fetchOpenAQ()
  }, [fetchData])

  const reading = airQuality[selectedCity]
  const airStatus = classifyPM25(reading?.pm25)

  const format = (value) =>
    value == null ? '--' : Number(value).toFixed(1)

  return (
    <div className="app">
      <header className="topbar">
        <h2>Air<span>Watch</span></h2>

        <nav>
          <a href="#">Dashboard</a>
          <a href="#overview">Air Quality</a>
          <a href="#about">About</a>
        </nav>
      </header>

      <main className="dashboard">
        <section className="welcome">
          <p className="eyebrow">TANZANIA AIR QUALITY MONITORING</p>

          <h1>Understand the air<br />around you.</h1>
          <center>
          <p>
            Explore air pollution information and discover
            what it means for your environment and health.
          </p>                   
          </center>
        </section>

        <section className="overview" id="overview">
          <div className="section-heading">
            <h2>Air Quality Overview</h2>

            <select
              value={selectedCity}
              onChange={(e) => setSelectedCity(e.target.value)}
            >
              {locations.map((city) => (
                <option key={city.name} value={city.name}>
                  {city.name}
                </option>
              ))}
            </select>

            <button
              className="refresh-button"
              onClick={fetchData}
              disabled={loading}
            >
              {loading ? 'Updating...' : 'Refresh data'}
            </button>
          </div>

          <div className="stats">
            <article className="stat-card">
              <p>PM2.5</p>
              <h2>{loading ? '...' : format(reading?.pm25)}</h2>
              <small>μg/m³</small>

              <div
                className="quality-badge"
                style={{
                  backgroundColor: `${airStatus.color}18`,
                  color: airStatus.color
                }}
              >
                {loading ? 'Checking...' : airStatus.label}
              </div>
            </article>

            <article className="stat-card">
              <p>PM10</p>
              <h2>{loading ? '...' : format(reading?.pm10)}</h2>
              <small>μg/m³</small>
            </article>

            <article className="stat-card">
              <p>Data source</p>
              <h2 className="source-label">Open-Meteo</h2>
              <small>Modelled estimates</small>
            </article>
          </div>

          <div className="health-advice">
            <TrendChart data={reading?.hourly ?? []} />

            <h3>Health information</h3>
            <p>
              {loading
                ? 'Checking air quality...'
                : airStatus.advice}
            </p>
          </div>

          <div className="source-note">
            <strong>Data source:</strong>
            {' '}Air-quality estimates provided by Open-Meteo.
            These values are modelled estimates, not direct
            measurements from local monitoring stations.
          </div>

          <div className="reading-time">
            <span>Last updated:</span>
            <strong>
              {lastUpdated
                ? lastUpdated.toLocaleTimeString('en-TZ', {
                    hour: '2-digit',
                    minute: '2-digit'
                  }) + ' EAT'
                : 'Waiting for data...'}
            </strong>
          </div>

          <div className="reading-time">
            <span>Reading time:</span>
            <strong>
              {reading?.time
                ? reading.time.replace('T', ' ') + ' EAT'
                : 'Unavailable'}
            </strong>
          </div>

          <div className="data-status">
            {loading
              ? 'Retrieving air-quality information...'
              : reading?.error
                ? 'Data unavailable for this location. Please try again.'
                : reading?.time
                  ? `Latest available model time: ${reading.time}`
                  : 'No current reading available.'}
          </div>
        </section>

        <section className="map-section">
          <h2>Explore Air Quality Across Tanzania</h2>

          <MapView
            airQuality={airQuality}
            loading={loading}
            openaqStations={openaqStations}
          />

          <div className="map-legend">
            <strong>PM2.5 levels</strong>
            <span><i style={{ background: '#16834a' }}></i> Low</span>
            <span><i style={{ background: '#2563eb' }}></i> Moderate</span>
            <span><i style={{ background: '#ea580c' }}></i> High</span>
            <span><i style={{ background: '#dc2626' }}></i> Very High</span>
            <span><i style={{ background: '#64748b' }}></i> Unavailable</span>
          </div>
        </section>

        <section className="openaq-section">
          <h2>Actual Monitoring Station Measurements</h2>

          <p>
            Measurements reported by available monitoring
            stations through OpenAQ. These are separate
            from Open-Meteo modelled estimates.
          </p>

          {openaqLoading ? (
            <p>Loading monitoring station data...</p>
          ) : openaqStations.length === 0 ? (
            <p>No monitoring station measurements are currently available.</p>
          ) : (
            <div className="station-grid">
              {openaqStations.map((station) => (
                <article className="stat-card" key={station.id}>
                  <h3>{station.name}</h3>
                  <small>{station.locality || 'Tanzania'}</small>

                  {station.measurements.length === 0 ? (
                    <p>No recent measurements.</p>
                  ) : (
                    station.measurements.map((measurement, index) => (
                      <p key={`${measurement.parameter}-${index}`}>
                        <strong>{measurement.parameter.toUpperCase()}:</strong>{' '}
                        {measurement.value} {measurement.unit}
                        <br />
                        <small>{measurement.time || 'Time unavailable'}</small>
                      </p>
                    ))
                  )}
                </article>
              ))}
            </div>
          )}
        </section>


        <section className="about-section" id="about">
          <h2>About AirWatch TZ</h2>

          <p>
            AirWatch TZ provides accessible air-quality
            information for communities across Tanzania.
            Modelled estimates and monitoring-station
            observations are identified separately.
          </p>
        </section>
      </main>
    </div>
  )
}

export default App
