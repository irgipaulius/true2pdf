import { mkdir } from "node:fs/promises";
import path from "node:path";
import React from "react";
import QRCode from "qrcode";
import {
  Circle,
  Document,
  Ellipse,
  Font,
  Image,
  Link,
  Page,
  Path,
  Rect,
  StyleSheet,
  Svg,
  Text,
  View,
  renderToFile,
} from "@react-pdf/renderer";
import { legs, loadDossier, type Dossier, type Leg, type LegStatus, type WeatherDay } from "../src/lib/dossier.ts";
import { stitchMap } from "./stitch-map.ts";

const ink = "#14221c";
const paper = "#efeae2";
const card = "#f7f4ee";
const pine = "#1f6b4a";
const copper = "#c4622d";
const acid = "#e4f59a";
const muted = "#5e6a62";
const fontsDir = path.resolve(import.meta.dirname, "fonts");

Font.register({
  family: "Fraunces",
  fonts: [
    { src: path.join(fontsDir, "Fraunces-Regular.ttf"), fontWeight: 400 },
    { src: path.join(fontsDir, "Fraunces-SemiBold.ttf"), fontWeight: 600 },
  ],
});
Font.register({
  family: "Outfit",
  fonts: [
    { src: path.join(fontsDir, "Outfit-Regular.ttf"), fontWeight: 400 },
    { src: path.join(fontsDir, "Outfit-SemiBold.ttf"), fontWeight: 600 },
  ],
});
Font.registerHyphenationCallback((word) => [word]);

const styles = StyleSheet.create({
  page: { padding: 32, backgroundColor: paper, fontFamily: "Outfit", color: ink, fontSize: 10 },
  cover: { padding: 40, backgroundColor: "#14221c", color: "#f4f1ea", fontFamily: "Outfit" },
  kicker: { fontSize: 9, letterSpacing: 2, color: "#c9c2b4", marginBottom: 28 },
  h1a: { fontFamily: "Fraunces", fontSize: 64, lineHeight: 0.85, color: "#f7f4ee" },
  h1b: { fontFamily: "Fraunces", fontSize: 64, lineHeight: 0.85, color: acid, marginBottom: 16 },
  lede: { fontSize: 12, lineHeight: 1.4, color: "#d9d3c8", maxWidth: 420 },
  facts: { flexDirection: "row", marginTop: 28 },
  fact: { flex: 1, borderTopWidth: 1, borderTopColor: "#6d756e", paddingTop: 8, marginRight: 10 },
  factLabel: { fontSize: 8, letterSpacing: 1, color: "#c9c2b4" },
  factValue: { fontFamily: "Fraunces", fontSize: 18, marginTop: 4 },
  head: { flexDirection: "row", justifyContent: "space-between", borderBottomWidth: 1, borderBottomColor: "#d9d0c4", paddingBottom: 6, marginBottom: 14 },
  headText: { fontSize: 8, letterSpacing: 1.5, color: muted },
  h2: { fontFamily: "Fraunces", fontSize: 26, marginBottom: 6 },
  p: { fontSize: 10, lineHeight: 1.4, color: muted, marginBottom: 8 },
  row: { flexDirection: "row", borderBottomWidth: 0.4, borderBottomColor: "#e4dcd0", paddingVertical: 4, alignItems: "center" },
  headRow: { flexDirection: "row", borderBottomWidth: 1, borderBottomColor: ink, paddingBottom: 4 },
  cell: { fontSize: 8 },
  cellHead: { fontSize: 7, letterSpacing: 0.6, color: muted },
  footer: { flexDirection: "row", backgroundColor: ink, color: "#f4f1ea", padding: 6, marginTop: 2 },
  badge: { fontSize: 7, letterSpacing: 0.4, paddingHorizontal: 4, paddingVertical: 2, borderRadius: 8 },
  link: { color: pine, textDecoration: "underline", fontSize: 10 },
  stat: { flex: 1 },
  statValue: { fontFamily: "Fraunces", fontSize: 18, marginTop: 2 },
  day: { flex: 1, borderTopWidth: 2, borderTopColor: ink, paddingTop: 4, marginRight: 6 },
});

