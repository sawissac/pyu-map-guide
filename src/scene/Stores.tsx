import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import type { MapPoint } from '../data/types'
import { clayUniforms, createClayMaterial } from '../lib/clayMaterial'
import { bar, block, merged } from '../lib/parts'
import { toWorld } from '../lib/space'

/** Sign on a pole, where it faces the road beside the shop. `turn` is in radians, 0 facing south. */
const SIGN: { at: MapPoint; turn: number } = { at: [1966, 978], turn: -0.45 }
const SIGN_TOP = 4.7

/** Roof over the pumps of the PTT station. Shape from OpenStreetMap. */
const CANOPY: MapPoint[] = [[1945, 1122], [2010, 1090], [2027, 1125], [1962, 1157]]
const CANOPY_HEIGHT = 2.3

function drawSign() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 256
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('2D canvas is unavailable')
  ctx.fillStyle = '#fbfbf7'
  ctx.fillRect(0, 0, 256, 256)
  ;['#e0651a', '#137a45', '#cf2f26'].forEach((color, i) => {
    ctx.fillStyle = color
    ctx.fillRect(0, 170 + i * 26, 256, 20)
  })
  ctx.fillStyle = '#0d5a35'
  ctx.textAlign = 'center'
  ctx.font = '700 118px system-ui, sans-serif'
  ctx.fillText('7', 128, 108)
  ctx.font = '700 46px system-ui, sans-serif'
  ctx.fillText('ELEVEN', 128, 154)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8
  return texture
}

function createFrames() {
  const [x, z] = toWorld(SIGN.at)
  const corners = CANOPY.map(toWorld)
  const [cx, cz] = [0, 1].map((k) => corners.reduce((sum, p) => sum + p[k], 0) / 4)
  const side = (i: number, j: number) => Math.hypot(corners[i][0] - corners[j][0], corners[i][1] - corners[j][1])
  const turn = Math.atan2(-(corners[1][1] - corners[0][1]), corners[1][0] - corners[0][0])
  const size: [number, number] = [side(0, 1), side(1, 2)]
  const posts = [-1, 1].flatMap((sx) =>
    [-1, 1].map((sz) => {
      const p = new THREE.Vector3(sx * size[0] * 0.3, 0, sz * size[1] * 0.28).applyAxisAngle(new THREE.Vector3(0, 1, 0), turn)
      return bar([cx + p.x, 0, cz + p.z], [cx + p.x, CANOPY_HEIGHT, cz + p.z], 0.13, '#e4e8e8', 8)
    }),
  )
  return merged([
    bar([x, 0, z], [x, SIGN_TOP - 1, z], 0.13, '#c9cfd1', 8),
    block([x, 0, z], [0.7, 0.16, 0.7], '#a9a394'),
    ...posts,
    block([cx, CANOPY_HEIGHT, cz], [size[0], 0.42, size[1]], '#f2f4f2', turn),
    block([cx, CANOPY_HEIGHT + 0.12, cz], [size[0] + 0.08, 0.16, size[1] + 0.08], '#2f6fb0', turn),
  ])
}

/** What marks out the 7-Eleven, and the fuel station it belongs to. */
export function Stores() {
  const frames = useMemo(() => createFrames(), [])
  const clay = useMemo(() => createClayMaterial({ vertexColors: true, roughness: 0.6, dent: 0.4 }), [])
  const board = useMemo(() => new THREE.BoxGeometry(2.3, 2.3, 0.28), [])
  const sign = useMemo(() => {
    const map = drawSign()
    return new THREE.MeshStandardMaterial({ map, color: '#d2d2ce', emissive: '#ffffff', emissiveMap: map, roughness: 0.55 })
  }, [])

  useFrame(() => {
    sign.emissiveIntensity = 0.05 + clayUniforms.uNight.value * 0.6
  })

  useEffect(
    () => () => {
      frames.dispose()
      clay.dispose()
      board.dispose()
      sign.map?.dispose()
      sign.dispose()
    },
    [frames, clay, board, sign],
  )

  const [x, z] = toWorld(SIGN.at)

  return (
    <>
      <mesh geometry={frames} material={clay} castShadow receiveShadow />
      <mesh geometry={board} material={sign} position={[x, SIGN_TOP - 0.2, z]} rotation-y={SIGN.turn} castShadow />
    </>
  )
}
