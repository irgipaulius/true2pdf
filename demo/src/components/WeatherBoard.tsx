import { useEffect, useRef } from "react";
import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from "recharts";
import type { Weather } from "../lib/dossier";
import { Sheet } from "./Sheet";

export function WeatherBoard({ weather, onSpark }: { weather: Weather | null; onSpark: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const sparked = useRef(false);

  useEffect(() => {
    const node = canvas.current;
    if (!node || !weather) return;
    const context = node.getContext("2d");
    if (!context) return;
    const values = weather.hourlyWind;
    const width = node.width;
    const height = node.height;
    context.clearRect(0, 0, width, height);
    const max = Math.max(...values, 1);
    context.beginPath();
    values.forEach((value, index) => {
      const x = (index / (values.length - 1)) * (width - 8) + 4;
      const y = height - 8 - (value / max) * (height - 16);
      if (index === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
    });
    context.strokeStyle = "#1f6b4a";
    context.lineWidth = 2;
    context.stroke();
    context.lineTo(width - 4, height - 4);
    context.lineTo(4, height - 4);
    context.closePath();
    context.fillStyle = "rgba(31, 107, 74, 0.16)";
    context.fill();
    if (!sparked.current) {
      sparked.current = true;
      onSpark();
    }
  }, [weather, onSpark]);

  return (
    <Sheet id="weather" eyebrow="Valley weather">
      <div className="section-title">
        <h2>{weather ? `${weather.place}, fetched before paint` : "Asking open-meteo"}</h2>
        <p>
          Numbers come from{" "}
          <a href="https://open-meteo.com/">open-meteo.com</a>. The chart is Recharts SVG. The wind trace is a 2D
          canvas. Both are ordinary npm libraries.
        </p>
      </div>
      {weather && (
        <>
          {!weather.live && <p className="fallback-note">Live fetch failed. Sample snow day is on the page.</p>}
          <div className="wx-now">
            <div>
              <span>Now</span>
              <strong>
                {weather.current.toFixed(1)}°<small>{weather.text}</small>
              </strong>
            </div>
            <div>
              <span>Feels</span>
              <strong>{weather.feels.toFixed(1)}°</strong>
            </div>
            <div>
              <span>Wind</span>
              <strong>
                {weather.wind.toFixed(0)}
                <small>km/h</small>
              </strong>
            </div>
            <div className="wx-spark" data-print-raster="spark" data-print-label="Hourly wind">
              <span>Next 24h wind</span>
              <canvas ref={canvas} width={280} height={64} />
            </div>
          </div>
          <div className="wx-chart">
            <AreaChart width={640} height={188} data={weather.days} margin={{ top: 12, right: 12, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="tempMax" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#c4622d" stopOpacity={0.45} />
                  <stop offset="100%" stopColor="#c4622d" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke="rgba(20,34,28,0.12)" vertical={false} />
              <XAxis dataKey="label" interval={0} tick={{ fontSize: 11, fill: "#14221c", fontFamily: "Outfit Variable" }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 11, fill: "#14221c", fontFamily: "Outfit Variable" }} axisLine={false} tickLine={false} width={32} />
              <Area type="monotone" dataKey="max" stroke="#c4622d" fill="url(#tempMax)" strokeWidth={2.25} name="Max" />
              <Area type="monotone" dataKey="min" stroke="#1f6b4a" fill="none" strokeWidth={1.6} name="Min" />
            </AreaChart>
          </div>
          <ul className="wx-days">
            {weather.days.map((day) => (
              <li key={day.date}>
                <b>{day.label}</b>
                <em>{day.text}</em>
                <span>
                  {Math.round(day.max)}° / {Math.round(day.min)}°
                </span>
                <span>{day.precip}% wet</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </Sheet>
  );
}
