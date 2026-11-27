import { useCallback, useEffect, useState } from "react";
import { Appendix } from "./components/Appendix";
import { Capture } from "./components/Capture";
import { Cover } from "./components/Cover";
import { RouteMap } from "./components/RouteMap";
import { Schedule } from "./components/Schedule";
import { Sculpture } from "./components/Sculpture";
import { Warrant } from "./components/Warrant";
import { WeatherBoard } from "./components/WeatherBoard";
import { loadDossier, type Dossier } from "./lib/dossier";

const READY_KEYS = ["fonts", "route", "weather", "map", "gl", "spark"] as const;

export default function App() {
  const [dossier, setDossier] = useState<Dossier | null>(null);
  const [bits, setBits] = useState<Record<string, boolean>>({});

  const mark = useCallback((key: string) => {
    setBits((current) => (current[key] ? current : { ...current, [key]: true }));
  }, []);
  const markMap = useCallback(() => mark("map"), [mark]);
  const markSpark = useCallback(() => mark("spark"), [mark]);
  const markGl = useCallback(() => mark("gl"), [mark]);

  useEffect(() => {
    let cancelled = false;
    loadDossier().then((next) => {
      if (cancelled) return;
      setDossier(next);
      mark("route");
      mark("weather");
    });
    document.fonts.ready.then(() => mark("fonts"));
    return () => {
      cancelled = true;
    };
  }, [mark]);

  useEffect(() => {
    const readyNames = READY_KEYS.filter((key) => bits[key]);
    document.body.dataset.ready = readyNames.join(",");
    if (READY_KEYS.every((key) => bits[key])) window.__TRUE2PDF_READY__ = true;
  }, [bits]);

  return (
    <main id="dossier">
      <Cover summary={dossier?.summary ?? null} />
      <Schedule />
      <RouteMap route={dossier?.route ?? null} summary={dossier?.summary ?? null} onReady={markMap} />
      <WeatherBoard weather={dossier?.weather ?? null} onSpark={markSpark} />
      <Sculpture onReady={markGl} />
      <Warrant />
      <Capture />
      <Appendix />
    </main>
  );
}
