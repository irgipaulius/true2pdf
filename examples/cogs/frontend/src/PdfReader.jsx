import { useEffect, useRef, useState } from "react";
import * as pdfjs from "pdfjs-dist";

pdfjs.GlobalWorkerOptions.workerSrc = new URL(
  "pdfjs-dist/build/pdf.worker.min.mjs",
  import.meta.url,
).toString();

export function PdfReader({ data }) {
  const [pages, setPages] = useState([]);
  const [current, setCurrent] = useState(1);
  const [fit, setFit] = useState(1);
  const [zoom, setZoom] = useState(1);
  const stageRef = useRef(null);
  const scale = fit * zoom;

  useEffect(() => {
    let cancelled = false;
    const task = pdfjs.getDocument({ data: data.slice() });
    task.promise.then(async (doc) => {
      const loaded = await Promise.all(
        Array.from({ length: doc.numPages }, (_, index) => doc.getPage(index + 1)),
      );
      if (cancelled) {
        doc.destroy();
        return;
      }
      setPages(loaded);
      setCurrent(1);
    }).catch(() => {
      if (!cancelled) setPages([]);
    });
    return () => {
      cancelled = true;
      task.destroy();
    };
  }, [data]);

  useEffect(() => {
    const stage = stageRef.current;
    const pdfPage = pages[0];
    if (!stage || !pdfPage) return undefined;
    const measure = () => {
      const base = pdfPage.getViewport({ scale: 1 });
      const width = Math.max(stage.clientWidth - 48, 120);
      const height = Math.max(stage.clientHeight - 48, 120);
      setFit(Math.min(width / base.width, height / base.height));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(stage);
    return () => observer.disconnect();
  }, [pages]);

  function show(pageNumber) {
    setCurrent(pageNumber);
  }

  return (
    <div className="reader">
      <header className="toolbar">
        <span className="doc-name">invoice.pdf</span>
        <div className="toolbar-center">
          <button type="button" onClick={() => show(Math.max(1, current - 1))} disabled={current <= 1} aria-label="Previous page">‹</button>
          <span className="page-count">{pages.length ? current : "–"} / {pages.length || "–"}</span>
          <button type="button" onClick={() => show(Math.min(pages.length, current + 1))} disabled={!pages.length || current >= pages.length} aria-label="Next page">›</button>
        </div>
        <div className="toolbar-end">
          <button type="button" onClick={() => setZoom((value) => Math.max(0.5, Math.round((value - 0.1) * 10) / 10))} aria-label="Zoom out">−</button>
          <span className="zoom">{Math.round(scale * 100)}%</span>
          <button type="button" onClick={() => setZoom((value) => Math.min(2.5, Math.round((value + 0.1) * 10) / 10))} aria-label="Zoom in">+</button>
        </div>
      </header>
      <div className="reader-body">
        <aside className="thumbs" aria-label="Pages">
          {pages.map((pdfPage, index) => {
            const pageNumber = index + 1;
            return (
              <button
                key={pageNumber}
                type="button"
                className={pageNumber === current ? "thumb active" : "thumb"}
                onClick={() => show(pageNumber)}
              >
                <PdfCanvas pdfPage={pdfPage} scale={0.14} />
                <span>{pageNumber}</span>
              </button>
            );
          })}
        </aside>
        <div className="stage" ref={stageRef}>
          {pages[current - 1] ? (
            <article className="sheet" data-page={current}>
              <PdfCanvas pdfPage={pages[current - 1]} scale={scale} text />
            </article>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function PdfCanvas({ pdfPage, scale, text = false }) {
  const canvasRef = useRef(null);
  const textRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const viewport = pdfPage.getViewport({ scale });
    const ratio = window.devicePixelRatio || 1;
    canvas.width = Math.floor(viewport.width * ratio);
    canvas.height = Math.floor(viewport.height * ratio);
    canvas.style.width = `${viewport.width}px`;
    canvas.style.height = `${viewport.height}px`;
    const task = pdfPage.render({
      canvasContext: canvas.getContext("2d"),
      viewport,
      transform: ratio === 1 ? null : [ratio, 0, 0, ratio, 0, 0],
    });

    const textLayerDiv = textRef.current;
    let textLayer;
    const select = () => textLayerDiv?.classList.add("selecting");
    const clearSelect = () => textLayerDiv?.classList.remove("selecting");
    if (textLayerDiv) {
      const scaleFactor = String(viewport.scale);
      textLayerDiv.style.setProperty("--scale-factor", scaleFactor);
      textLayerDiv.style.setProperty("--total-scale-factor", scaleFactor);
      textLayerDiv.style.setProperty("--scale-round-x", "1px");
      textLayerDiv.style.setProperty("--scale-round-y", "1px");
      textLayerDiv.replaceChildren();
      textLayer = new pdfjs.TextLayer({
        textContentSource: pdfPage.streamTextContent({ includeMarkedContent: true }),
        container: textLayerDiv,
        viewport,
      });
      textLayerDiv.addEventListener("mousedown", select);
      document.addEventListener("pointerup", clearSelect);
      textLayer.render().then(() => {
        if (!textLayerDiv.isConnected) return;
        const end = document.createElement("div");
        end.className = "endOfContent";
        textLayerDiv.append(end);
      }).catch(() => undefined);
    }

    return () => {
      task.cancel();
      textLayer?.cancel();
      textLayerDiv?.removeEventListener("mousedown", select);
      document.removeEventListener("pointerup", clearSelect);
    };
  }, [pdfPage, scale, text]);

  return (
    <div className="page">
      <canvas ref={canvasRef} />
      {text ? <div ref={textRef} className="textLayer" /> : null}
    </div>
  );
}
