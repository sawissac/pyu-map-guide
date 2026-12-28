import * as THREE from 'three'
import type { Roof, Site } from './facade'
import { Model, UP, V } from './model'

/*
 * Solar panels on the slopes of a roof. Where they are is after the roofs seen from above on Google Maps, looked at for
 * reference only.
 */

const DOWN = { north: [0, -1], east: [1, 0], south: [0, 1], west: [-1, 0] }

/** Ground to cover, as two opposite corners in the world units of the building, and the way its slopes run down. */
export type Panelled = [x0: number, z0: number, x1: number, z1: number, down: keyof typeof DOWN]

/** A panel: blue glass in a silver frame, with silver strips across it. */
const GLASS = [new THREE.Color('#1f4f8f'), new THREE.Color('#27619f')]
const SILVER = new THREE.Color('#ccd6e0')

/** One panel, along the slope and down it. */
const [WIDE, LONG, GAP, MARGIN] = [0.62, 0.5, 0.05, 0.26]

/** How far under another roof a spot has to be, for that roof and its ridge caps to stay out of the way. */
const UNDER = 0.2

/** Whether a spot is inside an outline. */
function within(x: number, z: number, outline: number[][]) {
  return outline.reduce((inside, [bx, bz], i) => {
    const [ax, az] = outline[(i + outline.length - 1) % outline.length]
    return bz > z !== az > z && x < ((ax - bx) * (z - bz)) / (az - bz) + bx ? !inside : inside
  }, false)
}

/**
 * Lays panels over every part of each area that is one flat slope running down the given way, clear of the small gables
 * and of the other roofs that stand above it. Call it once the gables are built.
 */
export function solar(model: Model, site: Site, roof: Roof, roofs: Roof[], areas: Panelled[]) {
  /** Whether something stands on or over the slope here. */
  const taken = (x: number, z: number, y: number) =>
    model.raised.some((outline) => within(x, z, outline)) ||
    roofs.some((other) => {
      if (other === roof) return false
      const height = site.heightAt(other, x, z)
      return height > other.eaves && height > y - UNDER
    })

  for (const [x0, z0, x1, z1, way] of areas) {
    const [dx, dz] = DOWN[way]
    const [ax, az] = [-dz, dx]
    /** A spot so far across the slope and down it. */
    const spot = (u: number, v: number): [number, number] => [ax * u + dx * v, az * u + dz * v]
    const span = (x: number, z: number) => [x0 * x + z0 * z, x1 * x + z1 * z].sort((a, b) => a - b)
    const height = (u: number, v: number) => site.heightAt(roof, ...spot(u, v))
    const [[u0, u1], [v0, v1]] = [span(ax, az), span(dx, dz)]

    for (let v = v1 - LONG; v >= v0 - 0.01; v -= LONG) {
      for (let u = u0; u + WIDE <= u1 + 0.01; u += WIDE) {
        const top = height(u, v)
        const lie = (at: number) => top - (at - v) * roof.slope
        // The panel and a little room around it must be one face, or it would cut through a ridge or hang in the air.
        const flat = [u - MARGIN, u + WIDE / 2, u + WIDE + MARGIN].every((a) =>
          [v - MARGIN, v + LONG / 2, v + LONG + MARGIN].every((b) => Math.abs(height(a, b) - lie(b)) < 0.012 && !taken(...spot(a, b), lie(b))),
        )
        if (!flat) continue
        const sheet = (a: number, b: number, c: number, d: number, lift: number, color: THREE.Color) =>
          model.flat(
            [[a, b], [c, b], [c, d], [a, d]].map(([p, q]) => {
              const [x, z] = spot(p, q)
              return V(x, lie(q) + lift, z)
            }),
            UP,
            color,
          )
        const [right, foot, middle] = [u + WIDE, v + LONG, u + WIDE / 2]
        sheet(u, v, right, foot, 0.04, SILVER)
        const glass = GLASS[Math.abs(Math.round(u / WIDE) + Math.round(v / LONG)) % 2]
        sheet(u + GAP, v + GAP, middle - 0.012, foot, 0.055, glass)
        sheet(middle + 0.012, v + GAP, right - GAP, foot, 0.055, glass)
      }
    }
  }
}
