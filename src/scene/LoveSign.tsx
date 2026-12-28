import { useEffect, useMemo } from 'react'
import { createClayMaterial } from '../lib/clayMaterial'
import { createNotebook } from '../lib/loveSticker'

/** The maker's sign: a student's notebook left open on the desk. */
export function LoveSign() {
  const parts = useMemo(() => {
    const { binding, pages } = createNotebook()
    return {
      binding,
      paint: createClayMaterial({ vertexColors: true, roughness: 0.55, dent: 0.06 }),
      pages: pages.map(({ geometry, texture }) => {
        const material = createClayMaterial({ roughness: 0.92, dent: 0.05 })
        material.map = texture
        return { geometry, material }
      }),
    }
  }, [])

  useEffect(
    () => () => {
      for (const { geometry, material } of parts.pages) {
        material.map?.dispose()
        material.dispose()
        geometry.dispose()
      }
      for (const thing of [parts.binding, parts.paint]) thing.dispose()
    },
    [parts],
  )

  return (
    <group>
      <mesh geometry={parts.binding} material={parts.paint} castShadow receiveShadow />
      {parts.pages.map(({ geometry, material }, i) => (
        <mesh key={i} geometry={geometry} material={material} castShadow receiveShadow />
      ))}
    </group>
  )
}
