// Which devices are logged in. One (non-admin) account may be open on only `maxDevices` devices at a time:
// logging in on a new device signs the oldest one out. Stored in data/sessions.json so it survives restarts
// and is shared by every server process.
import crypto from "crypto";
import fs from "fs";
import path from "path";
import { DATA_DIR } from "./config";
import { markDirty } from "./persist";

export type Session = { sid: string; createdAt: string; device: string };
type Db = { users: Record<string, Session[]> };

const FILE = () => path.join(DATA_DIR, "sessions.json");
const ADMIN_CAP = 20; // the admin is not limited, only kept tidy
let db: Db | null = null;
let dbMtime = 0;
const evictListeners: ((sid: string) => void)[] = [];

const mtime = () => {
  try {
    return fs.statSync(FILE()).mtimeMs;
  } catch {
    return 0;
  }
};

function load(): Db {
  const m = mtime();
  if (db && (m === dbMtime || m === 0)) return db;
  try {
    const j = JSON.parse(fs.readFileSync(FILE(), "utf8"));
    db = { users: j.users || {} };
    dbMtime = m;
  } catch {
    if (!db) db = { users: {} };
  }
  return db;
}

function save() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = FILE() + `.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(load()));
  fs.renameSync(tmp, FILE());
  dbMtime = mtime();
  markDirty("sessions");
}

/** Called with the id of every session that gets signed out (to close its open live-voice socket). */
export function onEvict(cb: (sid: string) => void) {
  evictListeners.push(cb);
}
const evicted = (sids: string[]) => sids.forEach((s) => evictListeners.forEach((cb) => cb(s)));

/** "Chrome on Android" style label from the browser's user-agent. */
export function deviceLabel(ua: string | undefined): string {
  const u = ua || "";
  const os = /Android/i.test(u) ? "Android" : /iPhone|iPad|iOS/i.test(u) ? "iPhone/iPad" : /Windows/i.test(u) ? "Windows" : /Mac OS/i.test(u) ? "Mac" : /Linux/i.test(u) ? "Linux" : "device";
  const br = /Edg\//.test(u) ? "Edge" : /OPR\//.test(u) ? "Opera" : /Chrome\//.test(u) ? "Chrome" : /Firefox\//.test(u) ? "Firefox" : /Safari\//.test(u) ? "Safari" : "Browser";
  return `${br} on ${os}`;
}

/** Starts a session; the oldest ones beyond `max` are signed out. */
export function createSession(username: string, device: string, max: number): { sid: string; signedOut: number } {
  const d = load();
  const list = (d.users[username] = d.users[username] || []);
  const sid = crypto.randomBytes(12).toString("hex");
  list.push({ sid, createdAt: new Date().toISOString(), device });
  const out = list.splice(0, Math.max(0, list.length - max)).map((s) => s.sid);
  save();
  evicted(out);
  return { sid, signedOut: out.length };
}

export const adminCap = () => ADMIN_CAP;

export function hasSession(username: string, sid: string): boolean {
  return !!load().users[username]?.some((s) => s.sid === sid);
}

export function removeSession(username: string, sid: string) {
  const d = load();
  const list = d.users[username];
  if (!list) return;
  d.users[username] = list.filter((s) => s.sid !== sid);
  if (!d.users[username].length) delete d.users[username];
  save();
  evicted([sid]);
}

/** Signs a user out everywhere (optionally keeping one session). Returns how many were removed. */
export function clearUser(username: string, keepSid?: string): number {
  const d = load();
  const list = d.users[username] || [];
  const gone = list.filter((s) => s.sid !== keepSid);
  if (!gone.length) return 0;
  const keep = list.filter((s) => s.sid === keepSid);
  if (keep.length) d.users[username] = keep;
  else delete d.users[username];
  save();
  evicted(gone.map((s) => s.sid));
  return gone.length;
}

/** After the admin lowers the limit: keep only the newest `max` sessions of every user. */
export function trimAll(max: number, isAdmin: (u: string) => boolean) {
  const d = load();
  const out: string[] = [];
  for (const [u, list] of Object.entries(d.users)) {
    if (isAdmin(u)) continue;
    if (list.length > max) out.push(...list.splice(0, list.length - max).map((s) => s.sid));
  }
  if (out.length) {
    save();
    evicted(out);
  }
  return out.length;
}

export const sessionsOf = (username: string): Session[] => (load().users[username] || []).slice();
export const countFor = (username: string): number => sessionsOf(username).length;
