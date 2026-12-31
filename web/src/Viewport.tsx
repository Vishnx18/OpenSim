import { useEffect, useRef } from "react";
import * as T from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { SVGRenderer } from "three/examples/jsm/renderers/SVGRenderer.js";
import { ZoomIn, ZoomOut, RotateCcw } from "lucide-react";
import { dispose } from "./solids";

function renderer() {
  try {
    const gpu = new T.WebGLRenderer({ alpha: true, antialias: true });
    gpu.setPixelRatio(Math.min(devicePixelRatio, 2));
    return gpu;
  } catch {
    const fallback = new SVGRenderer();
    fallback.setPrecision(2);
    return fallback;
  }
}
const directions = {
  Iso: [0.92, 0.68, 1.45],
  Front: [0, 0, 1],
  End: [1, 0, 0],
  Top: [0, 1, 0.00001],
};
function mount(host: HTMLDivElement, triad: SVGSVGElement) {
  const draw = renderer(),
    scene = new T.Scene(),
    camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 80);
  const root = new T.Group();
  camera.position.set(0.92, 0.68, 1.45).setLength(6);
  const key = new T.DirectionalLight(0xffffff, 2);
  key.position.set(-2, 5, 4);
  const fill = new T.DirectionalLight(0xe1efff, 0.75);
  fill.position.set(4, 1, -1);
  scene.add(root, key, fill, new T.HemisphereLight(0xf6fbff, 0xe2eeff, 1.32));
  host.appendChild(draw.domElement);
  const controls = new OrbitControls(camera, draw.domElement);
  controls.enablePan = false;
  controls.minZoom = 0.4;
  controls.maxZoom = 8;
  controls.rotateSpeed = 0.8;
  controls.update();
  function render() {
    draw.render(scene, camera);
    const inverse = camera.quaternion.clone().invert();
    const axes = [
      new T.Vector3(1, 0, 0),
      new T.Vector3(0, 1, 0),
      new T.Vector3(0, 0, 1),
    ];
    axes.forEach((axis, i) => {
      const { x, y } = axis.applyQuaternion(inverse);
      const g = triad.children[i];
      g.children[0].setAttribute("x2", String(21 * x));
      g.children[0].setAttribute("y2", String(-21 * y));
      g.children[1].setAttribute("x", String(29 * x));
      g.children[1].setAttribute("y", String(-29 * y + 3));
    });
  }
  const size = new T.Vector3();
  function fit() {
    function span(axis: T.Vector3) {
      axis.applyQuaternion(camera.quaternion);
      return (
        Math.abs(axis.x) * size.x +
        Math.abs(axis.y) * size.y +
        Math.abs(axis.z) * size.z
      );
    }
    const w = span(new T.Vector3(1, 0, 0)),
      h = span(new T.Vector3(0, 1, 0));
    root.scale.setScalar(
      Math.min(
        (1.55 * camera.right) / Math.max(1e-9, w),
        1.41 / Math.max(1e-9, h),
      ),
    );
  }
  function resize() {
    const w = Math.max(1, host.clientWidth),
      h = Math.max(1, host.clientHeight);
    const aspect = w / h;
    camera.left = -aspect;
    camera.right = aspect;
    camera.updateProjectionMatrix();
    draw.setSize(w, h);
    fit();
    render();
  }
  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(host);
  controls.addEventListener("change", render);
  resize();
  return {
    show(obj: T.Group) {
      root.clear();
      const box = new T.Box3().setFromObject(obj);
      box.getSize(size);
      fit();
      obj.position.copy(box.getCenter(new T.Vector3())).negate();
      root.add(obj);
      render();
    },
    orient(name: keyof typeof directions) {
      camera.position.fromArray(directions[name]).setLength(6);
      camera.zoom = 1;
      camera.updateProjectionMatrix();
      controls.update();
      fit();
      render();
    },
    rotate(x: number, y: number) {
      const s = new T.Spherical().setFromVector3(camera.position);
      s.theta += x;
      s.phi += y;
      s.makeSafe();
      camera.position.setFromSpherical(s);
      controls.update();
    },
    zoom(factor: number) {
      camera.zoom = T.MathUtils.clamp(camera.zoom * factor, 0.4, 8);
      camera.updateProjectionMatrix();
      render();
    },
    pick(x: number, y: number) {
      const rect = host.getBoundingClientRect();
      const ray = new T.Raycaster();
      ray.setFromCamera(
        new T.Vector2(
          (2 * (x - rect.left)) / rect.width - 1,
          1 - (2 * (y - rect.top)) / rect.height,
        ),
        camera,
      );
      const hit = ray
        .intersectObject(root)
        .find((v) => v.object.userData.cells);
      return hit?.faceIndex != null
        ? hit.object.userData.cells[hit.faceIndex]
        : undefined;
    },
    close() {
      resizeObserver.disconnect();
      controls.dispose();
      if (draw instanceof T.WebGLRenderer) draw.dispose();
      draw.domElement.remove();
    },
  };
}

