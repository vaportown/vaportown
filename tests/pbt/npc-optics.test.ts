import assert from "node:assert/strict";
import { it } from "node:test";
import { eyeModel, irisIrradiance } from "../../apps/web/src/npc/fitness-caustics.ts";

it("concentrates a parallel beam on the iris, exchanging area for intensity",()=>{
  const map=irisIrradiance();
  assert.equal(map,irisIrradiance());
  const {width,height,depth}=map.image;
  assert.ok(map.image.data instanceof Uint8Array);
  const data=map.image.data;
  // Integrate the stored half-plane with its mirror image.
  const {radius,eta,limbus,chamber}=eyeModel;
  const area=2*(12/width)**2/(Math.PI*limbus**2);
  function beam(degrees:number) {
    const k=Math.round(degrees/120*(depth-1));
    let flux=0,weighted=0,centre=0,peak=0;
    for(let j=0;j<height;j++) for(let i=0;i<width;i++) {
      const x=(i+.5-width/2)*12/width;
      const value=data[(k*height+j)*width+i]!*3/255;
      flux+=value;
      weighted+=value*x;
      peak=Math.max(peak,value);
      if(j<2 && Math.abs(x)<.5) centre+=value/8;
    }
    return {transmission:flux*area,x:weighted/Math.max(1,flux),centre,peak};
  }
  // Independent paraxial solution: the ray bundle shrinks by
  // 1 - d(1 - n_air/n_eye)/R in each transverse dimension.
  const front=beam(0),fresnel=((1-eta)/(1+eta))**2;
  const gain=(1-fresnel)/(1-chamber*(1-eta)/radius)**2;
  assert.ok(Math.abs(front.centre-gain)<.045);
  assert.ok(Math.abs(front.x)<.008);
  assert.ok(front.transmission>.95 && front.transmission<1-fresnel);
  const side=beam(60),grazing=beam(90);
  assert.ok(side.transmission>.45 && side.transmission<.52);
  assert.ok(side.x<-.2 && side.x>-.4);
  assert.ok(grazing.x<-1.7 && grazing.x>-2.5);
  assert.ok(grazing.peak>front.peak && grazing.transmission<.21);
  assert.equal(beam(120).transmission,0);
});
