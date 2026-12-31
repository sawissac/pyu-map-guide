import { usePortrait, type Portrait } from '../lib/chibiPortraits'

/** A small picture of the boy or the girl in 3D. Until it is drawn there is nothing in its place. */
export function ChibiPortrait({ portrait, className }: { portrait: Portrait; className: string }) {
  const picture = usePortrait(portrait)
  return picture ? <img className={className} src={picture} alt="" draggable={false} /> : <span className={className} />
}
