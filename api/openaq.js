import { createClient } from '@supabase/supabase-js'

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' })
  }

  const apiKey = process.env.OPENAQ_API_KEY
  const supabaseUrl = process.env.SUPABASE_URL
  const supabaseKey = process.env.SUPABASE_SECRET_KEY

  if (!apiKey) {
    return res.status(500).json({
      error: 'OpenAQ API key is not configured.'
    })
  }

  if (!supabaseUrl || !supabaseKey) {
    return res.status(500).json({
      error: 'Supabase environment variables are not configured.'
    })
  }

  const supabase = createClient(supabaseUrl, supabaseKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false
    }
  })

  const headers = {
    'X-API-Key': apiKey,
    Accept: 'application/json'
  }

  function getParameterKey(parameter) {
    const name = String(parameter || '')
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '')

    const parameterMap = {
      pm25: 'pm25',
      pm10: 'pm10',
      pm1: 'pm1',
      temperature: 'temperature',
      relativehumidity: 'humidity',
      humidity: 'humidity',
      um003: 'um003'
    }

    return parameterMap[name] || name || 'unknown'
  }

  try {
    const locationsResponse = await fetch(
      'https://api.openaq.org/v3/locations?iso=TZ&limit=100&page=1',
      { headers }
    )

    if (!locationsResponse.ok) {
      throw new Error(
        `OpenAQ locations error: ${locationsResponse.status}`
      )
    }

    const locationsData = await locationsResponse.json()
    const locations = locationsData.results ?? []

    const stations = await Promise.all(
      locations.map(async (location) => {
        try {
          const latestResponse = await fetch(
            `https://api.openaq.org/v3/locations/${location.id}/latest?limit=100`,
            { headers }
          )

          if (!latestResponse.ok) return null

          const latestData = await latestResponse.json()
          const latest = latestData.results ?? []
          const sensors = location.sensors ?? []

          const measurements = latest.map((reading) => {
            const sensor = sensors.find(
              (item) => item.id === reading.sensorsId
            )

            const parameter =
              sensor?.parameter?.name ?? 'Unknown'

            const timestamp =
              reading.datetime?.utc ??
              reading.datetime?.local ??
              null

            const parsedTime = timestamp
              ? Date.parse(timestamp)
              : NaN

            const ageHours = Number.isFinite(parsedTime)
              ? Math.max(0, (Date.now() - parsedTime) / 3600000)
              : null

            return {
              parameter,
              parameterKey: getParameterKey(parameter),
              value: reading.value,
              unit: sensor?.parameter?.units ?? '',
              time:
                reading.datetime?.local ??
                reading.datetime?.utc ??
                'Time unavailable',
              timestamp,
              ageHours:
                ageHours === null
                  ? null
                  : Math.round(ageHours * 10) / 10,
              isStale: ageHours === null || ageHours > 24,
              latitude: reading.coordinates?.latitude,
              longitude: reading.coordinates?.longitude
            }
          })

          const latestMeasurements = {}

          measurements.forEach((measurement) => {
            const key = measurement.parameterKey
            const existing = latestMeasurements[key]

            const newTime = measurement.timestamp
              ? Date.parse(measurement.timestamp)
              : 0

            const oldTime = existing?.timestamp
              ? Date.parse(existing.timestamp)
              : 0

            if (!existing || newTime > oldTime) {
              latestMeasurements[key] = measurement
            }
          })

          return {
            id: location.id,
            name: location.name,
            locality: location.locality,
            latitude: location.coordinates?.latitude,
            longitude: location.coordinates?.longitude,
            measurements,
            latestMeasurements
          }
        } catch (error) {
          console.error(
            `Station ${location.id} error:`,
            error.message
          )
          return null
        }
      })
    )

    const validStations = stations.filter(Boolean)

    // Prepare genuine PM2.5 readings for historical storage.
    const historyRows = validStations
      .map((station) => {
        const reading = station.latestMeasurements?.pm25

        if (
          !reading ||
          !Number.isFinite(Number(reading.value)) ||
          !reading.timestamp ||
          reading.isStale
        ) {
          return null
        }

        return {
          station_id: station.id,
          station_name: station.name,
          parameter: 'pm25',
          value: Number(reading.value),
          unit: reading.unit || 'µg/m³',
          recorded_at: reading.timestamp
        }
      })
      .filter(Boolean)

    // Save readings. Repeated API calls won't create duplicates.
    if (historyRows.length > 0) {
      const { error: saveError } = await supabase
        .from('air_quality_history')
        .upsert(historyRows, {
          onConflict: 'station_id,parameter,recorded_at'
        })

      if (saveError) {
        console.error('Supabase save error:', saveError.message)
      } else {
        console.log(
          `Saved ${historyRows.length} PM2.5 station readings.`
        )
      }
    }

    res.setHeader('Cache-Control', 'no-store')

    return res.status(200).json({
      source: 'OpenAQ',
      country: 'Tanzania',
      stations: validStations
    })
  } catch (error) {
    console.error('OpenAQ error:', error.message)

    return res.status(502).json({
      error: 'Unable to retrieve OpenAQ data.'
    })
  }
}
