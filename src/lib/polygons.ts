import * as THREE from 'three'

type FaceMaterial = THREE.Material & { wireframe: boolean }

/** Every material that something in sight is painted with, apart from those that have no faces, such as points. */
function faceMaterials(scene: THREE.Scene): FaceMaterial[] {
  const found = new Set<FaceMaterial>()
  scene.traverseVisible((object) => {
    if (!(object instanceof THREE.Mesh)) return
    for (const material of [object.material].flat() as THREE.Material[]) if ('wireframe' in material) found.add(material as FaceMaterial)
  })
  return [...found]
}

/**
 * Draws the scene twice with materials that are changed for it: `faces` as it always is, then `edges` as the lines
 * between its corners. The materials keep their own shaders, so whatever sways or grows does so in its lines too.
 */
export function drawTwice(scene: THREE.Scene, faces: () => void, edges: () => void) {
  const materials = faceMaterials(scene)
  // What has an offset of its own lies flat on something else, and hides nothing.
  const pushed = materials.filter((material) => !material.polygonOffset)
  try {
    // A touch farther off than they are, or faces would hide parts of their own edges.
    for (const material of pushed) {
      material.polygonOffset = true
      material.polygonOffsetFactor = 1
      material.polygonOffsetUnits = 1
    }
    faces()
    for (const material of materials) material.wireframe = true
    edges()
  } finally {
    for (const material of materials) material.wireframe = false
    for (const material of pushed) {
      material.polygonOffset = false
      material.polygonOffsetFactor = 0
      material.polygonOffsetUnits = 0
    }
  }
}
