import { partyItem } from "./fitness-kinetic-party";
import { partyAction } from "./fitness-kinetic-party-pose";
import type { Object3D } from "three";
import type { Profile } from "./roster";
import type { RigPath } from "./fitness-inertia";
import type { MouthState } from "./fitness-kinetic-mouth";
import { plume } from "./fitness-activity-plume";
import { articleMesh } from "./fitness-activity-items";

// Different poses may request the same article again. Build each item
// lazily on first use and keep it local to one actor.
export function handItems(model:Object3D) {
  let trail:ReturnType<typeof plume>|undefined;
  let profile:Profile|undefined,party:ReturnType<typeof partyItem>|undefined;
  let current=0;
  const pieces=new Map<number,ReturnType<typeof articleMesh>>();
  let active:ReturnType<typeof articleMesh>|undefined,finish=0,strength=0;
  return {
    fit(p:Profile) {
      profile=p;
      const key=p.action===8 ? 8+p.fanLeaf : p.action;
      if(key!==current) {
        party?.dispose();
        party=undefined;
        current=key;
      }
      finish=p.actionTone;
      strength=p.plume;
    },
    move(s:MouthState|undefined,rig:RigPath|undefined,seconds:number,wind:number) {
      if(active) active.group.visible=false;
      if(trail) trail.mesh.visible=false;
      if(party)party.group.visible=false;
      if(!s) return;
      if(partyAction(s.kind)) {
        if(!profile || s.kind!==profile.action) return;
        if(!party) {
          party=partyItem(s.kind,profile.fanLeaf);
          model.add(party.group);
        }
        party.update(s,profile);
        return;
      }
      active=pieces.get(s.kind);
      if(!active) {
        active=articleMesh(s.kind);
        model.add(active.group);
        pieces.set(s.kind,active);
      }
      active.update(s,finish);
      if(strength!==1 && s.kind<4) (trail??=plume(model)).move(s,rig,seconds,wind,strength);
    },
  };
}
