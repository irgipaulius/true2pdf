import { useCallback, useEffect, useMemo, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { legs, loadDossier, type Dossier as DossierData, type LineString } from "../lib/dossier";
import { MAP_STOPS, TILE, tileSpan, worldPixel } from "../lib/slippy";

const OSM = "https://www.openstreetmap.org/#map=9/45.85/5.85";

function useReady() {
  const [bits, setBits] = useState<Record<string, boolean>>({});
  const mark = useCallback((key: string) => {
    setBits((current) => (current[key] ? current : { ...current, [key]: true }));
  }, []);
  useEffect(() => {
    const ready = ["fonts", "route", "weather", "map", "knot", "spark"].every((key) => bits[key]);
    document.body.dataset.ready = Object.keys(bits).filter((key) => bits[key]).join(",");
    if (ready) window.__TRUE2PDF_READY__ = true;
  }, [bits]);
  return mark;
}

function SlippyMap({ route }: { route: LineString }) {
  const zoom = 9;
  const span = useMemo(() => tileSpan(route.coordinates, zoom, 80), [route]);
  const tiles = [];
  for (let x = span.left; x <= span.right; x += 1) {
    for (let y = span.top; y <= span.bottom; y += 1) {
      tiles.push({ x, y });
    }
  }
  const line = route.coordinates
    .filter((_, index) => index % Math.max(1, Math.floor(route.coordinates.length / 160)) === 0)
    .map(([lon, lat]) => {
      const pixel = worldPixel(lon, lat, zoom);
      return `${pixel.x - span.originX},${pixel.y - span.originY}`;
    })
    .join(" ");
  return (
    <div className="map-frame">
      <div className="map-mosaic" style={{ width: span.width, height: span.height }}>
        {tiles.map((tile) => (
          <img
            key={`${tile.x}-${tile.y}`}
            alt=""
            width={TILE}
            height={TILE}
            style={{ left: (tile.x - span.left) * TILE, top: (tile.y - span.top) * TILE }}
            src={`/esri/${zoom}/${tile.y}/${tile.x}`}
          />
        ))}
        <svg className="map-route" width={span.width} height={span.height}>
          <polyline points={line} fill="none" stroke="#f7f4ee" strokeWidth="9" strokeLinejoin="round" strokeLinecap="round" />
          <polyline points={line} fill="none" stroke="#c4622d" strokeWidth="4" strokeLinejoin="round" strokeLinecap="round" />
          {MAP_STOPS.map((stop) => {
            const pixel = worldPixel(stop.lon, stop.lat, zoom);
            return <circle key={stop.name} cx={pixel.x - span.originX} cy={pixel.y - span.originY} r="6" fill="#e4f59a" stroke="#14221c" strokeWidth="2" />;
          })}
        </svg>
      </div>
    </div>
  );
}

function Knot({ onReady }: { onReady: () => void }) {
  useEffect(() => {
    const canvas = document.querySelector<HTMLCanvasElement>("#knot");
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;
    const width = canvas.width;
    const height = canvas.height;
    context.fillStyle = "#e7e1d6";
    context.fillRect(0, 0, width, height);
    context.translate(width / 2, height / 2);
    context.lineCap = "round";
    context.lineJoin = "round";
    for (let ring = 0; ring < 3; ring += 1) {
      context.beginPath();
      for (let step = 0; step <= 240; step += 1) {
        const t = (step / 240) * Math.PI * 4;
        const x = Math.cos(t) * (150 + ring * 18) + Math.cos(t * 3) * 46;
        const y = Math.sin(t * 2) * (120 + ring * 10);
        if (step === 0) context.moveTo(x, y);
        else context.lineTo(x, y);
      }
      context.strokeStyle = ring === 1 ? "#8d3e18" : "#c4622d";
      context.lineWidth = ring === 1 ? 28 : 18;
      context.stroke();
    }
    context.beginPath();
    context.ellipse(0, 210, 150, 28, 0, 0, Math.PI * 2);
    context.fillStyle = "#14221c";
    context.fill();
    onReady();
  }, [onReady]);
  return <canvas id="knot" width={900} height={1200} />;
}

function Spark({ values, onReady }: { values: number[]; onReady: () => void }) {
  useEffect(() => {
    const canvas = document.querySelector<HTMLCanvasElement>("#spark");
    const context = canvas?.getContext("2d");
    if (!canvas || !context || values.length < 2) return;
    const max = Math.max(...values, 1);
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.beginPath();
    values.forEach((value, index) => {
      const x = (index / (values.length - 1)) * (canvas.width - 8) + 4;
      const y = canvas.height - 6 - (value / max) * (canvas.height - 12);
      if (index === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
    });
    context.strokeStyle = "#1f6b4a";
    context.lineWidth = 2;
    context.stroke();
    onReady();
  }, [values, onReady]);
  return <canvas id="spark" width={280} height={64} />;
}

function Chart({ days }: { days: DossierData["weather"]["days"] }) {
  const width = 680;
  const height = 180;
  const max = Math.max(...days.map((day) => day.max), 1);
  const min = Math.min(...days.map((day) => day.min), 0);
  const x = (index: number) => 36 + (index / Math.max(1, days.length - 1)) * (width - 52);
  const y = (value: number) => 16 + ((max - value) / (max - min || 1)) * (height - 40);
  const path = (key: "max" | "min") => days.map((day, index) => `${index === 0 ? "M" : "L"} ${x(index)} ${y(day[key])}`).join(" ");
  return (
    <svg className="chart" width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
      {days.map((day, index) => (
        <text key={day.date} x={x(index)} y={height - 6} textAnchor="middle" fontSize="11" fill="#14221c">
          {day.label}
        </text>
      ))}
      <path d={path("max")} fill="none" stroke="#c4622d" strokeWidth="2.5" />
      <path d={path("min")} fill="none" stroke="#1f6b4a" strokeWidth="1.6" />
    </svg>
  );
}

export function Dossier() {
  const mark = useReady();
  const markMap = useCallback(() => mark("map"), [mark]);
  const markKnot = useCallback(() => mark("knot"), [mark]);
  const markSpark = useCallback(() => mark("spark"), [mark]);
  const [data, setData] = useState<DossierData | null>(null);
  useEffect(() => {
    document.fonts.ready.then(() => mark("fonts"));
    loadDossier().then((next) => {
      setData(next);
      mark("route");
      mark("weather");
    });
  }, [mark]);

  const summary = data?.summary;
  const distance = summary?.distanceKm != null ? `${summary.distanceKm} km` : "—";
  const hours = summary?.durationMin != null ? `${Math.floor(summary.durationMin / 60)}h ${summary.durationMin % 60}m` : "—";

  return (
    <main id="dossier">
      <section className="sheet cover">
        <div className="cover-inner">
          <p className="kicker">Field dossier 06 · One weather window</p>
          <h1>
            <span>North</span>
            <span>bound</span>
          </h1>
          <p className="lede">
            Lyon Part-Dieu to Chamonix before the valley closes. This copy obeys html2canvas: hex and rgba only, no
            masks, no blend modes, no conic gradients, no WebGL.
          </p>
          <dl className="facts">
            <div><dt>Driven spine</dt><dd>{distance}</dd></div>
            <div><dt>Planned gain</dt><dd>+1,370 m</dd></div>
            <div><dt>Wheels down</dt><dd>06:12</dd></div>
            <div><dt>OSRM time</dt><dd>{hours}</dd></div>
          </dl>
          <div className="cover-foot">
            <div>
              <p>Lyon → Annecy → Chamonix</p>
              <p className="cover-note">{summary?.note ?? "Asking OSRM for the driving line."}</p>
            </div>
            <a className="cover-qr" href={OSM}>
              <QRCodeSVG value={OSM} size={72} bgColor="#101a16" fgColor="#f4f1ea" />
              <span>Open the valley</span>
            </a>
          </div>
        </div>
      </section>

      <section className="sheet">
        <header className="head"><span>Northbound</span><span>Stage card</span><span>Dossier 06</span></header>
        <h2>The day, stage by stage</h2>
        <p className="lede">The shadcn table was restyled in plain CSS. Tailwind’s oklab colors are what killed the first attempt.</p>
        <div className="card" style={{ marginTop: 18 }}>
          <div className="card-bar"><span>Planned legs</span><span>Gain is editorial</span></div>
          <table>
            <thead>
              <tr>{["Time", "Stage", "From", "To", "Km", "Gain", "Via", "Status"].map((label) => <th key={label}>{label}</th>)}</tr>
            </thead>
            <tbody>
              {legs.map((leg) => (
                <tr key={leg.stage}>
                  <td>{leg.time}</td><td>{leg.stage}</td><td>{leg.from}</td><td>{leg.to}</td>
                  <td>{leg.km}</td><td>{leg.gain}</td><td>{leg.via}</td>
                  <td><span className={`badge badge-${leg.status.toLowerCase()}`}>{leg.status}</span></td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr><td colSpan={4}>Seven stages · depart Part-Dieu</td><td>244</td><td>+1,370 m</td><td colSpan={2}>Window 16:40</td></tr>
            </tfoot>
            <caption>Status chips are DOM here, and pixels in the PDF.</caption>
          </table>
        </div>
      </section>

      <section className="sheet">
        <header className="head"><span>Northbound</span><span>Driven line</span><span>Dossier 06</span></header>
        <h2>The road, fetched, then drawn</h2>
        <p className="lede">
          Tiles are proxied to the same origin. html2canvas cannot read Esri’s pixels across origins. {summary?.note}
        </p>
        {data ? <SlippyMap route={data.route} /> : <div className="map-frame" />}
        <MapReady count={data ? 1 : 0} onReady={markMap} />
        <dl className="map-stats">
          <div><dt>Distance</dt><dd>{distance}</dd></div>
          <div><dt>Duration</dt><dd>{hours}</dd></div>
          <div><dt>Points</dt><dd>{data ? data.route.coordinates.length.toLocaleString("en-GB") : "—"}</dd></div>
        </dl>
      </section>

      <section className="sheet">
        <header className="head"><span>Northbound</span><span>Valley weather</span><span>Dossier 06</span></header>
        <h2>{data ? `${data.weather.place}, fetched before paint` : "Asking open-meteo"}</h2>
        <p className="lede">
          Numbers come from <a href="https://open-meteo.com/">open-meteo.com</a>. The chart is hand-drawn SVG, because
          pulling Recharts back in drags a stylesheet this parser may not survive.
        </p>
        {data && (
          <>
            <div className="wx-now">
              <div><span>Now</span><strong>{data.weather.current.toFixed(1)}°<small>{data.weather.text}</small></strong></div>
              <div><span>Feels</span><strong>{data.weather.feels.toFixed(1)}°</strong></div>
              <div><span>Wind</span><strong>{data.weather.wind.toFixed(0)}<small>km/h</small></strong></div>
              <div>
                <span>Next 24h wind</span>
                <Spark values={data.weather.hourlyWind} onReady={markSpark} />
              </div>
            </div>
            <Chart days={data.weather.days} />
            <ul className="days">
              {data.weather.days.map((day) => (
                <li key={day.date}>
                  <b>{day.label}</b><em>{day.text}</em>
                  <span>{Math.round(day.max)}° / {Math.round(day.min)}°</span>
                  <span>{day.precip}% wet</span>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      <section className="sheet">
        <header className="head"><span>Northbound</span><span>Object study</span><span>Dossier 06</span></header>
        <div className="object">
          <div className="object-copy">
            <h2>A knot, redrawn flat</h2>
            <p>three.js cannot be copied out of a WebGL buffer by html2canvas. This is a 2D canvas painting of the same copper study.</p>
            <ol>
              <li>Copper strokes, three passes</li>
              <li>No metalness, no lights</li>
              <li>Ink plinth as an ellipse</li>
            </ol>
            <p className="caption">Study 04 · 2D stand-in</p>
          </div>
          <div className="object-stage"><Knot onReady={markKnot} /></div>
        </div>
      </section>

      <section className="sheet">
        <header className="head"><span>Northbound</span><span>Warrant</span><span>Dossier 06</span></header>
        <h2>Print-shop CSS, reduced</h2>
        <p className="lede">Perforation is a column of dots. The seal is two radial gradients. mix-blend-mode and conic-gradient are gone.</p>
        <article className="ticket">
          <div className="stub">
            <b>06</b><strong>NB</strong><em>Lyon → Chamonix</em><span>16:40 window</span>
          </div>
          <div className="holes" aria-hidden="true">{Array.from({ length: 8 }, (_, index) => <i key={index} />)}</div>
          <div className="main">
            <div className="ticket-top">
              <div><span>Bearer</span><strong>Mara Keller</strong></div>
              <div><span>Board</span><strong>RIDGE-441</strong></div>
              <div><span>Hold</span><strong>Argentière</strong></div>
            </div>
            <p>Present this warrant at the Sallanches split if the gorge is timed. The type is real text until this library flattens it.</p>
            <div className="ticket-row">
              <div className="seal" />
              <div className="ribbon">CLEARED</div>
              <QRCodeSVG value="https://www.openstreetmap.org/#map=13/45.9237/6.8694" size={64} />
            </div>
          </div>
        </article>
        <div className="lab">
          <div className="swatch"><i className="dot dot-a" /><i className="dot dot-b" /><span>opacity, not blend</span></div>
          <div className="swatch gauge"><b>72%</b><span>linear split</span></div>
          <div className="swatch security"><span>NORTHBOUND NORTHBOUND NORTHBOUND</span></div>
        </div>
      </section>

      <section className="sheet">
        <header className="head"><span>Northbound</span><span>Dispatch capture</span><span>Dossier 06</span></header>
        <h2>Looks like a screenshot. It is still HTML.</h2>
        <p className="lede">The window is DOM. After html2canvas it becomes one bitmap, so the sentence will not select.</p>
        <div className="device">
          <div className="device-bar">
            <span className="traffic"><i /><i /><i /></span>
            <span className="url">ridge.app/dispatch/441</span>
            <span>14:32</span>
          </div>
          <div className="device-body">
            <aside>
              <p>Live boards</p>
              <ul>
                <li className="is-current"><b>RIDGE-441</b> <span>Mara Keller</span><br /><em>Live</em> <small>Argentière</small></li>
                <li><b>RIDGE-438</b> <span>Jonas Pell</span><br /><em>Hold</em> <small>Cluses</small></li>
                <li><b>RIDGE-412</b> <span>Iva Sen</span><br /><em>Done</em> <small>Annecy</small></li>
              </ul>
            </aside>
            <div className="thread">
              <header><h3>Argentière window</h3><span>Today</span></header>
              <blockquote>Mara Keller confirms the Argentière window holds at <mark>14:40</mark>. The gorge is open.</blockquote>
              <a href="https://www.openstreetmap.org/#map=14/45.984/6.928">Open the Argentière pin on OpenStreetMap</a>
              <div className="pills"><span>Was selectable</span><span>Linked</span><span>Now a bitmap</span></div>
            </div>
          </div>
        </div>
      </section>

      <section className="sheet">
        <header className="head"><span>Northbound</span><span>Colophon</span><span>Dossier 06</span></header>
        <h2>Haversine, without KaTeX</h2>
        <p className="lede">KaTeX’s stylesheet is another pile of CSS this parser does not promise to understand, so the formula is set by hand.</p>
        <div className="formula">d = 2r arcsin( √( sin²(Δφ/2) + cos φ₁ cos φ₂ sin²(Δλ/2) ) )</div>
        <pre className="code">
          <span className="tok-k">@page</span> {"{ size: "}<span className="tok-s">A4</span>{"; margin: "}<span className="tok-s">0</span>{"; }"}
          {"\n"}html2canvas {"{ colors: "}<span className="tok-s">rgb, rgba, hsl</span>{"; }"}
        </pre>
        <div className="columns">
          <p>Fraunces and Outfit still load from npm. They are painted into the bitmap. They are not embedded as PDF fonts.</p>
          <p>The two columns are flex, not CSS columns. A typesetter would notice. html2canvas will not.</p>
        </div>
        <ul className="colophon">
          <li>Type · <b>Fraunces</b> and Outfit</li>
          <li>Weather · <a href="https://open-meteo.com/">open-meteo.com</a></li>
          <li>Route · <a href="https://project-osrm.org/">project-osrm.org</a></li>
          <li>Map · same-origin Esri proxy</li>
        </ul>
        <p className="rule">Rules kept: no oklab, no oklch, no conic-gradient, no mask, no mix-blend-mode, no foreign tiles.</p>
      </section>
    </main>
  );
}

function MapReady({ count, onReady }: { count: number; onReady: () => void }) {
  useEffect(() => {
    if (count === 0) return;
    const images = [...document.querySelectorAll<HTMLImageElement>(".map-mosaic img")];
    if (images.length === 0) return;
    let pending = images.length;
    const done = () => {
      pending -= 1;
      if (pending <= 0) onReady();
    };
    for (const image of images) {
      if (image.complete) done();
      else {
        image.addEventListener("load", done, { once: true });
        image.addEventListener("error", done, { once: true });
      }
    }
    const timer = window.setTimeout(onReady, 8000);
    return () => window.clearTimeout(timer);
  }, [count, onReady]);
  return null;
}
