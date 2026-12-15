import { useEffect, useState } from "react";
import { PdfReader } from "./PdfReader.jsx";

const initial = {
  who: "Northwind Atelier",
  item: "Route survey, Lyon to Annecy",
  amount: "€640.00",
};

let printQueue = Promise.resolve();

function enqueuePrint(fields) {
  const run = async () => {
    const query = new URLSearchParams(fields);
    let lastError = "Print failed";
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const response = await fetch(`/api/pdf?${query}`);
      const type = response.headers.get("content-type") ?? "";
      if (response.ok && type.includes("pdf")) {
        return new Uint8Array(await response.arrayBuffer());
      }
      lastError = await response.text().catch(() => lastError);
      const retryAfter = Number(response.headers.get("retry-after"));
      const wait = Number.isFinite(retryAfter) && retryAfter > 0
        ? retryAfter * 1000
        : 1500 * (attempt + 1);
      await new Promise((resolve) => setTimeout(resolve, Math.min(wait, 12000)));
    }
    throw new Error(lastError);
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
        () => {
          if (alive) setStatus("Print failed. Edit a field to try again.");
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
