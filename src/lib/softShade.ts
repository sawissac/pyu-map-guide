import * as THREE from 'three'

/** A flat piece one unit across, to lie on the ground. */
export const PATCH = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)

/** The soft dark patch under somebody. Without it they seem to float, as the sun's own shadow falls to one side. */
export function createSoftShade() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 64
  const pen = canvas.getContext('2d')
  if (pen) {
    const fade = pen.createRadialGradient(32, 32, 0, 32, 32, 32)
    fade.addColorStop(0, 'rgb(0 0 0 / 0.85)')
    fade.addColorStop(0.45, 'rgb(0 0 0 / 0.5)')
    fade.addColorStop(1, 'rgb(0 0 0 / 0)')
    pen.fillStyle = fade
    pen.fillRect(0, 0, 64, 64)
  }
  return new THREE.MeshBasicMaterial({
    map: new THREE.CanvasTexture(canvas),
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  })
}
