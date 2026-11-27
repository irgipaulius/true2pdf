import { writeFile } from "node:fs/promises";
import jpeg from "jpeg-js";
import { PNG } from "pngjs";
import { MAP_STOPS, tileSpan, worldPixel } from "../src/lib/slippy.ts";

const COPPER = [196, 98, 45];
const INK = [20, 34, 28];
const ACID = [228, 245, 154];

function decodeTile(buffer: Buffer) {
  if (buffer[0] === 0x89 && buffer[1] === 0x50) {
    const png = PNG.sync.read(buffer);
    return { width: png.width, height: png.height, data: png.data };
  }
  return jpeg.decode(buffer, { useTArray: true, formatAsRGBA: true });
}

function stamp(png: PNG, x: number, y: number, radius: number, color: number[]) {
  const cx = Math.round(x);
  const cy = Math.round(y);
  for (let yy = -radius; yy <= radius; yy += 1) {
    for (let xx = -radius; xx <= radius; xx += 1) {
      if (xx * xx + yy * yy > radius * radius) continue;
      const px = cx + xx;
      const py = cy + yy;
      if (px < 0 || py < 0 || px >= png.width || py >= png.height) continue;
      const index = (py * png.width + px) * 4;
      png.data[index] = color[0];
      png.data[index + 1] = color[1];
      png.data[index + 2] = color[2];
      png.data[index + 3] = 255;
    }
  }
}

function stroke(png: PNG, points: { x: number; y: number }[], radius: number, color: number[]) {
  for (let index = 1; index < points.length; index += 1) {
    const from = points[index - 1];
    const to = points[index];
    const steps = Math.max(1, Math.hypot(to.x - from.x, to.y - from.y));
    for (let step = 0; step <= steps; step += 1) {
      const t = step / steps;
      stamp(png, from.x + (to.x - from.x) * t, from.y + (to.y - from.y) * t, radius, color);
    }
  }
}

export async function stitchMap(coordinates: [number, number][], dest: string) {
  const span = tileSpan(coordinates, 9, 72);
  const png = new PNG({ width: span.width, height: span.height });
  const jobs: Promise<void>[] = [];
  for (let x = span.left; x <= span.right; x += 1) {
    for (let y = span.top; y <= span.bottom; y += 1) {
      const destX = (x - span.left) * 256;
      const destY = (y - span.top) * 256;
      jobs.push(
        (async () => {
          const url = `https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/${span.zoom}/${y}/${x}`;
          const response = await fetch(url);
          if (!response.ok) throw new Error(`tile ${response.status} ${url}`);
          const tile = decodeTile(Buffer.from(await response.arrayBuffer()));
          for (let row = 0; row < tile.height; row += 1) {
            for (let col = 0; col < tile.width; col += 1) {
              const source = (row * tile.width + col) * 4;
              const target = ((destY + row) * png.width + (destX + col)) * 4;
              png.data[target] = tile.data[source];
              png.data[target + 1] = tile.data[source + 1];
              png.data[target + 2] = tile.data[source + 2];
              png.data[target + 3] = 255;
            }
          }
        })(),
      );
    }
  }
  await Promise.all(jobs);
  const sample = coordinates.filter((_, index) => index % Math.max(1, Math.floor(coordinates.length / 180)) === 0);
  const line = sample.map(([lon, lat]) => {
    const pixel = worldPixel(lon, lat, span.zoom);
    return { x: pixel.x - span.originX, y: pixel.y - span.originY };
  });
  stroke(png, line, 7, [247, 244, 238]);
  stroke(png, line, 3, COPPER);
  for (const stop of MAP_STOPS) {
    const pixel = worldPixel(stop.lon, stop.lat, span.zoom);
    stamp(png, pixel.x - span.originX, pixel.y - span.originY, 8, INK);
    stamp(png, pixel.x - span.originX, pixel.y - span.originY, 5, ACID);
  }
  await writeFile(dest, PNG.sync.write(png));
  return { width: span.width, height: span.height, tiles: jobs.length };
}
