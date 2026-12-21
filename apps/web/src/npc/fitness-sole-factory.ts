import { type Skeleton } from "three";
import { shoeLast } from "./fitness-sole-last";
import { pattern } from "./fitness-sole-pattern";
import { outsole } from "./fitness-sole-tread";
import { pump } from "./fitness-sole-pump";
import { boot } from "./fitness-sole-boot";
import { dressShoe } from "./fitness-sole-dress";
import { trainer } from "./fitness-sole-sport";
import { straps } from "./fitness-sole-straps";
import type { Profile } from "./roster";

export function makePair(skeleton:Skeleton,p:Profile) {
  const last=shoeLast(p);
  const m=pattern(last);
  outsole(m);
  if(last.open) straps(m);
  else if(last.raised || last.flat) pump(m);
  else if(last.sport) trainer(m,p);
  else if(last.boot) boot(m,p);
  else if(last.formal) dressShoe(m,p);
  return {geometry:m.geometry(skeleton),mask:last.mask};
}