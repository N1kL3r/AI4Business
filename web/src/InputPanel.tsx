import { useRef, useState } from "react";
import { ChevronDown, FileText, Loader2, Paperclip, ShieldCheck, Sparkles, UploadCloud, X } from "lucide-react";
import type { Input } from "./api";
import type { ServerStatus, Settings } from "./types";
import { Button, Segmented } from "./ui";

type Tab = "upload" | "paste" | "sample";

interface Props {
  status: ServerStatus | null;
  settings: Settings;
  onSettings: (s: Settings) => void;
  loading: boolean;
  onRun: (input: Input) => void;
  messages: { warnings: string[]; sources: string[] };
}

const sampleName = (s: string) => s.replace(/_/g, " ").replace(/^case0?(\d+)/i, "Case $1 ·").replace(/customer (\w+)/i, "Customer $1");

export function InputPanel({ status, settings, onSettings, loading, onRun, messages }: Props) {
  const [tab, setTab] = useState<Tab>("upload");
  const [files, setFiles] = useState<File[]>([]);
  const [pasted, setPasted] = useState("");
  const [sample, setSample] = useState("");
  const [drag, setDrag] = useState(false);
  const [advanced, setAdvanced] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const add = (list: FileList | null) => list && setFiles((f) => [...f, ...Array.from(list)]);
  const chosenSample = sample || status?.samples[0] || "";
  const ready = tab === "upload" ? files.length > 0 : tab === "paste" ? pasted.trim().length > 0 : !!chosenSample;
  const run = () =>
    onRun({ files: tab === "upload" ? files : [], pasted: tab === "paste" ? pasted : "", sample: tab === "sample" ? chosenSample : "" });

  return (
    <div className="flex min-h-full flex-col gap-6 p-5">
      <div>
        <h2 className="text-[15px] font-semibold text-ink">New inquiry</h2>
        <p className="mt-0.5 text-[12.5px] text-muted">Load a customer request to check it and prepare a quotation.</p>
      </div>

      <section className="space-y-3">
        <Segmented<Tab> value={tab} onChange={setTab} options={[["upload", "Upload"], ["paste", "Paste text"], ["sample", "Samples"]]} />

        {tab === "upload" && (
          <>
            <div role="button" tabIndex={0} onClick={() => inputRef.current?.click()}
              onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && inputRef.current?.click()}
              onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
              onDrop={(e) => { e.preventDefault(); setDrag(false); add(e.dataTransfer.files); }}
              className={`cursor-pointer rounded-xl border border-dashed px-4 py-7 text-center transition ${drag ? "border-brand bg-brand-soft" : "border-line-strong bg-slate-50/60 hover:border-brand/60 hover:bg-brand-soft/50"}`}>
              <div className="mx-auto grid h-10 w-10 place-items-center rounded-full bg-white shadow-sm ring-1 ring-line">
                <UploadCloud size={18} className="text-brand" />
              </div>
              <div className="mt-3 text-[13.5px] font-medium text-ink">
                <span className="text-brand">Choose files</span> or drag them here
              </div>
              <div className="mt-1 text-[12px] leading-snug text-muted">
                Email (.eml, .msg), PDF, Word, Excel, chat exports or ZIP. Several files are read as one inquiry.
              </div>
              <input ref={inputRef} type="file" multiple hidden onChange={(e) => { add(e.target.files); e.target.value = ""; }} />
            </div>
            {files.length > 0 && (
              <ul className="divide-y divide-line rounded-lg border border-line">
                {files.map((f, i) => (
                  <li key={i} className="flex items-center gap-2.5 px-3 py-2">
                    <Paperclip size={14} className="shrink-0 text-faint" />
                    <span className="flex-1 truncate text-[13px] text-ink">{f.name}</span>
                    <span className="num text-[12px] text-muted">{Math.max(1, Math.round(f.size / 1024))} KB</span>
                    <button aria-label={`Remove ${f.name}`} onClick={() => setFiles(files.filter((_, j) => j !== i))}
                      className="rounded p-0.5 text-faint hover:bg-slate-100 hover:text-ink"><X size={14} /></button>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}

        {tab === "paste" && (
          <textarea value={pasted} onChange={(e) => setPasted(e.target.value)} rows={12}
            placeholder="Paste the email, chat message or notes here. From, Date and Subject lines help but are optional."
            className="w-full resize-y rounded-lg border border-line-strong bg-white p-3 text-[13px] leading-relaxed text-ink shadow-sm outline-none placeholder:text-faint focus:border-brand focus:ring-4 focus:ring-brand/10" />
        )}

        {tab === "sample" && (
          <div className="space-y-2">
            {status?.samples.length ? status.samples.map((s) => (
              <label key={s} className={`flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2.5 transition ${chosenSample === s ? "border-brand bg-brand-soft/60 ring-1 ring-brand" : "border-line hover:border-line-strong"}`}>
                <input type="radio" name="sample" checked={chosenSample === s} onChange={() => setSample(s)} className="accent-[var(--color-brand)]" />
                <FileText size={15} className="text-muted" />
                <span className="text-[13px] font-medium text-ink">{sampleName(s)}</span>
              </label>
            )) : <p className="text-[13px] text-muted">No sample inquiries found in data/inbox.</p>}
          </div>
        )}

        {messages.sources.length > 0 && (
          <div className="space-y-1">
            {messages.sources.map((s) => <div key={s} className="truncate text-[12px] text-muted" title={s}>Read: {s}</div>)}
          </div>
        )}
        {messages.warnings.map((w) => (
          <div key={w} className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[12.5px] leading-snug text-amber-900">{w}</div>
        ))}
      </section>

      <section className="space-y-2.5">
        <div className="label">Reading method</div>
        <Segmented<Settings["mode"]> value={settings.mode} onChange={(mode) => onSettings({ ...settings, mode })}
          options={[["ai", "AI model"], ["rules", "Rules only"]]} />
        <p className="text-[12px] leading-snug text-muted">
          {settings.mode === "ai"
            ? status?.model.ok ? "Reads any layout and language. Every value is checked against the inquiry text." : "The AI model is not running. Start Ollama on this computer, or switch to Rules only. Saved readings of the samples still open."
            : "Fixed patterns without AI. Fast, but reliable only for familiar layouts."}
        </p>
        {settings.mode === "ai" && (
          <div>
            <button onClick={() => setAdvanced(!advanced)} className="inline-flex items-center gap-1 text-[12px] font-medium text-muted hover:text-ink">
              <ChevronDown size={14} className={`transition ${advanced ? "rotate-180" : ""}`} /> Advanced
            </button>
            {advanced && (
              <div className="mt-2 space-y-3 rounded-lg border border-line bg-slate-50/60 p-3">
                <label className="block">
                  <span className="label">Model</span>
                  <input value={settings.model} onChange={(e) => onSettings({ ...settings, model: e.target.value })} spellCheck={false}
                    className="mt-1 w-full rounded-md border border-line-strong bg-white px-2.5 py-1.5 font-mono text-[12.5px] text-ink outline-none focus:border-brand focus:ring-4 focus:ring-brand/10" />
                </label>
                <label className="flex items-start gap-2 text-[12.5px] text-body">
                  <input type="checkbox" checked={settings.fresh} onChange={(e) => onSettings({ ...settings, fresh: e.target.checked })}
                    className="mt-0.5 accent-[var(--color-brand)]" />
                  Read again instead of reusing a saved answer
                </label>
              </div>
            )}
          </div>
        )}
      </section>

      <Button variant="primary" onClick={run} disabled={!ready || loading} className="h-11 w-full text-[14px]">
        {loading ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />}
        {loading ? "Reading inquiry…" : "Read inquiry"}
      </Button>

      <div className="mt-auto flex gap-2.5 rounded-lg bg-slate-50 p-3 text-[12px] leading-snug text-muted">
        <ShieldCheck size={16} className="mt-px shrink-0 text-emerald-600" />
        <span>All processing stays on this computer. Prices are set and quotations signed by a person.</span>
      </div>
    </div>
  );
}
