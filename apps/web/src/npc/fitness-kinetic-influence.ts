import { MathUtils, Vector3, Vector4, type BufferGeometry } from "three";
import type { bindContours } from "./fitness-layers";

const smooth=MathUtils.smoothstep;
const bell=(x:number)=>Math.exp(-x*x);

// Match limbShift on the CPU. The contour is evaluated before the
// leg palette, including the proximal excursion of the quadriceps.
function muscle(r:Vector3,atlas:Vector3,load:Vector4,tone:number,out:Vector3) {
  const h=r.y,x=Math.abs(r.x);
  out.setScalar(0);
  if(h<.163 || h>.864 || (h>=.49 && h<=.511) || atlas.lengthSq()===0) return;
  const cx=.151-.102*(h-.513)-.032*bell((h-.695)/.164)+.013*bell((h-.362)/.109);
  const cz=.047+.013*bell((h-.601)/.158)-.03*bell((h-.329)/.153);
  const dx=x-cx,dz=r.z-cz,n=Math.max(.028,Math.sqrt(dx*dx+dz*dz));
  const a=dx/n,b=dz/n;
  const front=smooth(b,-.15,.68),rear=1-smooth(b,-.78,.01);
  const medial=1-smooth(a,-.65,.53);
  const quad=smooth(h,.511,.575)*(1-smooth(h,.744,.864));
  const calf=smooth(h,.163,.243)*(1-smooth(h,.423,.49));
  const flex=r.x>0 ? load.x : load.y,rise=r.x>0 ? load.z : load.w;
  let radius=tone*((.0042*atlas.x+.003*atlas.y)*quad+.0037*atlas.z*calf);
  let shorten=0,transfer=0;
  if(quad) {
    const outer=bell((h-.692)/.102),inner=bell((h-.59)/.058);
    radius+=atlas.x*quad*flex*(.002+.0038*MathUtils.lerp(outer,inner,medial))*(.42+.58*front)
      +atlas.y*quad*(1-flex)*.0022*rear;
    const head=smooth(x,.074,.163),span=.117+.032*head,u=(h-.661-.043*head)/span;
    const dome=Math.max(0,1-u*u),z=Math.max(0,r.z-.051);
    const strength=.039*flex*atlas.x*dome*dome;
    shorten+=strength*dome*z;
    transfer=3*strength*u*z*z/span;
  }
  if(calf) {
    const heads=MathUtils.lerp(bell((h-.4)/.061),bell((h-.367)/.081),medial);
    const tendon=bell((h-.251)/.071);
    radius+=atlas.z*calf*rise*(.0056*heads-.004*tendon)*(.25+.75*rear);
    shorten+=rise*atlas.z*calf*rear*(.0034*tendon-.0018*heads);
  }
  out.set(Math.sign(r.x)*a*radius,shorten,b*radius+transfer)
    .multiplyScalar(smooth(h,.13,.22)*(1-smooth(h,.76,.89))*smooth(x,.014,.06));
}

export function legInfluence(field:ReturnType<typeof bindContours>) {
  // The muscle field is affine in one activation at each point. Cache
  // its endpoints in the fitted frame. Calf and thigh supports do not
  // overlap, and the two lining tangents have their own sample slots.
  const flat=new Vector4(0,0,0,0),active=new Vector4(1,1,1,1),end=new Vector3();
  const width=8,block=256;
  let offsets=new Uint32Array(0),sites=new Float64Array(0),next=1;
  const surface=field.tissue.surface,table=surface.stencil();
  let source:ReturnType<BufferGeometry["getAttribute"]>|undefined,version=-1,revision=-1,tone=0;
  let cached=false;
  function prepare(g:BufferGeometry) {
    // Tailored panels receive new positions from the cloth solver.
    // Their material sample remains independent of the moving vertex.
    cached=!g.hasAttribute("cutPosition");
    if(!cached) return;
    const position=g.getAttribute("position"),state="version" in position ? position.version : position.data.version;
    if(version===state && source===position && tone===field.definition.value && revision===surface.revision) return;
    source=position; version=state; tone=field.definition.value;
    revision=surface.revision;
    table.reset();
    if(offsets.length<position.count*3) offsets=new Uint32Array(position.count*3);
    else offsets.fill(0);
    next=1;
  }
  function sample(index:number,r:Vector3,atlas:Vector3,out:Vector3) {
    if(!cached) {
      muscle(r,atlas,field.load.value,field.definition.value,out);
      return;
    }
    let k=offsets[index]!;
    if(!k) {
      if(next+width>=sites.length) {
        const grown=new Float64Array(Math.max(block*width,sites.length*2));
        grown.set(sites);
        sites=grown;
      }
      k=offsets[index]=next;
      next+=width;
      sites[k+7]=table.bind(r);
      muscle(r,atlas,flat,tone,out);
      muscle(r,atlas,active,tone,end);
      out.toArray(sites,k);
      end.sub(out).toArray(sites,k+3);
      sites[k+6]=(r.y<.5 ? 2 : 0)+(r.x>0 ? 0 : 1);
    }
    const f=field.load.value.getComponent(sites[k+6]!);
    return out.set(sites[k]!+sites[k+3]!*f,sites[k+1]!+sites[k+4]!*f,sites[k+2]!+sites[k+5]!*f);
  }
  function tissue(index:number,position:Vector3,out:Vector3) {
    return cached ? table.sample(sites[offsets[index]!+7]!,out) : surface.sample(position,out);
  }
  return {prepare,sample,tissue};
}
