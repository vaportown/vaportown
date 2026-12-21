// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import type { Ground } from "./ground";
import { paintSign, logo } from "./company-art";
import { companyName, offices, officeSites, standing } from "./offices";

// One texture array keeps lettering from bleeding into adjacent signs at
// distant mip levels. Make the lettering once, independently of frame rate.
export class CompanySigns {
  private readonly vao: WebGLVertexArrayObject;
  private readonly buffer: WebGLBuffer;
  private readonly boards = new Float32Array(offices.length * 3 * 8);
  constructor(private gl: WebGL2RenderingContext, sampler: WebGLUniformLocation | null) {
    this.vao = gl.createVertexArray()!;
    this.buffer = gl.createBuffer()!;
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    for (let i = 0; i < 2; i++) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, 16 * i);
      gl.vertexAttribDivisor(i, 1);
    }
    gl.uniform1i(sampler, 15);
    gl.activeTexture(gl.TEXTURE15);
    const target = gl.TEXTURE_2D_ARRAY;
    const texture = gl.createTexture();
    gl.bindTexture(target, texture);
    const canvas = document.createElement("canvas");
    canvas.width = 384;
    canvas.height = 80;
    const ctx = canvas.getContext("2d")!;
    gl.texStorage3D(target, 9, gl.RGBA8, 384, 80, offices.length);
    gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(target, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(target, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const upload = (i: number, icon?: HTMLImageElement) => {
      paintSign(ctx, offices[i]!.name, companyName(i), icon);
      gl.texSubImage3D(target, 0, 0, 0, i, 384, 80, 1, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
    };
    offices.forEach((_, i) => upload(i));
    gl.generateMipmap(target);
    void Promise.all(offices.map(o => logo(o.name))).then(images => {
      if (gl.isContextLost() || !gl.isTexture(texture)) return;
      const active = gl.getParameter(gl.ACTIVE_TEXTURE);
      gl.activeTexture(gl.TEXTURE15);
      gl.bindTexture(target, texture);
      images.forEach((image, i) => { if (image) upload(i, image); });
      gl.generateMipmap(target);
      gl.activeTexture(active);
    });
  }

  draw(field: Ground, urban: Int32Array) {
    let n = 0;
    for (const s of officeSites(field, urban)) {
      if (!standing(s)) continue;
      const x = s.x + .5, z = s.z + .5;
      this.boards.set([x, s.support, z, s.i, 0, -1, 13, 1 + s.top - s.support], n);
      n += 8;
      if (s.front) {
        this.boards.set([x, s.ground + 4, z + s.front * s.sz, s.i, s.sz, 0, 7.6, 0], n);
        n += 8;
      }
      if (s.flank) {
        this.boards.set([x + s.flank * s.sx, s.ground + 4, z, s.i, 0, -s.sx, 7.6, 0], n);
        n += 8;
      }
    }
    if (!n) return;
    const gl = this.gl;
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, this.boards, gl.STREAM_DRAW, 0, n);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n / 8);
  }
}
