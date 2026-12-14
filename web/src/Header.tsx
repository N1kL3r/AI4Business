import { Lock } from "lucide-react";
import type { ServerStatus, Settings } from "./types";
import { Dot } from "./ui";

export function TopBar({ status, settings }: { status: ServerStatus | null; settings: Settings }) {
  const modelOk = settings.mode === "rules" || !!status?.model.ok;
  const historyOk = !!status && !status.history.is_example && !status.history.error;
  return (
    <header className="flex h-14 shrink-0 items-center justify-between border-b border-line bg-white px-5">
      <div className="flex items-center gap-3">
        <div className="grid h-8 w-8 place-items-center rounded-lg bg-ink">
          <svg viewBox="0 0 20 20" className="h-[18px] w-[18px]" aria-hidden>
            <path d="M4 4.5h8.5l3.5 3.5v7.5H4z" fill="none" stroke="#fff" strokeWidth="1.6" strokeLinejoin="round" />
            <path d="M7 10h6M7 12.8h4" stroke="#93b4ff" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
        </div>
        <div className="leading-tight">
          <div className="text-[14.5px] font-semibold text-ink">Quote Assistant</div>
          <div className="text-[11.5px] text-muted">Inquiry review and quotation</div>
        </div>
      </div>

      <div className="hidden items-center gap-2 md:flex">
        <Pill tone={modelOk ? "green" : "amber"}
          title={settings.mode === "ai" ? status?.model.message : "Rule-based reader, no AI model"}>
          {settings.mode === "rules" ? "Reader: rules" : status?.model.ok ? settings.model : "Model offline"}
        </Pill>
        <Pill tone={historyOk ? "green" : "amber"} title={status ? `File: ${status.history.file}` : undefined}>
          {status
            ? status.history.error ? "Quote history: error"
              : `Quote history: ${status.history.count} records${status.history.is_example ? " (example)" : ""}`
            : "Server not reachable"}
        </Pill>
        <span className="ml-2 hidden items-center gap-1.5 text-[12px] text-muted lg:inline-flex">
          <Lock size={13} /> Runs locally
        </span>
      </div>
    </header>
  );
}

function Pill({ tone, title, children }: { tone: "green" | "amber"; title?: string; children: React.ReactNode }) {
  return (
    <span title={title} className="inline-flex items-center gap-2 rounded-full border border-line bg-white px-3 py-1 text-[12px] font-medium text-body">
      <Dot tone={tone} /> {children}
    </span>
  );
}
