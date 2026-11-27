import { Mountain } from "lucide-react";
import { legs, type LegStatus } from "../lib/dossier";
import { cn } from "../lib/utils";
import { Table, TableBody, TableCaption, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "./ui/table";
import { Sheet } from "./Sheet";

const tones: Record<LegStatus, string> = {
  Locked: "bg-[#1f6b4a] text-[#f4f1ea]",
  Weather: "bg-[#c4622d] text-white",
  Open: "border border-[#14221c]/30 text-[#14221c] bg-transparent",
  Window: "bg-[#e4f59a] text-[#14221c]",
};

function Badge({ status }: { status: LegStatus }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold tracking-[0.14em] uppercase",
        tones[status],
      )}
    >
      {status}
    </span>
  );
}

export function Schedule() {
  return (
    <Sheet id="schedule" eyebrow="Stage card">
      <div className="section-title">
        <h2>The day, stage by stage</h2>
        <p>A shadcn table, restyled. Same primitives a product table uses: header, body, footer, badges.</p>
      </div>
      <div className="overflow-hidden rounded-2xl border border-[#14221c]/12 bg-[#f7f4ee] shadow-[0_20px_50px_rgba(20,34,28,0.06)]">
        <div className="flex items-center justify-between border-b border-[#14221c]/10 px-4 py-3">
          <div className="flex items-center gap-2 text-[#14221c]">
            <Mountain className="size-4" strokeWidth={1.75} />
            <span className="text-[11px] font-semibold tracking-[0.18em] uppercase">Planned legs</span>
          </div>
          <span className="text-[11px] text-[#14221c]/60">Gain is editorial. The map is the driven line.</span>
        </div>
        <Table className="text-[12.5px] text-[#14221c]">
          <TableHeader>
            <TableRow className="border-[#14221c]/10 hover:bg-transparent">
              {["Time", "Stage", "From", "To", "Km", "Gain", "Via", "Status"].map((label) => (
                <TableHead
                  key={label}
                  className="h-9 px-3 text-[10px] font-semibold tracking-[0.16em] text-[#14221c]/50 uppercase"
                >
                  {label}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {legs.map((leg) => (
              <TableRow key={leg.stage} className="border-[#14221c]/8 hover:bg-[#14221c]/[0.03]">
                <TableCell className="px-3 py-2 font-medium tabular-nums">{leg.time}</TableCell>
                <TableCell className="px-3 py-2">{leg.stage}</TableCell>
                <TableCell className="px-3 py-2">{leg.from}</TableCell>
                <TableCell className="px-3 py-2">{leg.to}</TableCell>
                <TableCell className="px-3 py-2 tabular-nums">{leg.km}</TableCell>
                <TableCell className="px-3 py-2 tabular-nums">{leg.gain}</TableCell>
                <TableCell className="px-3 py-2 text-[#14221c]/70">{leg.via}</TableCell>
                <TableCell className="px-3 py-2">
                  <Badge status={leg.status} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
          <TableFooter className="border-[#14221c]/10 bg-[#14221c] text-[#f4f1ea] hover:bg-[#14221c]">
            <TableRow className="border-0 hover:bg-transparent">
              <TableCell className="px-3 py-3" colSpan={4}>
                Seven stages · depart Part-Dieu
              </TableCell>
              <TableCell className="px-3 py-3 tabular-nums">244</TableCell>
              <TableCell className="px-3 py-3 tabular-nums">+1,370 m</TableCell>
              <TableCell className="px-3 py-3" colSpan={2}>
                Window 16:40
              </TableCell>
            </TableRow>
          </TableFooter>
          <TableCaption className="px-4 pb-3 text-left text-[11px] text-[#14221c]/55">
            Status chips are real DOM, not a picture of a table. Select any cell.
          </TableCaption>
        </Table>
      </div>
    </Sheet>
  );
}
