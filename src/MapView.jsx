
import { useEffect, useState } from 'react'


import {
  MapContainer,
  TileLayer,
  CircleMarker,
  Marker,
  Popup,
  useMap
} from 'react-leaflet'

import L, { divIcon } from 'leaflet'
import 'leaflet/dist/leaflet.css'

import locations from './locations'
import { classifyPM25 } from './airQuality'

// Five main cities visible when the map is zoomed out
const majorCities = [
  'Dar es Salaam',
  'Dodoma',
  'Arusha',
  'Mwanza',
  'Mbeya'
]

// Controls regional marker visibility based on zoom
function RegionalMarkers({ airQuality, loading }) {
  const map = useMap()
  const [zoom, setZoom] = useState(map.getZoom())

  useEffect(() => {
    const updateZoom = () => {
      setZoom(map.getZoom())
    }

    map.on('zoomend', updateZoom)

    return () => {
      map.off('zoomend', updateZoom)
    }
  }, [map])

  return locations.map((location) => {
    const isMajor = majorCities.includes(location.name)

    // Hide smaller regions until the user zooms in
    if (zoom < 7 && !isMajor) {
      return null
    }

    const reading = airQuality[location.name]
    const status = classifyPM25(reading?.pm25)

    // Smaller markers at the first reveal level
    const radius = zoom >= 8 ? 8 : 6

    return (
      <CircleMarker
        key={`model-${location.name}`}
        center={location.position}
        radius={radius}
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
            'Loading air-quality data...'
          ) : (
            <>
              PM2.5: {reading?.pm25 ?? 'Unavailable'} μg/m³
              <br />
              PM10: {reading?.pm10 ?? 'Unavailable'} μg/m³
              <br />
              Status: <strong>{status.label}</strong>
              <br />
              <small>Open-Meteo modelled estimate</small>
            </>
          )}
        </Popup>
      </CircleMarker>
    )
  })
}



function MapLegend() {
  const [open, setOpen] = useState(false)

  return (
    <div className="airwatch-guide">
      {open && (
        <div className="airwatch-guide-panel">
          <div className="airwatch-guide-header">
            <strong>Understanding the Map</strong>
            <button
              onClick={() => setOpen(false)}
              aria-label="Close map guide"
            >
              ✕
            </button>
          </div>

          <p className="guide-subtitle">Air quality levels · PM2.5</p>

          <div className="guide-level">
            <span style={{ background: '#16834a' }} />
            <div><strong>Low</strong><small>Lower pollution level</small></div>
          </div>

          <div className="guide-level">
            <span style={{ background: '#2563eb' }} />
            <div><strong>Moderate</strong><small>Some pollution present</small></div>
          </div>

          <div className="guide-level">
            <span style={{ background: '#ea580c' }} />
            <div><strong>High</strong><small>Increased pollution</small></div>
          </div>

          <div className="guide-level">
            <span style={{ background: '#dc2626' }} />
            <div><strong>Very High</strong><small>Higher pollution level</small></div>
          </div>

          <div className="guide-level">
            <span style={{ background: '#64748b' }} />
            <div><strong>Unavailable</strong><small>No current estimate</small></div>
          </div>

          <div className="guide-divider" />

          <strong className="guide-data-title">Data sources</strong>
          <p>🟢 Modelled regional estimate — Open-Meteo</p>
          <p>📍 Actual monitoring station — OpenAQ</p>

          <div className="guide-divider" />

          <small className="guide-note">
            Zoom in to explore more regions. These are indicative project
            categories, not an official AQI scale.
          </small>
        </div>
      )}

      <button
        className="airwatch-guide-button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
      >
        {open ? '✕ Close Guide' : 'ⓘ Map Guide'}
      </button>
    </div>
  )
}



function MapView({
  airQuality = {},
  openaqStations = [],
  loading = false
}) {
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
      <MapLegend />

      {/* Open-Meteo modelled regional estimates */}
      <RegionalMarkers
        airQuality={airQuality}
        loading={loading}
      />

      {/* OpenAQ actual monitoring stations */}
      {openaqStations.map((station) => {
        const latitude = station.latitude
        const longitude = station.longitude

        if (
          !Number.isFinite(latitude) ||
          !Number.isFinite(longitude)
        ) {
          return null
        }

        const pm25 =
          station.latestMeasurements?.pm25 ??
          station.measurements?.find(
            (item) => item.parameterKey === 'pm25'
          )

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
              <small>Actual monitoring station · OpenAQ</small>
              <br />
              <br />

              PM2.5:{' '}
              {pm25
                ? `${pm25.value} ${pm25.unit}`
                : 'Unavailable'}
              <br />

              Status: <strong>{status.label}</strong>
              <br />

              {pm25?.time && (
                <>
                  <small>Recorded: {pm25.time}</small>
                  <br />
                </>
              )}

              {pm25?.isStale && (
                <strong>
                  Warning: This reading is older than 24 hours.
                </strong>
              )}

              {!pm25 && (
                <small>No PM2.5 measurement available.</small>
              )}
            </Popup>
          </Marker>
        )
      })}
    </MapContainer>
  )
}

export default MapView
