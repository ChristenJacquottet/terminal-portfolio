import {
  Color,
  Mesh,
  MeshBasicMaterial,
  SphereGeometry,
  type Texture,
} from "three";
import { texasPrairie } from "./texas-prairie";

export const horizonUrl = "/textures/prairie-sky.webp";

export function northTexasSky(panorama: Texture | null, prairie=texasPrairie()) {
  const dusk = new Color(panorama ? "#ffffff" : "#a3b0c1");
  const night = new Color("#596e91");
  const material = new MeshBasicMaterial({
    map: panorama,
    color: dusk,
    toneMapped: false,
    fog: false,
    depthWrite: false,
  });
  material.onBeforeCompile = (shader) => {
    // Retain the photographed cloud luminance. Mixing toward a fixed winter
    // white balance keeps block-compressed gradients neutral at low contrast.
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <map_fragment>",
      `
      #include <map_fragment>
      #ifdef USE_MAP
        vec3 linearSky=diffuseColor.rgb/max(diffuse,vec3(.001));
        float luma=dot(linearSky,vec3(.2126,.7152,.0722));
        diffuseColor.rgb=diffuse*mix(linearSky,luma*vec3(.87,1.00,1.17),.58);
      #endif
    `,
    );
    shader.vertexShader = shader.vertexShader.replace(
      "#include <project_vertex>",
      `
      vec3 direction = mat3(viewMatrix) * mat3(modelMatrix) * position;
      gl_Position = projectionMatrix * vec4(direction, 1.);
      gl_Position.z = gl_Position.w;
    `,
    );
  };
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
    blend(k: number) {
      material.color.copy(dusk).lerp(night, k);
      prairie.blend(k);
    },
  };
}
