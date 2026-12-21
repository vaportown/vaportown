// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// node scripts/island/region/fauna.mjs
// https://techdocs.gbif.org/en/openapi/v2/maps
// Save presence in coarse cells only. Limit the map request to CC0
// human observations, then crop introduced populations and distant outliers.
import {writeFile} from "node:fs/promises";
import {VectorTile} from "@mapbox/vector-tile";
import Pbf from "pbf";

// GBIF backbone key and bounds in degrees, west, south, east, north.
const taxa={
  muleDeer:[2440974,-154,23,-96,61],       // Odocoileus hemionus
  roeDeer:[5220126,-10,36,41,64],         // Capreolus capreolus
  chital:[2440934,68,5,90,29],            // Axis axis
  impala:[2441144,12,-29,41,4],           // Aepyceros melampus
  capybara:[5786666,-79,-37,-34,11],      // Hydrochoerus hydrochaeris
  agouti:[2437576,-97,0,-73,21],          // Dasyprocta punctata
  coqui:[2424091,-67.4,17.8,-65.5,18.6], // Eleutherodactylus coqui
  shadeAnole:[2467411,-67.4,17.8,-65.5,18.6], // Anolis gundlachi
  longwing:[1900233,-104,-24,-39,27],    // Heliconius charithonia
  morpho:[1909888,-106,-29,-35,24],       // Morpho spp.
  kangaroo:[5219981,139,-44,154,-12],     // Macropus giganteus
  paintedLady:[4299368,-165,-34,167,67],  // Vanessa cardui
};

// EPSG:4326 zoom 2 has eight by four 4096-unit tiles. Bins span
// 128 units (1.40625 degrees) on either axis, 256 cells around Earth.
const atlas={};
for(const [name,[taxonKey,west,south,east,north]] of Object.entries(taxa)){
  const cells=new Set();
  const query=new URLSearchParams({
    taxonKey:String(taxonKey),license:"CC0_1_0",year:"2000,2025",
    basisOfRecord:"HUMAN_OBSERVATION",occurrenceStatus:"PRESENT",hasGeospatialIssue:"false",
    srs:"EPSG:4326",bin:"square",squareSize:"128",
  });
  for(let y=Math.floor((90-north)/45);y<Math.ceil((90-south)/45);y++)
    for(let x=Math.floor((180+west)/45);x<Math.ceil((180+east)/45);x++){
      const url=`https://api.gbif.org/v2/map/occurrence/adhoc/2/${x}/${y}.mvt?${query}`;
      const response=await fetch(url,{
        headers:{"User-Agent":"VaporTownWorld/1.0 (+https://vapor.town/world/)"},
        signal:AbortSignal.timeout(30000),redirect:"error",
      });
      // GBIF can report an empty ocean tile as a missing layer.
      if(response.status===400 && (await response.text()).trim()==="Tile is missing the expected layer: occurrence")continue;
      if(!response.ok)throw new Error(`GBIF returned ${response.status} for ${name}`);
      const bytes=new Uint8Array(await response.arrayBuffer());
      if(bytes.length>1048576)throw new Error("Oversized occurrence tile");
      const layer=new VectorTile(new Pbf(bytes)).layers.occurrence;
      if(!layer)continue;
      if(layer.extent!==4096 || layer.length>4096)throw new Error("Unexpected occurrence grid");
      for(let i=0;i<layer.length;i++){
        const feature=layer.feature(i);
        if(!(feature.properties.total>0))continue;
        const [l,t,r,b]=feature.bbox();
        if(l<0 || t<0 || r>4096 || b>4096)continue;
        if(r-l!==128 || b-t!==128 || l%128 || t%128)throw new Error("Unexpected occurrence bin");
        const col=x*32+l/128,row=y*32+t/128;
        const lon=col*45/32-180,lat=90-row*45/32;
        if(lon<=east && lon+45/32>=west && lat>=south && lat-45/32<=north)
          cells.add(row*256+col);
      }
    }
  if(!cells.size)throw new Error(`No cells for ${name}`);
  console.log(name,cells.size);
  atlas[name]=Array.from(cells).sort((a,b)=>a-b);
}
await writeFile("apps/web/src/island/region/fauna-cells.json",JSON.stringify(atlas)+"\n");
