import { FRAGMENT_SHADER, STONE_COUNT, VERTEX_SHADER } from "./shader";

type Spring = { value: number; velocity: number; target: number };

/** Resorte críticamente amortiguado con solución exacta: da el mismo resultado
 *  a 120 fps que en un equipo que pinta 5. */
function step(spring: Spring, speed: number, dt: number) {
  const offset = spring.value - spring.target;
  const drift = spring.velocity + speed * offset;
  const decay = Math.exp(-speed * dt);
  spring.value = spring.target + (offset + drift * dt) * decay;
  spring.velocity = (drift - speed * (offset + drift * dt)) * decay;

  if (
    Math.abs(spring.value - spring.target) < 0.0005 &&
    Math.abs(spring.velocity) < 0.001
  ) {
    spring.value = spring.target;
    spring.velocity = 0;
    return false;
  }
  return true;
}

const spring = (value: number): Spring => ({
  value,
  velocity: 0,
  target: value,
});

/** Cómo cae una piedra y cómo se va: su velocidad, y cuánto le puede faltar a la
 *  anterior para que salga la que sigue. */
const FALL = { speed: 5.2, gap: 0.78 };
const LEAVE = { speed: 8, gap: 0.92 };
const TILT_SPEED = 4;
const WAVE_MS = 1700;
const MAX_PIXEL_RATIO = 1.5;

/** Lee un token de color como RGB lineal. El canvas 2D resuelve cualquier
 *  notación de CSS, incluido `oklch`. */
function readToken(probe: CanvasRenderingContext2D, name: string) {
  const styles = getComputedStyle(document.documentElement);
  probe.fillStyle = styles.getPropertyValue(name);
  probe.fillRect(0, 0, 1, 1);
  const [r = 0, g = 0, b = 0] = probe.getImageData(0, 0, 1, 1).data;
  return [r, g, b].map((channel) => Math.pow(channel / 255, 2.2)) as [
    number,
    number,
    number,
  ];
}

function compile(gl: WebGL2RenderingContext, type: number, source: string) {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  return shader;
}

