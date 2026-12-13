import { useEffect, useRef, useState } from "react";
import {
  Box,
  Factory,
  House,
  Map as MapIcon,
  Minus,
  Plus,
  Scan,
  Sprout,
  Store,
  Truck,
  Warehouse,
  X,
} from "lucide-react";
import { locations } from "./model";
import { limitZoom, sites, vanPosition, type CameraState } from "./view";

const icons = [Sprout, Factory, Warehouse, Store, Store, Store, House, Truck];
type Props = Omit<CameraState, "zoom" | "reset"> & { select: (i: number) => void; alert: boolean };

function Flat({ time, route, changed, zones }: Props) {
  const van = vanPosition(route, time);
  return (
    <svg className="flat" viewBox="-39 -26 78 52" preserveAspectRatio="none" aria-hidden>
      <rect x="-33" y="-21" width="66" height="43" rx="13" fill="#efd7a2" />
      <rect x="-32" y="-21" width="64" height="41" rx="13" fill="#a6cf7c" />
      <path d="M-22 -11V3H25M7 -9V15H20M7 -9H20M-5 3V12H7" stroke="#617167" strokeWidth="1.4" fill="none" />
      <path
        d="M-22 -11V3H25M7 -9V15H20M7 -9H20M-5 3V12H7"
        stroke="#fff"
        strokeWidth=".18"
        strokeDasharray=".8 1"
        fill="none"
      />
      {sites.map(([x, z], i) => (
        <rect key={i} x={x - 2.4} y={z - 1.5} width="4.8" height="3.6" rx=".6" fill={i === 1 ? "#e56742" : "#ffefbf"} />
      ))}
      {zones?.map((n, i) =>
        n ? <circle key={i} cx={-13 + (i % 6) * 3.5} cy={9 + Math.floor(i / 6) * 5} r="1" fill="#ea522f" /> : null,
      )}
      {changed.map((active, i) =>
        active ? (
          <circle
            key={i}
            cx={-13 + (i % 6) * 3.5}
            cy={9 + Math.floor(i / 6) * 5}
            r="1.4"
            stroke="#6337b0"
            strokeWidth=".4"
            fill="none"
          />
        ) : null,
      )}
      <rect x={van.x - 1} y={van.z - 0.6} width="2.2" height="1.2" fill="#2a3660" />
    </svg>
  );
}

export function Town(props: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const pins = useRef<HTMLDivElement>(null);
  const [flat, setFlat] = useState(false);
  const [lost, setLost] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [reset, setReset] = useState(0);
  const [ready, setReady] = useState(false);
  const live = useRef<CameraState>({ ...props, zoom, reset });
  const { focus, select } = props;
  const [lastFocus, remember] = useState(focus);
  if (focus !== lastFocus) {
    remember(focus);
    setZoom(focus < 0 ? 1 : focus >= 3 && focus <= 5 ? 5 : focus === 6 ? 2.6 : 3.5);
  }
  useEffect(() => {
    live.current = { ...props, zoom, reset };
  }, [props, zoom, reset]);
  useEffect(() => {
    if (flat) return;
    let destroyed = false,
      dispose: (() => void) | undefined;
    const fallback = () => {
      if (!destroyed) {
        setFlat(true);
        setLost(true);
        setReady(false);
      }
    };
    import("./world")
      .then(({ world }) => {
        if (destroyed || !canvas.current || !pins.current) return;
        dispose = world({
          canvas: canvas.current,
          pins: [...pins.current.querySelectorAll("button")],
          read: () => live.current,
          onZoom: setZoom,
          onLost: fallback,
        });
        setReady(true);
      })
      .catch(fallback);
    return () => {
      destroyed = true;
      dispose?.();
    };
  }, [flat]);
  function resetView() {
    select(-1);
    setZoom(1);
    setReset((n) => n + 1);
  }
  function pin(i: number) {
    if (focus === i) {
      resetView();
      return;
    }
    select(i);
    setReset((n) => n + 1);
  }
  const van = vanPosition(props.route, props.time);
  return (
    <div
      className="town"
      aria-label="Fictional town. Select a location to inspect."
      data-renderer={flat ? "map" : ready ? "three" : "loading"}
    >
      {flat ? (
        <Flat {...props} />
      ) : (
        <canvas
          key="island"
          tabIndex={0}
          aria-label="3D town. Drag to pan, pinch to zoom, or use the view controls."
          ref={canvas}
        />
      )}
      <div className="places" ref={pins} key={flat ? "static" : "pinned"}>
        {locations.map((loc, i) => {
          const Icon = icons[i],
            [x, z] = i === 7 ? [van.x, van.z] : sites[i];
          return (
            <button
              key={loc}
              type="button"
              className={"pin p" + i + (i === 1 && props.alert ? " signal" : "")}
              title={loc}
              aria-label={"Inspect " + loc}
              aria-pressed={focus === i}
              onClick={() => pin(i)}
              style={
                flat
                  ? {
                      left: 50 + (x / 78) * 100 + "%",
                      top: 50 + (z / 52) * 100 + (i === 7 ? 5 : i === 2 ? -5 : 0) + "%",
                      transform: "translate(-50%,-100%)",
                    }
                  : undefined
              }
              hidden={flat ? false : !ready}
            >
              <Icon size={16} />
              <span>{loc}</span>
            </button>
          );
        })}
      </div>
      <div className="view-buttons">
        <button
          type="button"
          title={flat ? "Try 3D view" : "Use lightweight map"}
          aria-label={flat ? "Try 3D view" : "Use lightweight map"}
          onClick={() => {
            setLost(false);
            setReady(false);
            setFlat(!flat);
            resetView();
          }}
        >
          {flat ? <Box /> : <MapIcon />}
          {flat ? "3D" : "2D"}
        </button>
        {!flat && (
          <>
            <button type="button" aria-label="Zoom in" onClick={() => setZoom((z) => limitZoom(z * 1.4))}>
              <Plus />
            </button>
            <button type="button" aria-label="Zoom out" onClick={() => setZoom((z) => limitZoom(z / 1.4))}>
              <Minus />
            </button>
            <button type="button" aria-label="Fit island" onClick={resetView}>
              <Scan />
            </button>
          </>
        )}
      </div>
      {focus >= 0 && (
        <button className="back-map" onClick={resetView}>
          <X size={16} />
          Whole island
        </button>
      )}
      {lost && <span className="map-note">WebGL unavailable · 2D map</span>}
      {!ready && !flat && <span className="map-note">Building your island…</span>}
    </div>
  );
}
