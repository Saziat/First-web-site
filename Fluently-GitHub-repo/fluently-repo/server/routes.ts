// /api/auth/* and /api/planner/* routes
import { Router, type Response } from "express";
import crypto from "crypto";
import { getConfig, saveConfig } from "./config";
import {
  MAX_PASSWORD, MIN_PASSWORD, RateLimiter, forgetUser, hashPassword, isAdminUsername, normalizeUsername,
  requireAccess, requireAuth, safeEqual, signToken, verifyPassword, type AuthedRequest,
} from "./auth";
import { defaultTrialEnd, parsePaymentRequest, publicMethods } from "./billing";
import { adminCap, clearUser, createSession, deviceLabel, removeSession } from "./sessions";
import { NotConnectedError, getStore, summarize } from "./store";
import { addSubscription, createNotice, markSeen, noticesFor, pushToAll, removeSubscription, validSubscription } from "./notify";

const MAX_STATE_BYTES = 2 * 1024 * 1024;

/** verbose=true (admin routes) shows the real reason; everybody else gets a generic message. */
export function fail(res: Response, e: unknown, verbose = false) {
  if (e instanceof NotConnectedError) return res.status(503).json({ ok: false, error: e.message });
  console.error("[api]", e);
  const detail = verbose && e instanceof Error ? e.message : "Something went wrong. Please try again in a moment.";
  return res.status(502).json({ ok: false, error: detail });
}

/** Opens a session for this device and returns its login token. Non-admins are limited to `maxDevices` devices. */
function startSession(req: any, username: string, unlimited: boolean) {
  const max = unlimited ? adminCap() : getConfig().maxDevices;
  const { sid, signedOut } = createSession(username, deviceLabel(req.headers["user-agent"]), max);
  return { token: signToken(username, sid), signedOut };
}

