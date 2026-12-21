// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import boundaries from "./boundaries.json";
import { project } from "./coordinates";

// The styles control roof, cladding, front bays, entries, and setbacks.
// Probabilities are art direction, not a census of architectural styles.
const character = {
  victorian: ["Western Addition", "Pacific Heights", "Presidio Heights", "Haight Ashbury", "Castro/Upper Market", "Hayes Valley", "Noe Valley"],
  stucco: ["Sunset/Parkside", "Outer Richmond", "Inner Richmond", "Inner Sunset", "Outer Mission", "Excelsior", "Portola", "Oceanview/Merced/Ingleside"],
  cottage: ["Glen Park", "Bernal Heights", "Visitacion Valley", "West of Twin Peaks", "Lakeshore", "Twin Peaks", "Seacliff"],
  apartment: ["Marina", "Russian Hill", "Nob Hill", "North Beach", "Tenderloin", "Lone Mountain/USF", "Mission", "Japantown", "Chinatown"],
  loft: ["Bayview Hunters Point", "Potrero Hill", "South of Market", "Mission Bay", "Treasure Island"],
  highrise: ["Financial District/South Beach"],
  park: ["Presidio", "Golden Gate Park", "McLaren Park", "Lincoln Park"],
};
export type Style = keyof typeof character;
export interface Place { name: string; x: number; z: number; style: Style }

function contains(p: number[], x: number, z: number) {
  let hit = false;
  for (let i = 0, j = p.length - 2; i < p.length; j=i, i+=2) {
    const a = p[i+1]!, b = p[j+1]!;
    if ((a > z) !== (b > z) && x < p[i]! + (p[j]! - p[i]!) * (z-a)/(b-a)) hit = !hit;
  }
  return hit;
}
export const districts = Object.entries(boundaries).map(([name,rings]) => {
  const style = (Object.keys(character) as Style[]).find(k => character[k].includes(name))!;
  const xs = rings.flat().filter((_,i) => !(i%2)), zs = rings.flat().filter((_,i) => i%2);
  const w = Math.min(...xs), e = Math.max(...xs), n = Math.min(...zs), s = Math.max(...zs);
  function inside(x:number,z:number) {
    if (x < w || x > e || z < n || z > s) return false;
    let odd = false;
    for (const ring of rings) if (contains(ring,x,z)) odd = !odd;
    return odd;
  }
  // A concave district's geometric centre may lie outside it.
  let x = (w+e)/2, z = (n+s)/2;
  for (let i=1; !inside(x,z) && i<256; i++) {
    x = w+(e-w)*((i*.754877666)%1);
    z = n+(s-n)*((i*.569840291)%1);
  }
  return {name, style, x,z,inside};
});
export function district(x:number,z:number) {
  if (x < -10500 || x > 5000 || z < -4000 || z > 11000) return;
  return districts.find(d => d.inside(x,z));
}

function city(name:string, lon:number,lat:number,km:number,style:Style="cottage") {
  return {name,...project(lon,lat),radius:km*1000,style};
}
// Approximate settlement influence outside the DataSF survey. Placement
// requires a street and habitable grade, even at the centre of a town.
export const towns = [
  city("Oakland", -122.2712,37.8045,6.6,"highrise"), city("Berkeley",-122.2725,37.87,4.4,"victorian"),
  city("Alameda",-122.241,37.766,4.2,"victorian"), city("Richmond",-122.358,37.936,5,"loft"),
  city("San Leandro",-122.155,37.724,6),city("Hayward",-122.08,37.666,6),
  city("Fremont",-121.988,37.548,8),city("Milpitas",-121.9,37.433,5,"loft"),
  city("San Jose",-121.89,37.335,12,"highrise"),city("Santa Clara",-121.954,37.354,6),
  city("Campbell",-121.95,37.287,5),city("Los Gatos",-121.98,37.23,4),city("Cupertino",-122.032,37.323,5),
  city("Sunnyvale",-122.033,37.377,5),city("Mountain View",-122.083,37.393,5),
  city("Palo Alto",-122.16,37.444,5),city("Menlo Park",-122.185,37.452,4),
  city("Redwood City",-122.236,37.486,5),city("San Mateo",-122.325,37.564,6,"apartment"),
  city("Burlingame",-122.344,37.579,3),city("San Bruno",-122.411,37.63,4.3),
  city("South San Francisco",-122.408,37.655,4,"loft"),city("Daly City",-122.468,37.687,4.2,"stucco"),
  city("Pacifica",-122.49,37.615,3.4),city("Half Moon Bay",-122.43,37.463,2.5),
  city("Sausalito",-122.486,37.86,2),city("Mill Valley",-122.545,37.906,3),
  city("San Rafael",-122.528,37.974,4),city("Novato",-122.57,38.107,4),
  city("Petaluma",-122.64,38.232,4),city("Santa Rosa",-122.714,38.44,6),
  city("Sonoma",-122.46,38.292,3),city("Napa",-122.288,38.297,4.4),
  city("Vallejo",-122.257,38.104,4.7),city("Fairfield",-122.04,38.25,5),
  city("Concord",-122.031,37.978,6),city("Walnut Creek",-122.062,37.902,5),
  city("Antioch",-121.805,38.004,6),city("Dublin",-121.938,37.705,4.5),
  city("Pleasanton",-121.874,37.66,5),city("Livermore",-121.768,37.681,5),
  city("Morgan Hill",-121.65,37.13,4),city("Gilroy",-121.57,37.006,4),
];
export function town(x:number,z:number) {
  let near = Infinity, which;
  for (const t of towns) {
    const d = (t.x-x)**2+(t.z-z)**2;
    if (d < near && d < (t.radius*1.5)**2) { near=d; which=t; }
  }
  return which;
}
export function density(x:number,z:number) {
  const d = district(x,z);
  if (d) return d.style==="park" ? 0 : d.style==="highrise" ? 1 : d.style==="cottage" ? .44 : .75;
  const t = town(x,z);
  return t ? Math.max(0, 1 - .75*Math.hypot(x-t.x,z-t.z)/t.radius) : 0;
}
export function hash(x:number,z:number,salt=0) {
  let h = Math.imul(Math.round(x*8), 36969) ^ Math.imul(Math.round(z*8), 188899) ^ Math.imul(salt, 144269);
  h = Math.imul(h ^ h>>>16,0x7feb352d);
  h = Math.imul(h ^ h>>>15,0x846ca68b);
  return ((h ^ h>>>16)>>>0)/4294967296;
}
