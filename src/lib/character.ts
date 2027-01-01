import type { Doing, Perch } from './perch'

/** Radius of the ball, in world units. */
export const BALL = 0.32

/** Who is out exploring. */
export type Rider = 'ball' | 'bird' | 'boy' | 'girl'

/** Whether they go on their own two feet. */
export const onFoot = (rider: Rider): rider is 'boy' | 'girl' => rider === 'boy' || rider === 'girl'

/**
 * The character people take around the campus. It is written every frame, so it is kept out of React's state.
 * `heading` is in radians: 0 faces north, and it grows turning left, as the camera's azimuth does. It is what is ahead
 * in the picture. The ball and the bird go that way, and on foot they turn to wherever they are sent from there.
 */
export const character = {
  /** Who is out exploring now, or null while nobody is. */
  rider: null as Rider | null,
  x: 0,
  z: 0,
  heading: 0,
  /** Which way the boy or the girl is turned, in radians as `heading`. */
  facing: 0,
  moving: false,
  /** How fast it goes, in world units a second. */
  pace: 0,
  /** How high it is off the ground, in world units. */
  height: 0,
  /** What the joystick asks for: to the right, and ahead, each from -1 to 1. */
  stick: { right: 0, ahead: 0 },
  /** Whether it is asked to go faster, by the Shift key and by the button on a touch screen. */
  boost: { key: false, button: false },
  /** A jump asked for and not yet made, by whoever is on the ground. */
  jump: false,
  /** What the boy or the girl was asked to do and has not started on: to sit, to fish, or to stop either. */
  ask: null as Doing | null,
  /** What they are doing, from when they are seated until they get up, and where. */
  doing: null as Doing | null,
  perch: null as Perch | null,
  /** How high they sit over the ground, in world units. */
  seat: 0,
  /** Whether the bird is asked to fly up, by the Space key and by the button. */
  climb: { key: false, button: false },
  /** The height the camera looks at. */
  eye: 0,
  /** Whether it holds still, while its instructions are being read. */
  paused: false,
  /** Whether it is out and not going anywhere, which needs fewer frames. */
  resting: false,
}

/** Where the cars on the road are now, x and z by turns. The character cannot go through them. */
export const carSpots: number[] = []
