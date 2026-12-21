import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { clearStorageError, onStorageError, storageAvailable } from "@/lib/store";

/** Visible message for blocked, full or damaged browser storage. */
export default function StorageAlert() {
  const [message, setMessage] = useState<string | null>(
    storageAvailable() ? null : "This browser is blocking storage, so changes will be lost when you close the page.",
  );
  useEffect(() => onStorageError(setMessage), []);
  if (!message) return null;
  return (
    <div role="alert" className="fixed inset-x-3 bottom-3 z-[100] mx-auto flex max-w-xl items-start gap-3 rounded-xl border border-destructive/60 bg-card p-4 text-sm shadow-lg">
      <span className="flex-1">{message}</span>
      <button type="button" aria-label="Dismiss" onClick={() => { clearStorageError(); setMessage(null); }}>
        <X className="size-4" aria-hidden="true" />
      </button>
    </div>
  );
}
