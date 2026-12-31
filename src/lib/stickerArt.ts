/*
 * The stickers there are, drawn on a sheet of 120 by 120. The white edge all around is made from the drawing itself.
 */

const DARK = '#33303f'
/** How far the white edge reaches out, twice over, as a stroke has two sides. */
const EDGE = 13

const face = (x: number, y: number) =>
  `<path d="M${x - 13} ${y}q4 -5 8 0M${x + 5} ${y}q4 -5 8 0M${x - 5} ${y + 6}q5 6 10 0" fill="none" stroke="${DARK}" stroke-width="2.6"/>` +
  `<ellipse cx="${x - 16}" cy="${y + 7}" rx="4" ry="2.6" fill="#ff8f8f"/><ellipse cx="${x + 16}" cy="${y + 7}" rx="4" ry="2.6" fill="#ff8f8f"/>`

const around = (count: number, shape: (turn: number) => string) => Array.from({ length: count }, (_, i) => shape((i * 360) / count)).join('')

const spark = (x: number, y: number, r: number) =>
  `<path d="M${x} ${y - r}Q${x + r * 0.16} ${y - r * 0.16} ${x + r} ${y}Q${x + r * 0.16} ${y + r * 0.16} ${x} ${y + r}Q${x - r * 0.16} ${y + r * 0.16} ${x - r} ${y}Q${x - r * 0.16} ${y - r * 0.16} ${x} ${y - r}Z" fill="#ffc93c"/>`

const HEART = 'M60 100C24 74 16 56 22 40C29 22 51 22 60 40C69 22 91 22 98 40C104 56 96 74 60 100Z'

