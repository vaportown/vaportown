// Shared by the arm, torso, garment, and shadow programs. The neutral
// coordinates follow the arm so a larger build carries the same fold
// through a turn. Displacements are estimates for the two adult meshes.
export const deltoidGLSL=`
    vec3 armContour(vec3 p,int i,float along,float rad) {
      float x=abs(p.x),h=p.y,side=sign(p.x);
      vec3 drive=bladeDrive[i];
      float lift=drive.x,reach=drive.y,backDrive=pecResponse[i].w;
      float cap=smoothstep(.002,.041,rad)*responseFalloff((p.z-.019)/.079);
      float radius=.0146*responseFalloff((along-.009)/.080)
        +.0121*responseFalloff((along-.100)/.031);
      // Move breadth from the crown to the insertion in extension.
      // Equal lobe areas keep the axial integral unchanged.
      float transfer=.0062*backDrive*(responseFalloff((along-.150)/.058)
        -(.058/.049)*responseFalloff((along-.044)/.049));
      // As the clavicle rises the arm rotates away from the rib cage.
      // Carry the inside of the arm with it, releasing the correction
      // before the elbow and leaving room for a forward reach.
      float inside=drive.z*(1.-.85*reach)*smoothstep(-.015,.052,-rad)
        *smoothstep(.161,.208,x)*responseFalloff((p.z-.01)/.085);
      float roll=.0215*responseFalloff((along-.132)/.039)
        +.0052*responseFalloff((along-.080)/.026)-.0008*responseFalloff((along-.174)/.025);
      vec3 outer=capAxis[i]*(cap*(radius*lift+transfer)+inside*roll);
      // In forward elevation the anterior deltoid and biceps rotate
      // past the clavicle together. Distribute the crest toward the
      // shoulder and draw in the two flanks of the shortened belly.
      float curl=smoothstep(.46,.9,lift)*smoothstep(.025,.55,reach);
      if(curl>0. && x>.14) {
        vec3 armFront=side*cross(armAxis[i],capAxis[i]);
        float lateral=smoothstep(-.022,.022,rad)*responseFalloff((rad-.035)/.05);
        float crest=responseFalloff((along-.074)/.051)*lateral;
        float belly=shoulderPatch(vec3((along-.162)/.05,(rad-.012)/.049,0.));
        float turn=responseFalloff((p.z-.05)/.07)*smoothstep(-.011,.049,p.z+.48*rad);
        float flankRoll=shoulderPatch(vec3((along-.105)/.062,(p.z-.004)/.076,0.))*smoothstep(.002,.061,rad);
        float shorten=responseFalloff((along-.128)/.059)*lateral;
        outer+=curl*smoothstep(.14,.221,x)*(armFront*(.017*crest-.005*belly)*turn
          -.005*capAxis[i]*flankRoll-.003*armAxis[i]*shorten*turn);
      }
      // As the arm swings forward, support the roof of the shoulder
      // over the rotating humerus. Carry some of that lift through
      // the axillary wall and narrow the flank below the acromion.
      float gather=smoothstep(.5,.884,lift)*smoothstep(.12,.795,reach);
      if(gather>0. && x>.092) {
        float roof=smoothstep(1.273,1.411,h)*smoothstep(.092,.198,x)
          *shoulderPatch(vec3((x-.223)/.052,(p.z-.014)/.067,0.));
        float cuff=smoothstep(-.006,.047,rad)*shoulderPatch(vec3((along-.069)/.065,(p.z-.011)/.075,0.));
        float baseLift=shoulderPatch(vec3((x-.226)/.049,(p.z-.008)/.073,(h-1.31)/.073));
        float ridge=smoothstep(1.318,1.428,h)*smoothstep(.092,.198,x)
          *shoulderPatch(vec3((x-.201)/.057,(p.z-.022)/.063,0.));
        vec3 change=vec3(-side*(.005*roof+.007*ridge),.024*roof+.002*baseLift,.004*cuff);
        float pull=shoulderPatch(vec3((along-.151)/.062,(rad-.018)/.064,(p.z-.042)/.072))
          *smoothstep(-.027,.022,rad)*smoothstep(-.012,.042,p.z+.48*rad);
        float anchor=shoulderPatch(vec3((along-.051)/.06,(rad-.023)/.04,(p.z-.075)/.038))*smoothstep(.149,.201,x);
        outer+=gather*smoothstep(.092,.125,x)*(torsoFrame*change-.007*capAxis[i]*cuff
          +armAxis[i]*(.003*anchor-.004*pull));
      }
      // On the backswing the deltoid turns away from the chest.
      // Carry its side walls over the clavicle, and shorten the
      // contour of the upper arm along the shaft.
      if(backDrive>0. && x>.153) {
        vec3 armFront=side*cross(armAxis[i],capAxis[i]);
        float back=shoulderPatch(vec3((along-.142)/.042,(rad-.042)/.054,(p.z+.023)/.051));
        float fore=smoothstep(.008,.061,p.z)*responseFalloff((rad+.018)/.065);
        float belly=fore*responseFalloff((along-.166)/.044);
        float tendon=fore*responseFalloff((along-.095)/.043);
        float lateral=shoulderPatch(vec3((along-.083)/.065,(rad-.054)/.029,(p.z-.044)/.064));
        float medial=shoulderPatch(vec3((along-.094)/.064,(rad+.039)/.025,(p.z-.017)/.055));
        float sweep=backDrive*(2.-backDrive)*smoothstep(.153,.213,x);
        outer+=sweep*(armFront*(.0144*back-.009*belly+.007*(lateral+medial))
          +capAxis[i]*(.0075*belly+.0064*(lateral-medial))
          -armAxis[i]*(.0153*back+.0119*tendon));
      }
      return outer;
    }
`;
