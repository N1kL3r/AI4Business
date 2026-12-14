import { useEffect, useState } from "react";
import { AlertTriangle, FileSearch, ListChecks, Mail } from "lucide-react";
import { analyze, getStatus, type Input } from "./api";
import { TopBar } from "./Header";
import { InputPanel } from "./InputPanel";
import { Results } from "./Results";
import type { Result, ServerStatus, Settings } from "./types";

export default function App() {
  const [settings, setSettings] = useState<Settings>({ mode: "ai", model: "qwen3.5:9b", fresh: false });
  const [status, setStatus] = useState<ServerStatus | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [messages, setMessages] = useState<{ warnings: string[]; sources: string[] }>({ warnings: [], sources: [] });

  useEffect(() => {
    const t = setTimeout(() => getStatus(settings).then((s) => { setStatus(s); setError(""); }, (e) => { setStatus(null); setError(e.message); }), 300);
    return () => clearTimeout(t);
  }, [settings.mode, settings.model]);

  const run = async (input: Input) => {
    setLoading(true); setError(""); setResult(null);
    try {
      const out = await analyze(input, settings);
      setMessages({ warnings: out.warnings ?? [], sources: out.sources ?? [] });
      if ("error" in out) setError(out.error); else setResult(out);
    } catch (e) { setError((e as Error).message); }
    setLoading(false);
  };

  return (
    <div className="flex h-full flex-col">
      <TopBar status={status} settings={settings} />
      <div className="grid min-h-0 flex-1 lg:grid-cols-[360px_1fr]">
        <aside className="scroll-quiet overflow-y-auto border-r border-line bg-white">
          <InputPanel status={status} settings={settings} onSettings={setSettings} loading={loading} onRun={run} messages={messages} />
        </aside>
        <main className="scroll-quiet overflow-y-auto">
          <div className="mx-auto max-w-[1280px] p-5 lg:p-8">
            {error && (
              <div className="mb-5 flex gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-[13.5px] text-rose-900">
                <AlertTriangle size={17} className="mt-px shrink-0 text-rose-600" /> <span>{error}</span>
              </div>
            )}
            {loading ? <Loading /> : result ? <Results key={result.case_id + result.saved} r={result} /> : <Welcome />}
          </div>
        </main>
      </div>
    </div>
  );
}

function Loading() {
  return (
    <div className="card p-6">
      <div className="flex items-center gap-3">
        <div className="h-5 w-5 animate-spin rounded-full border-2 border-brand/20 border-t-brand" />
        <div>
          <div className="text-[14px] font-medium text-ink">Reading the inquiry</div>
          <div className="text-[12.5px] text-muted">Extracting the details, checking them and searching the quote history. With the AI model this can take a minute.</div>
        </div>
      </div>
      <div className="mt-6 grid grid-cols-4 gap-3">{[0, 1, 2, 3].map((i) => <div key={i} className="skeleton h-16" />)}</div>
      <div className="mt-6 space-y-3">{[0, 1, 2, 3, 4].map((i) => <div key={i} className="skeleton h-9" />)}</div>
    </div>
  );
}

function Welcome() {
  const steps = [
    [FileSearch, "Read", "Every part, quantity, material and drawing is taken from the inquiry, with the words it came from."],
    [ListChecks, "Check", "Missing or unclear details are flagged. Past quotations of the same or similar parts are shown."],
    [Mail, "Respond", "Ask the customer for what is missing, or prepare the quotation for signature."],
  ] as const;
  return (
    <div className="card px-8 py-12">
      <div className="mx-auto max-w-2xl text-center">
        <h1 className="text-[22px] font-semibold tracking-tight text-ink">Start with a customer inquiry</h1>
        <p className="mt-2 text-[14px] text-muted">Upload or paste a request for quotation on the left, then select Read inquiry.</p>
      </div>
      <div className="mx-auto mt-10 grid max-w-4xl gap-4 md:grid-cols-3">
        {steps.map(([Icon, title, text], i) => (
          <div key={title} className="rounded-xl border border-line bg-slate-50/50 p-5">
            <div className="flex items-center gap-2.5">
              <div className="grid h-8 w-8 place-items-center rounded-lg bg-brand-soft text-brand"><Icon size={16} /></div>
              <div className="text-[13.5px] font-semibold text-ink"><span className="mr-1 text-faint">{i + 1}.</span>{title}</div>
            </div>
            <p className="mt-3 text-[13px] leading-relaxed text-muted">{text}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
