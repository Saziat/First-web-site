// Username normalisation, signed session tokens, request guards, rate limiting.
import crypto from "crypto";
import type { NextFunction, Request, Response } from "express";
import { getConfig } from "./config";
import { getStore, NotConnectedError, type Role } from "./store";
import { defaultTrialEnd, evaluate, type Access } from "./billing";
import { hasSession } from "./sessions";

export { hashPassword, verifyPassword, safeEqual } from "./auth-crypto";

const TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

export const USERNAME_RE = /^[a-z0-9][a-z0-9_.-]{2,23}$/;
export const MIN_PASSWORD = 6;
export const MAX_PASSWORD = 200;

/** Lower-cases and validates a username. Returns null when invalid. */
export function normalizeUsername(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const u = raw.trim().toLowerCase();
  return USERNAME_RE.test(u) ? u : null;
}

export const isAdminUsername = (u: string) => u === getConfig().admin.username;

/* ---------------- session tokens ---------------- */

const b64u = (b: Buffer | string) => Buffer.from(b).toString("base64url");
const sign = (data: string) => crypto.createHmac("sha256", getConfig().sessionSecret).update(data).digest();

export function signToken(username: string, sid: string): string {
  const payload = b64u(JSON.stringify({ u: username, s: sid, exp: Date.now() + TOKEN_TTL_MS }));
  return `${payload}.${b64u(sign(payload))}`;
}

/** Checks the signature and expiry. `sid` is empty for tokens from before the device limit existed. */
export function verifyToken(token: unknown): { username: string; sid: string } | null {
  if (typeof token !== "string") return null;
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return null;
  const expected = sign(payload);
  const given = Buffer.from(sig, "base64url");
  if (given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) return null;
  try {
    const { u, s, exp } = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (typeof u !== "string" || typeof exp !== "number" || exp < Date.now()) return null;
    const username = normalizeUsername(u);
    return username ? { username, sid: typeof s === "string" ? s : "" } : null;
  } catch {
    return null;
  }
}

/* ---------------- who is this user right now? (reads the Sheet, cached 20 s) ---------------- */
/* This is what makes edits in the Sheet (status = disabled, role = admin ...) take effect in the app. */

export type Resolved = { username: string; role: Role; display: string; createdAt: string; trialEndsAt: string; subscriptionEndsAt: string; builtIn: boolean } | null;
const cache = new Map<string, { at: number; value: Resolved }>();
// How long a sheet edit (status, role, subscription ...) can take to reach a logged-in user.
// Longer = far fewer sheet reads when many people are online.
const CACHE_MS = 60_000;

export function forgetUser(username?: string) {
  if (username) cache.delete(username);
  else cache.clear();
}

export async function resolveUser(username: string): Promise<Resolved> {
  const cfg = getConfig();
  if (isAdminUsername(username)) return { username, role: "admin", display: cfg.admin.display, createdAt: "", trialEndsAt: "", subscriptionEndsAt: "", builtIn: true };

  const hit = cache.get(username);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.value;

  let value: Resolved = null;
  try {
    const u = await getStore().getUser(username);
    if (u && u.status === "active") {
      value = { username, role: u.role, display: username, createdAt: u.createdAt, trialEndsAt: u.trialEndsAt, subscriptionEndsAt: u.subscriptionEndsAt, builtIn: false };
      if (!u.trialEndsAt && cfg.billing.enabled) {
        // older account without a trial date: fix it once, so the end date never moves afterwards
        value.trialEndsAt = defaultTrialEnd(u.createdAt);
        getStore().updateUser(username, { trialEndsAt: value.trialEndsAt }).catch(() => undefined);
      }
    }
  } catch (e) {
    if (hit) return hit.value; // Sheet temporarily unreachable: keep the last known answer
    if (!(e instanceof NotConnectedError)) throw e;
  }
  cache.set(username, { at: Date.now(), value });
  return value;
}

export type AuthedRequest = Request & { username: string; sid: string; role: Role; createdAt: string; access: Access };

export const accessOf = (u: NonNullable<Resolved>): Access => evaluate(u.role, u.builtIn, u);

export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  const h = req.headers.authorization || "";
  const t = verifyToken(h.startsWith("Bearer ") ? h.slice(7) : "");
  if (!t) {
    res.status(401).json({ ok: false, error: "Please log in again." });
    return;
  }
  const username = t.username;
  // the device must still be one of the account's allowed sessions
  if (!t.sid || !hasSession(username, t.sid)) {
    res.status(401).json({ ok: false, code: "session_ended", error: t.sid ? "You were signed out because this account was opened on another device." : "Please log in again." });
    return;
  }
  (req as AuthedRequest).sid = t.sid;
  try {
    const user = await resolveUser(username);
    if (!user) {
      res.status(401).json({ ok: false, error: "This account is not available. Please log in again." });
      return;
    }
    (req as AuthedRequest).username = user.username;
    (req as AuthedRequest).role = user.role;
    (req as AuthedRequest).createdAt = user.createdAt;
    (req as AuthedRequest).access = accessOf(user);
    next();
  } catch (e) {
    console.error("[auth]", e);
    res.status(502).json({ ok: false, error: e instanceof Error ? e.message : "Database error" });
  }
}

/** Blocks the study features once the free trial / subscription has ended (admin is never blocked). */
export function requireAccess(req: Request, res: Response, next: NextFunction) {
  const a = (req as AuthedRequest).access;
  if (!a || !a.hasAccess) {
    res.status(402).json({ ok: false, code: "locked", error: "Your free trial has ended. Please subscribe to continue." });
    return;
  }
  next();
}

export function requireAdmin(req: Request, res: Response, next: NextFunction) {
  if ((req as AuthedRequest).role !== "admin") {
    res.status(403).json({ ok: false, error: "Admin only." });
    return;
  }
  next();
}

/* ---------------- tiny in-memory rate limiter ---------------- */

export class RateLimiter {
  private hits = new Map<string, number[]>();
  constructor(private max: number, private windowMs: number) {}
  /** Returns true if the action is allowed (and records it). */
  take(key: string): boolean {
    const now = Date.now();
    const arr = (this.hits.get(key) || []).filter((t) => now - t < this.windowMs);
    if (arr.length >= this.max) {
      this.hits.set(key, arr);
      return false;
    }
    arr.push(now);
    this.hits.set(key, arr);
    if (this.hits.size > 5000) for (const [k, v] of this.hits) if (!v.some((t) => now - t < this.windowMs)) this.hits.delete(k);
    return true;
  }
  reset(key: string) {
    this.hits.delete(key);
  }
}
