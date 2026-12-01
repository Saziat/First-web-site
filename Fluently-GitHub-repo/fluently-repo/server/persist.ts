// Keeps the app's small server-side documents (settings, Gemini keys, prices, logo, messages, login sessions)
// ALSO in the Google Sheet ("Settings" tab, encrypted). Free hosting (e.g. Render) wipes the disk on every
// restart / idle sleep; with this the app restores everything by itself. With a normal host it is just a backup.
//
// The files in data/ stay the working copy (other modules read them). This module only mirrors them:
//   - at start-up: pull from the sheet (or push the local copy when the sheet has none yet)
//   - after every local save: push (debounced)
//   - every 30 s: pull when another server instance changed a document
import crypto from "crypto";
import fs from "fs";
import path from "path";
import { DATA_DIR } from "./paths";

type Kv = {
  kvGet(name: string): Promise<{ value: string; updatedAt: string } | null>;
  kvSet(name: string, value: string): Promise<string>;
  kvMeta(names: string[]): Promise<Record<string, string>>;
};

type Doc = {
  name: string;
  file: string;
  binary?: boolean; // stored as base64 in the sheet
  toRemote?: (text: string) => string;
  fromRemote?: (remote: string, local: string | null) => string;
  bootMtime: number; // modified time of the local file when the process started (0 = file did not exist)
  lastAt: string; // version of the sheet copy we last pushed / pulled
  dirty: boolean;
  timer?: NodeJS.Timeout;
};

const mtime = (f: string) => {
  try {
    return fs.statSync(f).mtimeMs;
  } catch {
    return 0;
  }
};
const filePath = (d: { file: string }) => path.join(DATA_DIR, d.file);

const DEFS: Pick<Doc, "name" | "file" | "binary" | "toRemote" | "fromRemote">[] = [
  {
    name: "config",
    file: "config.json",
    // the sheet link / secret are how we reach the sheet at all, so they are never stored inside it
    toRemote: (t) => {
      const c = JSON.parse(t);
      delete c.sheetUrl;
      delete c.sheetSecret;
      return JSON.stringify(c);
    },
    fromRemote: (remote, local) => {
      const r = JSON.parse(remote);
      let l: any = {};
      try {
        l = local ? JSON.parse(local) : {};
      } catch {
        /* ignore */
      }
      return JSON.stringify({ ...r, sheetUrl: l.sheetUrl || "", sheetSecret: l.sheetSecret || "" }, null, 2);
    },
  },
  { name: "notifications", file: "notifications.json" },
  { name: "sessions", file: "sessions.json" },
  { name: "logo", file: "logo.png", binary: true },
  { name: "assetlinks", file: "assetlinks.json" },
];
const DOCS: Doc[] = DEFS.map((d) => ({ ...d, bootMtime: mtime(path.join(DATA_DIR, d.file)), lastAt: "", dirty: false }));

const byName = (n: string) => DOCS.find((d) => d.name === n);

/* ---------------- wiring (set by index.ts; avoids import cycles) ---------------- */

let backend: { kv: () => Kv | null; secret: () => string } = { kv: () => null, secret: () => "" };
export function setupPersist(b: typeof backend) {
  backend = b;
}

/* ---------------- encryption: the sheet never shows keys in clear text ---------------- */

const keyFor = () => crypto.createHash("sha256").update("fluently-settings:" + backend.secret()).digest();

function encrypt(text: string): string {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv("aes-256-gcm", keyFor(), iv);
  const ct = Buffer.concat([c.update(text, "utf8"), c.final()]);
  return "e1." + Buffer.concat([iv, c.getAuthTag(), ct]).toString("base64");
}

function decrypt(blob: string): string {
  if (!blob.startsWith("e1.")) throw new Error("unknown format");
  const raw = Buffer.from(blob.slice(3), "base64");
  const d = crypto.createDecipheriv("aes-256-gcm", keyFor(), raw.subarray(0, 12));
  d.setAuthTag(raw.subarray(12, 28));
  return Buffer.concat([d.update(raw.subarray(28)), d.final()]).toString("utf8");
}

/* ---------------- local files ---------------- */

function readLocal(d: Doc): string | null {
  try {
    const buf = fs.readFileSync(filePath(d));
    return d.binary ? buf.toString("base64") : buf.toString("utf8");
  } catch {
    return null;
  }
}

function writeLocal(d: Doc, text: string) {
  const f = filePath(d);
  if (d.binary || d.name === "assetlinks") {
    if (text === "") {
      try {
        fs.unlinkSync(f);
      } catch {
        /* already gone */
      }
      return;
    }
  }
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = f + `.${process.pid}.tmp`;
  fs.writeFileSync(tmp, d.binary ? Buffer.from(text, "base64") : text, { mode: d.name === "config" ? 0o600 : 0o644 });
  fs.renameSync(tmp, f);
}

/* ---------------- state shown in Admin -> Settings -> System check ---------------- */

