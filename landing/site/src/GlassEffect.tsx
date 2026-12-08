import { useEffect, useRef } from "react";

const vertexSource = `
  attribute vec2 position;
  varying vec2 uv;
  void main() {
    uv = position * 0.5 + 0.5;
    gl_Position = vec4(position, 0.0, 1.0);
  }
`;

const fragmentSource = `
  precision mediump float;
  varying vec2 uv;
  uniform float time;
  uniform float motion;
  uniform float aspect;
  uniform vec2 pointer;

  void main() {
    vec2 p = (uv - 0.5) * vec2(aspect, 1.0);
    vec2 focal = pointer * vec2(aspect * 0.28, 0.14);
    float drift = sin(time * 0.42) * 0.055 + motion * 0.13;
    float bend = dot(p, p) * (0.08 + motion * 0.06);
    float ribbon = p.y + p.x * 0.16 + bend + drift - focal.y;
    float sheen = exp(-abs(ribbon - 0.07) * 8.0);
    float rim = exp(-abs(ribbon + 0.29) * 29.0);
    float light = exp(-length((p - focal) * vec2(0.72, 1.7)) * 2.4);
    float vignette = smoothstep(0.0, 0.24, uv.y) * (1.0 - smoothstep(0.76, 1.0, uv.y));
    vec3 warm = vec3(1.0, 0.89, 0.68);
    vec3 glass = mix(warm, vec3(1.0, 0.985, 0.94), sheen);
    float opacity = (0.07 + light * 0.13 + sheen * 0.17 + rim * 0.10) * vignette;
    gl_FragColor = vec4(glass, opacity);
  }
`;

function compile(gl: WebGLRenderingContext, type: number, source: string) {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return shader;
  gl.deleteShader(shader);
  return null;
}

export function GlassEffect({ className = "" }: { className?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const surface = canvas.current;
    if (!surface) return;
    const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");

    const context = surface.getContext("webgl", { alpha: true, antialias: false, premultipliedAlpha: false });
    if (!context) return;
    const gl = context;
    const vertex = compile(gl, gl.VERTEX_SHADER, vertexSource);
    const fragment = compile(gl, gl.FRAGMENT_SHADER, fragmentSource);
    const program = gl.createProgram();
    const quad = gl.createBuffer();

    function release() {
      if (vertex) gl.deleteShader(vertex);
      if (fragment) gl.deleteShader(fragment);
      if (program) gl.deleteProgram(program);
      if (quad) gl.deleteBuffer(quad);
    }

    if (!vertex || !fragment || !program || !quad) {
      release();
      return;
    }

    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      release();
      return;
    }

    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const position = gl.getAttribLocation(program, "position");
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
    const timeUniform = gl.getUniformLocation(program, "time");
    const aspectUniform = gl.getUniformLocation(program, "aspect");
    const motionUniform = gl.getUniformLocation(program, "motion");
    const pointerUniform = gl.getUniformLocation(program, "pointer");

    const interactiveArea = surface.parentElement;
    let inputX = 0;
    let inputY = 0;
    let pointerX = 0;
    let pointerY = 0;
    let velocity = 0;
    let scrollPosition = window.scrollY;
    let visible = false;
    let frame = 0;
    let previousFrame = 0;

    function render(now: number) {
      if (!surface) return;
      const nextScroll = window.scrollY;
      velocity = velocity * 0.82 + Math.min(48, Math.abs(nextScroll - scrollPosition)) / 240;
      scrollPosition = nextScroll;
      pointerX += (inputX - pointerX) * 0.14;
      pointerY += (inputY - pointerY) * 0.14;
      gl.uniform1f(timeUniform, (now / 1000) % 120);
      gl.uniform1f(aspectUniform, Math.min(4, surface.width / surface.height));
      gl.uniform1f(motionUniform, Math.min(1, velocity));
      gl.uniform2f(pointerUniform, pointerX, pointerY);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }

    function draw(now: number) {
      frame = requestAnimationFrame(draw);
      if (now - previousFrame < 28) return;
      previousFrame = now;
      render(now);
    }

    function resize() {
      if (!surface) return;
      surface.width = Math.max(1, Math.min(900, Math.round(surface.clientWidth)));
      surface.height = Math.max(1, Math.min(420, Math.round(surface.clientHeight)));
      gl.viewport(0, 0, surface.width, surface.height);
      if (visible && motionPreference.matches) render(0);
    }

    function syncAnimation() {
      cancelAnimationFrame(frame);
      if (!visible || document.hidden || gl.isContextLost()) return;
      scrollPosition = window.scrollY;
      if (motionPreference.matches) {
        velocity = 0;
        inputX = pointerX = 0;
        inputY = pointerY = 0;
        render(0);
        return;
      }
      frame = requestAnimationFrame(draw);
    }

    function movePointer(event: PointerEvent) {
      if (!interactiveArea || event.pointerType === "touch") return;
      const box = interactiveArea.getBoundingClientRect();
      inputX = 2 * (event.clientX - box.left) / box.width - 1;
      inputY = 1 - 2 * (event.clientY - box.top) / box.height;
    }

    function resetPointer() {
      inputX = 0;
      inputY = 0;
    }

    const intersection = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; syncAnimation(); });
    const size = new ResizeObserver(resize);
    size.observe(surface);
    resize();
    intersection.observe(surface);
    surface.dataset.glass = "webgl";
    surface.addEventListener("webglcontextlost", syncAnimation);
    motionPreference.addEventListener("change", syncAnimation);
    document.addEventListener("visibilitychange", syncAnimation);
    interactiveArea?.addEventListener("pointermove", movePointer);
    interactiveArea?.addEventListener("pointerleave", resetPointer);

    return () => {
      cancelAnimationFrame(frame);
      size.disconnect();
      intersection.disconnect();
      delete surface.dataset.glass;
      surface.removeEventListener("webglcontextlost", syncAnimation);
      motionPreference.removeEventListener("change", syncAnimation);
      document.removeEventListener("visibilitychange", syncAnimation);
      interactiveArea?.removeEventListener("pointermove", movePointer);
      interactiveArea?.removeEventListener("pointerleave", resetPointer);
      release();
    };
  }, []);

  return <canvas ref={canvas} className={`glass-shader ${className}`} aria-hidden="true" />;
}
