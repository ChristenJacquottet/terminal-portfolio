import {
  Mesh,
  MeshBasicMaterial,
  SphereGeometry,
  type Texture,
} from "three";
import { texasPrairie } from "./texas-prairie";

export const horizonUrl = "/textures/prairie-sky.webp";

export function northTexasSky(panorama: Texture | null, prairie=texasPrairie()) {
  const material = new MeshBasicMaterial({
    map: panorama,
    toneMapped: false,
    fog: false,
    depthWrite: false,
  });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      "#include <project_vertex>",
      `
      vec3 direction = mat3(viewMatrix) * mat3(modelMatrix) * position;
      gl_Position = projectionMatrix * vec4(direction, 1.);
      gl_Position.z = gl_Position.w;
    `,
    );
  };
  prairie.air.patch(material, "sky");
  const dome = new Mesh(
    new SphereGeometry(1, 48, 24).scale(1, 1, -1),
    material,
  );
  dome.name = "Prairie cloud dome";
  dome.frustumCulled = false;
  dome.renderOrder = 2;
  dome.raycast = () => {};
  dome.userData.backdrop = true;
  prairie.root.add(dome);
  return {
    mesh: prairie.root,
    tick: () => prairie.air.update(prairie.root.position.y),
    blend(k: number) {
      prairie.blend(k);
    },
  };
}
