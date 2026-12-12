import * as T from "three";
import { random } from "./model";
import { sites, vanPosition } from "./view";

export const roofs = ["#ed7454", "#ffbf37", "#488ecd"];
const milk = "#fff2d3",
  slate = "#294255",
  glass = "#448496",
  grass = "#9dce70",
  oak = "#b77544";
const palette = ["#ef7856", "#f0ac48", "#f8ebe2", "#54b4ac", "#5884ae"];
type Shape = "box" | "cone" | "ball" | "tube";
type Piece = { matrix: T.Matrix4; color: T.Color };
// Merge repeated primitives into a handful of instanced draws. Geometry
// stays local to each scene so switching to the light map frees the GPU.
class Kit {
  parts = new Map<Shape, Piece[]>();
  add(
    kind: Shape,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: string,
    rx = 0,
    ry = 0,
    rz = 0,
  ) {
    const list = this.parts.get(kind) ?? [];
    list.push({
      color: new T.Color(color),
      matrix: new T.Matrix4().compose(
        new T.Vector3(x, y, z),
        new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)),
        new T.Vector3(w, h, d),
      ),
    });
    this.parts.set(kind, list);
  }
  box(x: number, y: number, z: number, w: number, h: number, d: number, color: string, rx = 0, ry = 0, rz = 0) {
    this.add("box", x, y, z, w, h, d, color, rx, ry, rz);
  }
  build() {
    const result = new T.Group();
    const material = new T.MeshLambertMaterial({ flatShading: true });
    for (const [kind, pieces] of this.parts) {
      const geo =
        kind === "box"
          ? new T.BoxGeometry()
          : kind === "cone"
            ? new T.ConeGeometry(0.5, 1, 7)
            : kind === "tube"
              ? new T.CylinderGeometry(0.5, 0.5, 1, 12)
              : new T.IcosahedronGeometry(0.55, 0);
      const mesh = new T.InstancedMesh(geo, material, pieces.length);
      pieces.forEach(({ matrix, color }, i) => {
        mesh.setMatrixAt(i, matrix);
        mesh.setColorAt(i, color);
      });
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      result.add(mesh);
    }
    return result;
  }
}
function shore(radius: number, depth: number, height: number, color: string) {
  const path = new T.Shape();
  for (let i = 0; i < 72; i++) {
    const angle = (i * Math.PI) / 36,
      n = radius + 0.021 * Math.sin(7 * angle) + 0.015 * Math.cos(11 * angle);
    const x = Math.cos(angle),
      y = Math.sin(angle);
    const a = Math.sign(x) * Math.pow(Math.abs(x), 0.69) * 31 * n,
      b = Math.sign(y) * Math.pow(Math.abs(y), 0.69) * 21 * n;
    if (!i) path.moveTo(a, b);
    else path.lineTo(a, b);
  }
  path.closePath();
  const mesh = new T.Mesh(
    new T.ExtrudeGeometry(path, { depth, bevelSegments: 2, bevelSize: 0.26, bevelThickness: 0.22, steps: 1 }),
    new T.MeshLambertMaterial({ color }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = height - depth - 0.22;
  mesh.receiveShadow = true;
  return mesh;
}
export const homes = Array.from({ length: 12 }, (_, i) => [-13 + (i % 6) * 3.5, 9 + Math.floor(i / 6) * 5] as const);
function van(color: string) {
  const v = new Kit();
  v.box(-0.34, 0.71, 0, 1.7, 1.02, 1.06, milk);
  v.box(0.91, 0.55, 0, 0.77, 0.8, 1.05, color);
  v.box(0.97, 0.72, 0, 0.7, 0.33, 1.08, slate);
  v.box(-0.34, 0.75, 0, 1.74, 0.33, 1.09, color);
  for (const x of [-0.73, 0.84])
    for (const z of [-0.51, 0.51]) v.add("tube", x, 0.24, z, 0.46, 0.16, 0.46, slate, Math.PI / 2);
  return v.build();
}
export function makeIsland(scene: T.Scene) {
  const rand = random(375),
    land = new Kit(),
    details = new Kit();
  const box = land.box.bind(land);
  const water = new T.Mesh(new T.PlaneGeometry(400, 400), new T.MeshBasicMaterial({ color: "#58c2d3" }));
  water.rotation.x = -Math.PI / 2;
  water.position.y = -1.64;
  scene.add(
    water,
    shore(1.085, 0.05, -1.55, "#8edee0"),
    shore(1.02, 1.32, -0.52, "#f0ca87"),
    shore(0.985, 0.56, 0, grass),
  );
  for (let i = 0; i < 600; i++) {
    const x = rand(145) - 72,
      z = rand(110) - 55;
    if (Math.abs(x) < 31 && Math.abs(z) < 21) continue;
    box(x, -1.59, z, rand(18) / 10 + 0.7, 0.015, 0.12, i % 4 ? "#abe8e8" : "#e0ffff");
  }
  function tree(x: number, z: number, scale = 1) {
    const h = (1.6 + rand(19) / 10) * scale,
      c = ["#3a9667", "#358765", "#70b853", "#267864"][rand(4)];
    box(x, h * 0.25, z, 0.27, h * 0.5, 0.27, oak);
    if (rand(3)) {
      land.add("cone", x, h * 0.74, z, h * 0.67, h, h * 0.67, c);
      land.add("cone", x, h, z, h * 0.47, h * 0.79, h * 0.47, c);
    } else land.add("ball", x, h * 0.8, z, h * 0.87, h, h * 0.86, c);
    land.add("tube", x, 0.04, z, 1.7, 0.05, 1.3, "#7eb958");
  }
  function road(x: number, z: number, length: number, vertical = false) {
    const bar = (w: number, h: number, d: number, y: number, c: string, offset = 0) =>
      box(x + (vertical ? 0 : offset), y, z + (vertical ? offset : 0), vertical ? d : w, h, vertical ? w : d, c);
    bar(length, 0.08, 2.85, 0.05, "#e8dcbd");
    bar(length, 0.1, 2.35, 0.08, "#657680");
    for (let i = 1; i < length - 1; i += 2.4) bar(0.96, 0.025, 0.105, 0.14, "#f9e8be", i - length / 2);
  }
  road(-0.5, 3, 55);
  road(7, 0, 32, true);
  road(14, -9, 16);
  road(14, 15, 16);
  road(-22, -5, 17, true);
  road(-7, 11.5, 26);
  for (const [x, z] of [
    [-16, 7],
    [-14, -10],
    [23, 7],
    [-4, -13],
    [1, -15],
    [10, -17],
    [23, -6],
    [-22, 9],
    [26, -3],
    [-28, 1],
  ]) {
    for (let i = 0; i < 9; i++) tree(x + rand(58) * 0.1 - 2.9, z + rand(48) * 0.1 - 2.4);
  }
  for (let i = 0; i < 125; i++) {
    const x = rand(51) - 25,
      z = rand(35) - 17;
    if (Math.abs(x - 7) < 2 || Math.abs(z - 3) < 2) continue;
    box(x, 0.06, z, 0.23, 0.08, 0.19, i % 2 ? milk : "#f6d95c");
  }
  // Market garden, furrows, shed and rotating windmills.
  for (let i = 0; i < 3; i++) {
    const x = -25 + i * 5.4;
    box(x, 0.07, -11, 5.2, 0.1, 7.5, oak);
    for (let j = 0; j < 6; j++) box(x - 2 + j * 0.78, 0.26, -11, 0.55, 0.42, 7.2, ["#e8bc41", "#78ab3b", "#f4d552"][i]);
  }
  const rotors: T.Group[] = [];
  for (const [x, z] of [
    [-17, -16],
    [-11, -16.5],
    [1, -10],
  ]) {
    land.add("tube", x, 2.5, z, 0.4, 5, 0.4, milk);
    const blades = new Kit();
    for (let n = 0; n < 3; n++) {
      const a = (n * 2 * Math.PI) / 3;
      blades.box(-Math.sin(a) * 1.35, Math.cos(a) * 1.35, 0, 0.27, 2.7, 0.16, milk, 0, 0, a);
    }
    blades.add("ball", 0, 0, 0, 0.75, 0.75, 0.75, "#ff7338");
    const rotor = blades.build();
    rotor.position.set(x, 5, z + 0.35);
    scene.add(rotor);
    rotors.push(rotor);
  }
  // Working factory with a removable sawtooth roof.
  const covers: T.Group[] = [];
  function cover(k: Kit) {
    const roof = k.build();
    scene.add(roof);
    covers.push(roof);
  }
  box(-16, 0.2, -1, 10, 0.36, 6, "#c5b599");
  box(-16, 1.7, -3.8, 9.7, 3.3, 0.36, "#ffe4a5");
  for (let i = 0; i < 2; i++) {
    const x = -19.7 + i * 2;
    land.add("tube", x, 3.4, -4.7, 1.12, 6.8, 1.12, "#cb5940");
    for (let j = 0; j < 3; j++) land.add("tube", x, 6.5 - j, -4.7, 1.15, 0.42, 1.15, milk);
  }
  const saw = new Kit();
  for (let i = 0; i < 3; i++) {
    saw.box(-19.2 + i * 3.23, 3.55, -1, 3.58, 0.34, 6.5, "#e46743", 0, 0, 0.24);
    saw.box(-17.7 + i * 3.23, 3.56, -1, 0.16, 0.96, 6, glass);
    for (let j = 0; j < 3; j++) saw.box(-20 + i * 3.23 + j * 0.9, 1.87, 1.96, 0.68, 1.2, 0.22, glass);
  }
  saw.box(-16, 1.65, 1.8, 9.78, 3, 0.25, milk);
  for (const x of [-20.8, -11.2]) saw.box(x, 1.65, -1, 0.23, 3, 5.9, "#fdd285");
  cover(saw);
  const belt = new Kit();
  for (let i = 0; i < 2; i++) {
    box(-16, 0.8, -2 + i * 2, 8.9, 0.55, 1.1, slate);
    for (let j = 0; j < 10; j++) belt.box(-20 + j * 0.86, 1.36, -2 + i * 2, 0.58, 0.56, 0.6, roofs[(i + j) % 3]);
  }
  for (let i = 0; i < 3; i++) {
    land.add("tube", -10, 1.65, -3.9 + i * 1.45, 1.31, 3.3, 1.31, milk);
    land.add("cone", -10, 3.51, -3.9 + i * 1.45, 1.35, 0.46, 1.35, slate);
  }
  // Freight terminal.
  box(-2, 0.09, -2, 11, 0.18, 8, "#b7b8a3");
  box(-2, 1.65, -3, 8, 3, 4.7, "#dee1d4");
  box(-2, 3.25, -3, 8.7, 0.38, 5.32, "#365469");
  for (let i = 0; i < 4; i++) {
    box(-5 + 2 * i, 1.3, -0.6, 1.64, 2.16, 0.15, slate);
    box(-5 + 2 * i, 2.53, -0.5, 1.64, 0.35, 0.25, "#ffbd37");
    for (let j = 0; j < i; j++) box(-5 + j * 1.1, 0.55, 0.12 + 0.7 * i, 0.88, 0.84, 0.62, oak);
  }
  for (let i = 0; i < 3; i++) {
    const [x, z] = sites[3 + i],
      awning = roofs[i];
    const roof = new Kit();
    box(x, 0.2, z, 6, 0.35, 4.26, milk);
    box(x, 1.45, z - 1.9, 5.8, 2.7, 0.26, milk);
    roof.box(x, 2.9, z, 6.18, 0.45, 4.5, awning);
    roof.box(x, 2.1, z + 2.1, 6, 0.65, 0.75, awning, -0.28);
    for (let j = 0; j < 6; j++) {
      roof.box(x - 2.5 + j, 2.12, z + 2.1, 0.52, 0.68, 0.77, milk, -0.28);
      roof.box(x - 2.5 + j, 1.15, z + 1.86, 0.85, 1.5, 0.12, glass);
    }
    for (const side of [-1, 1]) roof.box(x + side * 2.84, 1.42, z, 0.16, 2.7, 3.92, milk);
    cover(roof);
    for (let r = 0; r < 3; r++) {
      const dz = z - 1.28 + r * 0.99;
      details.box(x, 0.77, dz, 5.4, 0.88, 0.62, oak);
      details.box(x, 1.2, dz, 5.55, 0.09, 0.7, milk);
      for (let j = 0; j < 11; j++) {
        details.box(x - 2.34 + j * 0.47, 1.56, dz, 0.35, 0.64, 0.42, roofs[(j + r) % 3]);
        details.box(x - 2.34 + j * 0.47, 1.57, dz + 0.22, 0.28, 0.22, 0.02, milk);
      }
    }
  }
  for (const [i, [x, z]] of homes.entries()) {
    const c = palette[(i * 3) % 5];
    box(x, 0.85, z, 2.5, 1.64, 2.4, milk);
    box(x - 0.49, 0.61, z + 1.22, 0.6, 1.26, 0.13, oak);
    box(x + 0.53, 0.98, z + 1.22, 0.72, 0.65, 0.12, glass);
    for (const sign of [-1, 1]) box(x, 1.98, z + sign * 0.68, 2.96, 0.27, 1.79, c, sign * 0.5);
    box(x + 0.77, 2.32, z - 0.38, 0.42, 1, 0.37, slate);
    if (i % 2 === 0) tree(x + 1.5, z - 0.6, 0.67);
  }
  // Working harbour, lighthouse and the tiny railway along the shore.
  for (let i = 0; i < 14; i++) box(-20, 0.1, 13 + i * 0.92, 2.9, 0.29, 0.86, "#c28c58");
  for (let i = 0; i < 6; i++)
    land.add("tube", -26, 0.5 + i, -5, 2.35 - i * 0.13, 1, 2.35 - i * 0.13, i % 2 ? milk : "#d8553a");
  land.add("cone", -26, 6.5, -5, 2.9, 1.2, 2.9, slate);
  for (let i = 0; i < 53; i++) box(-23 + i * 0.9, 0.09, -7, 0.29, 0.15, 1.47, oak);
  for (const dz of [-0.42, 0.42]) box(0.4, 0.19, -7 + dz, 47.7, 0.1, 0.12, slate);
  const train = new Kit();
  for (let i = 0; i < 4; i++) {
    train.box(-i * 2.78, 0.97, 0, 2.58, 1.3, 1.28, i ? milk : "#dc593b");
    train.box(-i * 2.78, 1.15, 0, 2.42, 0.48, 1.31, slate);
    train.box(-i * 2.78, 0.52, 0, 2.56, 0.23, 1.33, "#ffb932");
  }
  const rail = train.build();
  scene.add(rail);
  const boat = new Kit();
  boat.box(0, 0, 0, 3.8, 0.7, 1.4, "#ad5943");
  boat.box(0.32, 1.93, 0, 0.12, 4, 0.12, slate);
  for (let j = 0; j < 10; j++) boat.box(-0.7 + j * 0.1, 0.66 + j * 0.33, 0, 1.93 - 0.19 * j, 0.36, 0.125, milk);
  const sail = boat.build();
  scene.add(sail);
  const vans = roofs.map((col) => {
    const v = van(col);
    scene.add(v);
    return v;
  });
  const parcels = belt.build();
  scene.add(parcels);
  const inside = details.build();
  scene.add(land.build(), inside);
  const ghost = homes.map(([x, z]) => {
    const ring = new T.Mesh(
      new T.RingGeometry(1.56, 1.85, 20),
      new T.MeshBasicMaterial({ color: "#744ad2", side: T.DoubleSide, transparent: true, opacity: 0.76 }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, 0.23, z);
    scene.add(ring);
    return ring;
  });
  const alerts = new T.InstancedMesh(
    new T.IcosahedronGeometry(0.44, 1),
    new T.MeshBasicMaterial({ color: "#ff4224" }),
    homes.length,
  );
  alerts.frustumCulled = false;
  scene.add(alerts);
  const transform = new T.Matrix4();
  return {
    update(t: number, focus: number, elapsed: number, changed: boolean[], zones?: number[]) {
      parcels.visible = focus === 1;
      parcels.position.x = ((t * 0.27) % 0.86) - 0.43;
      let count = 0;
      homes.forEach(([x, z], i) => {
        if (!zones?.[i]) return;
        const size = 1 + Math.min(1, zones[i] / 30);
        alerts.setMatrixAt(
          count++,
          transform.makeScale(size, size, size).setPosition(x, 3.7 + Math.sin(elapsed * 2 + i) * 0.15, z),
        );
      });
      alerts.count = count;
      alerts.instanceMatrix.needsUpdate = true;
      covers.forEach((group, i) => (group.visible = focus !== (i === 0 ? 1 : i + 2)));
      inside.visible = focus === 1 || (focus >= 3 && focus <= 5);
      rotors.forEach((r, i) => (r.rotation.z = i + elapsed * 0.63));
      sail.position.set(-25 + Math.sin(elapsed * 0.17) * 2, -1.19, 22 + Math.cos(elapsed * 0.17) * 2);
      sail.rotation.y = Math.cos(elapsed * 0.17) * 0.6;
      rail.position.set(5 - 17 * Math.cos(t * 0.035), 0, -7);
      vans.forEach((van, i) => {
        const p = vanPosition(i, t);
        van.position.set(p.x, 0.18, p.z + 0.28 * (i - 1));
        van.rotation.y = p.angle;
      });
      ghost.forEach((r, i) => (r.visible = !!changed[i]));
    },
  };
}
