import { Color, Mesh, MeshBasicMaterial, SphereGeometry, type Texture } from 'three';

export const horizonUrl = (compact: boolean) =>
  `/textures/${compact ? 'half/' : ''}north-texas.webp`;

// The bow points along −X and the radio portholes face −Z, in both worlds.
export function northTexasSky(panorama: Texture | null) {
  const dusk = new Color(panorama ? '#ffffff' : '#a9b4be');
  const night = new Color('#596e91');
  const material = new MeshBasicMaterial({
    map: panorama, color: dusk, toneMapped: false, fog: false, depthWrite: false,
  });
  const nightMix = { value: 0 };
  material.onBeforeCompile = shader => {
    // Only rotation affects a distant horizon, even when the player changes rooms.
    shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>', `
      vec3 direction = mat3(viewMatrix) * mat3(modelMatrix) * position;
      gl_Position = projectionMatrix * vec4(direction, 1.);
      gl_Position.z = gl_Position.w;
    `);
    // A sliver of pale light on the edge of the painted tower survives nightfall.
    shader.uniforms.nightMix = nightMix;
    shader.fragmentShader = 'uniform float nightMix;\n' + shader.fragmentShader.replace('#include <map_fragment>', `
      #include <map_fragment>
      #ifdef USE_MAP
        float dx = (vMapUv.x - 0.6081) * 1774.;
        float strip = smoothstep(.502, .528, vMapUv.y) * (1. - smoothstep(.546, .561, vMapUv.y));
        diffuseColor.rgb += vec3(.25,.23,.19) * strip * (.44 + .32 * nightMix) *
          (.62 * exp(-dx*dx*1.9) + .11 * exp(-dx*dx*.050));
      #endif
    `);
  };
  // Compress the city into a distant angular span in the sky mesh. Keeping the
  // original texels here gives the skyline more detail in a narrow portrait view.
  const dome = new SphereGeometry(1, 48, 32).scale(1, 1, -1);
  const uv = dome.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    const u = uv.getX(i) - .5;
    const v = .5 - uv.getY(i);
    uv.setXY(i, .5 + .8*u + .1*Math.tanh(u/.068),
      1 - (.52 + .82*v + .09*Math.tanh(v/.065) - .04*Math.abs(v)));
  }
  const mesh = new Mesh(dome, material);
  mesh.name = 'Frozen North Texas';
  mesh.rotation.y = 2.12;
  mesh.frustumCulled = false;
  // Draw at far depth after opaque fittings so only visible glass shades the sky.
  mesh.renderOrder = 2;
  mesh.userData.backdrop = true;
  mesh.raycast = () => {};
  return { mesh, blend(k: number) { material.color.copy(dusk).lerp(night, k); nightMix.value = k; } };
}
