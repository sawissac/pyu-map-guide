import './TitleCard.css'

type TitleCardProps = {
  name: string
}

/** The map's heading: a small, plain label. */
export function TitleCard({ name }: TitleCardProps) {
  return (
    <div className="title-card" data-testid="title-card-content">
      <h1 className="title-card__heading">
        <span className="title-card__name">{name}</span>
      </h1>
    </div>
  )
}
