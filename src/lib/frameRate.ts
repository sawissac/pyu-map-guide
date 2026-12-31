/** Most frames drawn in a second. Nothing on the set moves more smoothly than this. */
export const MAX_FPS = 30

/** The same while the camera of a handheld moves, for as long as the device keeps up. */
export const SWIFT_FPS = 60

/** A tablet or phone. These have no fan, so what they can draw at first they cannot keep up once warm. */
export const HANDHELD = window.matchMedia('(hover: none) and (pointer: coarse)').matches

/** Most pixels a handheld draws. A phone's small screen stays under it, a tablet's is drawn a little coarser. */
const HANDHELD_PIXELS = 1_300_000

/** Sharpest the picture gets, in pixels per CSS pixel. More costs a lot of heat for little to see. */
export const MAX_DPR = HANDHELD ? Math.min(1.5, Math.max(1, Math.sqrt(HANDHELD_PIXELS / (window.innerWidth * window.innerHeight)))) : 1.5

/** Most pixels the flat map gets. It has no lens, haze or glow to work out, so it can be far sharper than the model. */
const FLAT_PIXELS = 4_000_000

/** Sharpness of the flat map, whose thin lines and small letters need it: the screen's own, if that is not too much. */
export const flatDpr = () => Math.min(3, window.devicePixelRatio, Math.sqrt(FLAT_PIXELS / (window.innerWidth * window.innerHeight)))

/**
 * Sharpest the picture gets while exploring, when every frame is new ground. The work of a frame goes with its pixels,
 * and at this it is about half.
 */
export const EXPLORE_DPR = 1
