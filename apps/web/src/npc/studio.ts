import * as T from "three";

export const fabric = { topTint: { value: new T.Color() }, legTint: { value: new T.Color() }, jersey: { value: 0 } };

export function lightStudio(renderer: T.WebGLRenderer, scene: T.Scene) {
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  const key = new T.DirectionalLight(0xffe7d5, 3.8);
  key.position.set(-2.4, 3.9, 3.6);
  key.target.position.y = .9;
  key.castShadow = true;
  const resolution = renderer.domElement.clientWidth < 640 ? 1024 : 2048;
  key.shadow.mapSize.setScalar(resolution);
  Object.assign(key.shadow.camera, { left: -1.23, right: 1.23, top: 1.23, bottom: -1.23, near: 3, far: 8 });
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.normalBias = .002;
  key.shadow.bias = -.00012;
  key.shadow.radius = resolution / 350;
  const rim = new T.DirectionalLight(0xffe7cc, 3.2);
  rim.position.set(2, 2, -3);
  const fill = new T.DirectionalLight(0xd8eaff, .85);
  fill.position.set(3, 1, 2);
  const floor = new T.Mesh(new T.PlaneGeometry(8, 8), new T.ShadowMaterial({ opacity: .17 }));
  floor.material.onBeforeCompile = shader => {
    shader.vertexShader = "varying vec2 floorPoint;\n" + shader.vertexShader.replace(
      "#include <begin_vertex>", "#include <begin_vertex>\n floorPoint=position.xy;");
    shader.fragmentShader = "varying vec2 floorPoint;\n" + shader.fragmentShader.replace(
      "#include <tonemapping_fragment>", "gl_FragColor.a *= 1.-smoothstep(.3,1.7,length(floorPoint));\n#include <tonemapping_fragment>");
  };
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -.003;
  floor.receiveShadow = true;
  scene.add(key, key.target, rim, fill, floor, new T.HemisphereLight(0xfffaff, 0xe6cebe, .92));
}

function skin(material: T.MeshStandardMaterial) {
  material.roughness = .49;
  // Broaden diffuse light at grazing angles, without softening specular highlights.
  // This approximates the terminator only, not screen-space subsurface diffusion.
  material.onBeforeCompile = shader => {
    const lighting = T.ShaderChunk.lights_physical_pars_fragment.replace(
      "reflectedLight.directDiffuse += irradiance * diffuseBRDF",
      `vec3 spread = vec3(.26,.10,.055);
       vec3 wrapped = max(vec3(0.),dot(geometryNormal,directLight.direction)+spread)/(1.+spread);
       reflectedLight.directDiffuse += directLight.color * wrapped * diffuseBRDF`,
    );
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <lights_physical_pars_fragment>", lighting)
      .replace("#include <map_fragment>", `#include <map_fragment>
        vec2 patchUV = vMapUv * 730.;
        vec2 cell = floor(patchUV);
        vec2 jitter = fract(sin(vec2(dot(cell,vec2(73.5,12.3)), dot(cell,vec2(21.9,43.7))))*1531.24);
        float spot = length(fract(patchUV) - .23 - .54*jitter);
        float pigment = smoothstep(.90,1.,jitter.y) * (1.-smoothstep(.03,.23,spot));
        pigment *= 1.-smoothstep(.5,1.,length(fwidth(patchUV)));
        diffuseColor.rgb *= vec3(1.02,.93,.89) * (1.-pigment*vec3(.18,.27,.32));`)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
        vec2 cells = vMapUv * 3100.;
        float detail = 1. - smoothstep(.65,2.2,length(fwidth(cells)));
        vec2 seed = floor(cells);
        float grain = fract(52.982 * fract(dot(seed,vec2(.06711056,.00583715)))) - .5;
        roughnessFactor = clamp(roughnessFactor + grain * detail * .14,.36,.75);
        normal = normalize(normal + detail * .055 * vec3(grain,fract(grain*19.)-.5,0.));`);
  };
}

export function finish(mesh: T.SkinnedMesh) {
  const material = mesh.material as T.MeshStandardMaterial;
  mesh.castShadow = mesh.receiveShadow = true;
  if (material.map) material.map.anisotropy = 4;
  if (material.name.endsWith(".body")) skin(material);
  if (material.name.includes("high-poly")) {
    const eyes = new T.MeshPhysicalMaterial({ map: material.map, roughness: .27, clearcoat: .94,
      clearcoatRoughness: .11, alphaTest: material.alphaTest, side: material.side });
    eyes.onBeforeCompile = shader => {
      // A studio window reflected in the corneal normal, in world space.
      shader.fragmentShader = shader.fragmentShader.replace("#include <opaque_fragment>", `
        vec3 reflected = inverseTransformDirection(reflect(-normalize(vViewPosition), normal), viewMatrix);
        vec2 delta = (reflected.xy - vec2(-.27,.36)) / vec2(.092,.072);
        float windowLight = 1.-smoothstep(.6,1.05,max(abs(delta.x),abs(delta.y)));
        outgoingLight *= vec3(.63,.71,.73);
        outgoingLight += vec3(1.,.98,.91)*windowLight*max(0.,reflected.z)*.86;
        #include <opaque_fragment>`);
    };
    mesh.material = eyes;
  }
  if (material.name.includes("ponytail")) {
    material.alphaToCoverage = true;
    material.color.setHex(0x9d806e);
    material.roughness = .65;
    material.alphaTest = .27;
  }
  if (!material.name.includes("casualsuit")) return;
  // Keep the source garment's fold normals, but leave its printed atlas out.
  const knit = new T.MeshStandardMaterial({ normalMap: material.normalMap,
    normalScale: new T.Vector2(.47, -.47), roughness: .77, side: T.DoubleSide });
  knit.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, fabric);
    shader.vertexShader = "varying vec3 patternPoint;\n" + shader.vertexShader.replace(
      "#include <begin_vertex>", "#include <begin_vertex>\npatternPoint=position;");
    shader.fragmentShader = "uniform vec3 topTint, legTint;\nuniform float jersey;\nvarying vec3 patternPoint;\n" + shader.fragmentShader.replace(
      "#include <color_fragment>", `#include <color_fragment>
      float top = smoothstep(1.009,1.011,patternPoint.y);
      vec3 yarn = mix(legTint,topTint,top);
      if (jersey == 1. && top > .99) {
        float line = abs(fract(patternPoint.y * 24.) - .5);
        yarn = mix(yarn, vec3(.79,.78,.69), .7*(1.-smoothstep(.036,.055+fwidth(patternPoint.y)*12.,line)));
      }
      if (jersey == 2. && patternPoint.y + abs(patternPoint.x)*.5 > 1.44) yarn = legTint;
      float hem = abs(patternPoint.y-1.018);
      float stitches = 1.-smoothstep(.0004,.0016+fwidth(hem),abs(hem-.006));
      vec2 weave = vNormalMapUv*vec2(4200.,3600.);
      float detail = 1.-smoothstep(.6,2.8,length(fwidth(weave)));
      diffuseColor.rgb = yarn*(1.-.18*stitches+.06*detail*sin(weave.x)*cos(weave.y));`);
  };
  mesh.material = knit;
}
