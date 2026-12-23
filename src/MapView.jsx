
import { useEffect, useState } from 'react'
import {
  MapContainer,
  TileLayer,
  CircleMarker,
  Marker,
  Popup,
  useMap
} from 'react-leaflet'

import { divIcon } from 'leaflet'
import 'leaflet/dist/leaflet.css'

import locations from './locations'
import { classifyPM25 } from './airQuality'
import translations from './translations'

function RegionalMarkers({ airQuality, loading, t }) {
  const map = useMap()
  const [zoom, setZoom] = useState(map.getZoom())

  useEffect(() => {
    const updateZoom = () => setZoom(map.getZoom())
    map.on('zoomend', updateZoom)
    return () => map.off('zoomend', updateZoom)
  }, [map])

  const majorCities = [
    'Dar es Salaam',
    'Dodoma',
    'Arusha',
    'Mwanza',
    'Mbeya'
  ]

  return locations.map(location => {
    if (zoom < 7 && !majorCities.includes(location.name)) return null

    const reading = airQuality[location.name]
    const status = classifyPM25(reading?.pm25)
    const statusLabel = translateStatus(status.label, t)

    return (
      <CircleMarker
        key={`model-${location.name}`}
        center={location.position}
        radius={zoom >= 8 ? 8 : 6}
        pathOptions={{
          color: '#ffffff',
          fillColor: status.color,
          fillOpacity: 0.9,
          weight: 1.5
        }}
      >
        <Popup>
          <strong>{location.name}</strong>
          <br />
          {loading ? (
            t('loadingAir')
          ) : (
            <>
              PM2.5: {reading?.pm25 ?? t('unavailable')} μg/m³
              <br />
              PM10: {reading?.pm10 ?? t('unavailable')} μg/m³
              <br />
              {t('status')} <strong>{statusLabel}</strong>
              <br />
              <small>{t('modelEstimate')}</small>
            </>
          )}
        </Popup>
      </CircleMarker>
    )
  })
}

function translateStatus(label, t) {
  const normalized = String(label || '').toLowerCase()

  if (normalized.includes('very') || normalized.includes('severe')) return t('veryHigh')
  if (normalized.includes('moderate')) return t('moderate')
  if (normalized.includes('high') || normalized.includes('poor')) return t('high')
  if (normalized.includes('low') || normalized.includes('good')) return t('low')

  return label
}

function MapLegend({ t }) {
  const [open, setOpen] = useState(false)

  return (
    <div className="airwatch-guide">
      {open && (
        <div className="airwatch-guide-panel">
          <div className="airwatch-guide-header">
            <strong>{t('understandingMap')}</strong>
            <button onClick={() => setOpen(false)} aria-label={t('closeGuide')}>
              ✕
            </button>
          </div>

          <p className="guide-subtitle">{t('levels')}</p>

          {[
            ['#16834a', 'low', 'lowDescription'],
            ['#2563eb', 'moderate', 'moderateDescription'],
            ['#ea580c', 'high', 'highDescription'],
            ['#dc2626', 'veryHigh', 'veryHighDescription'],
            ['#64748b', 'unavailable', 'unavailable']
          ].map(([color, title, description]) => (
            <div className="guide-level" key={title}>
              <span style={{ background: color }} />
              <div>
                <strong>{t(title)}</strong>
                <small>{t(description)}</small>
              </div>
            </div>
          ))}

          <div className="guide-divider" />

          <strong className="guide-data-title">{t('dataSources')}</strong>
          <p>🟢 {t('modelledRegional')} — Open-Meteo</p>
          <p>📍 {t('actualStation')} — OpenAQ</p>

          <div className="guide-divider" />

          <small className="guide-note">{t('zoomNote')}</small>
        </div>
      )}

      <button
        className="airwatch-guide-button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
      >
        {open ? `✕ ${t('closeGuide')}` : `ⓘ ${t('mapGuide')}`}
      </button>
    </div>
  )
}

function MapView({
  airQuality = {},
  openaqStations = [],
  loading = false,
  language = 'en'
}) {
  const t = key => translations[language]?.[key] ?? translations.en[key] ?? key

  function createStationIcon(color) {
    return divIcon({
      className: 'openaq-map-marker',
      html: `
        <div style="
          width: 18px;
          height: 18px;
          background: ${color};
          border: 2px solid white;
          border-radius: 50% 50% 50% 0;
          transform: rotate(-45deg);
          box-shadow: 0 2px 5px rgba(0,0,0,0.4);
        "></div>
      `,
      iconSize: [22, 22],
      iconAnchor: [11, 22],
      popupAnchor: [0, -22]
    })
  }

  return (
    <MapContainer
      center={[-6.5, 35.5]}
      zoom={5}
      scrollWheelZoom={true}
      className="map-container"
    >
      <TileLayer
        attribution='&copy; OpenStreetMap contributors'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />

      <MapLegend t={t} />

      <RegionalMarkers
        airQuality={airQuality}
        loading={loading}
        t={t}
      />

      {openaqStations.map(station => {
        const latitude = station.latitude
        const longitude = station.longitude

        if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
          return null
        }

        const pm25 =
          station.latestMeasurements?.pm25 ??
          station.measurements?.find(item => item.parameterKey === 'pm25')

        const status = classifyPM25(pm25?.value)

        return (
          <Marker
            key={`openaq-${station.id}`}
            position={[latitude, longitude]}
            icon={createStationIcon(status.color)}
          >
            <Popup>
              <strong>{station.name}</strong>
              <br />
              <small>{t('stationOpenAQ')}</small>
              <br />
              <br />

              PM2.5: {pm25 ? `${pm25.value} ${pm25.unit}` : t('unavailable')}
              <br />

              {t('status')} <strong>{translateStatus(status.label, t)}</strong>
              <br />

              {pm25?.time && (
                <>
                  <small>{t('recorded')} {pm25.time}</small>
                  <br />
                </>
              )}

              {pm25?.isStale && (
                <strong>{t('staleWarning')}</strong>
              )}

              {!pm25 && <small>{t('noPM25')}</small>}
            </Popup>
          </Marker>
        )
      })}
    </MapContainer>
  )
}

export default MapView
