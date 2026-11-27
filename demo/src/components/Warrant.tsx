import { QRCodeSVG } from "qrcode.react";
import { Sheet } from "./Sheet";

export function Warrant() {
  return (
    <Sheet id="warrant" eyebrow="Warrant">
      <div className="section-title">
        <h2>Print-shop CSS, still just CSS</h2>
        <p>
          Masked perforations, an oklch stub, a conic-gradient seal, blend modes, a clip-path ribbon. The sheen runs on
          screen and holds a single frame in print.
        </p>
      </div>
      <article className="ticket">
        <div className="ticket-stub">
          <span className="ticket-index">06</span>
          <strong>NB</strong>
          <em>Lyon → Chamonix</em>
          <b>16:40 window</b>
        </div>
        <div className="ticket-main">
          <div className="ticket-top">
            <div>
              <span>Bearer</span>
              <strong>Mara Keller</strong>
            </div>
            <div>
              <span>Board</span>
              <strong>RIDGE-441</strong>
            </div>
            <div>
              <span>Hold</span>
              <strong>Argentière</strong>
            </div>
          </div>
          <p>Present this warrant at the Sallanches split if the gorge is timed. The type is real text.</p>
          <div className="ticket-bottom">
            <div className="seal">
              <span>OK</span>
            </div>
            <div className="ribbon">Cleared</div>
            <QRCodeSVG value="https://www.openstreetmap.org/#map=13/45.9237/6.8694" size={64} />
          </div>
          <div className="sheen" aria-hidden="true" />
        </div>
      </article>
      <div className="css-lab">
        <div className="swatch blend">
          <i />
          <i />
          <span>mix-blend-mode: multiply</span>
        </div>
        <div className="swatch gauge">
          <span>72%</span>
          <em>conic-gradient</em>
        </div>
        <div className="swatch security">
          <span>NORTHBOUND NORTHBOUND NORTHBOUND</span>
        </div>
      </div>
    </Sheet>
  );
}