export function createApiRouter() {
  const r = Router();
  const loginLimiter = new RateLimiter(8, 15 * 60 * 1000); // 8 failed logins / 15 min / (ip+user)
  const signupLimiter = new RateLimiter(10, 60 * 60 * 1000); // 10 sign-ups / hour / ip

  // Public: tells the login page whether the app is connected and whether sign-up is open
  r.get("/storage-info", (_req, res) => {
    const kind = getStore().kind;
    const c = getConfig();
    res.json({ ok: true, storage: kind, connected: kind !== "none", signup: c.allowSignup && kind !== "none", brand: { name: c.brandName, logoV: c.logoV }, contact: c.contact, maxDevices: c.maxDevices });
  });

  r.post("/auth/register", async (req, res) => {
    try {
      const store = getStore();
      if (store.kind === "none") throw new NotConnectedError();
      if (!getConfig().allowSignup) return res.status(403).json({ ok: false, error: "Sign-up is closed. Ask the admin for an account." });
      if (!signupLimiter.take(req.ip || "ip")) return res.status(429).json({ ok: false, error: "Too many sign-ups. Try again later." });
      const username = normalizeUsername(req.body?.username);
      const password = req.body?.password;
      if (!username)
        return res.status(400).json({ ok: false, error: "Username must be 3-24 characters: letters, numbers, dot, dash or underscore." });
      if (typeof password !== "string" || password.length < MIN_PASSWORD || password.length > MAX_PASSWORD)
        return res.status(400).json({ ok: false, error: `Password must be at least ${MIN_PASSWORD} characters.` });
      if (isAdminUsername(username)) return res.status(409).json({ ok: false, error: "This username is already taken." });
      const created = await store.createUser(username, await hashPassword(password), getConfig().billing.enabled ? { trialEndsAt: defaultTrialEnd(new Date().toISOString()) } : undefined);
      if (!created) return res.status(409).json({ ok: false, error: "This username is already taken." });
      res.json({ ok: true, username, display: username, role: "user", ...startSession(req, username, false) });
    } catch (e) {
      fail(res, e);
    }
  });

  r.post("/auth/login", async (req, res) => {
    try {
      const username = normalizeUsername(req.body?.username);
      const password = req.body?.password;
      const bad = () => res.status(401).json({ ok: false, error: "Wrong username or password." });
      if (!username || typeof password !== "string" || password.length > MAX_PASSWORD) return bad();
      const key = `${req.ip}|${username}`;
      if (!loginLimiter.take(key)) return res.status(429).json({ ok: false, error: "Too many attempts. Wait 15 minutes and try again." });

      // Built-in admin: works even before the Google Sheet is connected
      if (isAdminUsername(username)) {
        const cfg = getConfig();
        if (!(await verifyPassword(password, cfg.admin.passwordHash))) return bad();
        loginLimiter.reset(key);
        return res.json({ ok: true, username, display: cfg.admin.display, role: "admin", ...startSession(req, username, true) });
      }

      const store = getStore();
      const user = await store.getUser(username);
      let ok = false;
      if (user && user.resetPassword) {
        // The admin typed a temporary password into the sheet: it replaces the old one on first use
        ok = safeEqual(password, user.resetPassword);
        if (ok) await store.updateUser(username, { passwordHash: await hashPassword(password), clearResetPassword: true });
      } else {
        ok = await verifyPassword(password, user?.passwordHash);
      }
      if (!user || !ok) return bad();
      if (user.status !== "active") return res.status(403).json({ ok: false, error: "This account is disabled. Please contact the admin." });
      loginLimiter.reset(key);
      forgetUser(username);
      store.touchLogin(username).catch(() => undefined);
      res.json({ ok: true, username, display: username, role: user.role, ...startSession(req, username, user.role === "admin") });
    } catch (e) {
      fail(res, e);
    }
  });

  r.post("/auth/logout", requireAuth, (req, res) => {
    const { username, sid } = req as AuthedRequest;
    removeSession(username, sid);
    res.json({ ok: true });
  });

  r.get("/auth/me", requireAuth, (req, res) => {
    const { username, role } = req as AuthedRequest;
    const display = isAdminUsername(username) ? getConfig().admin.display : username;
    res.json({ ok: true, username, display, role });
  });

  // Any logged-in user (admin included) can change their own password
  r.post("/auth/password", requireAuth, async (req, res) => {
    try {
      const { username } = req as AuthedRequest;
      const { current, next } = req.body || {};
      if (typeof current !== "string" || typeof next !== "string" || current.length > MAX_PASSWORD)
        return res.status(400).json({ ok: false, error: "Invalid request." });
      if (next.length < MIN_PASSWORD || next.length > MAX_PASSWORD)
        return res.status(400).json({ ok: false, error: `New password must be at least ${MIN_PASSWORD} characters.` });
      const wrong = () => res.status(400).json({ ok: false, error: "Current password is wrong." });
      if (isAdminUsername(username)) {
        const cfg = getConfig();
        if (!(await verifyPassword(current, cfg.admin.passwordHash))) return wrong();
        cfg.admin.passwordHash = await hashPassword(next);
        cfg.admin.defaultPassword = false;
        saveConfig();
      } else {
        const store = getStore();
        const user = await store.getUser(username);
        if (!user || !(await verifyPassword(current, user.passwordHash))) return wrong();
        await store.updateUser(username, { passwordHash: await hashPassword(next), clearResetPassword: true });
        forgetUser(username);
      }
      clearUser(username, (req as AuthedRequest).sid); // every other device has to log in again
      res.json({ ok: true });
    } catch (e) {
      fail(res, e);
    }
  });

  /* ---- free trial / subscription ---- */
  const payLimiter = new RateLimiter(6, 60 * 60 * 1000);

  // Light: no sheet access (the account record is already cached by requireAuth)
  r.get("/billing/status", requireAuth, (req, res) => {
    const a = (req as AuthedRequest).access;
    const b = getConfig().billing;
    res.json({
      ok: true,
      billingEnabled: b.enabled,
      ...a,
      trialDays: b.trialDays,
      currency: b.currency,
      plans: b.plans,
      methods: publicMethods(),
      instructions: b.instructions,
    });
  });

  r.get("/billing/payments", requireAuth, async (req, res) => {
    try {
      res.json({ ok: true, payments: await getStore().listPayments({ username: (req as AuthedRequest).username, limit: 15 }) });
    } catch (e) {
      fail(res, e);
    }
  });

  r.post("/billing/pay", requireAuth, async (req, res) => {
    try {
      const { username } = req as AuthedRequest;
      let p;
      try {
        p = parsePaymentRequest(req.body);
      } catch (e) {
        return res.status(400).json({ ok: false, error: e instanceof Error ? e.message : "Invalid payment details." });
      }
      // the limit only counts complete, valid submissions (typos do not use it up)
      if (!payLimiter.take(username)) return res.status(429).json({ ok: false, error: "Too many requests. Please wait a while." });
      const store = getStore();
      const mine = await store.listPayments({ username, status: "pending", limit: 10 });
      if (mine.length >= 3) return res.status(429).json({ ok: false, error: "You already have 3 payments waiting for approval. Please wait for the admin." });
      if (await store.trxExists(p.trxId)) return res.status(409).json({ ok: false, error: "This transaction ID has already been submitted." });
      const pay = {
        id: crypto.randomBytes(6).toString("hex"), username, planId: p.plan.id, planName: p.plan.name, amount: p.plan.price, days: p.plan.days,
        method: p.method, trxId: p.trxId, senderNumber: p.senderNumber, note: p.note, status: "pending" as const,
        createdAt: new Date().toISOString(), decidedAt: "", decidedNote: "", grantedUntil: "",
      };
      await store.addPayment(pay);
      // tell the admin (bell + phone)
      const adminName = getConfig().admin.username;
      const n = createNotice("New payment request", `${username} paid ${pay.amount} ${getConfig().billing.currency} (${p.method}, ${p.trxId}) for ${pay.planName}.`, [adminName]);
      pushToAll(n, `https://${req.hostname}`, null).catch(() => undefined);
      res.json({ ok: true, payment: pay });
    } catch (e) {
      fail(res, e);
    }
  });

  /* ---- announcements (bell) + phone alerts ---- */
  r.get("/notifications", requireAuth, (req, res) => {
    const { username, createdAt } = req as AuthedRequest;
    res.json({ ok: true, ...noticesFor(username, createdAt) });
  });

  r.post("/notifications/seen", requireAuth, (req, res) => {
    const { username, createdAt } = req as AuthedRequest;
    const ids = Array.isArray(req.body?.ids) ? req.body.ids.filter((x: unknown) => typeof x === "string").slice(0, 100) : undefined;
    markSeen(username, createdAt, ids);
    res.json({ ok: true, ...noticesFor(username, createdAt) });
  });

  r.get("/push/key", requireAuth, (_req, res) => res.json({ ok: true, publicKey: getConfig().vapid.publicKey }));

  r.post("/push/subscribe", requireAuth, (req, res) => {
    const sub = req.body?.subscription;
    if (!validSubscription(sub)) return res.status(400).json({ ok: false, error: "Invalid subscription." });
    addSubscription((req as AuthedRequest).username, { endpoint: sub.endpoint, keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth }, addedAt: new Date().toISOString() });
    res.json({ ok: true });
  });

  r.post("/push/unsubscribe", requireAuth, (req, res) => {
    if (typeof req.body?.endpoint === "string") removeSubscription((req as AuthedRequest).username, req.body.endpoint);
    res.json({ ok: true });
  });

  /* ---- per-user planner data ---- */
  r.get("/planner/state", requireAuth, requireAccess, async (req, res) => {
    try {
      const loaded = await getStore().loadState((req as AuthedRequest).username);
      res.json({ ok: true, state: loaded ? loaded.state : null, savedAt: loaded ? loaded.savedAt : "" });
    } catch (e) {
      fail(res, e);
    }
  });

  r.put("/planner/state", requireAuth, requireAccess, async (req, res) => {
    try {
      const state = req.body?.state;
      if (!state || typeof state !== "object" || Array.isArray(state)) return res.status(400).json({ ok: false, error: "Invalid state." });
      if (Buffer.byteLength(JSON.stringify(state)) > MAX_STATE_BYTES) return res.status(413).json({ ok: false, error: "State is too large." });
      const savedAt = await getStore().saveState((req as AuthedRequest).username, state, summarize(state));
      res.json({ ok: true, savedAt });
    } catch (e) {
      fail(res, e);
    }
  });

  r.post("/planner/lookup", requireAuth, requireAccess, async (req, res) => {
    try {
      const word = typeof req.body?.word === "string" ? req.body.word.trim().slice(0, 80) : "";
      if (!word) return res.status(400).json({ ok: false, error: "No word given" });
      res.json(await getStore().lookup(word));
    } catch (e) {
      fail(res, e);
    }
  });

  return r;
}
