"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

type Sat = "SATISFIED" | "UNSATISFIED";
interface Uploads { maxFiles: number; maxFileMb: number; allowedExtensions: string[] }

/**
 * Works with and without JavaScript. The tiles are real radio buttons and the Unsatisfied-only fields are shown by
 * CSS (:has), so the form can be filled in and posted as a plain multipart form before any script has loaded.
 * Once the scripts run, the submit is sent with fetch instead, with friendlier messages.
 */
export default function SurveyForm({
  token, initial, reasons, uploads, initialError,
}: { token: string; initial?: Sat; reasons: string[]; uploads: Uploads; initialError?: string }) {
  const router = useRouter();
  const [sat, setSat] = useState<Sat | undefined>(initial);
  const [error, setError] = useState(initialError ?? "");
  const [busy, setBusy] = useState(false);
  const canAttach = uploads.maxFiles > 0 && uploads.allowedExtensions.length > 0;

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const choice = data.get("satisfaction");
    if (choice !== "SATISFIED" && choice !== "UNSATISFIED") return setError("Please choose how you feel about the resolution.");

    // Check files here for a quick message. The server checks again and is the real gate.
    const files = data.getAll("files").filter((x): x is File => x instanceof File && x.size > 0);
    if (choice === "UNSATISFIED") {
      if (files.length > uploads.maxFiles) return setError(`You can attach at most ${uploads.maxFiles} files.`);
      const tooBig = files.find((x) => x.size > uploads.maxFileMb * 1024 * 1024);
      if (tooBig) return setError(`${tooBig.name} is larger than ${uploads.maxFileMb} MB.`);
    }

    setBusy(true);
    setError("");
    data.delete("files");
    if (choice === "UNSATISFIED") files.forEach((x) => data.append("files", x));
    else { data.delete("dissatisfactionReason"); data.delete("callbackPreference"); } // hidden fields may still hold values
    try {
      const res = await fetch("/api/survey/submit", { method: "POST", body: data });
      if (res.ok) return router.push("/thank-you");
      const body = await res.json().catch(() => ({}));
      setError(body.error ?? "Could not submit. Please try again.");
    } catch {
      setError("Could not reach the server. Please check your connection and try again.");
    }
    setBusy(false);
  }

  return (
    // Without JavaScript this posts to the plain route, which answers with a redirect (thank-you page, or back here with a code).
    <form className="card" method="post" encType="multipart/form-data" action={`/api/survey/submit?plain=1&t=${encodeURIComponent(token)}`} onSubmit={onSubmit}>
      <input type="hidden" name="token" value={token} />
      <div className="choice" role="radiogroup" aria-label="Satisfaction">
        <label className="tile good">
          <input type="radio" name="satisfaction" value="SATISFIED" required checked={sat === "SATISFIED"} onChange={() => setSat("SATISFIED")} />
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9.5" /><path d="M8 14.2c1 1.4 2.4 2.1 4 2.1s3-.7 4-2.1" /><path d="M9 9.5h.01M15 9.5h.01" /></svg>
          Satisfied
        </label>
        <label className="tile bad">
          <input type="radio" name="satisfaction" value="UNSATISFIED" required checked={sat === "UNSATISFIED"} onChange={() => setSat("UNSATISFIED")} />
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9.5" /><path d="M8 16.4c1-1.4 2.4-2.1 4-2.1s3 .7 4 2.1" /><path d="M9 9.5h.01M15 9.5h.01" /></svg>
          Unsatisfied
        </label>
      </div>

      <div className="unsat-only">
        <label htmlFor="reason">What went wrong?</label>
        <select id="reason" name="dissatisfactionReason" defaultValue="">
          <option value="">Select a reason (optional)</option>
          {reasons.map((r) => <option key={r}>{r}</option>)}
        </select>
        <label htmlFor="callback">Would you like a call back?</label>
        <select id="callback" name="callbackPreference" defaultValue="NONE">
          <option value="NONE">No</option>
          <option value="EMAIL">By email</option>
          <option value="PHONE">By phone</option>
        </select>
      </div>

      <label htmlFor="loss">Minutes of work lost (optional)</label>
      <input id="loss" name="productivityLossMin" type="number" inputMode="numeric" min={0} max={100000} />

      <label htmlFor="comments">
        {sat === "SATISFIED" ? "Anything that went well? (optional)" : "Comments (optional)"}
      </label>
      <textarea id="comments" name="comments" rows={4} maxLength={2000} />
      <p className="muted">Please do not include passwords or personal details in comments.</p>

      {canAttach && (
        <div className="unsat-only">
          <label htmlFor="files">Screenshots or documents (optional)</label>
          <input id="files" name="files" type="file" multiple
            accept={uploads.allowedExtensions.map((x) => `.${x}`).join(",")} />
          <p className="muted">
            Up to {uploads.maxFiles} files, {uploads.maxFileMb} MB each. Allowed: {uploads.allowedExtensions.join(", ")}.
            Do not attach files with passwords or other people&apos;s personal data.
          </p>
        </div>
      )}

      {error && <p className="err" role="alert">{error}</p>}
      <p><button disabled={busy}>{busy ? "Sending..." : "Submit"}</button></p>
    </form>
  );
}
