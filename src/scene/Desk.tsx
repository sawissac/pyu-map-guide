import { useThree } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { createClayMaterial } from '../lib/clayMaterial'
import { createBookGeometry, createCoverGeometry, createCoverTexture, LOWER_BOOK, TOP_BOOK } from '../lib/deskBook'
import { createPaperTexture, type PaperKind } from '../lib/deskPaper'
import { createStickerGeometry, createStickerTexture } from '../lib/loveSticker'
import { merged, tinted } from '../lib/parts'
import { SLAB_HEIGHT } from '../lib/space'

/** The desk's top, which the slab stands on. */
const TOP = -SLAB_HEIGHT
const DESK = { width: 980, depth: 640, thickness: 16 }

/** A4 at the model's scale. */
const PAPER_W = 76
const PAPER_H = 108

type Sheet = { kind: PaperKind; at: [x: number, z: number]; turn: number; curl: number; scale?: number }

/** Just a few things, close to the model, so the desk looks used but not messy. */
const SHEETS: Sheet[] = [
  { kind: 'notes', at: [-203, 22], turn: 0.2, curl: 3.4 },
  { kind: 'survey', at: [38, 166], turn: -0.16, curl: 2.4 },
  { kind: 'prototype', at: [206, 40], turn: -0.13, curl: 3 },
  { kind: 'hunt', at: [-58, -162], turn: 0.12, curl: 2.6 },
  { kind: 'tip', at: [-124, -132], turn: -0.14, curl: 4, scale: 0.5 },
]

const PENCILS: { at: [x: number, z: number]; turn: number; color: string; length: number }[] = [
  { at: [-196, 58], turn: 0.72, color: '#e0a02c', length: 62 },
  { at: [116, 126], turn: -0.3, color: '#2f7f86', length: 52 },
]

/** Just below the map, where a maker signs. Under the main campus, so a phone shows it too. */
const STICKER = { at: [-82, 114], turn: 0.035 }

/** Two books in a stack above the map's far right, put down askew. */
const BOOKS = { at: [90, -152], lowerTurn: 0.1, topTurn: -0.2 }

/** A sheet lying flat, with one corner lifting off the desk. */
function createSheet(curl: number) {
  const geometry = new THREE.PlaneGeometry(PAPER_W, PAPER_H, 14, 20).rotateX(-Math.PI / 2)
  const position = geometry.getAttribute('position')
  for (let i = 0; i < position.count; i++) {
    const u = position.getX(i) / PAPER_W + 0.5
    const v = position.getZ(i) / PAPER_H + 0.5
    const corner = Math.max(0, u + v - 1.35) / 0.65
    const ripple = 0.12 * (1 + Math.sin(u * 5 + v * 3))
    position.setY(i, ripple + curl * corner * corner)
  }
  geometry.computeVertexNormals()
  return geometry
}

/** Six-sided pencil lying along x, sharpened at one end, with a rubber at the other. */
function createPencil(color: string, length: number) {
  const r = 1.55
  const part = (top: number, bottom: number, from: number, to: number, sides: number, paint: string) =>
    tinted(new THREE.CylinderGeometry(top, bottom, to - from, sides).rotateZ(-Math.PI / 2).translate((from + to) / 2, 0, 0), paint)
  const end = length / 2
  return merged([
    part(r, r, -end + 6, end - 8, 6, color),
    part(0.5, r * 0.96, end - 8, end - 2, 12, '#e8c795'),
    part(0.05, 0.5, end - 2, end, 8, '#3a3d40'),
    part(r * 1.02, r * 1.02, -end + 3, -end + 6, 12, '#b9bfc2'),
    part(r * 0.95, r * 0.95, -end, -end + 3, 12, '#d98880'),
  ])
}

