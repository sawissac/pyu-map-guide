import * as THREE from 'three'

/**
 * The soft dark patch right under something, which the low sun's long shadow does not give. Without it a ball seems to
 * hang in the air. A disc one unit across, lying flat.
 */
export function createContactShadow() {
  return {
    geometry: new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    material: new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uStrength: { value: 0 } },
      vertexShader: /* glsl */ `
        varying vec2 vAt;
        void main() {
          vAt = uv - 0.5;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec2 vAt;
        uniform float uStrength;
        void main() {
          gl_FragColor = vec4(0.0, 0.0, 0.0, uStrength * (1.0 - smoothstep(0.08, 0.5, length(vAt))));
        }
      `,
    }),
  }
}
