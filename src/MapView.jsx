
import {
  MapContainer,
  TileLayer,
  CircleMarker,
  Popup
} from 'react-leaflet'

import 'leaflet/dist/leaflet.css'
import locations from './locations'
import { classifyPM25 } from './airQuality'

function MapView({ airQuality = {}, loading = false }) {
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

      {locations.map((location) => {
        const reading = airQuality[location.name]
        const status = classifyPM25(reading?.pm25)

        return (
          <CircleMarker
            key={location.name}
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
    </MapContainer>
  )
}

export default MapView
