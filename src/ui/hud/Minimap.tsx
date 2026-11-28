"use client";
import { useEffect, useRef } from "react";
import { useScene } from "@/store/scene";
import { useUI } from "@/store/ui";
import { useGame } from "@/store/game";
import { rt } from "@/engine/runtime";
import { CITIES } from "@/world/cities";
import { getCityMap } from "@/world/builders/sceneBuilder";
import {
  baseMap,
  buildingsPois,
  drawPin,
  landmarkPois,
  worldToMap,
} from "../map/pixelMap";
import { mapContext, ownedHomes } from "../map/context";
import { getWorld } from "@/store/game";
import { getRoute } from "@/engine/route";

const VIEW = 198; // base-map pixels shown across the minimap (≈66 m)

/** Pixel-art minimap: a crop of the city's base map around the player, north up. */
export function Minimap() {
  const ref = useRef<HTMLCanvasElement>(null);
  const location = useScene((s) => s.location);
  const interior = useScene((s) => s.interior);
  const voyage = useScene((s) => s.voyage);
  const difficulty = useGame((s) => s.world?.difficulty ?? "entry");
  const open = useUI((s) => s.open);
  useEffect(() => {
    if (interior) return;
    if (voyage) {
      const id = setInterval(() => ref.current && drawSea(ref.current), 150);
      return () => clearInterval(id);
    }
    const def = CITIES[location];
    const data = getCityMap(def, difficulty);
    const base = baseMap(def, data);
    const pois = buildingsPois(def);
    const id = setInterval(() => {
      const c = ref.current;
      if (!c) return;
      const g = c.getContext("2d")!;
      const W = c.width;
      const k = W / VIEW;
      const p = worldToMap(data, rt.player.x, rt.player.z);
      g.imageSmoothingEnabled = false;
      g.fillStyle = "#2b3138";
      g.fillRect(0, 0, W, W);
      g.drawImage(
        base.canvas,
        p.x - VIEW / 2,
        p.y - VIEW / 2,
        VIEW,
        VIEW,
        0,
        0,
        W,
        W,
      );
      const toView = (x: number, z: number) => {
        const m = worldToMap(data, x, z);
        return { x: (m.x - p.x) * k + W / 2, y: (m.y - p.y) * k + W / 2 };
      };
      // Landmarks and your homes, then buildings on top
      const w = getWorld();
      const extras = w
        ? landmarkPois(def, mapContext(w, ownedHomes(w, location), location))
        : [];
      for (const poi of [...extras, ...pois]) {
        const v = toView(poi.x, poi.z);
        if (v.x < -10 || v.y < -10 || v.x > W + 10 || v.y > W + 10) continue;
        drawPin(
          g,
          poi.glyph,
          poi.color,
          v.x,
          v.y,
          poi.id.startsWith("lm:") ? 0.65 : 0.8,
        );
      }
      for (const pt of def.portals) {
        const v = toView(pt.pos[0], pt.pos[1]);
        if (v.x > 0 && v.y > 0 && v.x < W && v.y < W)
          drawPin(g, "portal", "#6a3fd0", v.x, v.y, 0.8);
      }
      if (rt.goal) {
        const v = toView(rt.goal.x, rt.goal.z);
        const gx = Math.max(8, Math.min(W - 8, v.x));
        const gy = Math.max(8, Math.min(W - 8, v.y));
        g.fillStyle = "#14181f";
        g.fillRect(gx - 5, gy - 5, 10, 10);
        g.fillStyle = "#f2c94c";
        g.fillRect(gx - 4, gy - 4, 8, 8);
        g.fillStyle = "#fff6cf";
        g.fillRect(gx - 2, gy - 2, 3, 3);
      }
      drawArrow(g, W);
      drawNorth(g, W);
    }, 150);
    return () => clearInterval(id);
  }, [location, interior, difficulty, voyage]);
  if (interior) return null;
  return (
    <button
      className="minimap"
      onClick={() => !voyage && open({ type: "map" })}
      title={voyage ? "Open sea" : "Open map (M)"}
    >
      <canvas ref={ref} width={160} height={160} />
    </button>
  );
}

/** Out between cities: open water, the route ahead and you. */
function drawSea(c: HTMLCanvasElement) {
  const g = c.getContext("2d")!;
  const W = c.width;
  const k = W / 240;
  const p = rt.player;
  const toView = (x: number, z: number) => ({
    x: (x - p.x) * k + W / 2,
    y: (z - p.z) * k + W / 2,
  });
  g.fillStyle = "#1f5674";
  g.fillRect(0, 0, W, W);
  // Pixel swell that drifts past as you move
  g.fillStyle = "#2a6a8a";
  const ox = (((-p.x * k) % 16) + 16) % 16;
  const oy = (((-p.z * k) % 16) + 16) % 16;
  for (let y = -16; y < W + 16; y += 16)
    for (let x = -16; x < W + 16; x += 16)
      g.fillRect(x + ox + ((y / 16) % 2) * 8, y + oy, 5, 2);
  const r = getRoute();
  if (r) {
    g.fillStyle = "#ffcf3f";
    let prev = toView(p.x, p.z);
    for (let i = r.idx; i < r.pts.length; i++) {
      const v = toView(r.pts[i][0], r.pts[i][1]);
      const n = Math.max(
        1,
        Math.round(Math.hypot(v.x - prev.x, v.y - prev.y) / 6),
      );
      for (let s = 1; s <= n; s += 1)
        g.fillRect(
          prev.x + ((v.x - prev.x) * s) / n - 1,
          prev.y + ((v.y - prev.y) * s) / n - 1,
          2,
          2,
        );
      prev = v;
    }
    const nx = r.pts[r.idx];
    if (nx) {
      const v = toView(nx[0], nx[1]);
      g.fillStyle = "#14181f";
      g.fillRect(
        Math.max(3, Math.min(W - 9, v.x - 4)),
        Math.max(3, Math.min(W - 9, v.y - 4)),
        8,
        8,
      );
      g.fillStyle = "#ffcf3f";
      g.fillRect(
        Math.max(4, Math.min(W - 8, v.x - 3)),
        Math.max(4, Math.min(W - 8, v.y - 3)),
        6,
        6,
      );
    }
  }
  drawArrow(g, W);
  drawNorth(g, W);
}

function drawArrow(g: CanvasRenderingContext2D, W: number) {
  // Player arrow (pixel style)
  g.save();
  g.translate(W / 2, W / 2);
  g.rotate(-rt.playerRotY + Math.PI);
  g.fillStyle = "#14181f";
  g.beginPath();
  g.moveTo(0, -10);
  g.lineTo(8, 8);
  g.lineTo(0, 4);
  g.lineTo(-8, 8);
  g.closePath();
  g.fill();
  g.fillStyle = "#e1553f";
  g.beginPath();
  g.moveTo(0, -7);
  g.lineTo(5, 5);
  g.lineTo(0, 2);
  g.lineTo(-5, 5);
  g.closePath();
  g.fill();
  g.restore();
}

function drawNorth(g: CanvasRenderingContext2D, W: number) {
  // North marker
  g.fillStyle = "rgba(20,24,31,0.75)";
  g.fillRect(W - 18, 4, 14, 14);
  g.fillStyle = "#fbf6ea";
  g.font = "800 11px 'Montserrat', 'Nunito', sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText("N", W - 11, 11.5);
}
