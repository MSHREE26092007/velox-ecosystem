// The phone's screen: shows `to` above a line that sweeps from top to bottom, with an emerald glow band at the
// line, over `from` below it. `wake` dims the whole screen (0.35 on the idle screen, 1 when awake).
import { Color, ShaderMaterial, type Texture } from 'three';

export type ScreenMaterial = {
  material: ShaderMaterial;
  setTextures(from: Texture, to: Texture): void;
  setReveal(p: number): void;
  setWake(w: number): void;
};

const vertexShader = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const fragmentShader = /* glsl */ `
  uniform sampler2D uFrom;
  uniform sampler2D uTo;
  uniform float uReveal;
  uniform float uWake;
  uniform vec3 uGlow;
  varying vec2 vUv;
  const float BAND = 0.02;
  void main() {
    // The line starts just above the top (reveal 0) and ends just below the bottom (reveal 1).
    float line = mix(1.0 + BAND, -BAND, uReveal);
    float above = smoothstep(line - 0.002, line + 0.002, vUv.y);
    vec3 screen = mix(texture2D(uFrom, vUv).rgb, texture2D(uTo, vUv).rgb, above);
    float glow = 1.0 - smoothstep(0.0, BAND, abs(vUv.y - line));
    gl_FragColor = vec4(screen * uWake + uGlow * glow * glow * 1.6, 1.0);
    #include <colorspace_fragment>
  }
`;

export function createScreenMaterial(): ScreenMaterial {
  const material = new ShaderMaterial({
    uniforms: {
      uFrom: { value: null },
      uTo: { value: null },
      uReveal: { value: 0 },
      uWake: { value: 0.35 },
      uGlow: { value: new Color('#34d399') },
    },
    vertexShader,
    fragmentShader,
    toneMapped: false,
  });
  return {
    material,
    setTextures(from, to) {
      material.uniforms.uFrom.value = from;
      material.uniforms.uTo.value = to;
    },
    setReveal(p) {
      material.uniforms.uReveal.value = Math.min(1, Math.max(0, p));
    },
    setWake(w) {
      material.uniforms.uWake.value = Math.min(1, Math.max(0, w));
    },
  };
}
