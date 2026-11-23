import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { errorResponse, HttpError } from "@/lib/auth";
import { readJson } from "@/lib/http";
import { seeOther } from "@/lib/redirect";
import type { UploadedFile } from "@/services/attachments";
import { getSettings } from "@/services/settings";
import { submitResponse } from "@/services/survey";

const text = (v: FormDataEntryValue | null) => (typeof v === "string" && v.trim() !== "" ? v : undefined);

/**
 * JSON (no files) or multipart/form-data (with files). Anything else is a client error.
 * `plain` is a browser form post with no JavaScript help: Satisfied answers cannot carry a reason or files
 * (the form hides those fields with CSS only, so they may still hold values), so they are dropped, not refused.
 */
async function readSubmission(req: Request, plain: boolean): Promise<{ raw: unknown; files: UploadedFile[] }> {
  const type = req.headers.get("content-type") ?? "";
  if (!type.startsWith("multipart/form-data")) return { raw: await readJson(req), files: [] };

  const s = await getSettings();
  const limit = (s.maxFiles * s.maxFileMb + 1) * 1024 * 1024;
  if (Number(req.headers.get("content-length") ?? 0) > limit) throw new HttpError(413, "The upload is too large.");

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    throw new HttpError(400, "Request body could not be read");
  }
  const loss = text(form.get("productivityLossMin"));
  const raw = {
    token: text(form.get("token")),
    satisfaction: text(form.get("satisfaction")),
    productivityLossMin: loss === undefined ? undefined : Number(loss),
    dissatisfactionReason: text(form.get("dissatisfactionReason")),
    callbackPreference: text(form.get("callbackPreference")),
    comments: text(form.get("comments")),
  };
  const files: UploadedFile[] = [];
  for (const entry of form.getAll("files")) {
    if (typeof entry === "string" || entry.size === 0) continue; // empty file picker
    files.push({ name: entry.name, bytes: Buffer.from(await entry.arrayBuffer()) });
  }
  if (plain && raw.satisfaction !== "UNSATISFIED") {
    return { raw: { ...raw, dissatisfactionReason: undefined, callbackPreference: undefined }, files: [] };
  }
  return { raw, files };
}

/** Fixed texts only: the redirect carries a short code, never a message, so a crafted link cannot show chosen text. */
function failureCode(status: number) {
  if (status === 413) return "large";
  if (status === 409 || status === 410 || status === 404) return "gone";
  if (status === 400) return "check";
  return "failed";
}

export async function POST(req: Request) {
  const url = new URL(req.url);
  const plain = url.searchParams.get("plain") === "1";
  try {
    const { raw, files } = await readSubmission(req, plain);
    const result = await submitResponse(raw, files);
    if (plain) return seeOther("/thank-you");
    return NextResponse.json(result, { status: 201 });
  } catch (e) {
    if (plain) {
      const status = e instanceof ZodError ? 400 : e instanceof HttpError ? e.status : 500;
      if (status === 500) console.error(e instanceof Error ? e.message : "unknown error");
      // Back to the survey page with a code. Only a token-shaped value is used; anything else goes to the start page.
      const t = url.searchParams.get("t") ?? "";
      const back = /^[A-Za-z0-9_-]{10,100}$/.test(t) ? `/survey/${t}?e=${failureCode(status)}` : "/";
      return seeOther(back);
    }
    if (e instanceof ZodError) return NextResponse.json({ error: "Invalid input" }, { status: 400 });
    return errorResponse(e);
  }
}
