import {
  BufferGeometry, DepthStencilFormat, GLSL3, DepthTexture, Float32BufferAttribute, Mesh, NearestFilter,
  NoBlending, RawShaderMaterial, Scene, UnsignedInt248Type, WebGLRenderTarget,
  type Camera, type WebGLRenderer,
} from "three";

// Resolve the actual display-space pixels and depth together. This preserves the live
// CRT's transparent pixels, antialiasing and every fitting that crosses a window.
export function portWeatherCache(renderer: WebGLRenderer, flakes: Mesh) {
  const composite = new Scene();
  const triangle = new BufferGeometry();
  triangle.setAttribute("position", new Float32BufferAttribute([-1,-1,0, 3,-1,0, -1,3,0], 3));
  const copy = new RawShaderMaterial({
    glslVersion: GLSL3,
    uniforms: { colorFrame: { value: null }, depthFrame: { value: null } },
    vertexShader: `in vec3 position;
      void main() { gl_Position=vec4(position,1.); }`,
    fragmentShader: `precision highp float;
      uniform sampler2D colorFrame, depthFrame;
      out vec4 pixelColor;
      void main() {
        ivec2 pixel=ivec2(gl_FragCoord.xy);
        pixelColor=texelFetch(colorFrame,pixel,0);
        gl_FragDepth=texelFetch(depthFrame,pixel,0).r;
      }`,
    blending: NoBlending,
  });
  const background = new Mesh(triangle, copy);
  background.frustumCulled = false;
  const snow = flakes.clone();
  snow.frustumCulled = false;
  snow.matrixAutoUpdate = false;
  snow.onBeforeRender = flakes.onBeforeRender;
  composite.add(background, snow);

  const gl = renderer.getContext() as WebGL2RenderingContext;
  let cache: WebGLRenderTarget | undefined;
  let supported = true, tested = false, valid = false;
  function release() {
    valid = false;
    cache?.dispose();
    cache = undefined;
    copy.uniforms.colorFrame.value = copy.uniforms.depthFrame.value = null;
  }
  function capture() {
    const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
    if (!cache || cache.width !== w || cache.height !== h) {
      release();
      const depthTexture = new DepthTexture(w, h, UnsignedInt248Type);
      depthTexture.format = DepthStencilFormat;
      cache = new WebGLRenderTarget(w,h, {
        depthTexture, stencilBuffer: true, minFilter: NearestFilter, magFilter: NearestFilter,
      });
      copy.uniforms.colorFrame.value = cache.texture;
      copy.uniforms.depthFrame.value = depthTexture;
    }
    renderer.setRenderTarget(cache);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
    gl.blitFramebuffer(0,0,w,h,0,0,w,h,gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT,gl.NEAREST);
    renderer.setRenderTarget(null);
    // Drivers with an incompatible default depth format use the capped direct path.
    if (!tested) {
      supported = gl.getError() === gl.NO_ERROR;
      tested = true;
    }
    valid = supported;
    if (!supported) release();
  }
  renderer.domElement.addEventListener("webglcontextrestored", () => {
    release(); tested = false; supported = true;
  });
  return {
    release,
    // Called immediately after drawing the stationary frame with flakes hidden.
    capture,
    get supported() { return supported; },
    get valid() { return valid; },
    invalidate() { valid = false; },
    draw(camera: Camera) {
      snow.matrix.copy(flakes.matrixWorld);
      snow.matrixWorldNeedsUpdate = true;
      renderer.render(composite,camera);
    },
  };
}
