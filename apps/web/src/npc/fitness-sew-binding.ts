import { type BufferAttribute, Vector3 } from "three";

// A folded elastic tape returns to the underside of each opening.
// Distances along the garment and above the face are in metres.
// The final course closes against the lining at its local thickness.
const fold=[
  [.0025,.00023],[.00156,.00104],[.00041,.00121],
  [-.00049,.00044],[-.00058,-.00113],[.00012,-.00263],
] as const;
const rows=fold.length;

export function turnBinding(edges:[number,number][],start:number,faces:number[]) {
  const edge=new Map(edges.map(([a],i)=>[a,i]));
  const prev=new Uint32Array(edges.length),next=prev.slice();
  const copies:number[]=[];
  for(let i=0;i<edges.length;i++) {
    const [a,b]=edges[i]!,j=edge.get(b)!;
    prev[j]=i;
    next[i]=j;
    const x=start+i*rows,y=start+j*rows;
    for(let k=0;k<rows;k++) {
      copies.push(a);
      if(k) faces.push(y+k-1,x+k-1,x+k,y+k-1,x+k,y+k);
    }
  }
  const tangent=new Vector3(),inward=new Vector3(),q=new Vector3(),v=new Vector3();
  function update(points:Vector3[],normals:Vector3[],clearance:Float32Array,
    p:BufferAttribute,chart:BufferAttribute) {
    for(let i=0;i<edges.length;i++) {
      const id=edges[i]![0],point=points[id]!,normal=normals[id]!;
      const a=edges[prev[i]!]![0],b=edges[next[i]!]![0];
      // The clipping plane can pass arbitrarily close to a vertex.
      // Use unit segments to give both sides equal weight at that turn.
      tangent.subVectors(points[b]!,point).normalize();
      q.subVectors(point,points[a]!).normalize();
      tangent.add(q).normalize();
      inward.crossVectors(normal,tangent).normalize();
      const du=chart.getX(b)-chart.getX(a),dv=chart.getY(b)-chart.getY(a);
      const scale=1/Math.max(.00001,Math.hypot(du,dv));
      for(let k=0;k<rows;k++) {
        const index=start+rows*i+k;
        const [across,relief]=fold[k]!;
        const height=k===rows-1 ? -clearance[id]! : relief;
        v.copy(point).addScaledVector(inward,across).addScaledVector(normal,height);
        p.setXYZ(index,v.x,v.y,v.z);
        chart.copyAt(index,chart,id);
        const run=(k-2)*.00122;
        chart.setXY(index,chart.getX(id)-dv*scale*run,chart.getY(id)+du*scale*run);
      }
    }
  }
  const last=(id:number)=>start+rows*(edge.get(id)!+1)-1;
  return {copies,update,last};
}
