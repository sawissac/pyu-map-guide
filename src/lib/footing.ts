import { sampleGround } from './groundField'
import { toMap } from './space'

/** How high the surface of a road lies over the lawn, in world units. See LIFT in roadModels.ts. */
const ROAD_HIGH = 0.04

/** How far up a road lifts the feet of who stands at a spot of the world, or 0 beside it. On a bridge that comes on top. */
export const roadLift = (x: number, z: number) => (sampleGround(...toMap(x, z)).road < 0 ? ROAD_HIGH : 0)
