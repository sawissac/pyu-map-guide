import * as THREE from 'three'

type Held = THREE.BufferGeometry | THREE.Texture

/** What an object is drawn with, as far as it takes up room on the graphics card. Shaders are left out: they are small, and slow to build again. */
function heldBy(object: THREE.Object3D, gl: THREE.WebGLRenderer, found: Set<Held>) {
  const { geometry, material } = object as Partial<THREE.Mesh>
  if (geometry) found.add(geometry)
  for (const one of material ? [material].flat() : []) {
    // The uniforms have the textures that were put into a shader by hand as well. They are there once it has been drawn.
    const { uniforms = {} } = gl.properties.get(one) as { uniforms?: Record<string, THREE.IUniform> }
    for (const value of [...Object.values(one), ...Object.values(uniforms).map((uniform) => uniform.value)]) {
      // What was drawn on the graphics card itself is nowhere else, so it could not come back.
      if (value instanceof THREE.Texture && !value.isRenderTargetTexture && !(value instanceof THREE.DepthTexture)) found.add(value)
    }
  }
}

/**
 * Takes everything off the graphics card that is not in sight, with the shadows of all lights. Nothing needs to be told
 * when it is wanted again: three.js puts each thing back from its original the next time it is drawn. Returns the
 * textures it took, for whoever wants to put those back sooner.
 */
export function freeUnseen(scene: THREE.Scene, gl: THREE.WebGLRenderer): THREE.Texture[] {
  const seen = new Set<Held>()
  scene.traverseVisible((object) => heldBy(object, gl, seen))
  const held = new Set<Held>()
  scene.traverse((object) => {
    heldBy(object, gl, held)
    // Where each copy stands, which is not part of the shape.
    if (object instanceof THREE.InstancedMesh) object.dispose()
    if (object instanceof THREE.DirectionalLight && object.shadow.map) {
      object.shadow.map.depthTexture?.dispose()
      object.shadow.map.dispose()
      object.shadow.map = null
    }
  })
  const unseen = [...held].filter((thing) => !seen.has(thing))
  // Those that were never drawn were not there to begin with.
  const textures = unseen.filter((thing) => thing instanceof THREE.Texture && gl.properties.has(thing)) as THREE.Texture[]
  for (const thing of unseen) thing.dispose()
  return textures
}
