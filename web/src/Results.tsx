import { useMemo, useState, type ReactNode } from "react";
import {
  AlertCircle, AlertTriangle, ArrowRight, Check, CheckCircle2, Copy, Download, HelpCircle, Info, PauseCircle,
} from "lucide-react";
import { downloadQuotation } from "./api";
import type { Issue, Item, PastQuote, Result } from "./types";
import { Button, Chip, Empty, Legend, Table, Td, Value, age, labelOf, money, show } from "./ui";

const BLOCKING = ["part_number", "quantity", "material", "drawing_ref"];
const TIER: Record<string, { label: string; tone: "green" | "amber" | "gray" }> = {
  exact: { label: "Same part", tone: "green" },
  similar: { label: "Similar part", tone: "amber" },
  none: { label: "No record", tone: "gray" },
};
const tierOf = (item: Item) => TIER[show(item.match_tier?.value)] ?? TIER.none;
const quotesOf = (item: Item) => (item.past_quotes?.value as PastQuote[] | undefined) ?? [];

/** The owner's rule for a past price: under one year it can anchor the quote, after that it is recalculated,
 *  after two years only the process is a reference. A similar part never gives a price. */
interface PriceUse { value: number | null; usable: boolean; age: number | null; note: string }
function ruleFor(value: unknown, months: number | null | undefined): PriceUse {
  const v = value == null || value === "" ? null : Number(value);
  const a = months ?? null;
  if (v == null) return { value: null, usable: false, age: a, note: "" };
  if (a == null) return { value: v, usable: false, age: a, note: "date unknown, check before use" };
  if (a < 12) return { value: v, usable: true, age: a, note: `${age(a)} old` };
  if (a < 24) return { value: v, usable: false, age: a, note: `${age(a)} old, recalculate` };
  return { value: v, usable: false, age: a, note: `${age(a)} old, process only` };
}
const refUse = (item: Item): PriceUse =>
  show(item.match_tier?.value) === "exact" ? ruleFor(item.reference_price?.value, quotesOf(item)[0]?.age_months)
    : { value: null, usable: false, age: null, note: show(item.match_tier?.value) === "similar" ? "process reference only" : "" };
const custUse = (item: Item): PriceUse =>
  ruleFor(item.customer_price?.value, ((item.customer_quotes?.value as PastQuote[] | undefined) ?? [])[0]?.age_months);

function PriceCell({ use }: { use: PriceUse }) {
  if (use.value == null)
    return use.note ? <span className="text-[12px] text-muted">{use.note}</span> : <span className="text-faint">—</span>;
  return (
    <>
      <div className={use.usable ? "font-medium text-ink" : "text-muted line-through decoration-slate-300"}>{money(use.value)}</div>
      {use.note && <div className={`text-[11.5px] ${use.usable ? "text-muted" : "text-amber-700"}`}>{use.note}</div>}
    </>
  );
}

const SEVERITY: Record<Issue["severity"], { title: string; hint: string; icon: typeof AlertCircle; color: string; ring: string }> = {
  blocking: { title: "Missing information", hint: "Needed before a price can be set.", icon: AlertCircle, color: "text-rose-600", ring: "border-rose-200 bg-rose-50/40" },
  check: { title: "To check", hint: "Confirm before the quotation goes out.", icon: HelpCircle, color: "text-amber-600", ring: "border-amber-200 bg-amber-50/30" },
  assumption: { title: "Assumptions", hint: "Not stated by the customer. State them on the quotation.", icon: Info, color: "text-sky-600", ring: "border-sky-200 bg-sky-50/30" },
  info: { title: "Notes", hint: "For information.", icon: Info, color: "text-slate-500", ring: "border-line bg-slate-50/40" },
};

type TabId = "items" | "history" | "review" | "inquiry" | "quotation" | "reply" | "evidence";

