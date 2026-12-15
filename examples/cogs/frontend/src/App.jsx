import { useEffect, useState } from "react";
import { PdfReader } from "./PdfReader.jsx";

const initial = {
  who: "Northwind Atelier",
  item: "Route survey, Lyon to Annecy",
  amount: "€640.00",
};

let printQueue = Promise.resolve();

function apiBase() {
  const cfg = window.COGS_CONFIG || {};
  return String(cfg.apiBase || "").replace(/\/$/, "");
}

function enqueuePrint(fields) {
  const run = async () => {
    const query = new URLSearchParams(fields);
    const response = await fetch(`${apiBase()}/api/pdf?${query}`);
    const type = response.headers.get("content-type") ?? "";
    if (response.ok && type.includes("pdf")) {
      return new Uint8Array(await response.arrayBuffer());
    }
    const message = await response.text().catch(() => "Print failed");
    throw new Error(message || "Print failed");
  };
  const result = printQueue.then(run, run);
  printQueue = result.then(() => undefined, () => undefined);
  return result;
}

export function App() {
  const [fields, setFields] = useState(initial);
  const [data, setData] = useState(null);
  const [status, setStatus] = useState("Printing…");

  useEffect(() => {
    let alive = true;
    const timer = setTimeout(() => {
      setStatus("Printing…");
      enqueuePrint(fields).then(
        (bytes) => {
          if (!alive) return;
          setData(bytes);
          setStatus("");
        },
        (error) => {
          if (alive) setStatus(error instanceof Error ? error.message : "Print failed");
        },
      );
    }, 400);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [fields]);

  function change(event) {
    setFields((current) => ({ ...current, [event.target.name]: event.target.value }));
  }

  return (
    <main className="bench">
      <form>
        <h2>Inputs</h2>
        <label htmlFor="who">Client</label>
        <input id="who" name="who" value={fields.who} onChange={change} />
        <label htmlFor="item">Line</label>
        <input id="item" name="item" value={fields.item} onChange={change} />
        <label htmlFor="amount">Amount</label>
        <input id="amount" name="amount" value={fields.amount} onChange={change} />
        {status ? <p className="status">{status}</p> : null}
      </form>
      <section className="viewer" aria-label="PDF viewer">
        {data ? <PdfReader data={data} /> : null}
      </section>
    </main>
  );
}