/** The wooden study desk the model stands on, and what lies around it. */
export function Desk() {
  const invalidate = useThree((state) => state.invalidate)
  const desk = useMemo(() => new RoundedBoxGeometry(DESK.width, DESK.thickness, DESK.depth, 3, 5), [])
  const wood = useMemo(() => createClayMaterial({ variant: 'wood', roughness: 0.8, dent: 0.16 }), [])
  const paint = useMemo(() => createClayMaterial({ vertexColors: true, roughness: 0.46, dent: 0.12 }), [])
  const sheets = useMemo(
    () =>
      SHEETS.map((sheet) => {
        const material = createClayMaterial({ roughness: 0.9, dent: 0.08 })
        material.map = createPaperTexture(sheet.kind)
        material.side = THREE.DoubleSide
        return { ...sheet, material, geometry: createSheet(sheet.curl) }
      }),
    [],
  )
  const pencils = useMemo(() => PENCILS.map((p) => ({ ...p, geometry: createPencil(p.color, p.length) })), [])
  const sticker = useMemo(() => {
    const material = createClayMaterial({ roughness: 0.42, dent: 0.05 })
    material.map = createStickerTexture(invalidate)
    return { material, geometry: createStickerGeometry() }
  }, [invalidate])
  const books = useMemo(() => {
    const cover = createClayMaterial({ roughness: 0.62, dent: 0.08 })
    cover.map = createCoverTexture(invalidate)
    return { cover, face: createCoverGeometry(), top: createBookGeometry(TOP_BOOK), lower: createBookGeometry(LOWER_BOOK) }
  }, [invalidate])
  const rubber = useMemo(() => tinted(new RoundedBoxGeometry(17, 5, 9, 2, 1.2), '#e9ede9'), [])

  useEffect(
    () => () => {
      for (const { material, geometry } of sheets) {
        material.map?.dispose()
        material.dispose()
        geometry.dispose()
      }
      for (const { geometry } of pencils) geometry.dispose()
      for (const thing of [desk, wood, paint, rubber]) thing.dispose()
    },
    [desk, wood, paint, sheets, pencils, rubber],
  )

  useEffect(
    () => () => {
      sticker.material.map?.dispose()
      sticker.material.dispose()
      sticker.geometry.dispose()
    },
    [sticker],
  )

  useEffect(
    () => () => {
      books.cover.map?.dispose()
      for (const thing of [books.cover, books.face, books.top, books.lower]) thing.dispose()
    },
    [books],
  )

  return (
    <group position-y={TOP}>
      <mesh geometry={desk} material={wood} position-y={-DESK.thickness / 2} receiveShadow />
      {sheets.map(({ kind, at, turn, scale = 1, geometry, material }) => (
        <mesh
          key={kind}
          geometry={geometry}
          material={material}
          position={[at[0], 0.12, at[1]]}
          rotation-y={turn}
          scale={scale}
          castShadow
          receiveShadow
        />
      ))}
      <mesh
        geometry={sticker.geometry}
        material={sticker.material}
        position={[STICKER.at[0], 0.02, STICKER.at[1]]}
        rotation-y={STICKER.turn}
        castShadow
        receiveShadow
      />
      <group position={[BOOKS.at[0], 0, BOOKS.at[1]]}>
        <mesh geometry={books.lower} material={paint} rotation-y={BOOKS.lowerTurn} castShadow receiveShadow />
        <group position-y={LOWER_BOOK.thick} rotation-y={BOOKS.topTurn}>
          <mesh geometry={books.top} material={paint} castShadow receiveShadow />
          <mesh geometry={books.face} material={books.cover} receiveShadow />
        </group>
      </group>
      {pencils.map(({ color, at, turn, geometry }, i) => (
        <mesh
          key={color}
          geometry={geometry}
          material={paint}
          // The first one lies on the notes, a little above the desk.
          position={[at[0], i === 0 ? 1.75 : 1.36, at[1]]}
          rotation-y={turn}
          castShadow
          receiveShadow
        />
      ))}
      <mesh geometry={rubber} material={paint} position={[160, 2.5, 116]} rotation-y={0.5} castShadow receiveShadow />
    </group>
  )
}
