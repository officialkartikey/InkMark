"use client";
import { useState } from "react";
import { ScanText } from "lucide-react";
import { api, Score, Button, count, Result, Notice } from "../common";
export default function Detector() {
  const [text, set] = useState(""),
    [score, show] = useState<Score>(),
    [busy, load] = useState(false),
    [error, report] = useState("");
  function update(value: string) {
    set(value);
    show(undefined);
    report("");
  }
  return (
    <>
      <div className="eyebrow">Inkmark tools</div>
      <h1>AI content detector</h1>
      <p className="lead">
        Check an article with Desklib. Submitted text is never saved.
      </p>
      <div className="split mt-8">
        <div className="panel space-y-5">
          <textarea
            rows={15}
            disabled={busy}
            value={text}
            aria-label="Article text"
            placeholder="Paste your text here…"
            onChange={(e) => update(e.target.value)}
          />
          <small>
            {count(text)} words · {text.length.toLocaleString()} / 30,000
            characters
          </small>
          <Notice value={error} />
          <div className="flex flex-wrap gap-3">
            <Button
              disabled={busy}
              onClick={async () => {
                if (!text.trim() || text.length > 30000)
                  return report("Enter 1 to 30,000 characters.");
                load(true);
                report("");
                show(undefined);
                try {
                  show(await api<Score>("/ai/detect", { text }));
                } catch (e) {
                  report((e as Error).message);
                } finally {
                  load(false);
                }
              }}
            >
              <ScanText size={18} />
              {busy ? "Analyzing…" : "Analyze Content"}
            </Button>
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => update("")}
            >
              Clear
            </Button>
          </div>
        </div>
        {score ? (
          <Result score={score} />
        ) : (
          <div className="panel space-y-5">
            <ScanText size={36} />
            <h3>{busy ? "Reading every chunk…" : "Analysis results"}</h3>
            <p>
              AI detection scores are estimates and may be inaccurate. They
              should not be considered definitive proof of authorship.
            </p>
          </div>
        )}
      </div>
    </>
  );
}
