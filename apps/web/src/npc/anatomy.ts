import * as T from "three";
import type { stance } from "./stance";

type Leg = ReturnType<typeof stance>["targets"][number];
const up = new T.Vector3(0,1,0);

// Diagram only. Offsets approximate muscle paths, not imaged attachment sites.
export function legDiagram(group: T.Group) {
  const layer = new T.Group();
  group.add(layer);
  const sphere = new T.SphereGeometry(1,16,12);
  const tube = new T.CylinderGeometry(1,1,1,8);
  const materials = [0xffe4ad,0xd05238,0x00877e,0x3561ae,0xfffaf0].map(color =>
    new T.MeshBasicMaterial({color,depthTest:false,depthWrite:false,transparent:true,opacity:.92}));
  function piece(color: number, round = false) {
    const mesh = new T.Mesh(round ? sphere : tube,materials[color]!);
    mesh.renderOrder = round ? 9 : 8;
    layer.add(mesh);
    return mesh;
  }
  function place(mesh: T.Mesh, a: T.Vector3, b: T.Vector3, radius: number) {
    const delta = b.clone().sub(a);
    mesh.position.copy(a).lerp(b,.5);
    mesh.scale.set(radius,delta.length()*(mesh.geometry===sphere ? .5 : 1),radius);
    mesh.quaternion.setFromUnitVectors(up,delta.normalize());
  }
  function muscle(color: number, radius: number) {
    const belly = piece(color,true), tendon = piece(4);
    let rest = 0;
    return (a: T.Vector3,b: T.Vector3) => {
      const length = a.distanceTo(b);
      rest ||= length;
      place(tendon,a,b,.005);
      // Preserve the ellipsoid volume as the proxy shortens.
      place(belly,a.clone().lerp(b,.08),a.clone().lerp(b,.8),radius*Math.sqrt(rest/length));
    };
  }
  const sides = [0,1].map(() => {
    const thigh=piece(0), shin=piece(0), joints=[piece(0,true),piece(0,true),piece(0,true)];
    const quad=muscle(1,.038), hamstring=muscle(2,.028), calf=muscle(3,.031);
    return ({hip,knee,ankle}: Leg, volumes: boolean) => {
      place(thigh,hip,knee,.009);
      place(shin,knee,ankle,.009);
      [hip,knee,ankle].forEach((p,i) => {
        joints[i]!.position.copy(p);
        joints[i]!.scale.setScalar(.018);
      });
      if (!volumes) return;
      const offset = (point:T.Vector3,z:number) => point.clone().add(new T.Vector3(0,0,z));
      quad(offset(hip,.044),offset(knee.clone().lerp(ankle,.07),.052));
      hamstring(offset(hip,-.055),offset(knee.clone().lerp(ankle,.1),-.034));
      calf(offset(knee,-.038),offset(ankle,-.041));
    };
  });
  const parts = layer.children.filter(mesh => (mesh as T.Mesh).material !== materials[0]);
  return {
    update(legs: Leg[], mode:string) {
      layer.visible = mode !== "off";
      const volumes = mode === "muscle";
      for (const part of parts) part.visible = volumes;
      sides.forEach((side,i) => side(legs[i]!,volumes));
    },
    dispose() {
      layer.removeFromParent();
      tube.dispose();
      sphere.dispose();
      materials.forEach(material=>material.dispose());
    },
  };
}