function link(gl: WebGL2RenderingContext) {
  const program = gl.createProgram();
  const vertex = compile(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
  const fragment = compile(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
  if (!vertex || !fragment) return null;

  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  return program;
}

export type ZenEngine = {
  setCount: (count: number) => void;
  setTilt: (x: number, y: number) => void;
  destroy: () => void;
};

/**
 * Pinta la escena sólo mientras algo se mueve: con las piedras quietas no hay
 * ningún cuadro pendiente y no gasta batería. El lienzo lleva `data-ready` desde
 * que hay algo que enseñar.
 */
export function createZenEngine(
  canvas: HTMLCanvasElement,
  { animate }: { animate: boolean },
): ZenEngine | null {
  const gl = canvas.getContext("webgl2", {
    alpha: false,
    antialias: false,
    powerPreference: "low-power",
    // Pintada por el procesador traba la página; ahí queda el fondo liso.
    failIfMajorPerformanceCaveat: true,
  });
  const probe = document
    .createElement("canvas")
    .getContext("2d", { willReadFrequently: true });
  if (!gl || !probe) return null;

  const drops = Array.from({ length: STONE_COUNT }, () => spring(0));
  const tilt = { x: spring(0), y: spring(0) };
  let waveStart = -Infinity;
  let count = 0;
  let frame = 0;
  let compiling = 0;
  let last = 0;
  let locate: ((name: string) => WebGLUniformLocation | null) | null = null;

  /** Compilar puede tardar más de un segundo, y preguntar cómo quedó traba la
   *  página hasta que termina. Donde se puede, primero se pregunta si ya acabó. */
  function prepare() {
    if (!gl) return;
    const program = link(gl);
    if (!program) return;
    const parallel = gl.getExtension("KHR_parallel_shader_compile");

    const check = () => {
      if (gl.isContextLost()) return;
      if (
        parallel &&
        !gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR)
      ) {
        compiling = requestAnimationFrame(check);
        return;
      }
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        console.error("[zen]", gl.getProgramInfoLog(program));
        return;
      }

      gl.useProgram(program);
      gl.bindVertexArray(gl.createVertexArray());
      const cache = new Map<string, WebGLUniformLocation | null>();
      locate = (name) => {
        if (!cache.has(name)) {
          cache.set(name, gl.getUniformLocation(program, name));
        }
        return cache.get(name) ?? null;
      };
      paintTheme();
      paintNow();
      canvas.dataset.ready = "";
    };
    check();
  }

  function paintTheme() {
    if (!gl || !probe || !locate) return;
    const dark = document.documentElement.classList.contains("dark");
    gl.uniform3fv(locate("uBackground"), readToken(probe, "--background"));
    gl.uniform3fv(locate("uSand"), readToken(probe, "--secondary"));
    gl.uniform3fv(locate("uStoneA"), readToken(probe, "--chart-1"));
    gl.uniform3fv(locate("uStoneB"), readToken(probe, "--chart-4"));
    gl.uniform1f(locate("uDark"), dark ? 1 : 0);
  }

  function draw(now: number) {
    frame = 0;
    if (!gl || !locate || gl.isContextLost()) return;

    const dt = Math.min((now - last) / 1000, 1);
    last = now;
    let moving = false;

    // Caen de abajo hacia arriba y se van al revés, de una en una.
    drops.forEach((drop, index) => {
      const goal = index < count ? 1 : 0;
      const previous = drops[goal ? index - 1 : index + 1];
      const { gap } = goal ? FALL : LEAVE;
      if (!previous || Math.abs(goal - previous.value) < gap) {
        drop.target = goal;
      }
      moving ||= drop.target !== goal;
    });
    drops.forEach((drop, index) => {
      const before = drop.value;
      const { speed } = drop.target ? FALL : LEAVE;
      moving = step(drop, speed, dt) || moving;
      // Al cambiar de rumbo a la mitad, la de arriba se apoya en la de abajo en
      // lugar de atravesarla.
      const below = drops[index - 1];
      if (below && drop.value > below.value) {
        drop.value = below.value;
        drop.velocity = below.velocity;
      }
      if (before < 0.985 && drop.value >= 0.985) waveStart = now;
    });
    moving = step(tilt.x, TILT_SPEED, dt) || moving;
    moving = step(tilt.y, TILT_SPEED, dt) || moving;

    const wave = Math.min((now - waveStart) / WAVE_MS, 1);
    moving ||= wave < 1;

    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(locate("uResolution"), canvas.width, canvas.height);
    gl.uniform2f(locate("uTilt"), tilt.x.value, tilt.y.value);
    gl.uniform1fv(
      locate("uDrop"),
      drops.map((drop) => drop.value),
    );
    gl.uniform2f(
      locate("uWave"),
      1.1 + 3.4 * (1 - Math.pow(1 - wave, 2)),
      animate ? Math.pow(1 - wave, 2) : 0,
    );
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    if (moving) frame = requestAnimationFrame(draw);
  }

  function invalidate() {
    if (frame || !locate) return;
    last = performance.now();
    frame = requestAnimationFrame(draw);
  }

  function paintNow() {
    const now = performance.now();
    if (frame) cancelAnimationFrame(frame);
    else last = now;
    draw(now);
  }

  const resize = new ResizeObserver(() => {
    const ratio = Math.min(devicePixelRatio, MAX_PIXEL_RATIO);
    canvas.width = Math.max(1, Math.round(canvas.clientWidth * ratio));
    canvas.height = Math.max(1, Math.round(canvas.clientHeight * ratio));
    // Cambiar el tamaño borra el lienzo: se pinta antes de que alcance a verse.
    paintNow();
  });
  // next-themes cambia la clase de <html>; leerla ahí evita depender del orden
  // en que corren los efectos de React.
  const theme = new MutationObserver(() => {
    paintTheme();
    invalidate();
  });

  const onLost = (event: Event) => {
    event.preventDefault();
    locate = null;
    delete canvas.dataset.ready;
  };

  resize.observe(canvas);
  theme.observe(document.documentElement, { attributeFilter: ["class"] });
  canvas.addEventListener("webglcontextlost", onLost);
  canvas.addEventListener("webglcontextrestored", prepare);
  prepare();

  return {
    setCount(next) {
      count = next;
      if (!animate) {
        drops.forEach((drop, index) => {
          Object.assign(drop, spring(index < count ? 1 : 0));
        });
      }
      invalidate();
    },
    setTilt(x, y) {
      if (!animate) return;
      tilt.x.target = x;
      tilt.y.target = y;
      invalidate();
    },
    destroy() {
      cancelAnimationFrame(compiling);
      cancelAnimationFrame(frame);
      resize.disconnect();
      theme.disconnect();
      canvas.removeEventListener("webglcontextlost", onLost);
      canvas.removeEventListener("webglcontextrestored", prepare);
      delete canvas.dataset.ready;
      // El navegador guarda pocos contextos. Se espera a que el lienzo salga de
      // la página: React lo vuelve a usar al montar dos veces en desarrollo.
      setTimeout(() => {
        if (canvas.isConnected) return;
        gl.getExtension("WEBGL_lose_context")?.loseContext();
      });
    },
  };
}
