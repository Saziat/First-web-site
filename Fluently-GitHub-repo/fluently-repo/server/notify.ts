// Announcements from the admin: in-app bell + phone (web push) notifications.
// Stored in data/notifications.json next to config.json.
import crypto from "crypto";
import fs from "fs";
import path from "path";
import webpush from "web-push";
import { DATA_DIR, getConfig } from "./config";
import { markDirty } from "./persist";

export type Notice = { id: string; title: string; body: string; createdAt: string; to?: string[] }; // to = only these users (absent = everyone)
export type PushSub = { endpoint: string; keys: { p256dh: string; auth: string }; addedAt: string };
type Db = {
  items: Notice[];
  reads: Record<string, Record<string, string>>; // noticeId -> username -> seenAt
  push: Record<string, PushSub[]>; // username -> phone/browser subscriptions
};

const FILE = () => path.join(DATA_DIR, "notifications.json");
const MAX_ITEMS = 200;
let db: Db | null = null;
let dbMtime = 0;
const mtime = () => {
  try {
    return fs.statSync(FILE()).mtimeMs;
  } catch {
    return 0;
  }
};

// Re-reads the file when another server process changed it (some hosts run several).
function load(): Db {
  const m = mtime();
  if (db && (m === dbMtime || m === 0)) return db;
  try {
    const j = JSON.parse(fs.readFileSync(FILE(), "utf8"));
    db = { items: j.items || [], reads: j.reads || {}, push: j.push || {} };
    dbMtime = m;
  } catch {
    if (!db) db = { items: [], reads: {}, push: {} };
  }
  return db;
}
function save() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = FILE() + `.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(load()));
  fs.renameSync(tmp, FILE());
  dbMtime = mtime();
  markDirty("notifications");
}

/* ---------------- announcements ---------------- */

export function createNotice(title: string, body: string, to?: string[]): Notice {
  const d = load();
  const n: Notice = { id: crypto.randomBytes(6).toString("hex"), title, body, createdAt: new Date().toISOString() };
  if (to && to.length) n.to = [...new Set(to)];
  d.items.unshift(n);
  for (const old of d.items.splice(MAX_ITEMS)) delete d.reads[old.id];
  save();
  return n;
}

export function deleteNotice(id: string): boolean {
  const d = load();
  const before = d.items.length;
  d.items = d.items.filter((n) => n.id !== id);
  delete d.reads[id];
  if (d.items.length === before) return false;
  save();
  return true;
}

/** What one user can see: announcements sent after their account was created. */
export function noticesFor(username: string, createdAt: string) {
  const d = load();
  const since = createdAt && !isNaN(Date.parse(createdAt)) ? createdAt : "";
  // a message sent to specific people always reaches them; a broadcast only reaches accounts that existed then
  const items = d.items.filter((n) => (n.to ? n.to.includes(username) : !since || n.createdAt >= since)).slice(0, 40);
  const list = items.map((n) => ({ ...n, seen: !!d.reads[n.id]?.[username] }));
  return { items: list, unread: list.filter((n) => !n.seen).length };
}

export function markSeen(username: string, createdAt: string, ids?: string[]) {
  const d = load();
  const visible = new Set(noticesFor(username, createdAt).items.map((n) => n.id));
  const now = new Date().toISOString();
  let changed = false;
  for (const id of ids && ids.length ? ids : [...visible]) {
    if (!visible.has(id)) continue;
    d.reads[id] = d.reads[id] || {};
    if (!d.reads[id][username]) {
      d.reads[id][username] = now;
      changed = true;
    }
  }
  if (changed) save();
}

/**
 * For the admin: who has seen each announcement and who has not.
 * `audience` = every active user (when the list is small enough to load); null = too many users, so only a count is known.
 */
export function statsFor(audience: { username: string; createdAt: string }[] | null, activeTotal: number) {
  const d = load();
  return d.items.map((n) => {
    const reads = d.reads[n.id] || {};
    let eligible: { username: string }[] | null;
    if (n.to) eligible = n.to.map((username) => ({ username }));
    else if (audience) eligible = audience.filter((u) => !u.createdAt || isNaN(Date.parse(u.createdAt)) || u.createdAt <= n.createdAt);
    else eligible = null;

    const seenAll = Object.entries(reads).map(([username, at]) => ({ username, at }));
    seenAll.sort((a, b) => (a.at < b.at ? 1 : -1));
    if (!eligible) {
      const total = Math.max(activeTotal, seenAll.length);
      return { ...n, total, seen: seenAll.slice(0, 200), unseen: [] as string[], unseenCount: total - seenAll.length, listComplete: false };
    }
    const seen = eligible.filter((u) => reads[u.username]).map((u) => ({ username: u.username, at: reads[u.username] }));
    const unseen = eligible.filter((u) => !reads[u.username]).map((u) => u.username);
    seen.sort((a, b) => (a.at < b.at ? 1 : -1));
    return { ...n, total: eligible.length, seen, unseen, unseenCount: unseen.length, listComplete: true };
  });
}

/* ---------------- phone (web push) ---------------- */

export function addSubscription(username: string, sub: PushSub) {
  const d = load();
  // a browser/phone belongs to one account at a time (shared devices: last login wins)
  for (const u of Object.keys(d.push)) d.push[u] = d.push[u].filter((s) => s.endpoint !== sub.endpoint);
  const mine = (d.push[username] = d.push[username] || []);
  mine.push(sub);
  if (mine.length > 5) mine.splice(0, mine.length - 5);
  save();
}

export function removeSubscription(username: string, endpoint: string) {
  const d = load();
  if (!d.push[username]) return;
  d.push[username] = d.push[username].filter((s) => s.endpoint !== endpoint);
  save();
}

export function validSubscription(x: any): x is PushSub {
  return (
    x && typeof x.endpoint === "string" && /^https:\/\//.test(x.endpoint) && x.endpoint.length < 1000 &&
    typeof x.keys?.p256dh === "string" && typeof x.keys?.auth === "string"
  );
}

/** Push to everybody who turned phone alerts on. Returns counts; never throws. */
export async function pushToAll(n: Notice, subject: string, activeUsers: Set<string> | null) {
  const only = n.to ? new Set(n.to) : null;
  const d = load();
  const v = getConfig().vapid;
  webpush.setVapidDetails(subject, v.publicKey, v.privateKey);
  const payload = JSON.stringify({ id: n.id, title: n.title, body: n.body.slice(0, 160), url: "/" });
  let sent = 0;
  let failed = 0;
  let dirty = false;
  const jobs: Promise<void>[] = [];
  for (const [user, subs] of Object.entries(d.push)) {
    if (activeUsers && !activeUsers.has(user)) continue;
    if (only && !only.has(user)) continue;
    for (const s of subs.slice()) {
      jobs.push(
        webpush
          .sendNotification(s, payload, { TTL: 60 * 60 * 24 * 3, timeout: 10000 })
          .then(() => void sent++)
          .catch((err: any) => {
            failed++;
            if (err?.statusCode === 404 || err?.statusCode === 410) {
              d.push[user] = d.push[user].filter((x) => x.endpoint !== s.endpoint); // phone uninstalled / revoked
              dirty = true;
            }
          }),
      );
    }
  }
  await Promise.all(jobs);
  if (dirty) save();
  return { sent, failed };
}

export const subscriptionCount = () => Object.values(load().push).reduce((a, b) => a + b.length, 0);
