export const TILE = 256;

export function worldPixel(lon: number, lat: number, zoom: number) {
  const scale = TILE * 2 ** zoom;
  const x = ((lon + 180) / 360) * scale;
  const sine = Math.sin((lat * Math.PI) / 180);
  const y = (0.5 - Math.log((1 + sine) / (1 - sine)) / (4 * Math.PI)) * scale;
  return { x, y };
}

export function tileSpan(coordinates: [number, number][], zoom: number, padPx = 48) {
  const points = coordinates.map(([lon, lat]) => worldPixel(lon, lat, zoom));
  const minX = Math.min(...points.map((point) => point.x)) - padPx;
  const maxX = Math.max(...points.map((point) => point.x)) + padPx;
  const minY = Math.min(...points.map((point) => point.y)) - padPx;
  const maxY = Math.max(...points.map((point) => point.y)) + padPx;
  const left = Math.floor(minX / TILE);
  const right = Math.floor(maxX / TILE);
  const top = Math.floor(minY / TILE);
  const bottom = Math.floor(maxY / TILE);
  return {
    zoom,
    left,
    right,
    top,
    bottom,
    originX: left * TILE,
    originY: top * TILE,
    width: (right - left + 1) * TILE,
    height: (bottom - top + 1) * TILE,
  };
}

export const MAP_STOPS: { name: string; lon: number; lat: number }[] = [
  { name: "Lyon", lon: 4.8357, lat: 45.764 },
  { name: "Annecy", lon: 6.1294, lat: 45.8992 },
  { name: "Chamonix", lon: 6.8694, lat: 45.9237 },
];
