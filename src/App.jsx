
import { useCallback, useEffect, useState } from 'react'
import { classifyPM25 } from './airQuality'
import './App.css'
import MapView from './MapView'
import locations from './locations'
import TrendChart from './TrendChart'
import StationChart from './StationChart'
import translations from './translations'

const stationParameters = [
  { key: 'pm25', label: 'PM2.5' },
  { key: 'pm10', label: 'PM10' },
  { key: 'pm1', label: 'PM1' },
  { key: 'temperature', label: 'temperature' },
  { key: 'humidity', label: 'humidity' }
]

function getStationReading(station, key) {
  return (
    station.latestMeasurements?.[key] ??
    station.measurements?.find(item => item.parameterKey === key) ??
    null
  )
}

function translateStatus(label, t) {
  const normalized = String(label || '').toLowerCase()

  if (normalized.includes('very') || normalized.includes('severe')) return t('veryHigh')
  if (normalized.includes('moderate')) return t('moderate')
  if (normalized.includes('high') || normalized.includes('poor')) return t('high')
  if (normalized.includes('low') || normalized.includes('good')) return t('low')

  return label
}

function getHealthAdvice(status, language, t) {
  if (language === 'en') return status.advice

  const normalized = String(status.label || '').toLowerCase()

  if (normalized.includes('very') || normalized.includes('severe')) {
    return 'Kiwango cha uchafuzi wa hewa ni kikubwa sana. Punguza muda wa kukaa nje, hasa ikiwa una matatizo ya moyo au mapafu. Fuatilia taarifa rasmi za afya na mazingira.'
  }

  if (normalized.includes('high') || normalized.includes('poor')) {
    return 'Uchafuzi wa hewa umeongezeka. Watu walio katika hatari zaidi wanashauriwa kupunguza shughuli nzito za nje na kufuatilia hali ya hewa.'
  }

  if (normalized.includes('moderate')) {
    return 'Ubora wa hewa uko katika kiwango cha wastani. Watu wanaohisi athari za uchafuzi wanapaswa kuzingatia hali yao na kupunguza shughuli za nje inapohitajika.'
  }

  if (normalized.includes('low') || normalized.includes('good')) {
    return 'Ubora wa hewa uko katika kiwango kizuri kwa mujibu wa makadirio haya. Endelea kufuatilia taarifa za ubora wa hewa.'
  }

  return 'Taarifa za kutosha hazipatikani ili kutoa maelezo kuhusu hali ya hewa kwa sasa.'
}