export function Viewport({
  object,
  pick,
}: {
  object: T.Group;
  pick: (id: number) => void;
}) {
  const host = useRef<HTMLDivElement>(null),
    axis = useRef<SVGSVGElement>(null);
  const stage = useRef<ReturnType<typeof mount> | null>(null);
  const start = useRef([0, 0]);
  useEffect(() => {
    const view = mount(host.current!, axis.current!);
    stage.current = view;
    return () => {
      view.close();
      stage.current = null;
    };
  }, []);
  useEffect(() => {
    stage.current?.show(object);
    return () => dispose(object);
  }, [object]);
  return (
    <div className="viewFrame">
      <div
        className="orbit"
        ref={host}
        tabIndex={0}
        role="application"
        aria-label="3D model. Drag or use arrow keys to rotate. Scroll or use plus and minus to zoom."
        onPointerDown={(e) => {
          start.current = [e.clientX, e.clientY];
        }}
        onClick={(e) => {
          if (
            Math.hypot(
              e.clientX - start.current[0],
              e.clientY - start.current[1],
            ) > 5
          )
            return;
          const cell = stage.current?.pick(e.clientX, e.clientY);
          if (cell != null && cell >= 0) pick(cell);
        }}
        onKeyDown={(e) => {
          const map: Record<string, [number, number]> = {
            ArrowRight: [0.16, 0],
            ArrowLeft: [-0.16, 0],
            ArrowUp: [0, -0.16],
            ArrowDown: [0, 0.16],
          };
          if (map[e.key]) {
            e.preventDefault();
            stage.current?.rotate(...map[e.key]);
          }
          if (e.key === "+" || e.key === "=") stage.current?.zoom(1.2);
          if (e.key === "-") stage.current?.zoom(1 / 1.2);
        }}
      />
      <div className="views">
        {(Object.keys(directions) as (keyof typeof directions)[]).map((v) => (
          <button key={v} onClick={() => stage.current?.orient(v)}>
            {v}
          </button>
        ))}
      </div>
      <div className="lens">
        <button
          className="icon"
          aria-label="Zoom in"
          onClick={() => stage.current?.zoom(1.25)}
        >
          <ZoomIn />
        </button>
        <button
          className="icon"
          aria-label="Zoom out"
          onClick={() => stage.current?.zoom(0.8)}
        >
          <ZoomOut />
        </button>
        <button
          className="icon"
          aria-label="Reset camera"
          onClick={() => stage.current?.orient("Iso")}
        >
          <RotateCcw />
        </button>
      </div>
      <svg
        ref={axis}
        viewBox="-36 -36 72 72"
        className="axes"
        aria-hidden="true"
      >
        {["#b44a36", "#168367", "#2355ba"].map((c, i) => (
          <g key={c}>
            <line stroke={c} strokeWidth="2" />
            <text textAnchor="middle" fill={c}>
              {"XYZ"[i]}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}
