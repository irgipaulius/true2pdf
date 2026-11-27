import { Sheet } from "./Sheet";

const boards = [
  { id: "RIDGE-441", who: "Mara Keller", state: "Live", where: "Argentière" },
  { id: "RIDGE-438", who: "Jonas Pell", state: "Hold", where: "Cluses" },
  { id: "RIDGE-412", who: "Iva Sen", state: "Done", where: "Annecy" },
];

export function Capture() {
  return (
    <Sheet id="capture" eyebrow="Dispatch capture">
      <div className="section-title">
        <h2>Looks like a screenshot. It is the product.</h2>
        <p>Window chrome, sidebar, and thread are HTML. Drag a selection across the sentence. The link is a link.</p>
      </div>
      <div className="device">
        <div className="device-bar">
          <span className="traffic" aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
          <span className="url">ridge.app/dispatch/441</span>
          <span className="clock">14:32</span>
        </div>
        <div className="device-body">
          <aside>
            <p>Live boards</p>
            <ul>
              {boards.map((board) => (
                <li key={board.id} className={board.id === "RIDGE-441" ? "is-current" : ""}>
                  <b>{board.id}</b>
                  <span>{board.who}</span>
                  <em>{board.state}</em>
                  <small>{board.where}</small>
                </li>
              ))}
            </ul>
          </aside>
          <div className="thread">
            <header>
              <h3>Argentière window</h3>
              <span>Today</span>
            </header>
            <blockquote>
              Mara Keller confirms the Argentière window holds at <mark>14:40</mark>. The gorge is open. Do not retake
              the Culoz photo — this frame is the page.
            </blockquote>
            <a href="https://www.openstreetmap.org/#map=14/45.984/6.928">Open the Argentière pin on OpenStreetMap</a>
            <div className="pills">
              <span>Selectable</span>
              <span>Linked</span>
              <span>Not a bitmap</span>
            </div>
          </div>
        </div>
      </div>
    </Sheet>
  );
}
