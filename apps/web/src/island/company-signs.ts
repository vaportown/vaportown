// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import type { Ground } from "./ground";
import { companyColor, companyName, offices, officeSites, standing } from "./offices";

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
    gl.bindTexture(target, gl.createTexture());
    const canvas = document.createElement("canvas");
    canvas.width = 384;
    canvas.height = 80;
    const ctx = canvas.getContext("2d")!;
    gl.texStorage3D(target, 9, gl.RGBA8, 384, 80, offices.length);
    gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(target, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(target, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "bold 56px system-ui";
    offices.forEach((_, i) => {
      ctx.fillStyle = "#17232c";
      ctx.fillRect(0, 0, 384, 80);
      ctx.fillStyle = companyColor(i);
      ctx.fillRect(3, 3, 378, 74);
      ctx.fillStyle = "#fff8e7";
      ctx.fillText(companyName(i), 192, 38, 350);
      gl.texSubImage3D(target, 0, 0, 0, i, 384, 80, 1, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
    });
    gl.generateMipmap(target);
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