const DRAWINGS = {
  heart: `<path d="${HEART}" fill="#f2506e"/><ellipse cx="37" cy="44" rx="7" ry="4.5" transform="rotate(-42 37 44)" fill="#ffb3c0"/>`,
  star: `<path d="M60 20L72 45L99 49L79 68L84 95L60 82L36 95L41 68L21 49L48 45Z" fill="#ffc93c" stroke="#ffc93c" stroke-width="8"/>${face(60, 59)}`,
  sparkles: spark(50, 66, 34) + spark(88, 34, 18) + spark(90, 90, 12),
  smile: `<circle cx="60" cy="60" r="40" fill="#ffd34d"/><path d="M38 52q6 -8 12 0M70 52q6 -8 12 0" fill="none" stroke="${DARK}" stroke-width="4"/><path d="M40 65H80Q78 86 60 86Q42 86 40 65Z" fill="${DARK}"/><path d="M50 82Q60 72 70 82Q60 89 50 82Z" fill="#f2506e"/>`,
  flower: `${around(5, (turn) => `<path d="M60 60C42 48 44 20 60 18C76 20 78 48 60 60Z" transform="rotate(${turn} 60 60)" fill="#ffd9e6" stroke="#f7a8c4" stroke-width="2.5"/>`)}${around(5, (turn) => `<path d="M60 60C53 52 55 41 60 39C65 41 67 52 60 60Z" transform="rotate(${turn} 60 60)" fill="#ffc93c"/>`)}`,
  sun: `${around(8, (turn) => `<path d="M53 28L60 13L67 28Z" transform="rotate(${turn} 60 60)" fill="#ff9d3c" stroke="#ff9d3c" stroke-width="4"/>`)}<circle cx="60" cy="60" r="28" fill="#ffc93c"/>${face(60, 57)}`,
  cloud: `<path d="M34 86A19 19 0 0 1 31 49A28 28 0 0 1 82 42A22 22 0 0 1 88 86Z" fill="#a9d9f5"/>${face(59, 64)}`,
  rainbow: `<path d="M16 82A44 44 0 0 1 104 82Z" fill="#f2506e"/><path d="M26 82A34 34 0 0 1 94 82Z" fill="#ffc93c"/><path d="M36 82A24 24 0 0 1 84 82Z" fill="#4fb57c"/><path d="M45 82A15 15 0 0 1 75 82Z" fill="#5a9be0"/><path d="M18 94A10 10 0 0 1 18 74A13 13 0 0 1 42 74A10 10 0 0 1 43 94ZM77 94A10 10 0 0 1 78 74A13 13 0 0 1 102 74A10 10 0 0 1 102 94Z" fill="#e3f1fb"/>`,
  lantern: `<path d="M38 28Q60 14 82 28L90 78Q60 92 30 78Z" fill="#ffb347"/><path d="M48 27Q60 20 72 27L76 80Q60 86 44 80Z" fill="#ffd98a"/><path d="M36 80Q60 92 84 80L82 88Q60 98 38 88Z" fill="#d9652b"/><path d="M60 92C52 86 56 78 60 70C64 78 68 86 60 92Z" fill="#fff3c4"/>`,
  elephant: `<ellipse cx="32" cy="50" rx="19" ry="24" fill="#8fa9c4"/><ellipse cx="88" cy="50" rx="19" ry="24" fill="#8fa9c4"/><ellipse cx="33" cy="52" rx="11" ry="15" fill="#f7b9c6"/><ellipse cx="87" cy="52" rx="11" ry="15" fill="#f7b9c6"/><path d="M60 22C80 22 86 38 84 54C82 68 72 70 71 78C70 88 78 92 84 86L90 93C80 106 56 102 54 82C53 72 38 68 36 54C34 38 40 22 60 22Z" fill="#a8bfd8"/><circle cx="48" cy="50" r="3.6" fill="${DARK}"/><circle cx="72" cy="50" r="3.6" fill="${DARK}"/><path d="M57 72q7 3 13 0M57 82q6 2 12 -1" fill="none" stroke="#8fa9c4" stroke-width="2.6"/>`,
  songthaew: `<path d="M14 40Q14 32 22 32H72Q78 32 81 38L88 54L102 58Q108 60 108 67V82H14Z" fill="#dc3b36"/><path d="M22 40H62V58H22Z" fill="#ffe9c7"/><path d="M41 40H44V58H41Z" fill="#dc3b36"/><path d="M69 41H74L81 56H69Z" fill="#bfe3f5"/><path d="M14 65H108V70H14Z" fill="#ffc93c"/><circle cx="35" cy="83" r="11" fill="${DARK}"/><circle cx="87" cy="83" r="11" fill="${DARK}"/><circle cx="35" cy="83" r="4.5" fill="#d9dde3"/><circle cx="87" cy="83" r="4.5" fill="#d9dde3"/>`,
  boba: `<path d="M66 12L73 14L66 42L59 41Z" fill="#f2506e"/><path d="M34 42H86L79 98Q78 104 72 104H48Q42 104 41 98Z" fill="#e8b98a"/><path d="M29 36Q29 31 34 31H86Q91 31 91 36V43H29Z" fill="#fbe9d2"/>${[[50, 94], [60, 97], [70, 94], [55, 85], [66, 85], [48, 77], [73, 78]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="4.4" fill="#4a2f2a"/>`).join('')}${face(60, 58)}`,
  camera: `<path d="M44 28H76L82 38H96Q106 38 106 48V86Q106 96 96 96H24Q14 96 14 86V48Q14 38 24 38H38Z" fill="#4d5a75"/><path d="M14 50H106V60H14Z" fill="#6d7d9e"/><circle cx="60" cy="67" r="22" fill="#e8ecf4"/><circle cx="60" cy="67" r="16" fill="#26304a"/><circle cx="60" cy="67" r="9" fill="#5a9be0"/><circle cx="54" cy="61" r="4" fill="#ffffff"/><circle cx="94" cy="47" r="4" fill="#ffc93c"/>`,
  note: `<path d="M46 26L94 16V78A14 12 0 1 1 84 67V40L56 46V90A14 12 0 1 1 46 79Z" fill="#8a63d2"/>`,
  glasses: `<path d="M10 42H110V52H10Z" fill="${DARK}"/><path d="M14 44H56V60Q56 80 36 80Q14 80 14 60ZM64 44H106V60Q106 80 84 80Q64 80 64 60Z" fill="${DARK}"/><path d="M22 50H36L26 68Q21 64 22 58ZM72 50H86L76 68Q71 64 72 58Z" fill="#8a93b8"/>`,
  crown: `<path d="M20 90L14 40L40 58L60 24L80 58L106 40L100 90Z" fill="#ffc93c" stroke="#ffc93c" stroke-width="4"/><path d="M19 80H101L100 92H20Z" fill="#f0a02c"/><circle cx="60" cy="70" r="6" fill="#f2506e"/><circle cx="37" cy="73" r="4.5" fill="#5a9be0"/><circle cx="83" cy="73" r="4.5" fill="#5a9be0"/>`,
  balloon: `<path d="M60 84Q52 94 60 100T60 112" fill="none" stroke="${DARK}" stroke-width="2.6"/><ellipse cx="60" cy="46" rx="31" ry="36" fill="#5a9be0"/><path d="M53 88L60 79L67 88Z" fill="#3f7cc0" stroke="#3f7cc0" stroke-width="2"/><ellipse cx="47" cy="30" rx="6" ry="9" transform="rotate(28 47 30)" fill="#cfe4fa"/>`,
  cap: `<path d="M34 58V82Q60 98 86 82V58Z" fill="#2d3a5c"/><path d="M60 26L112 50L60 74L8 50Z" fill="#3e4f7d"/><path d="M60 50L98 57V80" fill="none" stroke="#ffc93c" stroke-width="3.4"/><path d="M93 78H103L105 94H91Z" fill="#ffc93c"/>`,
  bubble: `<path d="M26 22H94Q108 22 108 36V70Q108 84 94 84H58L38 102V84H26Q12 84 12 70V36Q12 22 26 22Z" fill="#4fb57c"/><path d="${HEART}" transform="translate(27 20) scale(.55)" fill="#ffffff"/>`,
  pin: `<path d="M60 108C34 78 26 64 26 48A34 34 0 0 1 94 48C94 64 86 78 60 108Z" fill="#e8553d"/><circle cx="60" cy="47" r="15" fill="#fff4e6"/>`,
} as const

export type StickerArtId = keyof typeof DRAWINGS

/** Everything in it white and wider, to lie under it. */
const edgeOf = (drawing: string) =>
  drawing
    .replace(/ stroke-width="([\d.]+)"/g, (_, width: string) => ` stroke-width="${Number(width) + EDGE}"`)
    .replace(/ (fill|stroke)="[^"]*"/g, '')

const sheetOf = (drawing: string) =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="480" viewBox="0 0 120 120" stroke-linejoin="round" stroke-linecap="round"><g fill="#fff" stroke="#fff" stroke-width="${EDGE}">${edgeOf(drawing)}</g>${drawing}</svg>`,
  )}`

const LABELS: Record<StickerArtId, string> = {
  heart: 'Heart',
  star: 'Star',
  sparkles: 'Sparkles',
  smile: 'Smile',
  flower: 'Flower',
  sun: 'Sun',
  cloud: 'Cloud',
  rainbow: 'Rainbow',
  lantern: 'Lantern',
  elephant: 'Elephant',
  songthaew: 'Songthaew',
  boba: 'Bubble tea',
  camera: 'Camera',
  note: 'Music',
  glasses: 'Sunglasses',
  crown: 'Crown',
  balloon: 'Balloon',
  cap: 'Graduation cap',
  bubble: 'Speech bubble',
  pin: 'Map pin',
}

/** In the order they are offered in. */
export const STICKER_ART = (Object.keys(LABELS) as StickerArtId[]).map((id) => ({ id, label: LABELS[id], art: sheetOf(DRAWINGS[id]) }))
