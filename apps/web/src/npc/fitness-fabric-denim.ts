// Follow the source atlas on the faded jeans and denim shorts. The
// pockets and loops sit on the grain of each half of the cut. Using
// the model axes here would paint a second seam as the wearer bends.
export const denimBelt=`
  #ifdef USE_MAP
    if(tailoring.z==-.09375) {
      vec2 tile=vMapUv*vec2(2304.,1536.)-vec2(1536.,768.);
      float a=tile.x;
      float turn=232.+17.*smoothstep(25.,218.,a)+12.*smoothstep(216.,350.,a)
        -3.*smoothstep(335.,427.,a)+8.*smoothstep(469.,639.,a)-20.*smoothstep(632.,756.,a);
      sill=(tile.y-turn)*.00053;
    }
    if(tailoring.z==-.15625) {
      vec2 tile=vMapUv*vec2(3584.,2688.)-vec2(2688.,1792.);
      float turn=147.+9.*smoothstep(212.,353.,tile.x)-37.*smoothstep(350.,605.,tile.x);
      sill=(tile.y-turn)*.00077;
    }
    if(tailoring.z==-.125) {
      vec2 tile=vMapUv*vec2(3584.,2688.)-vec2(0.,896.);
      bool right=tile.x>266.;
      float width=tile.x-(right ? 409. : 95.);
      float turn=right ? 528.4-.00155*width*width : 541.5-.00167*width*width;
      sill=(tile.y-turn)*.00286;

      // A double row follows the edge of the rear patch pocket.
      vec2 rear=right ? vec2(402.-tile.x,tile.y-541.) : tile-vec2(145.,550.);
      rear.y+=rear.x*(right ? -.015 : .126);
      float side=min(rear.x-.153*rear.y,63.-rear.x-.112*rear.y);
      float pocket=min(min(side,rear.y),50.-.33*abs(rear.x-32.)-rear.y);
      float folded=min(min(side,rear.y),abs(rear.y-7.));
      float rate=min(4.,.5*(fwidth(tile.x)+fwidth(tile.y)))+.036;
      float support=smoothstep(-rate,rate,pocket);
      float shadow=1.-smoothstep(.26,1.34+rate,abs(pocket+.22));
      float edge=1.-smoothstep(.29,1.68+rate,abs(pocket-.79));
      float top=support*(1.-smoothstep(.28,1.43+rate,abs(folded)));

      // The front pocket is curved and riveted at both ends. Keep
      // the relief local to the opening and the brass head.
      vec2 front=right ? vec2(459.-tile.x,tile.y-527.) : tile-vec2(65.,539.);
      vec2 bend=front-vec2(34.,6.);
      float radius=length(vec2(min(bend.x,0.),max(bend.y,0.)));
      float seam=radius-33.;
      float curve=(1.-smoothstep(.18,1.79+rate,abs(seam)))*smoothstep(-2.,3.,front.y)
        *(1.-smoothstep(40.,44.,front.x));
      float rivet=min(length(front-vec2(2.,8.)),length(front-vec2(39.,39.)));
      float brass=1.-smoothstep(.82-rate,1.33+rate,rivet);

      // Turned loops sit above the belt and are tacked at each end.
      vec2 tracks=right ? vec2(393.-.34*(tile.y-518.),459.-.05*(tile.y-512.))
                        : vec2(63.+.095*(tile.y-529.),157.+.536*(tile.y-524.));
      float across=min(abs(tile.x-tracks.x),abs(tile.x-tracks.y));
      float loop=min(2.96-across,min(3.7-(tile.y-turn),13.5+tile.y-turn));
      float strap=smoothstep(-rate,.86+rate,loop);
      float slit=1.-smoothstep(.12,.84+rate,abs(loop));
      float line=min(abs(loop-.61),min(abs(pocket-1.07),abs(pocket-2.74)));
      float pitch=(tile.x+.61*tile.y)*.88;
      float stitches=(1.-smoothstep(.05,.275+rate,line))*min(1.,.43/rate)
        *(.74+.26*sin(6.283*pitch)*(1.-smoothstep(.21,.62,fwidth(pitch))));
      float denim=smoothstep(.723,.817,clothRest.y);
      float pull=.04*support-.33*shadow+.112*edge-.142*top-.27*curve+.084*strap-.35*slit;
      diffuseColor.rgb*=1.+denim*pull;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.41,.263,.097),denim*(.224*stitches+.68*brass));
      wrinkle+=denim*(.00055*support-.00043*shadow+.0007*edge+.0004*top-.00082*curve
        +.00122*strap-.00051*slit+.00021*stitches+.00169*brass);
      roughChange-=.34*brass;
    }
  #endif
`;
