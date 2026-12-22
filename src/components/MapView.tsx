import { useEffect, useRef } from "react";
import maplibregl from "maplibre-gl";
import type { Observation } from "../types";

interface Props { observations: Observation[]; compact?: boolean; onSelect?: (item: Observation) => void; }
export default function MapView({ observations, compact = false, onSelect }: Props) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<maplibregl.Map | null>(null);
  const markers = useRef<maplibregl.Marker[]>([]);

  useEffect(() => {
    if (!container.current || map.current) return;
    map.current = new maplibregl.Map({
      container: container.current,
      style: {
        version: 8,
        sources: { osm: { type: "raster", tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"], tileSize: 256, attribution: "© OpenStreetMap contributors" } },
        layers: [{ id: "osm", type: "raster", source: "osm" }]
      },
      center: [8.6, 9.0], zoom: 4.6
    });
    map.current.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
    // Map containers change size across the mobile/desktop breakpoints and when
    // panels open. Keep the WebGL canvas in sync with its actual layout box.
    const resizeObserver = new ResizeObserver(() => map.current?.resize());
    resizeObserver.observe(container.current);
    map.current.once("load", () => map.current?.resize());
    return () => {
      resizeObserver.disconnect();
      map.current?.remove();
      map.current = null;
    };
  }, []);

  useEffect(() => {
    if (!map.current) return;
    markers.current.forEach(marker => marker.remove());
    markers.current = observations.filter((item): item is Observation & { lat: number; lng: number } => typeof item.lat === "number" && typeof item.lng === "number" && Number.isFinite(item.lat) && Number.isFinite(item.lng)).map(item => {
      const el = document.createElement("button");
      el.className = "map-marker map-marker-" + item.severity.toLowerCase();
      el.type = "button";
      el.setAttribute("aria-label", item.title);
      el.innerHTML = '<span></span>';
      el.addEventListener("click", () => onSelect?.(item));
      return new maplibregl.Marker({ element: el }).setLngLat([item.lng, item.lat]).addTo(map.current!);
    });
  }, [observations, onSelect]);

  return <div ref={container} className={compact ? "map-canvas map-compact" : "map-canvas"} />;
}