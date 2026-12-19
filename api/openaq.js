
export default async function handler(req, res) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' })
  }

  const apiKey = process.env.OPENAQ_API_KEY

  if (!apiKey) {
    return res.status(500).json({
      error: 'OpenAQ API key is not configured.'
    })
  }

  const headers = {
    'X-API-Key': apiKey,
    Accept: 'application/json'
  }

  // Convert OpenAQ parameter names into consistent keys.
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

            // UTC is preferred for calculating the age.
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

          // Keep the newest reading for each parameter.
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

    res.setHeader(
      'Cache-Control',
      's-maxage=300, stale-while-revalidate=60'
    )

    return res.status(200).json({
      source: 'OpenAQ',
      country: 'Tanzania',
      stations: stations.filter(Boolean)
    })
  } catch (error) {
    console.error('OpenAQ error:', error.message)

    return res.status(502).json({
      error: 'Unable to retrieve OpenAQ data.'
    })
  }
}