const badgeTone: Record<LegStatus, { backgroundColor: string; color: string; borderWidth?: number; borderColor?: string }> = {
  Locked: { backgroundColor: pine, color: "#f4f1ea" },
  Weather: { backgroundColor: copper, color: "#ffffff" },
  Open: { backgroundColor: paper, color: ink, borderWidth: 0.6, borderColor: ink },
  Window: { backgroundColor: acid, color: ink },
};

const widths = ["10%", "16%", "18%", "16%", "8%", "12%", "8%", "12%"];

function cells(values: string[], head = false) {
  return values.map((value, index) => (
    <Text key={`${value}-${index}`} style={[head ? styles.cellHead : styles.cell, { width: widths[index] }]}>
      {value}
    </Text>
  ));
}

function RunningHead({ label }: { label: string }) {
  return (
    <View style={styles.head}>
      <Text style={styles.headText}>NORTHBOUND</Text>
      <Text style={styles.headText}>{label}</Text>
      <Text style={styles.headText}>DOSSIER 06</Text>
    </View>
  );
}

function LegRow({ leg }: { leg: Leg }) {
  return (
    <View style={styles.row}>
      {cells([leg.time, leg.stage, leg.from, leg.to, leg.km, leg.gain, leg.via]).slice(0, 7)}
      <View style={{ width: widths[7] }}>
        <Text style={[styles.badge, badgeTone[leg.status]]}>{leg.status}</Text>
      </View>
    </View>
  );
}

