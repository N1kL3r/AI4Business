import type { ButtonHTMLAttributes, ReactNode } from "react";
import { AlertCircle, HelpCircle, Info } from "lucide-react";
import type { Field } from "./types";

export const show = (v: unknown): string =>
  v === null || v === undefined || v === "" ? "" : Array.isArray(v) ? v.join(", ") : String(v);

const LABELS: Record<string, string> = {
  received_date: "Received", incoterm: "Incoterm", drawing_ref: "Drawing", pieces_per_unit: "Pieces per unit",
  material_alternatives: "Alternative materials", machine_model: "Machine / series", part_number: "Part number",
  past_quotes: "Quote history", match_tier: "History match", reference_price: "Reference price",
  customer_price: "Customer price", specifications: "Specifications",
};
export const labelOf = (name: string) => LABELS[name] ?? name.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());

export const money = (v: unknown, currency = "") => {
  if (v === null || v === undefined || v === "" || isNaN(Number(v))) return "";
  const n = Number(v).toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  return currency ? `${currency} ${n}` : n;
};

export const age = (months?: number | null) =>
  months === null || months === undefined ? "" : months < 1 ? "this month" : months < 24 ? `${months} mo` : `${Math.floor(months / 12)} yr ${months % 12} mo`;

type Tone = "green" | "amber" | "red" | "blue" | "gray" | "violet";
const TONES: Record<Tone, string> = {
  green: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
  amber: "bg-amber-50 text-amber-800 ring-amber-600/25",
  red: "bg-rose-50 text-rose-700 ring-rose-600/20",
  blue: "bg-sky-50 text-sky-700 ring-sky-600/20",
  violet: "bg-indigo-50 text-indigo-700 ring-indigo-600/20",
  gray: "bg-slate-50 text-slate-600 ring-slate-500/20",
};
const DOTS: Record<Tone, string> = {
  green: "bg-emerald-500", amber: "bg-amber-500", red: "bg-rose-500", blue: "bg-sky-500", violet: "bg-indigo-500", gray: "bg-slate-400",
};

export function Chip({ tone, children, dot = false }: { tone: Tone; children: ReactNode; dot?: boolean }) {
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2 py-0.5 text-[12px] font-medium ring-1 ring-inset ${TONES[tone]}`}>
      {dot && <span className={`h-1.5 w-1.5 rounded-full ${DOTS[tone]}`} />}
      {children}
    </span>
  );
}

export function Dot({ tone }: { tone: Tone }) {
  return <span className={`inline-block h-2 w-2 shrink-0 rounded-full ${DOTS[tone]}`} />;
}

export function Button({ variant = "secondary", className = "", children, ...rest }:
  ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" | "ghost" }) {
  const v = {
    primary: "bg-brand text-white shadow-sm hover:bg-brand-hover disabled:bg-slate-200 disabled:text-slate-400 disabled:shadow-none",
    secondary: "bg-white text-ink ring-1 ring-inset ring-line-strong shadow-sm hover:bg-slate-50 disabled:text-slate-400",
    ghost: "text-body hover:bg-slate-100",
  }[variant];
  return (
    <button {...rest}
      className={`inline-flex items-center justify-center gap-2 rounded-lg px-3.5 py-2 text-[13.5px] font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:cursor-not-allowed ${v} ${className}`}>
      {children}
    </button>
  );
}

export function Segmented<T extends string>({ value, options, onChange }: { value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div className="grid rounded-lg bg-slate-100 p-1" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
      {options.map(([id, name]) => (
        <button key={id} onClick={() => onChange(id)}
          className={`rounded-md py-1.5 text-[13px] font-medium transition ${value === id ? "bg-white text-ink shadow-sm ring-1 ring-black/5" : "text-muted hover:text-ink"}`}>
          {name}
        </button>
      ))}
    </div>
  );
}

export function Table({ head, children, align = {} }: { head: string[]; children: ReactNode; align?: Record<number, "right"> }) {
  return (
    <div className="overflow-x-auto scroll-quiet">
      <table className="w-full border-collapse text-[13px]">
        <thead>
          <tr className="border-b border-line bg-slate-50/80">
            {head.map((h, i) => (
              <th key={h + i} className={`whitespace-nowrap px-4 py-2.5 text-[12px] font-medium text-muted ${align[i] === "right" ? "text-right" : "text-left"}`}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">{children}</tbody>
      </table>
    </div>
  );
}

export const Td = ({ children, cls = "" }: { children?: ReactNode; cls?: string }) => (
  <td className={`px-4 py-3 align-top text-body ${cls}`}>{children ?? <span className="text-faint">—</span>}</td>
);

/** A value read from the inquiry, marked by how sure the tool is about it. */
export function Value({ f, blocking = false, mono = false, fallback = "—" }: { f?: Field; blocking?: boolean; mono?: boolean; fallback?: string }) {
  const text = show(f?.value);
  const font = mono ? "font-mono text-[12.5px]" : "";
  if (!f || (!text && f.status === "missing")) {
    return blocking
      ? <span className="inline-flex items-center gap-1 font-medium text-rose-700" title={f?.note ?? "Not stated in the inquiry"}><AlertCircle size={13} /> Not stated</span>
      : <span className="text-faint" title={f?.note ?? undefined}>{fallback}</span>;
  }
  if (f.status === "needs_review")
    return <span className={`inline-flex items-start gap-1 text-amber-800 ${font}`} title={f.note ?? "Check this value"}><HelpCircle size={13} className="mt-[3px] shrink-0" />{text}</span>;
  if (f.status === "inferred")
    return <span className={`inline-flex items-start gap-1 text-sky-700 ${font}`} title={f.note ?? "Assumed, not stated by the customer"}><Info size={13} className="mt-[3px] shrink-0" />{text}</span>;
  return <span className={`text-ink ${font}`}>{text}</span>;
}

export function Legend({ children }: { children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[12px] text-muted">
      <span className="inline-flex items-center gap-1 text-rose-700"><AlertCircle size={13} /> Missing, needed to quote</span>
      <span className="inline-flex items-center gap-1 text-amber-800"><HelpCircle size={13} /> Check</span>
      <span className="inline-flex items-center gap-1 text-sky-700"><Info size={13} /> Assumed</span>
      {children}
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="px-6 py-12 text-center text-[13.5px] text-muted">{children}</div>;
}
