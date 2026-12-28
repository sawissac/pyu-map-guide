import { IconArrowUpRight } from '@tabler/icons-react'
import './TitleCard.css'

type TitleCardProps = {
  name: string
  tagline: string
}

/** The map's heading: a small, plain label, with the credit for the map data in it. */
export function TitleCard({ name, tagline }: TitleCardProps) {
  return (
    <div className="title-card" data-testid="title-card-content">
      <h1 className="title-card__heading">
        <span className="title-card__name">{name}</span>
        <span className="title-card__tagline">{tagline}</span>
      </h1>
      <a
        className="title-card__credit"
        href="https://www.openstreetmap.org/copyright"
        target="_blank"
        rel="noreferrer"
        data-testid="app-map-credit-link"
      >
        © OpenStreetMap
        <IconArrowUpRight className="title-card__arrow" stroke={2} aria-hidden="true" />
      </a>
    </div>
  )
}
