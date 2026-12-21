import { type Ink, cleanInscription, inscription } from "./fitness-ink-presets";
import { type Pen, tau } from "./fitness-ink-pen";
import { clouds, koi, wave } from "./fitness-ink-water";
import { coils } from "./fitness-ink-dragon";
import { fern, flower, maple } from "./fitness-ink-botany";
import { geometry } from "./fitness-ink-geometry";
import { flash } from "./fitness-ink-flash";

function letter(p:Pen,choice:Ink,design:string) {
  const {c,at,ink,gold,red,paper,dark,line,shape}=p;
  const copy=cleanInscription(inscription(choice)) || "Memento";
  const word=choice.inkType===2 ? copy.toUpperCase() : choice.inkType===4 ? copy.toLowerCase() : copy;
  const ribbon=design==="Lettering in ribbon";
  const arc=design==="Lettering in arc";
  if(ribbon) {
    for(const side of [-1,1]) at(0,0,side,0,()=>{
      shape("M34 -6 L49 -7 L44 2 L50 11 L34 10 L29 6 Z",red,1);
      shape("M33 -5 L41 -11 L42 8 L34 10 Z",dark,.764);
    },1);
    shape("M-40 -12 Q-19 -16 0 -13 Q18 -11 40 -13 L40 9 Q19 14 1 12 Q-21 10 -40 13 Z",paper,1.51);
    line("M-37 -9 Q-22 -12 -15 -11 M18 9 Q30 10 38 6",.95,gold);
  }
  const family=["600 36px Georgia, serif","italic 600 36px Georgia, serif","800 36px system-ui",
    "bold 36px monospace","italic 36px Georgia, serif","36px 'Snell Roundhand', cursive"][choice.inkType]!;
  c.font=family;
  c.textBaseline="middle";
  c.textAlign="center";
  c.fillStyle=ink;
  const width=Math.max(1,c.measureText(word).width);
  const normalized=Math.min(ribbon ? .44 : 1, (ribbon ? 73 : 97)/width);
  function write(x:number) {
    // Leave an uninked edge around a letter on a larger composition.
    // Drawing this into the atlas preserves the skin under the gap.
    if(!ribbon && choice.ink) {
      c.save();
      c.globalCompositeOperation="destination-out";
      c.strokeStyle=ink;
      c.lineWidth=4.9;
      c.strokeText(word,x,0);
      c.restore();
    }
    c.fillText(word,x,0);
  }
  if(design==="Seal") {
    const chars=Array.from(copy).slice(0,4);
    const rows=chars.length<=2 ? 1 : 2;
    const border="M-35 -40 Q-6 -42 33 -39 Q40 -40 40 -33 L39 36 Q39 42 32 40 L-33 41 Q-41 41 -40 34 L-40 -34 Q-40 -40 -35 -40 Z";
    shape(border,red,1.89);
    line("M-34 -34 L34 -34 L34 34 L-34 34 Z",2.06,paper);
    c.fillStyle=paper;
    for(let i=0;i<chars.length;i++) {
      const x=chars.length===1 ? 0 : i%2*30-15,y=rows===1 ? 0 : 30*Math.floor(i/2)-15;
      const scale=chars.length===1 ? 1.52 : .793;
      at(x,y,scale,0,()=>c.fillText(chars[i]!,0,1.26,38));
    }
  } else if(arc) {
    // Bend the shaped run in narrow slices. Kerning, accents, joins
    // and right-to-left shaping stay with the browser text engine.
    const radius=54,units=normalized*width;
    const slices=Math.max(28,Math.ceil(units*.86)),step=units/slices;
    for(let i=0;i<slices;i++) {
      const x=step*(i+.5)-units/2,a=x/radius;
      at(radius*Math.sin(a),6+radius*(.733-Math.cos(a)),normalized,a,()=>{
        const pad=(.56*step+.336)/normalized;
        // Wider at the outside of the arc.
        const top=pad*(1+25*normalized/radius),bottom=pad*(1-25*normalized/radius);
        c.beginPath();
        c.moveTo(-top,-25);c.lineTo(top,-25);c.lineTo(bottom,25);c.lineTo(-bottom,25);
        c.clip();
        write(-x/normalized);
      });
    }
  } else at(0,ribbon ? -.38 : 0,normalized,0,()=>write(0));
}

export function motif(p:Pen,design:string,choice:Ink) {
  switch(design) {
    case "Koi":return koi(p);
    case "Breaking wave":return wave(p);
    case "Clouds":return clouds(p);
    case "Peony":case "Chrysanthemum":case "Rose":case "Wildflower":case "Cherry blossom":return flower(p,design);
    case "Maple leaves":return maple(p);
    case "Fern":return fern(p);
    case "Dragon":case "Serpent":return coils(p,design==="Dragon");
    case "Moth":case "Swallow":case "Dagger":case "Infinity":case "Heart":case "Star":case "Lightning":
      return flash(p,design);
    case "Lettering":case "Lettering in arc":case "Lettering in ribbon":case "Seal":return letter(p,choice,design);
    default:return geometry(p,design);
  }
}

// The periodic border is an integer number of repeats even when the
// user changes band width. Its phase is independent of the UV seam.
export function border(p:Pen,design:string,width:number,height:number,angle:number,offset:number) {
  const {c,ink,red,dark,gold,at,line,shape,bead}=p;
  c.save();
  c.scale(1,height);
  const straight=(y:number,w:number,color:string=ink)=>{
    c.fillStyle=color;c.fillRect(-10,y-w/2,width+20,w);
  };
  if(design==="Armband") straight(0,.326);
  if(design==="Double band") {
    straight(-.132,.169);
    straight(.095,.065,ink);
    straight(.193,.021,red);
  }
  if(design==="Lace band") {
    straight(-.224,.023);
    straight(.194,.015);
    const count=Math.max(4,Math.round(width/(height*.524)));
    const period=width/count,shift=(offset/period+angle/tau)%1;
    for(let i=-2;i<count+2;i++) at((i+shift)*period,0,period/100,0,()=>{
      shape("M-50 -34 Q-9 -35 0 -5 Q11 -36 50 -34 L50 -29 Q6 -18 0 29 Q-7 -16 -50 -29 Z",dark,2.1);
      shape("M-50 -22 L-19 9 L-50 31 L-81 9 Z",gold,3.57);
      bead(-50,8,8.47);
      line("M-26 20 L0 43 L26 20",3.79);
      bead(0,54,4.78);
    },.00548);
  }
  c.restore();
}
