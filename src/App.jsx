
import { useCallback, useEffect, useState } from 'react'
import { classifyPM25 } from './airQuality'
import './App.css'
import MapView from './MapView'
import locations from './locations'
import TrendChart from './TrendChart'
import StationChart from './StationChart'

const stationParameters = [
  { key: 'pm25', label: 'PM2.5' },
  { key: 'pm10', label: 'PM10' },
  { key: 'pm1', label: 'PM1' },
  { key: 'temperature', label: 'Temperature' },
  { key: 'humidity', label: 'Humidity' }
]

function getStationReading(station, key) {
  return (
    station.latestMeasurements?.[key] ??
    station.measurements?.find(
      (item) => item.parameterKey === key
    ) ??
    null
  )
}

function StationReading({ measurement, label }) {
  if (!measurement) {
    return (
      <div className="station-reading">
        <span>{label}</span>
        <strong>--</strong>
        <small>Unavailable</small>
      </div>
    )
  }

  return (
    <div className="station-reading">
      <span>{label}</span>
      <strong>
        {measurement.value} {measurement.unit}
      </strong>
      <small>
        {measurement.time || 'Time unavailable'}
      </small>

      <span
        className={`freshness ${
          measurement.isStale
            ? 'older'
            : measurement.ageHours == null
              ? 'unknown'
              : 'fresh'
        }`}
      >
        {measurement.isStale
          ? 'Older reading'
          : measurement.ageHours == null
            ? 'Time unavailable'
            : 'Fresh'}
      </span>
    </div>
  )
}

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
        const params = new URLSearchParams({
          latitude: locations
            .map(location => location.position[0])
            .join(','),

          longitude: locations
            .map(location => location.position[1])
            .join(','),

          current: 'pm2_5,pm10',
          hourly: 'pm2_5,pm10',
          forecast_days: '1',
          timezone: 'Africa/Dar_es_Salaam'
        })

        const response = await fetch(
          `https://air-quality-api.open-meteo.com/v1/air-quality?${params}`
        )

        if (!response.ok) {
          throw new Error('Open-Meteo request failed')
        }

        const payload = await response.json()
        const resultsData = Array.isArray(payload)
          ? payload
          : [payload]

        const results = locations.map((location, index) => {
          const data = resultsData[index]

          if (!data?.current) {
            return [location.name, { error: true }]
          }

          return [
            location.name,
            {
              pm25: data.current.pm2_5 ?? null,
              pm10: data.current.pm10 ?? null,
              time: data.current.time ?? null,

              hourly: (data.hourly?.time ?? [])
                .slice(0, 24)
                .map((time, hourIndex) => ({
                  time,
                  pm25: data.hourly.pm2_5?.[hourIndex] ?? null
                }))
            }
          ]
        })

        setAirQuality(Object.fromEntries(results))
        setLastUpdated(new Date())

      } catch (error) {
        console.error('Regional air quality:', error)

        setAirQuality(
          Object.fromEntries(
            locations.map(location => [
              location.name,
              { error: true }
            ])
          )
        )

      } finally {
        setLoading(false)
      }
    }, [])


  const fetchOpenAQ = useCallback(async () => {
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
  }, [])

  const refreshAll = () => {
    fetchData()
    fetchOpenAQ()
  }

  useEffect(() => {
    fetchData()
    fetchOpenAQ()
  }, [fetchData, fetchOpenAQ])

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
              onClick={refreshAll}
              disabled={loading || openaqLoading}
            >
              {loading || openaqLoading ? 'Updating...' : 'Refresh data'}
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

          <p className="map-source-legend">
            ○ Modelled regional estimate
            {' · '}
            📍 Actual monitoring station
          </p>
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
            <>
              <StationChart
                stations={openaqStations}
                loading={openaqLoading}
              />


            <div className="station-grid">
              {openaqStations.map((station) => {
                const pm25 = getStationReading(station, 'pm25')
                const status = classifyPM25(pm25?.value)

                return (
                  <article className="stat-card station-card" key={station.id}>
                    <div className="station-heading">
                      <div>
                        <h3>{station.name}</h3>
                        <small>{station.locality || 'Tanzania'}</small>
                      </div>
                        
                      <span
                        className="quality-badge"
                        style={{
                          backgroundColor: `${status.color}18`,
                          color: status.color
                        }}
                      >
                        {pm25 ? status.label : 'Unavailable'}
                      </span>
                    </div>

                    <div className="station-readings">
                      {stationParameters.map((parameter) => (
                        <StationReading
                          key={parameter.key}
                          label={parameter.label}
                          measurement={getStationReading(
                            station,
                            parameter.key
                          )}
                        />
                      ))}
                    </div>

                    {getStationReading(station, 'um003') && (
                      <div className="station-extra">
                        <span>Particle count (UM003)</span>
                        <strong>
                          {getStationReading(station, 'um003').value}{' '}
                          {getStationReading(station, 'um003').unit}
                        </strong>
                      </div>
                    )}

                    <div className="station-footer">
                      <span>Source: OpenAQ</span>
                      <span>
                        {Number.isFinite(station.latitude) &&
                        Number.isFinite(station.longitude)
                          ? `${station.latitude.toFixed(3)}, ${station.longitude.toFixed(3)}`
                          : 'Location unavailable'}
                      </span>
                    </div>
                  </article>
                )
              })}
            </div>
            </>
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