function chartPath(days: WeatherDay[], key: "max" | "min") {
  const max = Math.max(...days.map((day) => day.max), 1);
  const min = Math.min(...days.map((day) => day.min), 0);
  return days
    .map((day, index) => {
      const x = 28 + (index / Math.max(1, days.length - 1)) * 460;
      const y = 12 + ((max - day[key]) / (max - min || 1)) * 90;
      return `${index === 0 ? "M" : "L"} ${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(" ");
}

function DossierPdf({
  dossier,
  mapPath,
  valleyQr,
  pinQr,
}: {
  dossier: Dossier;
  mapPath: string;
  valleyQr: string;
  pinQr: string;
}) {
  const distance = dossier.summary.distanceKm != null ? `${dossier.summary.distanceKm} km` : "—";
  const hours =
    dossier.summary.durationMin != null
      ? `${Math.floor(dossier.summary.durationMin / 60)}h ${dossier.summary.durationMin % 60}m`
      : "—";
  const weather = dossier.weather;
  return (
    <Document title="Northbound — react-pdf" author="true2pdf">
      <Page size="A4" style={styles.cover}>
        <Text style={styles.kicker}>FIELD DOSSIER 06 · ONE WEATHER WINDOW</Text>
        <Text style={styles.h1a}>North</Text>
        <Text style={styles.h1b}>bound</Text>
        <Text style={styles.lede}>
          Lyon Part-Dieu to Chamonix before the valley closes. This file is not the React page. It is a second layout
          built from View, Text, Image, and Svg.
        </Text>
        <View style={styles.facts}>
          {[
            ["DRIVEN SPINE", distance],
            ["PLANNED GAIN", "+1,370 m"],
            ["WHEELS DOWN", "06:12"],
            ["OSRM TIME", hours],
          ].map(([label, value]) => (
            <View key={label} style={styles.fact}>
              <Text style={styles.factLabel}>{label}</Text>
              <Text style={styles.factValue}>{value}</Text>
            </View>
          ))}
        </View>
        <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 28, alignItems: "flex-end" }}>
          <View>
            <Text style={{ fontSize: 12 }}>Lyon → Annecy → Chamonix</Text>
            <Text style={{ fontSize: 9, color: "#c9c2b4", marginTop: 4 }}>{dossier.summary.note}</Text>
          </View>
          <Link src="https://www.openstreetmap.org/#map=9/45.85/5.85">
            <Image src={valleyQr} style={{ width: 64, height: 64 }} />
          </Link>
        </View>
      </Page>

      <Page size="A4" style={styles.page}>
        <RunningHead label="STAGE CARD" />
        <Text style={styles.h2}>The day, stage by stage</Text>
        <Text style={styles.p}>Badges are colored Text nodes. There is no shadcn, no hover, and no icon font.</Text>
        <View style={styles.headRow}>{cells(["Time", "Stage", "From", "To", "Km", "Gain", "Via", "Status"], true)}</View>
        {legs.map((leg) => (
          <LegRow key={leg.stage} leg={leg} />
        ))}
        <View style={styles.footer}>
          <Text style={{ width: "52%", fontSize: 8 }}>Seven stages · depart Part-Dieu</Text>
          <Text style={{ width: "14%", fontSize: 8 }}>244</Text>
          <Text style={{ width: "34%", fontSize: 8 }}>+1,370 m · window 16:40</Text>
        </View>
      </Page>

      <Page size="A4" style={styles.page}>
        <RunningHead label="DRIVEN LINE" />
        <Text style={styles.h2}>The road, fetched, then drawn</Text>
        <Text style={styles.p}>
          {dossier.route.coordinates.length.toLocaleString("en-GB")} OSRM points. Tiles were downloaded in Node, decoded
          from JPEG, and stitched into one PNG. Leaflet never ran.
        </Text>
        <Image src={mapPath} style={{ width: 520, height: 360, borderRadius: 8, objectFit: "cover" }} />
        <View style={{ flexDirection: "row", marginTop: 12 }}>
          <View style={styles.stat}><Text style={styles.factLabel}>DISTANCE</Text><Text style={styles.statValue}>{distance}</Text></View>
          <View style={styles.stat}><Text style={styles.factLabel}>DURATION</Text><Text style={styles.statValue}>{hours}</Text></View>
          <View style={styles.stat}><Text style={styles.factLabel}>POINTS</Text><Text style={styles.statValue}>{dossier.route.coordinates.length.toLocaleString("en-GB")}</Text></View>
        </View>
      </Page>

      <Page size="A4" style={styles.page}>
        <RunningHead label="VALLEY WEATHER" />
        <Text style={styles.h2}>{weather.place}, fetched before paint</Text>
        <Text style={styles.p}>
          {weather.current.toFixed(1)}° now, feels {weather.feels.toFixed(1)}°, wind {weather.wind.toFixed(0)} km/h, {weather.text}. Source{" "}
          <Link style={styles.link} src="https://open-meteo.com/">open-meteo.com</Link>. The chart is an Svg path, not Recharts.
        </Text>
        <Svg width={520} height={130} viewBox="0 0 520 130">
          <Rect width="520" height="130" fill={card} rx="8" />
          <Path d={chartPath(weather.days, "max")} stroke={copper} strokeWidth={2} fill="none" />
          <Path d={chartPath(weather.days, "min")} stroke={pine} strokeWidth={1.4} fill="none" />
        </Svg>
        <View style={{ flexDirection: "row", marginTop: 12 }}>
          {weather.days.map((day) => (
            <View key={day.date} style={styles.day}>
              <Text style={{ fontSize: 8 }}>{day.label}</Text>
              <Text style={{ fontSize: 8, color: copper, marginTop: 3 }}>{day.text}</Text>
              <Text style={{ fontSize: 8, marginTop: 2 }}>{Math.round(day.max)}° / {Math.round(day.min)}°</Text>
              <Text style={{ fontSize: 8 }}>{day.precip}% wet</Text>
            </View>
          ))}
        </View>
      </Page>

      <Page size="A4" style={styles.page}>
        <RunningHead label="OBJECT STUDY" />
        <View style={{ flexDirection: "row" }}>
          <View style={{ width: 180, marginRight: 16 }}>
            <Text style={styles.h2}>A knot, in outlines</Text>
            <Text style={styles.p}>three.js is not expressible. These are two ellipses and a plinth.</Text>
            <Text style={{ fontSize: 9, marginBottom: 4 }}>1. Copper ellipse</Text>
            <Text style={{ fontSize: 9, marginBottom: 4 }}>2. Darker ellipse</Text>
            <Text style={{ fontSize: 9 }}>3. Ink plinth</Text>
          </View>
          <Svg width={320} height={460} viewBox="0 0 320 460">
            <Rect width="320" height="460" fill="#e7e1d6" rx="16" />
            <Ellipse cx="160" cy="190" rx="110" ry="62" stroke={copper} strokeWidth={16} fill="none" />
            <Ellipse cx="160" cy="210" rx="62" ry="110" stroke="#8d3e18" strokeWidth={16} fill="none" />
            <Ellipse cx="160" cy="360" rx="90" ry="16" fill={ink} />
            <Circle cx="70" cy="250" r="28" stroke={pine} strokeWidth={1} fill="none" />
          </Svg>
        </View>
      </Page>

      <Page size="A4" style={styles.page}>
        <RunningHead label="WARRANT" />
        <Text style={styles.h2}>Warrant, from boxes</Text>
        <Text style={styles.p}>No masks, no conic-gradient, no blend mode. The seal is a circle. The ribbon is a rectangle.</Text>
        <View style={{ flexDirection: "row", borderRadius: 10, overflow: "hidden", borderWidth: 1, borderColor: "#e4dcd0" }}>
          <View style={{ width: 110, backgroundColor: "#1c3a2e", color: "#f4f1ea", padding: 12 }}>
            <Text style={{ fontFamily: "Fraunces", fontSize: 28 }}>06</Text>
            <Text style={{ letterSpacing: 2, marginTop: 16 }}>NB</Text>
            <Text style={{ fontSize: 8, marginTop: 20 }}>16:40 window</Text>
          </View>
          <View style={{ flex: 1, backgroundColor: card, padding: 12 }}>
            <View style={{ flexDirection: "row" }}>
              <View style={{ flex: 1 }}><Text style={styles.factLabel}>BEARER</Text><Text style={{ fontFamily: "Fraunces", fontSize: 14 }}>Mara Keller</Text></View>
              <View style={{ flex: 1 }}><Text style={styles.factLabel}>BOARD</Text><Text style={{ fontFamily: "Fraunces", fontSize: 14 }}>RIDGE-441</Text></View>
              <View style={{ flex: 1 }}><Text style={styles.factLabel}>HOLD</Text><Text style={{ fontFamily: "Fraunces", fontSize: 14 }}>Argentière</Text></View>
            </View>
            <Text style={{ fontSize: 10, marginTop: 10, marginBottom: 10 }}>Present this warrant at the Sallanches split if the gorge is timed.</Text>
            <View style={{ flexDirection: "row", alignItems: "center" }}>
              <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: copper, marginRight: 8 }} />
              <Text style={{ backgroundColor: acid, paddingHorizontal: 8, paddingVertical: 4, fontSize: 9, marginRight: 8 }}>CLEARED</Text>
              <Image src={pinQr} style={{ width: 42, height: 42 }} />
            </View>
          </View>
        </View>
      </Page>

      <Page size="A4" style={styles.page}>
        <RunningHead label="DISPATCH" />
        <Text style={styles.h2}>Dispatch, retyped</Text>
        <Text style={styles.p}>The window chrome is nested Views. Mara Keller’s sentence was copied into a Text node.</Text>
        <View style={{ borderWidth: 1, borderColor: "#d9d0c4", borderRadius: 10, overflow: "hidden" }}>
          <View style={{ backgroundColor: "#e7e1d6", padding: 8 }}>
            <Text style={{ fontSize: 9 }}>ridge.app/dispatch/441 · 14:32</Text>
          </View>
          <View style={{ flexDirection: "row" }}>
            <View style={{ width: 160, backgroundColor: ink, color: "#f4f1ea", padding: 10 }}>
              <Text style={{ fontSize: 8, color: "#b7c0b8", marginBottom: 8 }}>LIVE BOARDS</Text>
              <Text style={{ fontSize: 9, marginBottom: 6 }}>RIDGE-441 · Mara Keller · Live</Text>
              <Text style={{ fontSize: 9, marginBottom: 6 }}>RIDGE-438 · Jonas Pell · Hold</Text>
              <Text style={{ fontSize: 9 }}>RIDGE-412 · Iva Sen · Done</Text>
            </View>
            <View style={{ flex: 1, padding: 12, backgroundColor: card }}>
              <Text style={{ fontFamily: "Fraunces", fontSize: 18, marginBottom: 8 }}>Argentière window</Text>
              <Text style={{ fontSize: 12, lineHeight: 1.35 }}>
                Mara Keller confirms the Argentière window holds at 14:40. The gorge is open.
              </Text>
              <Link style={[styles.link, { marginTop: 8 }]} src="https://www.openstreetmap.org/#map=14/45.984/6.928">
                Open the Argentière pin
              </Link>
            </View>
          </View>
        </View>
      </Page>

      <Page size="A4" style={styles.page}>
        <RunningHead label="COLOPHON" />
        <Text style={styles.h2}>Haversine, in words</Text>
        <Text style={styles.p}>KaTeX did not run. Fraunces and Outfit are TTF files registered by hand, not CSS.</Text>
        <View style={{ backgroundColor: card, padding: 10, borderRadius: 6, marginBottom: 10 }}>
          <Text style={{ fontFamily: "Fraunces", fontSize: 12 }}>
            d = 2r arcsin( sqrt( sin²(Δφ/2) + cos φ1 cos φ2 sin²(Δλ/2) ) )
          </Text>
        </View>
        <View style={{ backgroundColor: ink, padding: 10, borderRadius: 6 }}>
          <Text style={{ color: acid, fontSize: 9 }}>@page {"{"} size: A4; margin: 0; {"}"}</Text>
          <Text style={{ color: "#f4f1ea", fontSize: 9 }}>react-pdf {"{"} primitives: View, Text, Image, Svg {"}"}</Text>
        </View>
        <View style={{ marginTop: 12 }}>
          <Link style={styles.link} src="https://open-meteo.com/">open-meteo.com</Link>
          <Text> </Text>
          <Link style={styles.link} src="https://project-osrm.org/">project-osrm.org</Link>
        </View>
        <Text style={[styles.p, { marginTop: 16 }]}>
          Still missing from the Chrome print: gradient-clipped type, the live Leaflet map, the metal torus knot, the
          masked ticket, and any stylesheet shared with the website.
        </Text>
      </Page>
    </Document>
  );
}

const outDir = path.resolve(import.meta.dirname, "../out");
await mkdir(outDir, { recursive: true });
const dossier = await loadDossier();
const mapPath = path.join(outDir, "react-pdf-map.png");
await stitchMap(dossier.route.coordinates, mapPath);
const valleyQr = await QRCode.toDataURL("https://www.openstreetmap.org/#map=9/45.85/5.85", {
  margin: 0,
  color: { dark: "#f4f1ea", light: "#14221c" },
});
const pinQr = await QRCode.toDataURL("https://www.openstreetmap.org/#map=13/45.9237/6.8694", {
  margin: 0,
  color: { dark: "#14221c", light: "#f7f4ee" },
});
const pdfPath = path.join(outDir, "react-pdf.pdf");
await renderToFile(<DossierPdf dossier={dossier} mapPath={mapPath} valleyQr={valleyQr} pinQr={pinQr} />, pdfPath);
console.log(`react-pdf wrote ${pdfPath}`);
