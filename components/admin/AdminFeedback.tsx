"use client";

import { useEffect, useState } from "react";
import { X } from "lucide-react";

interface AdminFeedbackProps {
  error?: string;
  notice?: string;
  progress?: string;
  className?: string;
}

function FeedbackMessage({
  message,
  kind,
}: {
  message: string;
  kind: "error" | "notice" | "progress";
}) {
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    setDismissed(false);
  }, [message]);

  if (dismissed) return null;

  const style = kind === "error"
    ? "border-red-200 bg-red-50 text-red-800"
    : kind === "notice"
      ? "border-[#d4e5d6] bg-[#edf5ee] text-cms-success"
      : "border-cms-border bg-cms-surface text-cms-text";

  return (
    <div className={`pointer-events-auto flex items-start justify-between gap-3 rounded-lg border p-3 text-sm shadow-lg ${style}`}>
      <p role={kind === "error" ? "alert" : "status"}>{message}</p>
      <button
        type="button"
        aria-label={`Dismiss ${kind === "error" ? "error" : kind === "notice" ? "notice" : "progress message"}`}
        onClick={() => setDismissed(true)}
        className="shrink-0 rounded p-1 opacity-70 transition-opacity hover:opacity-100"
      >
        <X size={15} aria-hidden="true" />
      </button>
    </div>
  );
}

export function AdminFeedback({
  error,
  notice,
  progress,
  className = "",
}: AdminFeedbackProps) {
  if (!error && !notice && !progress) return null;

  return (
    <div className={`pointer-events-none fixed bottom-4 right-4 z-[100] flex w-[calc(100vw_-_2rem)] max-w-md flex-col gap-2 ${className}`} aria-live="polite">
      {progress && <FeedbackMessage message={progress} kind="progress" />}
      {error && <FeedbackMessage message={error} kind="error" />}
      {notice && <FeedbackMessage message={notice} kind="notice" />}
    </div>
  );
}
