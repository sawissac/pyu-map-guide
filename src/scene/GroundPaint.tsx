import { useEffect, useMemo } from 'react'
import { createClayMaterial } from '../lib/clayMaterial'
import { createPaintTexture, paintings } from '../lib/groundPaint'
import { SCALE, toWorld } from '../lib/space'

/** The sports ground and car parks, laid over the grass. */
export function GroundPaint() {
  const sheets = useMemo(
    () =>
      paintings().map((painting) => {
        const material = createClayMaterial({ roughness: 0.8, dent: 0.35 })
        material.map = createPaintTexture(painting)
        material.transparent = true
        material.depthWrite = false
        return { ...painting, material, centre: toWorld([painting.x + painting.w / 2, painting.y + painting.h / 2]) }
      }),
    [],
  )

  useEffect(
    () => () => {
      for (const { material } of sheets) {
        material.map?.dispose()
        material.dispose()
      }
    },
    [sheets],
  )

  return sheets.map(({ id, w, h, lift, centre, material }) => (
    <mesh key={id} position={[centre[0], lift, centre[1]]} rotation-x={-Math.PI / 2} material={material} receiveShadow>
      <planeGeometry args={[w * SCALE, h * SCALE]} />
    </mesh>
  ))
}