export function Results({ r }: { r: Result }) {
  const [tab, setTab] = useState<TabId>("items");
  const h = (name: string) => r.header.find((f) => f.name === name);
  const customer = show(h("customer")?.value);
  const toReview = r.counts.blocking + r.counts.check;

  const tabs: { id: TabId; label: string; count?: number; alert?: boolean }[] = [
    { id: "items", label: "Line items", count: r.items.length },
    { id: "history", label: "Quote history" },
    { id: "review", label: "Review", count: toReview || undefined, alert: r.counts.blocking > 0 },
    { id: "inquiry", label: "Inquiry" },
    { id: "quotation", label: "Quotation" },
    { id: "reply", label: "Customer reply", alert: !!r.client_email },
    { id: "evidence", label: "Evidence" },
  ];

  const facts: [string, ReactNode][] = [
    ["Contact", <Value f={h("contact")} />],
    ["Received", <Value f={h("received_date")} />],
    ["Deadline", <Value f={h("deadline")} fallback="Not stated" />],
    ["Currency", <Value f={h("currency")} />],
    ["Incoterm", <Value f={h("incoterm")} />],
    ["Specifications", <Value f={h("specifications")} fallback="None stated" />],
  ];

  return (
    <div className="space-y-5">
      <section className="card">
        <div className="flex flex-wrap items-start justify-between gap-4 px-6 pt-5">
          <div className="min-w-0">
            <div className="label">Request for quotation</div>
            <h1 className="mt-0.5 truncate text-[20px] font-semibold tracking-tight text-ink">{customer || "Customer not stated"}</h1>
            <div className="mt-1 flex flex-wrap items-center gap-x-2 text-[12.5px] text-muted">
              <span className="font-mono">{r.case_id}</span>
              <span className="text-faint">·</span>
              <span>{r.items.length} line item{r.items.length === 1 ? "" : "s"}</span>
              <span className="text-faint">·</span>
              <span>{r.saved ? "Saved reading reused" : r.seconds ? `Read in ${r.seconds.total.toFixed(1)} s` : "Read now"}</span>
            </div>
          </div>
          {r.ready
            ? <Chip tone="green" dot>Ready for pricing</Chip>
            : <Chip tone="red" dot>On hold</Chip>}
        </div>

        <div className={`mx-6 mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border px-4 py-3 ${r.ready ? "border-emerald-200 bg-emerald-50/60" : "border-rose-200 bg-rose-50/60"}`}>
          <div className="flex items-start gap-3">
            {r.ready ? <CheckCircle2 size={18} className="mt-px text-emerald-600" /> : <PauseCircle size={18} className="mt-px text-rose-600" />}
            <div className="text-[13.5px]">
              <div className="font-medium text-ink">{r.ready ? "Nothing essential is missing" : `${r.counts.blocking} essential item${r.counts.blocking === 1 ? " is" : "s are"} missing`}</div>
              <div className="text-muted">
                {r.ready ? "Review the flagged points, then set the prices." : "A reply asking the customer for the missing details has been drafted."}
              </div>
            </div>
          </div>
          <Button variant="secondary" onClick={() => setTab(r.ready ? "quotation" : "reply")}>
            {r.ready ? "Prepare quotation" : "Open draft reply"} <ArrowRight size={15} />
          </Button>
        </div>

        <div className="grid grid-cols-2 gap-px overflow-hidden border-y border-line bg-line mt-5 md:grid-cols-4">
          <Stat label="Line items" value={r.items.length} />
          <Stat label="Missing" value={r.counts.blocking} tone={r.counts.blocking ? "text-rose-600" : undefined} />
          <Stat label="To check" value={r.counts.check} tone={r.counts.check ? "text-amber-600" : undefined} />
          <Stat label="Assumptions" value={r.counts.assumption} tone={r.counts.assumption ? "text-sky-600" : undefined} />
        </div>

        <dl className="grid gap-x-6 gap-y-3 px-6 py-4 sm:grid-cols-3 xl:grid-cols-6">
          {facts.map(([k, v]) => (
            <div key={k} className="min-w-0">
              <dt className="label">{k}</dt>
              <dd className="mt-0.5 truncate text-[13.5px]">{v}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="card overflow-hidden">
        <nav className="scroll-quiet flex overflow-x-auto border-b border-line px-3">
          {tabs.map((t) => (
            <button key={t.id} onClick={() => setTab(t.id)}
              className={`-mb-px flex shrink-0 items-center gap-2 border-b-2 px-3 py-3 text-[13.5px] font-medium transition ${tab === t.id ? "border-brand text-ink" : "border-transparent text-muted hover:text-ink"}`}>
              {t.label}
              {t.count !== undefined && (
                <span className={`num rounded-full px-1.5 text-[11.5px] leading-5 ${t.alert ? "bg-rose-100 text-rose-700" : "bg-slate-100 text-muted"}`}>{t.count}</span>
              )}
              {t.count === undefined && t.alert && <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />}
            </button>
          ))}
        </nav>
        {tab === "items" && <ItemsTab r={r} />}
        {tab === "history" && <HistoryTab r={r} />}
        {tab === "review" && <ReviewTab r={r} />}
        {tab === "inquiry" && <InquiryTab r={r} />}
        {tab === "quotation" && <QuotationTab r={r} />}
        {tab === "reply" && <ReplyTab r={r} />}
        {tab === "evidence" && <EvidenceTab r={r} />}
      </section>
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: number; tone?: string }) {
  return (
    <div className="bg-white px-6 py-3.5">
      <div className="label">{label}</div>
      <div className={`num mt-0.5 text-[22px] font-semibold tracking-tight ${tone ?? "text-ink"}`}>{value}</div>
    </div>
  );
}

function HistoryCell({ item }: { item: Item }) {
  const t = tierOf(item);
  const q = quotesOf(item)[0];
  return (
    <div className="space-y-1">
      <Chip tone={t.tone}>{t.label}</Chip>
      {q && (
        <div className="max-w-[170px] text-[12px] leading-snug text-muted" title={q.description}>
          {q.quote_id}{q.age_months != null && ` · ${age(q.age_months)} old`}
          {show(item.match_tier?.value) === "similar" && ` · similarity ${Number(q.similarity).toFixed(2)}`}
        </div>
      )}
    </div>
  );
}

function ItemsTab({ r }: { r: Result }) {
  if (!r.items.length) return <Empty>No line items were found in this inquiry.</Empty>;
  return (
    <>
      <Table head={["#", "Part", "Quantity", "Material", "Drawing", "Quote history", "Ref. price", "Customer price"]} align={{ 6: "right", 7: "right" }}>
        {r.items.map((item, i) => {
          const alt = show(item.material_alternatives?.value);
          const ppu = show(item.pieces_per_unit?.value);
          return (
            <tr key={i} className="hover:bg-slate-50/60">
              <Td cls="num w-10 text-muted">{i + 1}</Td>
              <Td cls="min-w-[210px] max-w-[320px]">
                <div className="font-medium"><Value f={item.part_number} blocking mono /></div>
                <div className="mt-0.5 line-clamp-2 text-[12.5px] text-muted" title={show(item.description?.value)}>{show(item.description?.value)}</div>
              </Td>
              <Td cls="whitespace-nowrap">
                <div className="num"><Value f={item.quantity} blocking /> {show(item.unit?.value) && <span className="text-muted">{show(item.unit?.value)}</span>}</div>
                {ppu && <div className="text-[12px] text-muted">{ppu} pcs per {show(item.unit?.value).toLowerCase() || "unit"}</div>}
              </Td>
              <Td cls="min-w-[160px]">
                <Value f={item.material} blocking />
                {alt && <div className="mt-0.5 text-[12px] text-muted">Alternative: {alt}</div>}
              </Td>
              <Td><Value f={item.drawing_ref} blocking mono /></Td>
              <Td><HistoryCell item={item} /></Td>
              <Td cls="num whitespace-nowrap text-right"><PriceCell use={refUse(item)} /></Td>
              <Td cls="num whitespace-nowrap text-right"><PriceCell use={custUse(item)} /></Td>
            </tr>
          );
        })}
      </Table>
      <div className="border-t border-line px-5 py-3">
        <Legend>
          <span>Prices follow the owner's rule: a past price of the same part anchors the quote for one year. Older prices are recalculated, and similar parts show no price.</span>
        </Legend>
      </div>
    </>
  );
}

function HistoryTab({ r }: { r: Result }) {
  const n = (t: string) => r.items.filter((i) => show(i.match_tier?.value) === t).length;
  return (
    <div className="space-y-5 p-5">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-[13px] text-muted">
        <span>Searched <b className="font-semibold text-ink">{r.history.count}</b> past records in <span className="font-mono text-[12.5px]">{r.history.file}</span>{r.history.is_example && " (example data)"}</span>
        <span className="inline-flex items-center gap-1.5"><Chip tone="green">Same part</Chip> {n("exact")}</span>
        <span className="inline-flex items-center gap-1.5"><Chip tone="amber">Similar part</Chip> {n("similar")}</span>
        <span className="inline-flex items-center gap-1.5"><Chip tone="gray">No record</Chip> {n("none")}</span>
      </div>
      {r.items.map((item, i) => {
        const t = tierOf(item);
        const quotes = quotesOf(item);
        return (
          <div key={i} className="overflow-hidden rounded-lg border border-line">
            <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50/80 px-4 py-2.5">
              <div className="flex min-w-0 items-center gap-3">
                <span className="num text-[12px] text-faint">{i + 1}</span>
                <span className="font-mono text-[12.5px] font-medium text-ink">{show(item.part_number?.value) || "No part number"}</span>
                <span className="truncate text-[12.5px] text-muted">{show(item.description?.value)}</span>
              </div>
              <Chip tone={t.tone}>{t.label}</Chip>
            </div>
            {quotes.length ? (
              <Table head={["Record", "Part number", "Description", "Quantity", "Price", "Date", "Customer", ...(t.label === "Similar part" ? ["Similarity"] : [])]} align={{ 3: "right", 4: "right", 7: "right" }}>
                {quotes.map((q, k) => (
                  <tr key={k}>
                    <Td cls="font-mono text-[12.5px]">{q.quote_id}</Td>
                    <Td cls="font-mono text-[12.5px]">{q.part_number}</Td>
                    <Td cls="min-w-[200px]">{q.description}</Td>
                    <Td cls="num whitespace-nowrap text-right">{q.quantity} {q.unit && <span className="text-muted">{q.unit}</span>}</Td>
                    <Td cls="num whitespace-nowrap text-right font-medium text-ink">{t.label === "Similar part" ? <span className="text-[12px] font-normal text-muted" title="A similar part is a reference for the process, not for the price">not used</span> : money(q.price, q.currency)}</Td>
                    <Td cls="whitespace-nowrap">{q.quoted_date}{q.age_months != null && <span className="text-muted"> · {age(q.age_months)} old</span>}</Td>
                    <Td>{q.customer}</Td>
                    {t.label === "Similar part" && <Td cls="num text-right">{Number(q.similarity).toFixed(2)}</Td>}
                  </tr>
                ))}
              </Table>
            ) : <div className="px-4 py-3 text-[13px] text-muted">{item.match_tier?.note ?? "No past record of this part or a similar one."}</div>}
          </div>
        );
      })}
      <p className="text-[12.5px] text-muted">Newest records first. A similar part is a different part: its price points to the process, not to the price of this part.</p>
    </div>
  );
}

function ReviewTab({ r }: { r: Result }) {
  if (!r.issues.length) return <Empty>Nothing needs attention.</Empty>;
  const order: Issue["severity"][] = ["blocking", "check", "assumption", "info"];
  return (
    <div className="space-y-6 p-5">
      {order.map((sev) => {
        const list = r.issues.filter((i) => i.severity === sev);
        if (!list.length) return null;
        const s = SEVERITY[sev];
        const Icon = s.icon;
        return (
          <div key={sev}>
            <div className="mb-2 flex items-baseline gap-2">
              <h3 className="text-[13.5px] font-semibold text-ink">{s.title}</h3>
              <span className="num text-[12px] text-muted">{list.length}</span>
              <span className="text-[12.5px] text-muted">· {s.hint}</span>
            </div>
            <ul className={`divide-y divide-line overflow-hidden rounded-lg border ${s.ring}`}>
              {list.map((i, k) => (
                <li key={k} className="flex gap-3 bg-white/70 px-4 py-3">
                  <Icon size={16} className={`mt-0.5 shrink-0 ${s.color}`} />
                  <div className="min-w-0">
                    <div className="text-[12.5px] text-muted">
                      <span className="font-medium text-body">{i.where === "header" ? "Inquiry" : i.where.replace(/^line/, "Line")}</span> · {labelOf(i.field)}
                    </div>
                    <div className="mt-0.5 text-[13.5px] leading-relaxed text-ink">{i.message}</div>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </div>
  );
}

function InquiryTab({ r }: { r: Result }) {
  return (
    <div className="grid gap-0 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <div className="border-b border-line p-5 lg:border-b-0 lg:border-r">
        <h3 className="mb-3 text-[13.5px] font-semibold text-ink">Details read from the inquiry</h3>
        <dl className="divide-y divide-line">
          {r.header.map((f) => (
            <div key={f.name} className="grid grid-cols-[130px_1fr] gap-3 py-2.5">
              <dt className="text-[13px] text-muted">{labelOf(f.name)}</dt>
              <dd className="text-[13.5px]"><Value f={f} fallback="Not stated" /></dd>
            </div>
          ))}
        </dl>
        <div className="mt-4"><Legend /></div>
      </div>
      <div className="p-5">
        <h3 className="mb-3 text-[13.5px] font-semibold text-ink">Original message</h3>
        <pre className="scroll-quiet max-h-[560px] overflow-auto whitespace-pre-wrap rounded-lg border border-line bg-slate-50/60 p-4 font-sans text-[13px] leading-relaxed text-body">{r.text}</pre>
      </div>
    </div>
  );
}

function QuotationTab({ r }: { r: Result }) {
  const suggest = (item: Item) => {
    const c = custUse(item), ref = refUse(item);
    return c.usable ? c.value : ref.usable ? ref.value : null;
  };
  const basis = (item: Item) => {
    const c = custUse(item), ref = refUse(item);
    if (c.usable) return `Last price to this customer (${age(c.age)} old)`;
    if (ref.usable) return `Latest price of this part (${age(ref.age)} old)`;
    if (ref.value != null && ref.age != null && ref.age < 24) return `Last price ${age(ref.age)} old: recalculate material and exchange rate`;
    if (ref.value != null) return "Last price too old or undated: calculate from scratch";
    if (show(item.match_tier?.value) === "similar") return "Similar part only: calculate from scratch";
    return "No record: calculate from scratch";
  };
  const [prices, setPrices] = useState<string[]>(() => r.items.map((i) => String(suggest(i) ?? "")));
  const [company, setCompany] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const currency = show(r.header.find((f) => f.name === "currency")?.value);
  const nums = prices.map((p) => (p.trim() === "" || isNaN(Number(p)) ? null : Number(p)));
  const total = useMemo(() => r.items.reduce((s, it, i) => s + (nums[i] ?? 0) * (Number(it.quantity?.value) || 0), 0), [prices]);
  const fmt = (n: number) => n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  if (!r.ready) return (
    <div className="flex items-start gap-3 p-6 text-[13.5px] text-body">
      <AlertTriangle size={17} className="mt-px shrink-0 text-amber-600" />
      <span>The quotation can be prepared once the missing information has arrived. See <b>Review</b> and <b>Customer reply</b>.</span>
    </div>
  );
  return (
    <div className="p-5">
      <p className="mb-4 max-w-3xl text-[13px] text-muted">
        Enter the unit price for each line. A price is suggested only from the same part quoted within the last year, to this customer first.
        Older prices and similar parts are not pre-filled. The price is always your decision.
      </p>
      <div className="overflow-hidden rounded-lg border border-line">
        <Table head={["Part", "Quantity", `Unit price${currency ? ` (${currency})` : ""}`, "Basis", "Line total"]} align={{ 1: "right", 4: "right" }}>
          {r.items.map((item, i) => (
            <tr key={i}>
              <Td cls="font-mono text-[12.5px] text-ink">{show(item.part_number.value)}</Td>
              <Td cls="num whitespace-nowrap text-right">{show(item.quantity.value)} <span className="text-muted">{show(item.unit?.value)}</span></Td>
              <Td>
                <input value={prices[i]} inputMode="decimal" placeholder="0.00" aria-label={`Unit price for ${show(item.part_number.value)}`}
                  onChange={(e) => setPrices(prices.map((p, j) => (j === i ? e.target.value : p)))}
                  className="num w-36 rounded-md border border-line-strong bg-white px-3 py-1.5 text-right text-ink shadow-sm outline-none focus:border-brand focus:ring-4 focus:ring-brand/10" />
              </Td>
              <Td cls="text-muted">{basis(item)}</Td>
              <Td cls="num whitespace-nowrap text-right font-medium text-ink">{nums[i] != null ? fmt(nums[i]! * (Number(item.quantity.value) || 0)) : ""}</Td>
            </tr>
          ))}
        </Table>
        <div className="flex justify-end border-t border-line bg-slate-50/80 px-4 py-3 text-[14px]">
          <span className="text-muted">Total{currency && ` (${currency})`}</span>
          <span className="num ml-6 w-36 text-right font-semibold text-ink">{fmt(total)}</span>
        </div>
      </div>
      <div className="mt-5 flex flex-wrap items-end gap-3">
        <label className="block">
          <span className="label">Company name on the quotation</span>
          <input value={company} onChange={(e) => setCompany(e.target.value)} placeholder="Your company"
            className="mt-1 block w-72 rounded-lg border border-line-strong bg-white px-3 py-2 text-ink shadow-sm outline-none placeholder:text-faint focus:border-brand focus:ring-4 focus:ring-brand/10" />
        </label>
        <Button variant="primary" disabled={busy}
          onClick={() => { setBusy(true); downloadQuotation(r.case_id, nums, company || "[Company name]").then(() => setError(""), (e) => setError(String(e.message))).finally(() => setBusy(false)); }}>
          <Download size={15} /> Download quotation (.docx)
        </Button>
      </div>
      {error && <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-[13px] text-amber-900">{error}</div>}
      <p className="mt-3 text-[12px] text-muted">The document opens in Word for final editing. It carries a signature line and is valid only once signed.</p>
    </div>
  );
}

function ReplyTab({ r }: { r: Result }) {
  const [text, setText] = useState(r.client_email ?? "");
  const [copied, setCopied] = useState(false);
  if (!r.client_email) return (
    <div className="flex items-start gap-3 p-6 text-[13.5px] text-body">
      <CheckCircle2 size={17} className="mt-px shrink-0 text-emerald-600" />
      <span>Nothing essential is missing, so there is no need to write to the customer before quoting.</span>
    </div>
  );
  const save = () => {
    const url = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
    Object.assign(document.createElement("a"), { href: url, download: `reply_${r.case_id}.txt` }).click();
    URL.revokeObjectURL(url);
  };
  const contact = show(r.header.find((f) => f.name === "contact")?.value);
  return (
    <div className="p-5">
      <div className="max-w-3xl overflow-hidden rounded-lg border border-line">
        <div className="flex items-center gap-3 border-b border-line bg-slate-50/80 px-4 py-2.5 text-[13px]">
          <span className="text-muted">To</span><span className="text-ink">{contact || "Customer"}</span>
          <span className="ml-auto text-[12px] text-muted">Draft. Edit before sending.</span>
        </div>
        <textarea value={text} onChange={(e) => setText(e.target.value)} rows={14} aria-label="Reply to the customer"
          className="block w-full resize-y bg-white p-4 text-[13.5px] leading-relaxed text-ink outline-none" />
      </div>
      <div className="mt-3 flex gap-2">
        <Button variant="primary" onClick={() => navigator.clipboard.writeText(text).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1600); })}>
          {copied ? <Check size={15} /> : <Copy size={15} />} {copied ? "Copied" : "Copy text"}
        </Button>
        <Button onClick={save}><Download size={15} /> Download (.txt)</Button>
      </div>
    </div>
  );
}

const STATUS_LABEL: Record<string, [string, "green" | "red" | "amber" | "blue"]> = {
  found: ["Stated", "green"], missing: ["Missing", "red"], needs_review: ["Check", "amber"], inferred: ["Assumed", "blue"],
};

function EvidenceTab({ r }: { r: Result }) {
  return (
    <>
      <p className="px-5 pt-4 text-[13px] text-muted">Every value with the exact words in the inquiry it was taken from.</p>
      <div className="mt-3">
        <Table head={["Where", "Field", "Value", "Status", "Source text", "Note"]}>
          {r.evidence.map((e, i) => {
            const s = STATUS_LABEL[e.status];
            return (
              <tr key={i}>
                <Td cls="whitespace-nowrap text-muted">{e.where === "inquiry" ? "Inquiry" : e.where.replace(/^line/, "Line")}</Td>
                <Td cls="whitespace-nowrap">{labelOf(e.field)}</Td>
                <Td cls="text-ink">{e.value || undefined}</Td>
                <Td>{s ? <Chip tone={s[1]}>{s[0]}</Chip> : e.status}</Td>
                <Td cls="min-w-[220px]">{e.evidence ? <span className="rounded bg-amber-50 px-1 py-0.5 font-mono text-[12px] text-amber-950 ring-1 ring-amber-200/70">{e.evidence}</span> : undefined}</Td>
                <Td cls="min-w-[200px] text-[12.5px] text-muted">{e.note || undefined}</Td>
              </tr>
            );
          })}
        </Table>
      </div>
    </>
  );
}
