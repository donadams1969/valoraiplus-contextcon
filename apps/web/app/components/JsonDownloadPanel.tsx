"use client";

import { useState } from "react";

type Props = {
  json: string;
  filename: string;
  title?: string;
  description?: string;
};

export default function JsonDownloadPanel({ json, filename, title = "JSON preview", description }: Props) {
  const [status, setStatus] = useState("");
  const [copied, setCopied] = useState(false);
  const byteSize = new TextEncoder().encode(json).length;

  function download() {
    const blob = new Blob([json], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setStatus(`Downloaded ${filename}.`);
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(json);
      setCopied(true);
      setStatus("Copied the complete JSON to the clipboard.");
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setStatus("Clipboard access was blocked. Select the preview text and copy it manually.");
    }
  }

  return (
    <div className="surface p-4 md:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="kicker">{title}</div>
          {description ? <p className="text-xs muted mt-1 max-w-2xl leading-relaxed">{description}</p> : null}
        </div>
        <span className="badge badge-gray">{byteSize.toLocaleString()} bytes</span>
      </div>
      <pre className="json-preview mt-3" tabIndex={0} aria-label={`${title} contents`}>
        {json}
      </pre>
      <div className="flex flex-wrap gap-2 mt-3">
        <button type="button" className="btn btn-primary" onClick={download}>
          Download .json
        </button>
        <button type="button" className="btn" onClick={copy}>
          {copied ? "Copied" : "Copy raw JSON"}
        </button>
      </div>
      <p className="text-xs muted mt-2" role="status" aria-live="polite">
        {status}
      </p>
    </div>
  );
}
