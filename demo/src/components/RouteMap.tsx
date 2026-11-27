import { useEffect, useRef } from "react";
import type { LineString, Summary } from "../lib/dossier";
import { noteError } from "../lib/dossier";
import { Sheet } from "./Sheet";

type Leaflet = typeof import("leaflet");

export function RouteMap({
  route,
  summary,
  onReady,
}: {
  route: LineString | null;
  summary: Summary | null;
  onReady: () => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const readyOnce = useRef(false);

  useEffect(() => {
    if (!route || !host.current) return;
    let map: import("leaflet").Map | null = null;
    let cancelled = false;
    const finish = () => {
      if (readyOnce.current) return;
      readyOnce.current = true;
      onReady();
    };
    const timer = window.setTimeout(finish, 8000);

    (async () => {
      try {
        const L: Leaflet = await import("leaflet");
        await import("leaflet/dist/leaflet.css");
        if (cancelled || !host.current) return;
        map = L.map(host.current, {
          zoomControl: false,
          attributionControl: true,
          scrollWheelZoom: false,
        });
        const tiles = L.tileLayer(
          "https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}",
          {
            attribution: "Tiles &copy; Esri",
            maxZoom: 19,
          },
        );
        tiles.addTo(map);
        const halo = L.geoJSON(route, { style: { color: "#f7f4ee", weight: 9, opacity: 0.95 } }).addTo(map);
        L.geoJSON(route, { style: { color: "#c4622d", weight: 4, opacity: 1 } }).addTo(map);
        const stops: [number, number, string][] = [
          [45.764, 4.8357, "Lyon"],
          [45.8992, 6.1294, "Annecy"],
          [45.9237, 6.8694, "Chamonix"],
        ];
        for (const [lat, lon, name] of stops) {
          L.circleMarker([lat, lon], {
            radius: 6,
            color: "#14221c",
            weight: 2,
            fillColor: "#e4f59a",
            fillOpacity: 1,
          })
            .bindTooltip(name, { permanent: true, direction: "right", className: "map-tip" })
            .addTo(map);
        }
        map.setView([45.9, 6.1], 7);
        map.whenReady(() => {
          if (cancelled || !map) return;
          map.invalidateSize();
          const bounds = halo.getBounds();
          if (bounds.isValid()) map.fitBounds(bounds, { padding: [28, 28] });
          else noteError("route bounds were empty");
          const paint = () => {
            tiles.once("load", finish);
            window.setTimeout(finish, 1200);
          };
          map.once("moveend", paint);
          window.setTimeout(paint, 400);
        });
      } catch (error) {
        noteError(error instanceof Error ? error.message : "map failed");
        finish();
      }
    })();

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      map?.remove();
    };
  }, [route, onReady]);

  const distance = summary?.distanceKm != null ? `${summary.distanceKm} km` : "—";
  const duration = summary?.durationMin != null ? `${Math.floor(summary.durationMin / 60)}h ${summary.durationMin % 60}m` : "—";

  return (
    <Sheet id="route" eyebrow="Driven line">
      <div className="map-layout">
        <div className="map-copy">
          <h2>The road, fetched, then drawn</h2>
          <p>
            {summary?.note ?? "Waiting on the router."} Tile images sit in the DOM. The copper stroke is the geometry
            OSRM returned. A Google Maps canvas would occupy this same slot.
          </p>
        </div>
        <div className="map-frame" data-print-label="Driving route">
          <div ref={host} className="map-host" />
          {!route && <div className="map-wait">Fetching the route…</div>}
        </div>
        <div className="map-meta">
          <svg className="spine" viewBox="0 0 320 64" role="img" aria-label="Schematic of the three stops">
            <path className="spine-path" d="M10 48 C 80 48, 100 16, 160 20 S 240 12, 308 18" />
            <g className="spine-stops">
              <circle cx="10" cy="48" r="4.5" />
              <circle cx="160" cy="20" r="4.5" />
              <circle cx="308" cy="18" r="4.5" />
            </g>
          </svg>
          <dl>
            <div>
              <dt>Distance</dt>
              <dd>{distance}</dd>
            </div>
            <div>
              <dt>Duration</dt>
              <dd>{duration}</dd>
            </div>
            <div>
              <dt>Points</dt>
              <dd>{route ? route.coordinates.length.toLocaleString("en-GB") : "—"}</dd>
            </div>
          </dl>
        </div>
      </div>
    </Sheet>
  );
}
