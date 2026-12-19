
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

  try {
    const locationsResponse = await fetch(
      'https://api.openaq.org/v3/locations?iso=TZ&limit=100&page=1',
      { headers }
    )

    if (!locationsResponse.ok) {
      throw new Error(`OpenAQ locations error: ${locationsResponse.status}`)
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

            return {
              parameter: sensor?.parameter?.name ?? 'Unknown',
              value: reading.value,
              unit: sensor?.parameter?.units ?? '',
              time: reading.datetime?.local ?? reading.datetime?.utc,
              latitude: reading.coordinates?.latitude,
              longitude: reading.coordinates?.longitude
            }
          })

          return {
            id: location.id,
            name: location.name,
            locality: location.locality,
            latitude: location.coordinates?.latitude,
            longitude: location.coordinates?.longitude,
            measurements
          }
        } catch {
          return null
        }
      })
    )

    res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=60')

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
