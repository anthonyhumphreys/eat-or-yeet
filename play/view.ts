import { trip } from "./engine";
// One representative building per district. Coordinates are shared by the
// camera, buttons and vehicles. Positive Z faces the player.
export const sites = [
  [-22, -11],
  [-16, 0],
  [-2, -2],
  [14, -12],
  [20, 0],
  [14, 12],
  [-5, 12],
] as const;
export function vanPosition(route: number, t: number) {
  const initial = trip(route, 0);
  const wave = Math.max(0, Math.min(8, Math.floor((t - initial.left) / 40)));
  const { left, arrived } = trip(route, wave);
  const p = Math.min(1, Math.max(0, (t - left) / (arrived - left)));
  const endX = sites[route + 3][0],
    endZ = sites[route + 3][1] + 3;
  const from = -2 - route * 2.9,
    turn = 7 - from;
  const length = endX - from + Math.abs(endZ - 3),
    d = length * p;
  if (d < turn) return { x: from + d, z: 3, angle: 0, wave };
  if (d < turn + Math.abs(endZ - 3))
    return { x: 7, z: 3 + Math.sign(endZ - 3) * (d - turn), angle: route === 0 ? Math.PI / 2 : -Math.PI / 2, wave };
  return { x: endX - (1 - p) * length, z: endZ, angle: 0, wave };
}
export type CameraState = {
  time: number;
  focus: number;
  route: number;
  zoom: number;
  reset: number;
  changed: boolean[];
  zones?: number[];
  reduced: boolean;
  paused: boolean;
};
export type ViewArgs = {
  canvas: HTMLCanvasElement;
  pins: HTMLButtonElement[];
  read: () => CameraState;
  onZoom: (z: number) => void;
  onLost: () => void;
};
export const limitZoom = (n: number) => Math.min(6, Math.max(0.72, n));
