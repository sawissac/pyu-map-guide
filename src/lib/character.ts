/** Radius of the ball, in world units. */
export const BALL = 0.32

/** Who is out exploring. */
export type Rider = 'ball' | 'bird'

/**
 * The character people take around the campus. It is written every frame, so it is kept out of React's state.
 * `heading` is in radians: 0 faces north, and it grows turning left, as the camera's azimuth does.
 */
export const character = {
  x: 0,
  z: 0,
  heading: 0,
  moving: false,
  /** What the joystick asks for: to the right, and ahead, each from -1 to 1. */
  stick: { right: 0, ahead: 0 },
  /** Whether it is asked to go faster, by the Shift key and by the button on a touch screen. */
  boost: { key: false, button: false },
  /** A jump asked for and not yet made, by the ball. */
  jump: false,
  /** Whether the bird is asked to fly up, by the Space key and by the button. */
  climb: { key: false, button: false },
  /** The height the camera looks at. */
  eye: 0,
  /** Whether it holds still, while its instructions are being read. */
  paused: false,
  /** Whether it is out and not going anywhere, which needs fewer frames. */
  resting: false,
}

/** Where the cars on the road are now, x and z by turns. The character cannot roll through them. */
export const carSpots: number[] = []
