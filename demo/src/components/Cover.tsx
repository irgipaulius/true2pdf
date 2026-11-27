import { QRCodeSVG } from "qrcode.react";
import type { Summary } from "../lib/dossier";

export function Cover({ summary }: { summary: Summary | null }) {
  const distance = summary?.distanceKm != null ? `${summary.distanceKm} km` : "— km";
  const hours =
    summary?.durationMin != null ? `${Math.floor(summary.durationMin / 60)}h ${summary.durationMin % 60}m` : "—";

  return (
    <section className="sheet cover" id="cover">
      <div className="cover-topo" aria-hidden="true" />
      <div className="cover-inner">
        <p className="kicker">Field dossier 06 · One weather window</p>
        <h1>
          North
          <br />
          bound
        </h1>
        <p className="lede">
          Lyon Part-Dieu to Chamonix before the valley closes. The page you are reading is the template. Nothing here
          is a screenshot of text.
        </p>
        <dl className="cover-facts">
          <div>
            <dt>Driven spine</dt>
            <dd>{distance}</dd>
          </div>
          <div>
            <dt>Planned gain</dt>
            <dd>+1,370 m</dd>
          </div>
          <div>
            <dt>Wheels down</dt>
            <dd>06:12</dd>
          </div>
          <div>
            <dt>OSRM time</dt>
            <dd>{hours}</dd>
          </div>
        </dl>
        <div className="cover-foot">
          <div>
            <p className="cover-route">Lyon → Annecy → Chamonix</p>
            <p className="cover-note">{summary?.note ?? "Asking OSRM for the driving line."}</p>
          </div>
          <a className="cover-qr" href="https://www.openstreetmap.org/#map=9/45.85/5.85">
            <QRCodeSVG
              value="https://www.openstreetmap.org/#map=9/45.85/5.85"
              size={72}
              bgColor="transparent"
              fgColor="#f4f1ea"
              level="M"
            />
            <span>Open the valley</span>
          </a>
        </div>
      </div>
    </section>
  );
}
