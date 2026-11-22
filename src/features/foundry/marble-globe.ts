import type { GlobeLocation } from "./search";

const PI = Math.PI;
const RAD = PI / 180;
const clamp = (n: number, low: number, high: number) => Math.max(low, Math.min(high, n));
const textureUrl = "/foundry/earth-texture.jpg";

const vert = `attribute vec2 a_pos; void main(){gl_Position=vec4(a_pos,0.,1.);}`;
const frag = `precision highp float;
uniform vec2 u_resolution; uniform float u_lon; uniform float u_lat; uniform float u_scale; uniform sampler2D u_texture;
const float PI=3.141592653589793;
void main(){
 vec2 p=(gl_FragCoord.xy-.5*u_resolution)/(min(u_resolution.x,u_resolution.y)*.44*u_scale);
 float d=dot(p,p);
 if(d>1.0){gl_FragColor=vec4(0.);return;}
 float z=sqrt(max(0.,1.-d));
 float lat=asin(clamp(p.y*cos(u_lat)+z*sin(u_lat),-1.,1.));
 float lon=u_lon+atan(p.x,z*cos(u_lat)-p.y*sin(u_lat));
 vec2 uv=vec2(fract(lon/(2.*PI)+.5),clamp(lat/PI+.5,0.001,.999));
 vec3 earth=texture2D(u_texture,uv).rgb;
 vec3 normal=vec3(p,z);
 float light=clamp(dot(normal,normalize(vec3(-.37,.58,1.0))),0.,1.);
 float shade=mix(.62,1.08,light);
 float rim=pow(1.-z,3.);
 vec3 color=earth*shade+vec3(.22,.17,.11)*rim*.27;
 // Very faint cartographic grid reinforces a physical, etched globe.
 float lg=abs(fract((lon+PI)/(PI/6.))-.5);
 float lt=abs(fract((lat+PI*.5)/(PI/12.))-.5);
 float lines=(1.-smoothstep(.0,.014,lg))+(1.-smoothstep(.0,.014,lt));
 color=mix(color,vec3(.51,.42,.31),min(lines*.12,.13));
 color+=vec3(.07,.06,.04)*pow(z,10.);
 float alpha=smoothstep(0.,.018,1.-sqrt(d));
 gl_FragColor=vec4(color,alpha);
}`;

function makeSurface(canvas: HTMLCanvasElement, image: HTMLImageElement) {
  const gl = canvas.getContext("webgl", { alpha: true, premultipliedAlpha: false });
  if (!gl) return null;
  const program = gl.createProgram();
  const buffer = gl.createBuffer();
  const texture = gl.createTexture();
  const shaders = [gl.createShader(gl.VERTEX_SHADER), gl.createShader(gl.FRAGMENT_SHADER)];
  const dispose = () => {
    gl.deleteProgram(program);
    gl.deleteBuffer(buffer);
    gl.deleteTexture(texture);
    shaders.forEach((shader) => gl.deleteShader(shader));
  };
  try {
    if (!program || !buffer || !texture) throw new Error("WebGL allocation failed");
    for (const [index, source] of [vert, frag].entries()) {
      const shader = shaders[index];
      if (!shader) throw new Error("WebGL shader unavailable");
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
        throw new Error("Shader compilation failed");
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error("Shader link failed");
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW,
    );
    const position = gl.getAttribLocation(program, "a_pos");
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      1,
      1,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      new Uint8Array([215, 196, 166, 255]),
    );
    const upload = () => {
      if (!image.complete || !image.naturalWidth || gl.isContextLost()) return;
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, image);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    };
    upload();
    const resolution = gl.getUniformLocation(program, "u_resolution");
    const lon = gl.getUniformLocation(program, "u_lon");
    const lat = gl.getUniformLocation(program, "u_lat");
    const scale = gl.getUniformLocation(program, "u_scale");
    return {
      upload,
      dispose,
      draw(longitude: number, latitude: number, zoom: number) {
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.uniform2f(resolution, canvas.width, canvas.height);
        gl.uniform1f(lon, longitude);
        gl.uniform1f(lat, latitude);
        gl.uniform1f(scale, zoom);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
      },
    };
  } catch {
    dispose();
    return null;
  }
}

