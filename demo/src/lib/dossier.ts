export type LegStatus = "Locked" | "Weather" | "Open" | "Window";

export type Leg = {
  time: string;
  stage: string;
  from: string;
  to: string;
  km: string;
  gain: string;
  via: string;
  status: LegStatus;
};

export type LineString = {
  type: "LineString";
  coordinates: [number, number][];
};

export type Summary = {
  live: boolean;
  distanceKm: number | null;
  durationMin: number | null;
  note: string;
};

export type WeatherDay = {
  date: string;
  label: string;
  max: number;
  min: number;
  precip: number;
  code: number;
  text: string;
};

export type Weather = {
  live: boolean;
  place: string;
  current: number;
  feels: number;
  wind: number;
  code: number;
  text: string;
  hourlyWind: number[];
  days: WeatherDay[];
};

export type Dossier = {
  route: LineString;
  summary: Summary;
  weather: Weather;
};

export const legs: Leg[] = [
  { time: "06:12", stage: "Dawn roll", from: "Lyon Part-Dieu", to: "Ambérieu", km: "48", gain: "+40 m", via: "Rail", status: "Locked" },
  { time: "07:05", stage: "Platform swap", from: "Ambérieu", to: "Culoz", km: "36", gain: "+90 m", via: "Rail", status: "Locked" },
  { time: "08:10", stage: "Lake cut", from: "Culoz", to: "Annecy", km: "52", gain: "+210 m", via: "Road", status: "Weather" },
  { time: "11:00", stage: "Old town hold", from: "Annecy", to: "Annecy", km: "—", gain: "0", via: "Foot", status: "Open" },
  { time: "13:20", stage: "Gorge climb", from: "Annecy", to: "Cluses", km: "49", gain: "+480 m", via: "Road", status: "Weather" },
  { time: "15:05", stage: "Valley floor", from: "Cluses", to: "Sallanches", km: "28", gain: "+160 m", via: "Road", status: "Locked" },
  { time: "16:40", stage: "Last pitch", from: "Sallanches", to: "Chamonix", km: "31", gain: "+390 m", via: "Road", status: "Window" },
];

const LYON: [number, number] = [4.8357, 45.764];
const ANNECY: [number, number] = [6.1294, 45.8992];
const CHAMONIX: [number, number] = [6.8694, 45.9237];

const fallbackRoute: LineString = {
  type: "LineString",
  coordinates: [LYON, ANNECY, CHAMONIX],
};

const fallbackSummary: Summary = {
  live: false,
  distanceKm: null,
  durationMin: null,
  note: "OSRM did not answer. Spine is the three waypoints only.",
};

function weatherText(code: number): string {
  if (code === 0) return "Clear";
  if (code <= 3) return "Cloudy";
  if (code <= 48) return "Fog";
  if (code <= 57) return "Drizzle";
  if (code <= 67) return "Rain";
  if (code <= 77) return "Snow";
  if (code <= 82) return "Showers";
  return "Storm";
}

function dayLabel(iso: string): string {
  return new Date(`${iso}T12:00:00`).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
}

const fallbackWeather: Weather = {
  live: false,
  place: "Chamonix",
  current: -2.4,
  feels: -6.1,
  wind: 11,
  code: 71,
  text: "Snow",
  hourlyWind: [6, 7, 8, 9, 12, 14, 18, 16, 13, 11, 9, 8, 10, 15, 17, 14, 12, 9, 8, 7, 6, 6, 8, 11],
  days: [
    { date: "2026-11-27", label: "Fri 27 Nov", max: 1, min: -6, precip: 70, code: 71, text: "Snow" },
    { date: "2026-11-28", label: "Sat 28 Nov", max: 3, min: -4, precip: 40, code: 3, text: "Cloudy" },
    { date: "2026-11-29", label: "Sun 29 Nov", max: 5, min: -3, precip: 10, code: 1, text: "Cloudy" },
    { date: "2026-11-30", label: "Mon 30 Nov", max: 2, min: -5, precip: 55, code: 61, text: "Rain" },
    { date: "2026-12-01", label: "Tue 1 Dec", max: 0, min: -7, precip: 80, code: 73, text: "Snow" },
  ],
};

async function fetchRoute(): Promise<{ route: LineString; summary: Summary }> {
  const url =
    "https://router.project-osrm.org/route/v1/driving/" +
    `${LYON.join(",")};${ANNECY.join(",")};${CHAMONIX.join(",")}` +
    "?overview=full&geometries=geojson";
  const response = await fetch(url, { signal: AbortSignal.timeout(12000) });
  if (!response.ok) throw new Error(`OSRM ${response.status}`);
  const body = (await response.json()) as {
    code?: string;
    routes?: { distance: number; duration: number; geometry: LineString }[];
  };
  const route = body.routes?.[0];
  if (!route || body.code !== "Ok") throw new Error(`OSRM ${body.code ?? "empty"}`);
  return {
    route: route.geometry,
    summary: {
      live: true,
      distanceKm: Math.round(route.distance / 1000),
      durationMin: Math.round(route.duration / 60),
      note: "Live driving line from OSRM, via Annecy.",
    },
  };
}

async function fetchWeather(): Promise<Weather> {
  const url =
    "https://api.open-meteo.com/v1/forecast?latitude=45.9237&longitude=6.8694" +
    "&current=temperature_2m,apparent_temperature,wind_speed_10m,weather_code" +
    "&hourly=wind_speed_10m&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max" +
    "&timezone=Europe%2FParis&forecast_days=5";
  const response = await fetch(url, { signal: AbortSignal.timeout(12000) });
  if (!response.ok) throw new Error(`open-meteo ${response.status}`);
  const body = (await response.json()) as {
    current: {
      temperature_2m: number;
      apparent_temperature: number;
      wind_speed_10m: number;
      weather_code: number;
    };
    hourly: { wind_speed_10m: number[] };
    daily: {
      time: string[];
      weather_code: number[];
      temperature_2m_max: number[];
      temperature_2m_min: number[];
      precipitation_probability_max: number[];
    };
  };
  return {
    live: true,
    place: "Chamonix",
    current: body.current.temperature_2m,
    feels: body.current.apparent_temperature,
    wind: body.current.wind_speed_10m,
    code: body.current.weather_code,
    text: weatherText(body.current.weather_code),
    hourlyWind: body.hourly.wind_speed_10m.slice(0, 24),
    days: body.daily.time.map((date, index) => ({
      date,
      label: dayLabel(date),
      max: body.daily.temperature_2m_max[index],
      min: body.daily.temperature_2m_min[index],
      precip: body.daily.precipitation_probability_max[index],
      code: body.daily.weather_code[index],
      text: weatherText(body.daily.weather_code[index]),
    })),
  };
}

let pending: Promise<Dossier> | null = null;

export function loadDossier(): Promise<Dossier> {
  if (!pending) {
    pending = (async () => {
      const [routeResult, weatherResult] = await Promise.allSettled([fetchRoute(), fetchWeather()]);
      return {
        route: routeResult.status === "fulfilled" ? routeResult.value.route : fallbackRoute,
        summary: routeResult.status === "fulfilled" ? routeResult.value.summary : fallbackSummary,
        weather: weatherResult.status === "fulfilled" ? weatherResult.value : fallbackWeather,
      };
    })();
  }
  return pending;
}

export function noteError(message: string) {
  if (typeof window === "undefined") return;
  window.__TRUE2PDF_ERRORS__ ??= [];
  window.__TRUE2PDF_ERRORS__.push(message);
}
