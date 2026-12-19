
export function classifyPM25(value) {
  if (value == null || !Number.isFinite(Number(value))) {
    return {
      label: 'Unavailable',
      color: '#64748b',
      advice: 'Air-quality information is currently unavailable.'
    }
  }

  const pm25 = Number(value)

  if (pm25 <= 5) {
    return {
      label: 'Low',
      color: '#16834a',
      advice: 'PM2.5 is relatively low. Continue normal outdoor activities.'
    }
  }

  if (pm25 <= 15) {
    return {
      label: 'Moderate',
      color: '#2563eb',
      advice: 'PM2.5 is elevated. Sensitive individuals should pay attention.'
    }
  }

  if (pm25 <= 35) {
    return {
      label: 'High',
      color: '#ea580c',
      advice: 'Consider reducing prolonged outdoor exertion.'
    }
  }

  return {
    label: 'Very High',
    color: '#dc2626',
    advice: 'Reduce prolonged outdoor activity and consider limiting exposure.'
  }
}
