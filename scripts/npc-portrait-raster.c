// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT
#include <math.h>
#include <stdint.h>

// Orthographic z-buffer over an indexed triangle mesh. Values are sampled at
// pixel centres with integer indices. Output hit records index the input faces.
void raster(int n,const int *idx,const float *xyz,int w,int h,int *hits,float *out){
  for(int i=0;i<n;i++){
    const float *a=xyz+3*idx[3*i],*b=xyz+3*idx[3*i+1],*c=xyz+3*idx[3*i+2];
    float bx=b[0]-a[0],by=b[1]-a[1],cx=c[0]-a[0],cy=c[1]-a[1];
    float det=bx*cy-by*cx;
    if(fabsf(det)<1e-7f)continue;
    int x0=fmaxf(0,ceilf(fminf(a[0],fminf(b[0],c[0])))),x1=fminf(w-1,floorf(fmaxf(a[0],fmaxf(b[0],c[0]))));
    int y0=fmaxf(0,ceilf(fminf(a[1],fminf(b[1],c[1])))),y1=fminf(h-1,floorf(fmaxf(a[1],fmaxf(b[1],c[1]))));
    for(int y=y0;y<=y1;y++){
      float v=y-a[1];
      for(int x=x0;x<=x1;x++){
        float u=x-a[0];
        float b1=(u*cy-cx*v)/det,b2=(bx*v-u*by)/det;
        if(b1<-.00001f||b2<-.00001f||b1+b2>1.00001f)continue;
        int q=y*w+x;
        float z=a[2]+b1*(b[2]-a[2])+b2*(c[2]-a[2]);
        if(hits[q]!=-1&&z<out[3*q+2])continue;
        hits[q]=i;out[3*q]=b1;out[3*q+1]=b2;out[3*q+2]=z;
      }
    }
  }
}
