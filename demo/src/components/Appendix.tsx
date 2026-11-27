import katex from "katex";
import { Sheet } from "./Sheet";

const formula = String.raw`d = 2r \arcsin\left(\sqrt{\sin^{2}\left(\frac{\Delta\varphi}{2}\right)+\cos\varphi_{1}\cos\varphi_{2}\sin^{2}\left(\frac{\Delta\lambda}{2}\right)}\right)`;

const formulaHtml = katex.renderToString(formula, { displayMode: true, throwOnError: false });

export function Appendix() {
  return (
    <Sheet id="appendix" eyebrow="Colophon">
      <div className="section-title">
        <h2>Haversine, in a real math font</h2>
        <p>KaTeX laid this out. The stylesheet underneath is the one the print dialog will use.</p>
      </div>
      <div className="formula" dangerouslySetInnerHTML={{ __html: formulaHtml }} />
      <div className="appendix-grid">
        <pre className="code">
          <code>
            <span className="tok-c">{"/* frozen sheen, real page size */"}</span>
            {"\n"}
            <span className="tok-k">@page</span>
            {" { "}
            <span className="tok-p">size</span>: <span className="tok-s">A4</span>;{" "}
            <span className="tok-p">margin</span>: <span className="tok-s">0</span>; {"}"}
            {"\n"}
            <span className="tok-k">@media</span> print {"{"}
            {"\n"}
            {"  .sheen { "}
            <span className="tok-p">animation</span>: none;{"\n"}
            {"    "}
            <span className="tok-p">background-position</span>: <span className="tok-s">40% 0</span>; {"}"}
            {"\n"}
            {"}"}
          </code>
        </pre>
        <div className="columns">
          <p>
            Fraunces carries the display cuts, Outfit the UI. Both are variable fonts loaded from npm, not a PDF font
            dictionary you register by hand.
          </p>
          <p>
            The two-column measure is CSS columns. A typesetter would argue about the rag. Chrome will simply fragment
            it. The link under the formula points at the weather source used on page four.
          </p>
        </div>
      </div>
      <ul className="colophon">
        <li>
          Type · <b>Fraunces</b> and Outfit
        </li>
        <li>
          Weather · <a href="https://open-meteo.com/">open-meteo.com</a>
        </li>
        <li>
          Route · <a href="https://project-osrm.org/">project-osrm.org</a>
        </li>
        <li>Scene · three.js via React Three Fiber</li>
        <li>Chart · Recharts</li>
        <li>Map · Leaflet, Esri, OpenStreetMap</li>
      </ul>
    </Sheet>
  );
}
