
import {
  MapContainer,
  TileLayer,
  CircleMarker,
  Marker,
  Popup
} from 'react-leaflet'

import { divIcon } from 'leaflet'
import 'leaflet/dist/leaflet.css'

import locations from './locations'
import { classifyPM25 } from './airQuality'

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

      {/* Open-Meteo modelled regional estimates */}
      {locations.map((location) => {
        const reading = airQuality[location.name]
        const status = classifyPM25(reading?.pm25)

        return (
          <CircleMarker
            key={`model-${location.name}`}
            center={location.position}
            radius={10}
            pathOptions={{
              color: '#ffffff',
              fillColor: status.color,
              fillOpacity: 1,
              weight: 2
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
      })}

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
                <strong>Warning: This reading is older than 24 hours.</strong>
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
