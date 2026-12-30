/** The few steps every drawing in the scene shares: a program with its uniforms by name, buffers, and pictures as textures. */
export type GL = WebGL2RenderingContext;

export interface Program {
  use(): void;
  f(name: string, ...v: number[]): void;
  v(name: string, v: ArrayLike<number>): void;
  m(name: string, v: Float32Array): void;
  i(name: string, v: number): void;
  tex(name: string, unit: number, texture: WebGLTexture | null): void;
}

export function program(gl: GL, vertex: string, fragment: string, attributes: readonly string[]): Program {
  const p = gl.createProgram();
  for (const [kind, text] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
    const s = gl.createShader(kind);
    if (!s) throw new Error('no shader');
    gl.shaderSource(s, `#version 300 es\nprecision highp float;\n${text}`);
    gl.compileShader(s);
    gl.attachShader(p, s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s) ?? 'shader');
    gl.deleteShader(s);
  }
  attributes.forEach((name, i) => gl.bindAttribLocation(p, i, name));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p) ?? 'program');
  const at = new Map<string, WebGLUniformLocation | null>();
  const of = (name: string): WebGLUniformLocation | null => {
    let l = at.get(name);
    if (l === undefined) at.set(name, (l = gl.getUniformLocation(p, name)));
    return l;
  };
  return {
    use: () => gl.useProgram(p),
    f: (name, ...v) => {
      if (v.length === 1) gl.uniform1f(of(name), v[0]!);
      else if (v.length === 2) gl.uniform2f(of(name), v[0]!, v[1]!);
      else if (v.length === 3) gl.uniform3f(of(name), v[0]!, v[1]!, v[2]!);
      else gl.uniform4f(of(name), v[0]!, v[1]!, v[2]!, v[3]!);
    },
    v: (name, v) => gl.uniform3fv(of(name), v as Float32Array),
    m: (name, v) => gl.uniformMatrix4fv(of(name), false, v),
    i: (name, v) => gl.uniform1i(of(name), v),
    tex: (name, unit, texture) => {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.uniform1i(of(name), unit);
    },
  };
}

/** One attribute of a vertex or an instance: how many numbers, as floats or as bytes from 0 to 1, and from which byte on. */
export type Part = readonly [slot: number, size: number, kind: 'float' | 'byte' | 'sbyte', offset: number];

export function buffer(gl: GL, data: ArrayBufferView | number, moving = false): WebGLBuffer {
  const b = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, b);
  if (typeof data === 'number') gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
  else gl.bufferData(gl.ARRAY_BUFFER, data, moving ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW);
  return b;
}

export function lay(gl: GL, from: WebGLBuffer, stride: number, parts: readonly Part[], base = 0, each = 0): void {
  gl.bindBuffer(gl.ARRAY_BUFFER, from);
  for (const [slot, size, kind, offset] of parts) {
    gl.enableVertexAttribArray(slot);
    const type = kind === 'float' ? gl.FLOAT : kind === 'byte' ? gl.UNSIGNED_BYTE : gl.BYTE;
    gl.vertexAttribPointer(slot, size, type, kind !== 'float', stride, base + offset);
    gl.vertexAttribDivisor(slot, each);
  }
}

export function shape(gl: GL, build: () => void): WebGLVertexArrayObject {
  const a = gl.createVertexArray();
  gl.bindVertexArray(a);
  build();
  gl.bindVertexArray(null);
  return a;
}

export function texture(gl: GL, from: TexImageSource, wrap: readonly [repeatX: boolean, repeatY: boolean]): WebGLTexture {
  const t = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, from);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap[0] ? gl.REPEAT : gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap[1] ? gl.REPEAT : gl.CLAMP_TO_EDGE);
  return t;
}