function StationReading({ measurement, label, t }) {
  if (!measurement) {
    return (
      <div className="station-reading">
        <span>{label}</span>
        <strong>--</strong>
        <small>{t('unavailable')}</small>
      </div>
    )
  }

  return (
    <div className="station-reading">
      <span>{label}</span>
      <strong>{measurement.value} {measurement.unit}</strong>
      <small>{measurement.time || t('timeUnavailable')}</small>
      <span className={`freshness ${
        measurement.isStale ? 'older' :
        measurement.ageHours == null ? 'unknown' : 'fresh'
      }`}>
        {measurement.isStale
          ? t('olderReading')
          : measurement.ageHours == null
            ? t('timeUnavailable')
            : t('fresh')}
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

  const [page, setPage] = useState('home')
  const [scrolled, setScrolled] = useState(false)
  const [mobileMenu, setMobileMenu] = useState(false)

  const [language, setLanguage] = useState(() => {
    return localStorage.getItem('airwatch-language') === 'sw' ? 'sw' : 'en'
  })

  const t = key =>
    translations[language]?.[key] ?? translations.en[key] ?? key

  useEffect(() => {
    localStorage.setItem('airwatch-language', language)
  }, [language])

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 40)
    window.addEventListener('scroll', handleScroll)
    handleScroll()
    return () => window.removeEventListener('scroll', handleScroll)
  }, [])

  const navigate = nextPage => {
    setPage(nextPage)
    setMobileMenu(false)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  // Existing working Open-Meteo request logic — unchanged.
  const fetchData = useCallback(async () => {
    setLoading(true)

    try {
      const params = new URLSearchParams({
        latitude: locations.map(location => location.position[0]).join(','),
        longitude: locations.map(location => location.position[1]).join(','),
        current: 'pm2_5,pm10',
        hourly: 'pm2_5,pm10',
        forecast_days: '1',
        timezone: 'Africa/Dar_es_Salaam'
      })

      const response = await fetch(
        `https://air-quality-api.open-meteo.com/v1/air-quality?${params}`
      )

      if (!response.ok) throw new Error('Open-Meteo request failed')

      const payload = await response.json()
      const resultsData = Array.isArray(payload) ? payload : [payload]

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
          locations.map(location => [location.name, { error: true }])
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
      if (!response.ok) throw new Error('OpenAQ request failed')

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
  const format = value => value == null ? '--' : Number(value).toFixed(1)

  const navItems = [
    { id: 'home', label: t('home') },
    { id: 'dashboard', label: t('dashboard') },
    { id: 'about', label: t('about') }
  ]

  return (
    <div className="app-shell">
      <header className={`topbar ${scrolled ? 'topbar-small' : ''}`}>
        <button
          className="brand"
          onClick={() => navigate('home')}
          aria-label="AirWatch TZ home"
        >
          <span className="brand-mark">✳</span>
          <span>Air<span>Watch</span> TZ</span>
        </button>

        <button
          className="mobile-menu-button"
          onClick={() => setMobileMenu(!mobileMenu)}
          aria-label="Toggle navigation"
          aria-expanded={mobileMenu}
        >
          {mobileMenu ? '✕' : '☰'}
        </button>

        <nav className={`main-nav ${mobileMenu ? 'nav-open' : ''}`}>
          {navItems.map(item => (
            <button
              key={item.id}
              className={page === item.id ? 'nav-active' : ''}
              onClick={() => navigate(item.id)}
            >
              {item.label}
            </button>
          ))}

          <div className="language-switch" aria-label="Choose language">
            <button
              className={language === 'en' ? 'language-active' : ''}
              onClick={() => setLanguage('en')}
              aria-pressed={language === 'en'}
            >
              EN
            </button>
            <button
              className={language === 'sw' ? 'language-active' : ''}
              onClick={() => setLanguage('sw')}
              aria-pressed={language === 'sw'}
            >
              SW
            </button>
          </div>
        </nav>
      </header>

      <main>
        {page === 'home' && (
          <div className="page-container home-page">
            <section className="home-hero">
              <div className="hero-copy">
                <p className="eyebrow">{t('eyebrow')}</p>
                <h1>
                  {language === 'en'
                    ? <>Understand the air<br />around you.</>
                    : t('heroTitle')}
                </h1>
                <p className="hero-description">{t('heroDescription')}</p>
                <button className="primary-button" onClick={() => navigate('dashboard')}>
                  {t('explore')} <span>→</span>
                </button>
              </div>

              <div className="hero-side-note">
                <span className="hero-leaf">✳</span>
                <strong>{t('cleanerAir')}</strong>
                <p>{t('heroNote')}</p>
              </div>
            </section>

            <section className="awareness-section">
              <div className="awareness-heading">
                <p className="eyebrow">{t('whyMatters')}</p>
                <h2>{t('awarenessTitle')}</h2>
                <p>{t('awarenessIntro')}</p>
              </div>

              <div className="awareness-grid">
                <article className="awareness-card pm25-awareness">
                  <span className="particle-symbol">2.5</span>
                  <div>
                    <span className="card-kicker">{t('fineParticles')}</span>
                    <h3>{t('whatPM25')}</h3>
                    <p>{t('pm25Description')}</p>
                  </div>
                </article>

                <article className="awareness-card health-awareness">
                  <span className="awareness-icon">♡</span>
                  <div>
                    <span className="card-kicker">{t('healthWellbeing')}</span>
                    <h3>{t('whyCare')}</h3>
                    <p>{t('healthDescription')}</p>
                  </div>
                </article>
              </div>

              <div className="awareness-facts">
                <div>
                  <strong>{t('breathing')}</strong>
                  <p>{t('breathingDescription')}</p>
                </div>
                <div>
                  <strong>{t('heartLungs')}</strong>
                  <p>{t('heartDescription')}</p>
                </div>
                <div>
                  <strong>{t('vulnerable')}</strong>
                  <p>{t('vulnerableDescription')}</p>
                </div>
              </div>

              <p className="health-caution">{t('healthCaution')}</p>
            </section>

            <section className="methodology-promo">
              <div className="promo-icon">i</div>
              <div className="promo-copy">
                <p className="eyebrow">{t('learnBefore')}</p>
                <h2>{t('dataOrigin')}</h2>
                <p>{t('dataOriginDescription')}</p>
              </div>
              <button className="secondary-button" onClick={() => navigate('about')}>
                {t('aboutMethod')} <span>→</span>
              </button>
            </section>

            <section className="home-intro">
              <div>
                <p className="eyebrow">{t('aboutPlatform')}</p>
                <h2>{t('platformTitle')}</h2>
              </div>
              <p>{t('platformDescription')}</p>
            </section>

            <section className="home-features">
              <article className="feature-card">
                <span className="feature-number">01</span>
                <h3>{t('feature1')}</h3>
                <p>{t('feature1Description')}</p>
              </article>
              <article className="feature-card">
                <span className="feature-number">02</span>
                <h3>{t('feature2')}</h3>
                <p>{t('feature2Description')}</p>
              </article>
              <article className="feature-card">
                <span className="feature-number">03</span>
                <h3>{t('feature3')}</h3>
                <p>{t('feature3Description')}</p>
              </article>
            </section>

            <section className="home-cta">
              <div>
                <p className="eyebrow">{t('exploreData')}</p>
                <h2>{t('discoverTitle')}</h2>
                <p>{t('discoverDescription')}</p>
              </div>
              <button className="secondary-button" onClick={() => navigate('dashboard')}>
                {t('openDashboard')} →
              </button>
            </section>
          </div>
        )}

        {page === 'dashboard' && (
          <div className="page-container dashboard-page">
            <section className="page-heading">
              <p className="eyebrow">{t('monitoring')}</p>
              <h1>{t('dashboardTitle')}</h1>
              <p>{t('dashboardDescription')}</p>
            </section>

            <section className="overview" id="overview">
              <div className="section-heading">
                <div>
                  <h2>{t('overview')}</h2>
                  <p>{t('modelEstimates')}</p>
                </div>

                <div className="dashboard-controls">
                  <select
                    value={selectedCity}
                    onChange={e => setSelectedCity(e.target.value)}
                  >
                    {locations.map(city => (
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
                    {loading || openaqLoading ? t('updating') : t('refresh')}
                  </button>
                </div>
              </div>

              <div className="stats">
                <article className="stat-card pm25-card">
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
                    {loading ? t('checking') : translateStatus(airStatus.label, t)}
                  </div>
                </article>

                <article className="stat-card pm10-card">
                  <p>PM10</p>
                  <h2>{loading ? '...' : format(reading?.pm10)}</h2>
                  <small>μg/m³</small>
                  <div className="card-description">Particulate matter</div>
                </article>

                <article className="stat-card source-card">
                  <p>{t('dataSource')}</p>
                  <h2 className="source-label">Open-Meteo</h2>
                  <small>{t('modelled')}</small>
                  <div className="card-description">{t('atmospheric')}</div>
                </article>
              </div>

              <div className="health-advice">
                <TrendChart
                  data={reading?.hourly ?? []}
                  language={language}
                />
                <div className="health-information">
                  <h3>{t('healthInformation')}</h3>
                  <p>
                    {loading
                      ? t('checkingAir')
                      : getHealthAdvice(airStatus, language, t)}
                  </p>
                </div>
              </div>

              <div className="source-note">
                <strong>{t('aboutReadings')}</strong> {t('readingSource')}
              </div>

              <div className="reading-time">
                <span>{t('lastUpdated')}</span>
                <strong>
                  {lastUpdated
                    ? lastUpdated.toLocaleTimeString(
                        language === 'sw' ? 'sw-TZ' : 'en-TZ',
                        { hour: '2-digit', minute: '2-digit' }
                      ) + ' EAT'
                    : t('waiting')}
                </strong>
              </div>

              <div className="reading-time">
                <span>{t('modelTime')}</span>
                <strong>
                  {reading?.time
                    ? reading.time.replace('T', ' ') + ' EAT'
                    : t('unavailable')}
                </strong>
              </div>

              <div className="data-status">
                {loading
                  ? t('retrieving')
                  : reading?.error
                    ? t('locationUnavailable')
                    : reading?.time
                      ? `${t('latestModel')} ${reading.time}`
                      : t('noCurrent')}
              </div>
            </section>

            <section className="map-section" id="map">
              <div className="section-title">
                <h2>{t('mapTitle')}</h2>
                <p>{t('mapDescription')}</p>
              </div>

              <MapView
                airQuality={airQuality}
                loading={loading}
                openaqStations={openaqStations}
                language={language}
              />
            </section>

            <section className="openaq-section" id="stations">
              <div className="section-title">
                <h2>{t('stationTitle')}</h2>
                <p>{t('stationDescription')}</p>
              </div>

              {openaqLoading ? (
                <p>{t('loadingStations')}</p>
              ) : openaqStations.length === 0 ? (
                <p>{t('noStations')}</p>
              ) : (
                <>
                  <StationChart language={language} />

                  <div className="station-grid">
                    {openaqStations.map(station => {
                      const pm25 = getStationReading(station, 'pm25')
                      const status = classifyPM25(pm25?.value)

                      return (
                        <article
                          className="stat-card station-card"
                          key={station.id}
                        >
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
                              {pm25
                                ? translateStatus(status.label, t)
                                : t('unavailable')}
                            </span>
                          </div>

                          <div className="station-readings">
                            {stationParameters.map(parameter => (
                              <StationReading
                                key={parameter.key}
                                label={
                                  parameter.label === 'temperature' ||
                                  parameter.label === 'humidity'
                                    ? t(parameter.label)
                                    : parameter.label
                                }
                                measurement={getStationReading(
                                  station,
                                  parameter.key
                                )}
                                t={t}
                              />
                            ))}
                          </div>

                          {getStationReading(station, 'um003') && (
                            <div className="station-extra">
                              <span>{t('particleCount')}</span>
                              <strong>
                                {getStationReading(station, 'um003').value}{' '}
                                {getStationReading(station, 'um003').unit}
                              </strong>
                            </div>
                          )}

                          <div className="station-footer">
                            <span>{t('source')} OpenAQ</span>
                            <span>
                              {Number.isFinite(station.latitude) &&
                              Number.isFinite(station.longitude)
                                ? `${station.latitude.toFixed(3)}, ${station.longitude.toFixed(3)}`
                                : t('location')}
                            </span>
                          </div>
                        </article>
                      )
                    })}
                  </div>
                </>
              )}
            </section>

            <div className="dashboard-disclaimer">
              <strong>{t('interpretation')}</strong>{' '}
              {t('interpretationDescription')}
            </div>
          </div>
        )}

        {page === 'about' && (
          <div className="page-container about-page">
            <section className="page-heading">
              <center>
                <p className="eyebrow">{t('aboutEyebrow')}</p>
                <h1>{t('aboutTitle')}</h1>
                <p>{t('aboutDescription')}</p>
              </center>
            </section>

            <section className="information-section">
              <h2>{t('whatIs')}</h2>
              <p>{t('whatIsDescription')}</p>
            </section>

            <section className="information-section">
              <h2>{t('particulate')}</h2>
              <p>{t('particulateDescription')}</p>

              <div className="pollutant-list">
                <article className="pollutant-card pollutant-fine">
                  <span className="pollutant-size">PM2.5</span>
                  <h3>{t('fineParticulate')}</h3>
                  <p>{t('pm25Sources')}</p>
                  <p>{t('pm25Effects')}</p>
                </article>

                <article className="pollutant-card pollutant-coarse">
                  <span className="pollutant-size">PM10</span>
                  <h3>{t('inhalable')}</h3>
                  <p>{t('pm10Description')}</p>
                  <p>{t('pm10Effects')}</p>
                </article>
              </div>

              <div className="comparison-note">
                <strong>{t('related')}</strong>
                <p>{t('relatedDescription')}</p>
              </div>
            </section>

            <section className="information-section">
              <h2>{t('possibleEffects')}</h2>
              <p>{t('effectsIntro')}</p>

              <div className="health-effects-grid">
                <article>
                  <span>01</span>
                  <h3>{t('respiratory')}</h3>
                  <p>{t('respiratoryDescription')}</p>
                </article>

                <article>
                  <span>02</span>
                  <h3>{t('cardiovascular')}</h3>
                  <p>{t('cardiovascularDescription')}</p>
                </article>

                <article>
                  <span>03</span>
                  <h3>{t('longTerm')}</h3>
                  <p>{t('longTermDescription')}</p>
                </article>
              </div>

              <div className="vulnerable-note">
                <h3>{t('vulnerableTitle')}</h3>
                <p>{t('vulnerableDescription2')}</p>
              </div>

              <p className="health-caution">{t('medicalCaution')}</p>
            </section>

            <section className="information-section">
              <h2>{t('howWorks')}</h2>
              <p>{t('howWorksDescription')}</p>

              <div className="method-grid">
                <article className="method-card">
                  <span className="method-number">01</span>
                  <h3>Open-Meteo</h3>
                  <p>{t('openMeteoDescription')}</p>
                </article>

                <article className="method-card">
                  <span className="method-number">02</span>
                  <h3>OpenAQ</h3>
                  <p>{t('openAQDescription')}</p>
                </article>
              </div>
            </section>

            <section className="information-section">
              <h2>{t('limitations')}</h2>
              <p>{t('limitationsDescription')}</p>
              <p>{t('limitationsDescription2')}</p>
            </section>

            <section className="information-section project-purpose">
              <h2>{t('purpose')}</h2>
              <p>{t('purposeDescription')}</p>
            </section>
          </div>
        )}
      </main>

      <footer className="site-footer">
        <div className="footer-inner">
          <div>
            <strong>✳ AirWatch TZ</strong>
            <p>{t('footerDescription')}</p>
          </div>
          <span>{t('footerText')}</span>
        </div>
      </footer>
    </div>
  )
}

export default App