function makeFallback(canvas: HTMLCanvasElement, image: HTMLImageElement) {
  const context = canvas.getContext("2d");
  const surface = document.createElement("canvas");
  const size = 300;
  surface.width = surface.height = size;
  const surfaceContext = surface.getContext("2d");
  if (!context || !surfaceContext) return null;
  const frame = surfaceContext.createImageData(size, size);
  let texture: ImageData | undefined;
  const upload = () => {
    if (!image.complete || !image.naturalWidth) return;
    const imageCanvas = document.createElement("canvas");
    imageCanvas.width = image.naturalWidth;
    imageCanvas.height = image.naturalHeight;
    const reader = imageCanvas.getContext("2d", { willReadFrequently: true });
    if (!reader) return;
    reader.drawImage(image, 0, 0);
    texture = reader.getImageData(0, 0, imageCanvas.width, imageCanvas.height);
  };
  upload();
  return {
    upload,
    draw(longitude: number, latitude: number, zoom: number) {
      const { width, height } = canvas;
      const diameter = Math.min(width, height);
      context.clearRect(0, 0, width, height);
      if (!texture) {
        const gradient = context.createRadialGradient(
          width * 0.4,
          height * 0.33,
          0,
          width / 2,
          height / 2,
          diameter * 0.6,
        );
        gradient.addColorStop(0, "#f6e2c7");
        gradient.addColorStop(1, "#a98667");
        context.fillStyle = gradient;
        context.beginPath();
        context.arc(width / 2, height / 2, diameter * 0.44 * zoom, 0, 2 * PI);
        context.fill();
        return;
      }
      const sinLat = Math.sin(latitude);
      const cosLat = Math.cos(latitude);
      const radius = size * 0.44 * zoom;
      for (let y = 0; y < size; y += 1) {
        const py = (size / 2 - y - 0.5) / radius;
        for (let x = 0; x < size; x += 1) {
          const px = (x + 0.5 - size / 2) / radius;
          const distance = px * px + py * py;
          const index = (y * size + x) * 4;
          if (distance >= 1) {
            frame.data[index + 3] = 0;
            continue;
          }
          const z = Math.sqrt(1 - distance);
          const lat = Math.asin(clamp(py * cosLat + z * sinLat, -1, 1));
          const lon = longitude + Math.atan2(px, z * cosLat - py * sinLat);
          const u = (((lon / (2 * PI) + 0.5) % 1) + 1) % 1;
          const v = clamp(0.5 - lat / PI, 0, 1);
          const tx = Math.min(texture.width - 1, Math.floor(u * texture.width));
          const ty = Math.min(texture.height - 1, Math.floor(v * texture.height));
          const source = (ty * texture.width + tx) * 4;
          const shade = 0.62 + 0.46 * clamp((-0.37 * px + 0.58 * py + z) / 1.217, 0, 1);
          const rim = 0.27 * (1 - z) ** 3;
          frame.data[index] = (texture.data[source] ?? 0) * shade + 56 * rim;
          frame.data[index + 1] = (texture.data[source + 1] ?? 0) * shade + 44 * rim;
          frame.data[index + 2] = (texture.data[source + 2] ?? 0) * shade + 28 * rim;
          frame.data[index + 3] = 255 * clamp((1 - Math.sqrt(distance)) / 0.018, 0, 1);
        }
      }
      surfaceContext.putImageData(frame, 0, 0);
      context.drawImage(
        surface,
        (width - diameter) / 2,
        (height - diameter) / 2,
        diameter,
        diameter,
      );
    },
  };
}

type Point = { x: number; y: number; z: number };

function onSphere(latitude: number, longitude: number): Point {
  const lat = latitude * RAD;
  const lon = longitude * RAD;
  return { x: Math.cos(lat) * Math.sin(lon), y: Math.sin(lat), z: Math.cos(lat) * Math.cos(lon) };
}

function arcBetween(a: Point, b: Point) {
  const angle = Math.acos(clamp(a.x * b.x + a.y * b.y + a.z * b.z, -1, 1));
  const sin = Math.sin(angle);
  if (Math.abs(sin) < 0.00001) return [];
  return Array.from({ length: 53 }, (_, index) => {
    const progress = index / 52;
    const first = Math.sin((1 - progress) * angle) / sin;
    const second = Math.sin(progress * angle) / sin;
    return {
      x: a.x * first + b.x * second,
      y: a.y * first + b.y * second,
      z: a.z * first + b.z * second,
      height: 1 + 0.19 * Math.sin(PI * progress),
    };
  });
}

