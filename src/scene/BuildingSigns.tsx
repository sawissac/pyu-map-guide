import { useThree } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import type { Sign } from '../lib/facade'
import { SIGNS } from '../lib/photoModels'

/** Pixels to one world unit. */
const SHARPNESS = 340

/** Letters on nothing, to lie on the clay behind them. */
function createLettering({ wide, high }: Sign) {
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(wide * SHARPNESS)
  canvas.height = Math.round(high * SHARPNESS)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8
  return texture
}

function write(texture: THREE.CanvasTexture, { lines, ink, seal }: Sign) {
  const canvas = texture.image as HTMLCanvasElement
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('2D canvas is unavailable')
  const { width, height } = canvas
  ctx.clearRect(0, 0, width, height)
  ctx.fillStyle = ctx.strokeStyle = ink
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  for (const { text, size, y, x = 0.5 } of lines) {
    ctx.font = `400 ${size * height}px Mitr, sans-serif`
    ctx.fillText(text, x * width, y * height)
  }
  if (seal) {
    ctx.lineWidth = height * 0.09
    for (const radius of [0.27, 0.1]) {
      ctx.beginPath()
      ctx.arc(width * 0.82, height * 0.5, height * radius, 0, Math.PI * 2)
      ctx.stroke()
    }
  }
  texture.needsUpdate = true
}

/** Lettering on buildings. Unless told otherwise, the names of those that are modelled after photographs. */
export function BuildingSigns({ signs = SIGNS }: { signs?: Sign[] }) {
  const invalidate = useThree((state) => state.invalidate)
  const boards = useMemo(
    () =>
      signs.map((sign) => {
        const map = createLettering(sign)
        return {
          sign,
          map,
          plane: new THREE.PlaneGeometry(sign.wide, sign.high),
          material: new THREE.MeshStandardMaterial({
            map,
            transparent: true,
            depthWrite: false,
            roughness: 0.6,
            emissive: '#ffffff',
            emissiveMap: map,
            emissiveIntensity: sign.glow ?? 0,
          }),
        }
      }),
    [signs],
  )

  useEffect(() => {
    let gone = false
    const draw = () => {
      if (gone) return
      for (const { map, sign } of boards) write(map, sign)
      invalidate()
    }
    // Drawn at once with whatever font there is, and again when the right one has come.
    draw()
    const letters = signs.flatMap(({ lines }) => lines.map(({ text }) => text)).join('')
    document.fonts.load('400 48px Mitr', letters).then(draw, () => {})
    return () => {
      gone = true
    }
  }, [boards, invalidate, signs])

  useEffect(
    () => () => {
      for (const { map, plane, material } of boards) {
        map.dispose()
        plane.dispose()
        material.dispose()
      }
    },
    [boards],
  )

  return boards.map(({ sign, plane, material }, i) => (
    <mesh key={i} geometry={plane} material={material} position={sign.at} rotation-y={sign.turn} />
  ))
}
