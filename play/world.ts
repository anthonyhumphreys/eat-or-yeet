import * as T from "three";
import { makeIsland } from "./island";
import { sites, vanPosition, limitZoom, type ViewArgs } from "./view";

export function world({ canvas, pins, read, onZoom, onLost }: ViewArgs) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: "low-power" });
  const scene = new T.Scene();
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 400);
  const hemi = new T.HemisphereLight(0xfffcf0, 0xc2ae99, 1.85);
  const sun = new T.DirectionalLight(0xfff1cd, 2.05);
  sun.position.set(-34, 56, 20);
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, { left: -44, right: 44, top: 38, bottom: -38, near: 2, far: 133 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.normalBias = 0.08;
  sun.shadow.bias = -0.0006;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  scene.add(hemi, sun);
  const island = makeIsland(scene);
  const anchor = new T.Vector3(),
    dest = new T.Vector3(),
    shift = new T.Vector3(),
    projected = new T.Vector3();
  const offset = new T.Vector3(27, 84, 96);
  const right = new T.Vector3(offset.z, 0, -offset.x).normalize();
  const down = new T.Vector3(-right.z, 0, right.x).multiplyScalar(offset.length() / offset.y);
  const pointers = new Map<number, { x: number; y: number }>();
  let w = 1,
    h = 1,
    span = 80,
    scale = 1,
    oldFocus = -2,
    reset = -1,
    frame = 0,
    prev = 0,
    slow = 0;
  const start = performance.now();
  const small = matchMedia("(pointer: coarse)").matches;
  let resolution = Math.min(devicePixelRatio, small ? 1.35 : 1.7);
  function resize() {
    w = Math.max(1, canvas.clientWidth);
    h = Math.max(1, canvas.clientHeight);
    renderer.setPixelRatio(resolution);
    renderer.setSize(w, h, false);
    span = Math.max(76, (47 * w) / h);
    camera.left = -span * 0.5;
    camera.right = span * 0.5;
    camera.top = (span * 0.5 * h) / w;
    camera.bottom = -camera.top;
    camera.updateProjectionMatrix();
    renderer.shadowMap.needsUpdate = true;
  }
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();
  const events = new AbortController();
  const { signal } = events;
  canvas.addEventListener(
    "webglcontextlost",
    (e) => {
      e.preventDefault();
      onLost();
    },
    { signal },
  );
  canvas.addEventListener(
    "pointerdown",
    (e) => {
      canvas.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    },
    { signal },
  );
  const drop = (e: PointerEvent) => pointers.delete(e.pointerId);
  canvas.addEventListener("pointerup", drop, { signal });
  canvas.addEventListener("pointercancel", drop, { signal });
  canvas.addEventListener(
    "pointermove",
    (e) => {
      const p = pointers.get(e.pointerId);
      if (!p) return;
      const other = [...pointers.values()].find((o) => o !== p);
      if (other) {
        const dist = Math.hypot(p.x - other.x, p.y - other.y);
        if (dist > 4) onZoom(limitZoom((read().zoom * Math.hypot(e.clientX - other.x, e.clientY - other.y)) / dist));
      } else {
        const units = span / (scale * w);
        shift.addScaledVector(right, (p.x - e.clientX) * units).addScaledVector(down, (p.y - e.clientY) * units);
        shift.x = T.MathUtils.clamp(shift.x, -31 - dest.x, 31 - dest.x);
        shift.z = T.MathUtils.clamp(shift.z, -20 - dest.z, 20 - dest.z);
      }
      p.x = e.clientX;
      p.y = e.clientY;
    },
    { signal },
  );
  canvas.addEventListener(
    "wheel",
    (e) => {
      if (e.ctrlKey || e.metaKey || e.shiftKey || document.activeElement === canvas) {
        e.preventDefault();
        onZoom(limitZoom(read().zoom * Math.exp(-e.deltaY * 0.002)));
      }
    },
    { signal, passive: false },
  );
  let lastView: ReturnType<typeof read> | undefined;
  function render(now: number) {
    frame = requestAnimationFrame(render);
    const s = read(),
      delta = now - prev;
    if (document.hidden || delta < (s.paused && !pointers.size ? 48 : small ? 30 : 14)) return;
    prev = now;
    if (!s.paused && delta > 49 && delta < 300 && !s.reduced && resolution > 1) {
      if (++slow > 24) {
        resolution = Math.max(1, resolution - 0.35);
        resize();
        slow = 0;
      }
    }
    const { focus, time, route } = s;
    const van = vanPosition(route, time);
    if (
      s.reduced &&
      s.paused &&
      !pointers.size &&
      !renderer.shadowMap.needsUpdate &&
      lastView === s &&
      anchor.equals(projected.copy(dest).add(shift))
    )
      return;
    lastView = s;
    if (oldFocus !== focus || s.reset !== reset) {
      shift.setScalar(0);
      oldFocus = focus;
      reset = s.reset;
      renderer.shadowMap.needsUpdate = true;
    }
    if (focus === 7) dest.set(van.x, 0.65, van.z);
    else if (focus >= 0) dest.set(sites[focus][0], 1.25, sites[focus][1]);
    else dest.set(0, 1, 0);
    const ease = s.reduced ? 1 : 1 - Math.exp(-delta / 145);
    anchor.lerp(projected.copy(dest).add(shift), ease);
    scale += (s.zoom - scale) * ease;
    camera.zoom = scale;
    camera.updateProjectionMatrix();
    camera.position.copy(anchor).add(offset);
    camera.lookAt(anchor);
    camera.updateMatrixWorld();
    island.update(time, focus, s.reduced ? 0 : (now - start) / 1000, s.changed, s.zones);
    sun.color.setRGB(1, 0.91 - (0.22 * Math.abs(time - 210)) / 270, 0.79 - (0.26 * Math.abs(time - 210)) / 270);
    for (const [i, pin] of pins.entries()) {
      const [x, z] = i === 7 ? [van.x, van.z] : sites[i];
      projected.set(x, i === 7 ? 1.45 : i === 1 ? 5 : 3.3, z).project(camera);
      let left = (0.5 + projected.x / 2) * w,
        top = (0.5 - projected.y / 2) * h;
      if (focus === -1 && w < 510) {
        if (i === 0 || i === 1) left -= 10;
        if (i === 0 || i === 2) top -= 6;
        if (i === 6) top += 16;
        if (i === 7) top += 8;
      }
      const show = (focus === -1 || focus === i) && left > 10 && left < w - 10 && top > 10 && top < h - 8;
      pin.hidden = !show;
      if (show)
        pin.style.transform = "translate(" + left.toFixed(1) + "px," + top.toFixed(1) + "px) translate(-50%,-100%)";
    }
    renderer.render(scene, camera);
  }
  render(performance.now());
  return () => {
    cancelAnimationFrame(frame);
    observer.disconnect();
    events.abort();
    scene.traverse((o) => {
      if (o instanceof T.Mesh) {
        o.geometry.dispose();
        o.material.dispose();
        if (o instanceof T.InstancedMesh) o.dispose();
      }
    });
    sun.shadow.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  };
}