export function mountMarbleGlobe(
  zone: HTMLDivElement,
  canvas: HTMLCanvasElement,
  fallbackCanvas: HTMLCanvasElement,
  overlay: HTMLCanvasElement,
  tooltip: HTMLDivElement,
  onPick: (city: string) => void,
) {
  const context = overlay.getContext("2d");
  const events = new AbortController();
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const image = new Image();
  let surface = makeSurface(canvas, image);
  let fallback = surface ? null : makeFallback(fallbackCanvas, image);
  let locations: (GlobeLocation & { point: Point })[] = [];
  let arcs: ReturnType<typeof arcBetween>[] = [];
  let selected = "";
  let hovered = "";
  let autoRotate = !motion.matches;
  let connections = true;
  let latitude = 18 * RAD;
  let longitude = -31 * RAD;
  let zoom = 0.97;
  let width = 0;
  let height = 0;
  let dpr = 1;
  let frame = 0;
  let lastTime = 0;
  let pauseUntil = 0;
  let dirty = true;
  let onScreen = true;
  let drag: {
    pointerId: number;
    x: number;
    y: number;
    lat: number;
    lon: number;
    moved: boolean;
  } | null = null;

  function schedule() {
    if (!frame && onScreen && !document.hidden) frame = requestAnimationFrame(render);
  }
  function redraw() {
    dirty = true;
    schedule();
  }
  function project(point: Point, altitude = 1) {
    const x = point.x * Math.cos(longitude) - point.z * Math.sin(longitude);
    const z = point.x * Math.sin(longitude) + point.z * Math.cos(longitude);
    const y = point.y * Math.cos(latitude) - z * Math.sin(latitude);
    const front = point.y * Math.sin(latitude) + z * Math.cos(latitude);
    const radius = Math.min(width, height) * 0.44 * zoom * altitude;
    return { x: width / 2 + x * radius, y: height / 2 - y * radius, z: front };
  }
  function drawOverlay() {
    const ctx = context;
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    if (connections) {
      ctx.save();
      ctx.lineWidth = 1.1;
      ctx.strokeStyle = "rgba(94,226,66,.70)";
      ctx.shadowColor = "rgba(102,251,76,.7)";
      ctx.shadowBlur = 7;
      ctx.beginPath();
      for (const arc of arcs) {
        let visible = false;
        for (const point of arc) {
          const projected = project(point, point.height);
          if (projected.z > 0) {
            if (visible) ctx.lineTo(projected.x, projected.y);
            else ctx.moveTo(projected.x, projected.y);
          }
          visible = projected.z > 0;
        }
      }
      ctx.stroke();
      ctx.restore();
    }
    for (const place of locations) {
      const point = project(place.point);
      if (point.z <= 0) continue;
      const active = place.key === selected || place.key === hovered;
      const radius = active ? 6 : 4;
      ctx.save();
      ctx.shadowColor = "#6de94e";
      ctx.shadowBlur = active ? 23 : 13;
      ctx.fillStyle = active ? "#aeff75" : "#79f85b";
      ctx.beginPath();
      ctx.arc(point.x, point.y, radius, 0, 2 * PI);
      ctx.fill();
      ctx.restore();
      ctx.beginPath();
      ctx.arc(point.x, point.y, radius + 3, 0, 2 * PI);
      ctx.strokeStyle = "rgba(230,255,180,.75)";
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }
  function render(time: number) {
    frame = 0;
    if (!onScreen || document.hidden) return;
    const rotating = autoRotate && !motion.matches && !drag && time > pauseUntil;
    if (rotating && lastTime && (surface || time - lastTime >= 40)) {
      longitude = (longitude + Math.min(time - lastTime, 75) * 0.000026) % (2 * PI);
      dirty = true;
    }
    if (dirty) {
      if (surface) surface.draw(longitude, latitude, zoom);
      else fallback?.draw(longitude, latitude, zoom);
      drawOverlay();
      dirty = false;
      lastTime = time;
    } else if (!rotating) {
      lastTime = time;
    }
    if (autoRotate && !motion.matches) schedule();
  }
  function resize() {
    const rect = zone.getBoundingClientRect();
    width = rect.width;
    height = rect.height;
    dpr = Math.min(window.devicePixelRatio || 1, 1.7);
    for (const layer of [canvas, fallbackCanvas, overlay]) {
      layer.width = Math.round(width * dpr);
      layer.height = Math.round(height * dpr);
    }
    redraw();
  }
  function pick(x: number, y: number) {
    let nearest: GlobeLocation | undefined;
    let distance = 19;
    for (const place of locations) {
      const point = project(place.point);
      const delta = Math.hypot(point.x - x, point.y - y);
      if (point.z > 0 && delta < distance) {
        nearest = place;
        distance = delta;
      }
    }
    return nearest;
  }
  function showTooltip(place: GlobeLocation | undefined, x = 0, y = 0) {
    hovered = place?.key ?? "";
    zone.style.cursor = place ? "pointer" : "";
    tooltip.hidden = !place;
    if (place) {
      tooltip.textContent = `${place.label} · ${place.count} ${place.count === 1 ? "builder" : "builders"}`;
      tooltip.style.left = `${Math.max(4, Math.min(x + 15, width - 170))}px`;
      tooltip.style.top = `${Math.max(12, y - 33)}px`;
    }
    redraw();
  }
  function changeZoom(value: number) {
    zoom = clamp(zoom + value, 0.72, 1.16);
    pauseUntil = performance.now() + 3500;
    redraw();
  }

  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(zone);
  const visibility = new IntersectionObserver(([entry]) => {
    onScreen = Boolean(entry?.isIntersecting);
    lastTime = 0;
    if (onScreen) redraw();
  });
  visibility.observe(zone);

  const { signal } = events;
  image.addEventListener(
    "load",
    () => {
      surface?.upload();
      fallback?.upload();
      redraw();
    },
    { signal },
  );
  canvas.addEventListener(
    "webglcontextlost",
    (event) => {
      event.preventDefault();
      surface = null;
      fallback = makeFallback(fallbackCanvas, image);
      canvas.hidden = true;
      redraw();
    },
    { signal },
  );
  canvas.addEventListener(
    "webglcontextrestored",
    () => {
      surface = makeSurface(canvas, image);
      canvas.hidden = !surface;
      redraw();
    },
    { signal },
  );
  canvas.hidden = !surface;
  image.src = textureUrl;
  document.addEventListener(
    "visibilitychange",
    () => {
      lastTime = 0;
      schedule();
    },
    { signal },
  );
  motion.addEventListener("change", redraw, { signal });
  zone.addEventListener(
    "pointerdown",
    (event) => {
      if (event.button !== 0 || drag) return;
      drag = {
        pointerId: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        lat: latitude,
        lon: longitude,
        moved: false,
      };
      zone.setPointerCapture(event.pointerId);
      pauseUntil = performance.now() + 6000;
      showTooltip(undefined);
    },
    { signal },
  );
  zone.addEventListener(
    "pointermove",
    (event) => {
      if (drag?.pointerId === event.pointerId) {
        const x = event.clientX - drag.x;
        const y = event.clientY - drag.y;
        drag.moved ||= Math.abs(x) + Math.abs(y) >= 7;
        longitude = drag.lon - x * 0.0056;
        latitude = clamp(drag.lat + y * 0.0045, -1.55, 1.55);
        redraw();
      } else if (!drag) {
        const bounds = zone.getBoundingClientRect();
        const x = event.clientX - bounds.left;
        const y = event.clientY - bounds.top;
        showTooltip(pick(x, y), x, y);
      }
    },
    { signal },
  );
  zone.addEventListener(
    "pointerup",
    (event) => {
      if (drag?.pointerId !== event.pointerId) return;
      const click = !drag.moved;
      drag = null;
      if (click) {
        const bounds = zone.getBoundingClientRect();
        const place = pick(event.clientX - bounds.left, event.clientY - bounds.top);
        if (place) onPick(place.key);
      }
      redraw();
    },
    { signal },
  );
  zone.addEventListener(
    "lostpointercapture",
    () => {
      drag = null;
    },
    { signal },
  );
  zone.addEventListener("pointerleave", () => showTooltip(undefined), { signal });
  // Modified scroll keeps ordinary page scrolling available over the globe.
  zone.addEventListener(
    "wheel",
    (event) => {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      changeZoom(-event.deltaY * 0.0005);
    },
    { signal, passive: false },
  );
  resize();

  return {
    update(places: GlobeLocation[]) {
      locations = places.map((place) => ({ ...place, point: onSphere(place.lat, place.lng) }));
      const origin =
        locations.find((place) => place.label.startsWith("San Francisco,")) ?? locations[0];
      arcs = origin
        ? locations
            .filter((place) => place !== origin)
            .slice(0, 100)
            .map((place) => arcBetween(origin.point, place.point))
        : [];
      redraw();
    },
    focus(key: string) {
      selected = key;
      const place = locations.find((location) => location.key === selected);
      if (place) {
        latitude = place.lat * RAD;
        longitude = place.lng * RAD;
        pauseUntil = performance.now() + 7000;
      }
      redraw();
    },
    center(lat: number, lng: number) {
      latitude = lat * RAD;
      longitude = lng * RAD;
      selected = "";
      pauseUntil = performance.now() + 30000;
      redraw();
    },
    rotate(value: boolean) {
      autoRotate = value;
      lastTime = 0;
      schedule();
    },
    setConnections(value: boolean) {
      connections = value;
      redraw();
    },
    changeZoom,
    reset() {
      longitude = -31 * RAD;
      latitude = 18 * RAD;
      zoom = 0.97;
      selected = "";
      pauseUntil = 0;
      redraw();
    },
    destroy() {
      events.abort();
      resizeObserver.disconnect();
      visibility.disconnect();
      cancelAnimationFrame(frame);
      surface?.dispose();
    },
  };
}