export type PersistStatus = { mode: "off" | "ok" | "error" | "broken"; detail: string; lastPushAt: string };
const status: PersistStatus = { mode: "off", detail: "No Google Sheet is connected.", lastPushAt: "" };
export const persistStatus = (): PersistStatus => ({ ...status });

let active = false; // false until the start-up reconcile is done: saves made while booting must not overwrite the sheet

/* ---------------- push ---------------- */

async function push(d: Doc): Promise<void> {
  const kv = backend.kv();
  if (!kv || !active || status.mode === "broken") return;
  let text = readLocal(d);
  if (text === null) text = ""; // deleted locally (logo / link file removed)
  else if (d.toRemote) text = d.toRemote(text);
  d.dirty = false;
  try {
    d.lastAt = await kv.kvSet(d.name, encrypt(text));
    status.mode = "ok";
    status.detail = "Settings are backed up in the Google Sheet.";
    status.lastPushAt = new Date().toISOString();
  } catch (e) {
    d.dirty = true;
    status.mode = "error";
    status.detail = `Could not save to the Google Sheet: ${e instanceof Error ? e.message : e}`;
    schedule(d, 15_000); // try again
  }
}

function schedule(d: Doc, ms = 1500) {
  if (d.timer) clearTimeout(d.timer);
  d.timer = setTimeout(() => {
    d.timer = undefined;
    push(d);
  }, ms);
}

/** Called by the modules that own a file, right after they saved it. */
export function markDirty(name: string) {
  const d = byName(name);
  if (!d || !active) return;
  d.dirty = true;
  schedule(d);
}

/** Push everything that is waiting (used when the host is about to stop the app). */
export async function flushAll() {
  await Promise.all(
    DOCS.filter((d) => d.dirty || d.timer).map((d) => {
      if (d.timer) clearTimeout(d.timer);
      d.timer = undefined;
      return push(d);
    }),
  );
}

/* ---------------- pull ---------------- */

async function pull(d: Doc, kv: Kv): Promise<boolean> {
  const r = await kv.kvGet(d.name);
  if (!r) return false;
  const text = decrypt(r.value);
  if (d.fromRemote) writeLocal(d, d.fromRemote(text, readLocal(d)));
  else writeLocal(d, text);
  d.lastAt = r.updatedAt;
  return true;
}

/** Start-up: bring this server in line with the sheet (restores everything after a wiped disk). */
export async function syncOnStart(opts: { adopt?: boolean } = {}): Promise<{ restored: string[] }> {
  const restored: string[] = [];
  const kv = backend.kv();
  if (!kv) {
    status.mode = "off";
    status.detail = "No Google Sheet is connected, so settings live only in this server's data folder.";
    active = true;
    return { restored };
  }
  try {
    const meta = await kv.kvMeta(DOCS.map((d) => d.name));
    for (const d of DOCS) {
      if (!meta[d.name]) {
        // the sheet has nothing yet: send our copy (first run)
        if (readLocal(d) !== null) d.dirty = true;
        continue;
      }
      const remoteMs = Date.parse(meta[d.name]) || 0;
      const localNewer = !opts.adopt && d.bootMtime > 0 && d.bootMtime > remoteMs + 2000;
      if (localNewer) {
        d.dirty = true; // this server's file is newer (the app stopped before it could push)
        continue;
      }
      await pull(d, kv);
      restored.push(d.name);
    }
    status.mode = "ok";
    status.detail = "Settings are backed up in the Google Sheet.";
    active = true;
    for (const d of DOCS) if (d.dirty) schedule(d, 500);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (/unknown format|unable to authenticate|Unsupported state/i.test(msg)) {
      // saved with another secret: never overwrite it blindly
      status.mode = "broken";
      status.detail = "The settings saved in the sheet cannot be read with this SHEET_SECRET (was it changed?). Use the original secret, or delete the \"Settings\" tab to start fresh.";
    } else {
      status.mode = "error";
      status.detail = `Could not reach the Google Sheet at start-up: ${msg}`;
    }
    active = true;
    console.error("[persist]", status.detail);
  }
  return { restored };
}

/** Every 30 s: pick up changes made by another server instance (some hosts run several). */
export function startPolling() {
  const tick = async () => {
    const kv = backend.kv();
    if (!kv || !active || status.mode === "broken") return;
    try {
      const meta = await kv.kvMeta(DOCS.map((d) => d.name));
      for (const d of DOCS) {
        if (d.dirty || d.timer) continue;
        if (meta[d.name] && meta[d.name] !== d.lastAt) await pull(d, kv);
      }
      if (status.mode === "error") {
        status.mode = "ok";
        status.detail = "Settings are backed up in the Google Sheet.";
      }
    } catch (e) {
      status.mode = "error";
      status.detail = `Could not read the Google Sheet: ${e instanceof Error ? e.message : e}`;
    }
  };
  setInterval(tick, Number(process.env.PERSIST_POLL_MS) || 30_000).unref();
}
