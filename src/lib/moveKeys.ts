import type { Doing } from './perch'

/** Keys that slide the map: how far each goes to the right, and away from the viewer. Letters go by their place on the keyboard. */
const MOVE_KEYS: Record<string, [number, number]> = {
  ArrowUp: [0, 1],
  ArrowDown: [0, -1],
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  KeyW: [0, 1],
  KeyS: [0, -1],
  KeyA: [-1, 0],
  KeyD: [1, 0],
}
/** Where these keys already mean something: typing. */
const TYPING = 'input:not([type="checkbox"]), textarea, select, [contenteditable]'

/** Keeps `held` up to date with the move keys that are down. Returns a function that stops it. */
export function watchMoveKeys(held: Set<string>, onPress: () => void) {
  const press = (event: KeyboardEvent) => {
    // A shortcut. The browser may not say when its letter is let go.
    if (event.ctrlKey || event.metaKey || event.altKey) return held.clear()
    if (!(event.code in MOVE_KEYS)) return
    if (event.target instanceof Element && event.target.closest(TYPING)) return
    // The arrows would scroll an open panel too.
    event.preventDefault()
    if (event.repeat && held.has(event.code)) return
    held.add(event.code)
    onPress()
  }
  const lift = (event: KeyboardEvent) => void held.delete(event.code)
  const leave = () => held.clear()
  window.addEventListener('keydown', press)
  window.addEventListener('keyup', lift)
  window.addEventListener('blur', leave)
  return () => {
    window.removeEventListener('keydown', press)
    window.removeEventListener('keyup', lift)
    window.removeEventListener('blur', leave)
  }
}

/** Which way the held keys push: to the right, and away from the viewer. No longer than 1, so slanting is no quicker. */
export function pushOf(held: Set<string>): [number, number] {
  let right = 0
  let ahead = 0
  for (const key of held) {
    right += MOVE_KEYS[key][0]
    ahead += MOVE_KEYS[key][1]
  }
  right = Math.sign(right)
  ahead = Math.sign(ahead)
  const length = Math.hypot(right, ahead) || 1
  return [right / length, ahead / length]
}

/** Keys for what the boy and the girl can do at a bench or at the water. Letters go by their place on the keyboard. */
const DOING_KEYS: Record<string, Doing> = { KeyE: 'sit', KeyF: 'fish' }

/** Calls back when one of them is pressed. Returns a function that stops listening. */
export function watchDoingKeys(onPress: (doing: Doing) => void) {
  const press = (event: KeyboardEvent) => {
    if (event.ctrlKey || event.metaKey || event.altKey || event.repeat || !(event.code in DOING_KEYS)) return
    if (event.target instanceof Element && event.target.closest(`${TYPING}, dialog`)) return
    onPress(DOING_KEYS[event.code])
  }
  window.addEventListener('keydown', press)
  return () => window.removeEventListener('keydown', press)
}

/** Keys for the character: Shift to go faster, Space to jump or fly up. Returns a function that stops listening. */
export function watchActionKeys(onBoost: (held: boolean) => void, onSpace: (held: boolean) => void) {
  const typing = (event: KeyboardEvent) => event.target instanceof Element && !!event.target.closest(TYPING)
  // Space in a dialog presses its buttons.
  const asking = (event: KeyboardEvent) => event.target instanceof Element && !!event.target.closest('dialog')
  const press = (event: KeyboardEvent) => {
    if (event.ctrlKey || event.metaKey || event.altKey || typing(event) || asking(event)) return
    if (event.key === 'Shift') return onBoost(true)
    if (event.code !== 'Space') return
    // Space would press the button that has focus, such as the one that put the ball down.
    event.preventDefault()
    if (!event.repeat) onSpace(true)
  }
  const lift = (event: KeyboardEvent) => {
    if (event.key === 'Shift') onBoost(false)
    if (event.code !== 'Space' || typing(event) || asking(event)) return
    event.preventDefault()
    onSpace(false)
  }
  const leave = () => {
    onBoost(false)
    onSpace(false)
  }
  window.addEventListener('keydown', press)
  window.addEventListener('keyup', lift)
  window.addEventListener('blur', leave)
  return () => {
    window.removeEventListener('keydown', press)
    window.removeEventListener('keyup', lift)
    window.removeEventListener('blur', leave)
  }
}
