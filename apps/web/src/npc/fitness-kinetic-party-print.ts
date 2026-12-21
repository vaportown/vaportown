import * as T from "three";

// Atlas in material coordinates, one column per pleat pair. A painted
// branch crosses several folds and keeps the same arclength on closing.
const tau=2*Math.PI;
const repeat=(x:number)=>x-Math.floor(x);
export function fanPrint(leaf:number) {
  const width=768,height=192,data=new Uint8Array(width*height*4);
  const petal=(x:number,y:number,r:number,spin:number)=>{
    if(x*x+y*y>r*r)return 0;
    const shape=Math.cos(5*(Math.atan2(y,x)+spin));
    const t=Math.sqrt(x*x+y*y)/r;
    if(t>.765+.207*shape)return 0;
    if(t<.184 || (t<.493 && Math.cos(10*(Math.atan2(y,x)+spin))>.951))return 0xf8c068;
    return t<.46?0xc23859:shape<-.37?0xe26c82:t>.77?0xffc5be:0xff959c;
  };
  const blossoms=[[.254,.316,.128],[.36,.534,.178],[.445,.356,.096],[.471,.581,.119],
    [.512,.706,.153],[.61,.686,.104],[.673,.825,.071],[.72,.576,.09],[.805,.68,.048]] as const;
  const nodes=blossoms.map(([x,y,r],i)=>({x,y,r,spin:i*.95}));
  const ink=new T.Color(0x162535),dye=new T.Color(0x38787a),tint=new T.Color(0xffde99);
  const base=new T.Color(0xb97936),cloth=new T.Color();
  const wave=(u:number)=>.151+.693*u+.057*Math.sin(u*9-.69);
  for(let i=0;i<width;i++) {
    const u=(i+.5)/width;
    const branch=wave(u);
    // Only evaluate flowers whose bounding disk intersects this
    // column. Compute each branch's height once, in material space.
    const visible=leaf===0 ? nodes.filter(b=>Math.abs(u-b.x)*2.52<=b.r) : [];
    let twig=-1;
    if(leaf===0)for(const n of [0,2,7]) {
      const {x,y}=nodes[n]!,t=(x-u)/.116;
      if(t>=0 && t<=1)twig=T.MathUtils.lerp(y,wave(x-.116),t);
    }
    for(let j=0;j<height;j++) {
      const v=(j+.5)/height,at=4*(i+j*width);
      let alpha=255;
      const noise=.956+.04*Math.sin(733.17*i+211.38*j)+.023*Math.cos(tau*(i+j)/4);
      const edge=Math.min(v,1-v);
      const lace=leaf===2;
      if(leaf===0) {
        cloth.copy(ink).lerp(dye,.56*v);
        const stem=Math.abs(v-branch)<.019*(1-u)+.002;
        if(stem || Math.abs(v-twig)<.004)cloth.setHex(0xd9a25f);
        for(const {x,y,r,spin} of visible) {
          const c=petal((u-x)*(2.52+v*1.47),v-y,r,spin);
          if(c)cloth.setHex(c);
        }
        const ring=Math.hypot(3.7*(u-.788),v-.353);
        if(Math.abs(ring-.204)<.008 || (ring<.172 && (v<.36 || Math.cos(301*v)>.07)))
          cloth.setHex(0xf0b45f);
      } else if(leaf===1) {
        const grain=repeat(u*82+.0091*Math.sin(21*v+82*u)+.002*Math.cos(78*v));
        cloth.copy(base).lerp(tint,.23+.62*grain);
        if(grain<.047)cloth.setHex(0x6d3b1e);
        if(Math.abs(repeat(7*v)-.5)<.026)cloth.setHex(0x855229);
        if(Math.abs(v-.68)<.048 || Math.abs(v-.39)<.032) {
          const diamond=Math.abs(2*repeat(36*u)-1)+Math.abs(21*(v-(v>.52?.68:.39)));
          if(diamond<.56)alpha=0;
          else if(diamond<.94)cloth.setHex(0x41211d);
        }
      } else if(lace) {
        const x=2*repeat(18*u)-1,y=(v-.61)*6.28;
        const d=Math.sqrt(x*x+y*y),phase=Math.atan2(y,x);
        const flower=Math.abs(d-(.72+.213*Math.cos(6*phase)))<.109 || d<.229 ||
          (d<.65 && Math.cos(6*phase)>.78);
        const fine=Math.min(Math.abs(repeat(87*u+13*v)-.5),Math.abs(repeat(87*u-13*v)-.5));
        const border=Math.abs(y-1.02-.284*Math.cos(Math.PI*x))<.117;
        if(!flower && !border && fine>.098 && edge>.081)alpha=0;
        cloth.setHex(flower||border?0xffdeeb:0x933759);
      } else {
        cloth.setHSL(repeat(.54+.32*u+.055*Math.cos(18*v+u*12)),.67,.65);
        if(Math.abs(Math.cos(tau*(v*5+.3*Math.sin(13*u))))>.978)cloth.setHex(0xd4f6ff);
      }
      if(edge<.03 || Math.abs(edge-.059)<.009 || (edge<.099 && Math.abs(repeat(72*u)-.5)<.051))
        cloth.setHex(lace?0x72314e:0xe4b459);
      const rgb=cloth.multiplyScalar(noise).getHex();
      data[at]=rgb>>16;data[at+1]=(rgb>>8)&255;data[at+2]=rgb&255;data[at+3]=alpha;
    }
  }
  const map=new T.DataTexture(data,width,height,T.RGBAFormat);
  map.magFilter=T.LinearFilter;
  map.minFilter=T.LinearMipmapLinearFilter;
  map.generateMipmaps=true;
  map.anisotropy=4;
  map.colorSpace=T.SRGBColorSpace;
  map.needsUpdate=true;
  return map;
}
