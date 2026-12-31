import { describeWeather, useWeather, warmthOf } from '../lib/weather'
import './WeatherCard.css'

/** The temperature at the campus now, in a colour that tells how warm it is. The sky is only read out, as the map itself shows it. Left out while it is not known. */
export function WeatherCard() {
  const weather = useWeather()
  if (!weather) return null

  return (
    <section
      className={`weather-card weather-card--${warmthOf(weather.temperature)}`}
      aria-label={`Weather at the campus: ${describeWeather(weather)}`}
      data-testid="weather-card-content"
    >
      <p className="weather-card__temperature" data-testid="weather-card-temperature-message">
        {Math.round(weather.temperature)}°C
      </p>
    </section>
  )
}
