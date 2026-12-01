// /api/admin/* : only the admin can change the Sheet link, Gemini keys, users and settings.
import crypto from "crypto";
import { Router } from "express";
import { DATA_DIR, getConfig, saveConfig, clearKeyCooldown } from "./config";
import { MAX_PASSWORD, MIN_PASSWORD, forgetUser, hashPassword, isAdminUsername, normalizeUsername, requireAdmin, requireAuth, verifyPassword } from "./auth";
import { getStore, rebuildStore, tempSheetStore, type Stats, type UserRecord } from "./store";
import { fail } from "./routes";
import { normalizeFacebook, normalizeWhatsapp } from "./contact";
import fs from "fs";
import path from "path";
import { createNotice, deleteNotice, pushToAll, statsFor, subscriptionCount } from "./notify";
import { evaluate, extend, parseBillingSettings, parseEnd } from "./billing";
import { clearUser, countFor, sessionsOf, trimAll } from "./sessions";
import { persistStatus, syncOnStart } from "./persist";
import { hasAssetLinks, removeAssetLinks, removeLogo, saveAssetLinks, saveLogo } from "./brand";

const mask = (k: string) => (k.length > 10 ? `${k.slice(0, 4)}…${k.slice(-4)}` : "••••");

async function testGeminiKey(key: string): Promise<{ ok: boolean; error?: string }> {
  try {
    const r = await fetch("https://generativelanguage.googleapis.com/v1beta/models?pageSize=1", {
      headers: { "x-goog-api-key": key },
      signal: AbortSignal.timeout(15000),
    });
    if (r.ok) return { ok: true };
    const j: any = await r.json().catch(() => ({}));
    return { ok: false, error: j?.error?.message || `HTTP ${r.status}` };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Could not reach Google" };
  }
}

function publicUser(u: UserRecord) {
  const { passwordHash: _h, resetPassword, ...rest } = u;
  return { ...rest, resetPending: !!resetPassword };
}

function configView() {
  const c = getConfig();
  return {
    storage: getStore().kind,
    sheetUrl: c.sheetUrl,
    sheetSecretSet: !!c.sheetSecret,
    sheetFromEnv: !!(process.env.APPS_SCRIPT_URL || "").trim(),
    settingsBackup: persistStatus(),
    allowSignup: c.allowSignup,
    maxDevices: c.maxDevices,
    brandName: c.brandName,
    hasLogo: c.logoV > 0,
    contact: c.contact,
    pushDevices: subscriptionCount(),
    hasAssetLinks: hasAssetLinks(),
    logoV: c.logoV,
    adminUsername: c.admin.display,
    adminDefaultPassword: c.admin.defaultPassword,
    keys: c.geminiKeys.map((k) => ({
      id: k.id, label: k.label, masked: mask(k.key), enabled: k.enabled, addedAt: k.addedAt,
      lastError: k.lastError || "", lastErrorAt: k.lastErrorAt || "",
    })),
  };
}

export function createAdminRouter() {
  const r = Router();
  r.use(requireAuth, requireAdmin);

  r.get("/config", (_req, res) => res.json({ ok: true, ...configView() }));

  /* ---- Google Sheet link ---- */
  r.put("/sheet", async (req, res) => {
    try {
      if ((process.env.APPS_SCRIPT_URL || "").trim())
        return res.status(409).json({ ok: false, error: "The sheet link is set by your host's environment variables (APPS_SCRIPT_URL / SHEET_SECRET). Change them in your hosting dashboard and restart the app." });
      const cfg = getConfig();
      const url = typeof req.body?.url === "string" ? req.body.url.trim() : "";
      const secretIn = typeof req.body?.secret === "string" ? req.body.secret.trim() : "";
      const testOnly = !!req.body?.testOnly;
      if (!url) {
        if (testOnly) return res.status(400).json({ ok: false, error: "Paste the Web App URL first." });
        cfg.sheetUrl = "";
        cfg.sheetSecret = "";
        saveConfig();
        rebuildStore();
        forgetUser();
        return res.json({ ok: true, ...configView(), message: "Google Sheet disconnected." });
      }
      if (!/^https:\/\/script\.google(usercontent)?\.com\/.+/.test(url))
        return res.status(400).json({ ok: false, error: "That does not look like an Apps Script Web App URL (https://script.google.com/macros/s/.../exec)." });
      const secret = secretIn || cfg.sheetSecret;
      if (!secret) return res.status(400).json({ ok: false, error: "Enter the API secret (the API_SECRET from Code.gs)." });
      let sheetName: string;
      try {
        sheetName = await tempSheetStore(url, secret).ping();
      } catch (e) {
        return res.status(400).json({ ok: false, error: `Connection test failed: ${e instanceof Error ? e.message : e}` });
      }
      if (testOnly) return res.json({ ok: true, message: `Connection OK - spreadsheet "${sheetName}".` });
      cfg.sheetUrl = url;
      cfg.sheetSecret = secret;
      saveConfig();
      rebuildStore();
      forgetUser();
      // a sheet that already holds this app's settings (e.g. from an earlier install) is restored instead of overwritten
      const { restored } = await syncOnStart({ adopt: true });
      res.json({ ok: true, ...configView(), message: `Saved. Connected to spreadsheet "${sheetName}".${restored.includes("config") ? " Settings found in this sheet were restored (you may need to log in again with the saved admin password)." : ""}` });
    } catch (e) {
      fail(res, e, true);
    }
  });

  /* ---- settings / admin password ---- */
  r.put("/settings", (req, res) => {
    if (typeof req.body?.allowSignup === "boolean") getConfig().allowSignup = req.body.allowSignup;
    if (req.body?.maxDevices !== undefined) {
      const n = Number(req.body.maxDevices);
      if (!Number.isInteger(n) || n < 1 || n > 5) return res.status(400).json({ ok: false, error: "Devices per account must be 1 to 5." });
      getConfig().maxDevices = n;
      trimAll(n, isAdminUsername); // extra devices are signed out right away
    }
    saveConfig();
    res.json({ ok: true, ...configView() });
  });

  r.post("/password", async (req, res) => {
    try {
      const { current, next } = req.body || {};
      const cfg = getConfig();
      if (typeof current !== "string" || !(await verifyPassword(current, cfg.admin.passwordHash)))
        return res.status(400).json({ ok: false, error: "Current password is wrong." });
      if (typeof next !== "string" || next.length < MIN_PASSWORD || next.length > MAX_PASSWORD)
        return res.status(400).json({ ok: false, error: `New password must be at least ${MIN_PASSWORD} characters.` });
      cfg.admin.passwordHash = await hashPassword(next);
      cfg.admin.defaultPassword = false;
      saveConfig();
      res.json({ ok: true, ...configView() });
    } catch (e) {
      fail(res, e, true);
    }
  });

  /* ---- system check: is this host set up properly? ---- */
  r.get("/system", async (_req, res) => {
    const checks: { id: string; label: string; ok: boolean; detail: string }[] = [];
    const major = Number(process.versions.node.split(".")[0]);
    checks.push({ id: "node", label: "Node.js 18 or newer", ok: major >= 18, detail: `This host runs Node ${process.versions.node}` });
    let writable = false;
    try {
      const f = path.join(DATA_DIR, `.write-test-${process.pid}`);
      fs.mkdirSync(DATA_DIR, { recursive: true });
      fs.writeFileSync(f, "x");
      fs.unlinkSync(f);
      writable = true;
    } catch {
      /* not writable */
    }
    checks.push({ id: "data", label: "Data folder is writable", ok: writable, detail: writable ? "Settings, logo and messages can be saved." : "Give the app's data/ folder write permission, otherwise settings are lost on restart." });
    let sheetOk = false;
    let sheetDetail = "No Google Sheet is connected (Admin -> Google Sheet).";
    if (getStore().kind === "sheet") {
      try {
        sheetDetail = `Connected to "${await getStore().ping()}".`;
        sheetOk = true;
      } catch (e) {
        sheetDetail = `Cannot reach the sheet: ${e instanceof Error ? e.message : e}`;
      }
    } else if (getStore().kind === "local") {
      sheetDetail = "Using the local development file, not a Google Sheet.";
    }
    checks.push({ id: "sheet", label: "Google Sheet database", ok: sheetOk, detail: sheetDetail });
    const ps = persistStatus();
    checks.push({
      id: "backup",
      label: "Settings backup (survives restarts on free hosting)",
      ok: ps.mode === "ok",
      detail: ps.mode === "off" ? "Off: connect the Google Sheet. Without it a host that wipes its disk (e.g. Render free) loses keys, prices and the logo." : ps.detail,
    });
    const keys = getConfig().geminiKeys.filter((k) => k.enabled).length;
    checks.push({ id: "keys", label: "Gemini API key for Dania", ok: keys > 0, detail: keys ? `${keys} key(s) enabled.` : "No enabled key: Dania will not work (Admin -> Gemini API keys)." });
    checks.push({ id: "push", label: "Phone notification keys", ok: !!getConfig().vapid.publicKey, detail: `${subscriptionCount()} phone(s) registered.` });
    res.json({ ok: true, checks, node: process.versions.node, pid: process.pid, uptimeMin: Math.round(process.uptime() / 60) });
  });

  /* ---- branding ---- */
  r.put("/brand", (req, res) => {
    const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
    if (!name || name.length > 20) return res.status(400).json({ ok: false, error: "Name must be 1-20 characters." });
    getConfig().brandName = name;
    saveConfig();
    res.json({ ok: true, ...configView() });
  });

  r.post("/logo", (req, res) => {
    try {
      saveLogo(typeof req.body?.dataUrl === "string" ? req.body.dataUrl : "");
      res.json({ ok: true, ...configView() });
    } catch (e) {
      res.status(400).json({ ok: false, error: e instanceof Error ? e.message : "Could not save logo" });
    }
  });

  r.delete("/logo", (_req, res) => {
    removeLogo();
    res.json({ ok: true, ...configView() });
  });

  r.put("/assetlinks", (req, res) => {
    try {
      saveAssetLinks(typeof req.body?.json === "string" ? req.body.json : "");
      res.json({ ok: true, ...configView() });
    } catch (e) {
      res.status(400).json({ ok: false, error: e instanceof Error ? e.message : "Could not save" });
    }
  });

  r.delete("/assetlinks", (_req, res) => {
    removeAssetLinks();
    res.json({ ok: true, ...configView() });
  });

  /* ---- contact (shown to users only when filled in) ---- */
  r.put("/contact", (req, res) => {
    try {
      const wa = normalizeWhatsapp(typeof req.body?.whatsapp === "string" ? req.body.whatsapp : "");
      const fb = normalizeFacebook(typeof req.body?.facebook === "string" ? req.body.facebook : "");
      getConfig().contact = { whatsapp: wa, facebook: fb };
      saveConfig();
      res.json({ ok: true, ...configView() });
    } catch (e) {
      res.status(400).json({ ok: false, error: e instanceof Error ? e.message : "Invalid contact details" });
    }
  });

  /* ---- announcements ---- */
  const AUDIENCE_LIMIT = 500; // full "not seen" lists only while the user base is this small

  r.get("/notifications", async (_req, res) => {
    let audience: { username: string; createdAt: string }[] | null = null;
    let active = 0;
    try {
      const st = await getStats();
      active = st.active;
      if (st.total <= AUDIENCE_LIMIT) {
        const all = await getStore().listUsers({ offset: 0, limit: AUDIENCE_LIMIT });
        audience = all.users.filter((u) => u.status === "active" && !isAdminUsername(u.username)).map((u) => ({ username: u.username, createdAt: u.createdAt }));
      }
    } catch {
      /* database not reachable: still show what was sent */
    }
    res.json({ ok: true, items: statsFor(audience, active), pushDevices: subscriptionCount() });
  });

  r.post("/notifications", async (req, res) => {
    try {
      const title = typeof req.body?.title === "string" ? req.body.title.trim() : "";
      const body = typeof req.body?.body === "string" ? req.body.body.trim() : "";
      if (!title || title.length > 80) return res.status(400).json({ ok: false, error: "Title is required (max 80 characters)." });
      if (!body || body.length > 1000) return res.status(400).json({ ok: false, error: "Message is required (max 1000 characters)." });

      // optional: only these users
      let to: string[] | undefined;
      if (Array.isArray(req.body?.to) && req.body.to.length) {
        if (req.body.to.length > 50) return res.status(400).json({ ok: false, error: "You can pick up to 50 people." });
        to = [];
        for (const raw of req.body.to) {
          const u = normalizeUsername(raw);
          if (!u || isAdminUsername(u) || !(await getStore().getUser(u))) return res.status(400).json({ ok: false, error: `User "${String(raw).slice(0, 30)}" was not found.` });
          to.push(u);
        }
      }

      const n = createNotice(title, body, to);
      let push = { sent: 0, failed: 0 };
      if (req.body?.push !== false) {
        push = await pushToAll(n, `https://${req.hostname}`, null).catch(async () => pushToAll(n, "mailto:admin@example.com", null).catch(() => push));
      }
      res.json({ ok: true, notice: n, push });
    } catch (e) {
      fail(res, e, true);
    }
  });

  r.delete("/notifications/:id", (req, res) => {
    if (!deleteNotice(req.params.id)) return res.status(404).json({ ok: false, error: "Not found." });
    res.json({ ok: true });
  });

  /* ---- billing: settings ---- */
  r.get("/billing", (_req, res) => res.json({ ok: true, billing: getConfig().billing }));

  r.put("/billing", (req, res) => {
    try {
      getConfig().billing = parseBillingSettings(req.body);
      saveConfig();
      forgetUser();
      res.json({ ok: true, billing: getConfig().billing });
    } catch (e) {
      res.status(400).json({ ok: false, error: e instanceof Error ? e.message : "Invalid settings" });
    }
  });

  /* ---- billing: payment requests ---- */
  r.get("/payments", async (req, res) => {
    try {
      const status = req.query.status === "pending" || req.query.status === "approved" || req.query.status === "rejected" ? req.query.status : undefined;
      const username = typeof req.query.username === "string" ? normalizeUsername(req.query.username) || undefined : undefined;
      res.json({ ok: true, payments: await getStore().listPayments({ status, username, limit: 200 }), currency: getConfig().billing.currency });
    } catch (e) {
      fail(res, e, true);
    }
  });

  const deciding = new Set<string>(); // stops a double click from granting the days twice
  const tell = (username: string, title: string, body: string, hostname: string) => {
    const n = createNotice(title, body, [username]);
    pushToAll(n, `https://${hostname}`, null).catch(() => undefined);
  };
  const fmtDate = (iso: string) => new Date(iso).toISOString().slice(0, 10);

  r.post("/payments/:id/approve", async (req, res) => {
    const id = req.params.id;
    if (deciding.has(id)) return res.status(409).json({ ok: false, error: "Already being processed." });
    deciding.add(id);
    try {
      const store = getStore();
      const p = await store.getPayment(id);
      if (!p) return res.status(404).json({ ok: false, error: "Payment not found." });
      if (p.status !== "pending") return res.status(409).json({ ok: false, error: `This payment is already ${p.status}.` });
      const days = req.body?.days === undefined ? p.days : Number(req.body.days);
      if (!Number.isInteger(days) || days < 1 || days > 3660) return res.status(400).json({ ok: false, error: "Days must be a whole number from 1 to 3660." });
      const user = await store.getUser(p.username);
      if (!user) return res.status(404).json({ ok: false, error: "That user no longer exists." });
      const until = extend(user.subscriptionEndsAt, days);
      await store.updateUser(p.username, { subscriptionEndsAt: until, plan: p.planName, totalPaid: user.totalPaid + p.amount });
      await store.updatePayment(id, { status: "approved", decidedAt: new Date().toISOString(), decidedNote: "", days, grantedUntil: until });
      forgetUser(p.username);
      tell(p.username, "Payment approved", `Thank you! Your subscription is active until ${fmtDate(until)}.`, req.hostname);
      res.json({ ok: true, grantedUntil: until });
    } catch (e) {
      fail(res, e, true);
    } finally {
      deciding.delete(id);
    }
  });

  r.post("/payments/:id/reject", async (req, res) => {
    const id = req.params.id;
    if (deciding.has(id)) return res.status(409).json({ ok: false, error: "Already being processed." });
    deciding.add(id);
    try {
      const store = getStore();
      const p = await store.getPayment(id);
      if (!p) return res.status(404).json({ ok: false, error: "Payment not found." });
      if (p.status !== "pending") return res.status(409).json({ ok: false, error: `This payment is already ${p.status}.` });
      const reason = typeof req.body?.reason === "string" ? req.body.reason.trim().slice(0, 200) : "";
      await store.updatePayment(id, { status: "rejected", decidedAt: new Date().toISOString(), decidedNote: reason });
      tell(p.username, "Payment not accepted", `We could not verify your payment (${p.trxId}).${reason ? " Reason: " + reason : ""} Please check the details and send it again, or contact the admin.`, req.hostname);
      res.json({ ok: true });
    } catch (e) {
      fail(res, e, true);
    } finally {
      deciding.delete(id);
    }
  });

  /* ---- Gemini API keys ---- */
  r.post("/keys", async (req, res) => {
    const key = typeof req.body?.key === "string" ? req.body.key.trim() : "";
    const label = (typeof req.body?.label === "string" && req.body.label.trim()) || `Key ${getConfig().geminiKeys.length + 1}`;
    if (key.length < 10 || /\s/.test(key)) return res.status(400).json({ ok: false, error: "That does not look like a valid API key." });
    if (getConfig().geminiKeys.some((k) => k.key === key)) return res.status(409).json({ ok: false, error: "This key is already added." });
    const test = await testGeminiKey(key);
    getConfig().geminiKeys.push({ id: crypto.randomBytes(6).toString("hex"), label: label.slice(0, 40), key, enabled: true, addedAt: new Date().toISOString() });
    saveConfig();
    res.json({ ok: true, test, ...configView() });
  });

  r.patch("/keys/:id", (req, res) => {
    const k = getConfig().geminiKeys.find((x) => x.id === req.params.id);
    if (!k) return res.status(404).json({ ok: false, error: "Key not found." });
    if (typeof req.body?.enabled === "boolean") k.enabled = req.body.enabled;
    if (typeof req.body?.label === "string" && req.body.label.trim()) k.label = req.body.label.trim().slice(0, 40);
    clearKeyCooldown(k.id);
    saveConfig();
    res.json({ ok: true, ...configView() });
  });

  r.delete("/keys/:id", (req, res) => {
    const c = getConfig();
    c.geminiKeys = c.geminiKeys.filter((x) => x.id !== req.params.id);
    saveConfig();
    res.json({ ok: true, ...configView() });
  });

  r.post("/keys/:id/test", async (req, res) => {
    const k = getConfig().geminiKeys.find((x) => x.id === req.params.id);
    if (!k) return res.status(404).json({ ok: false, error: "Key not found." });
    const t = await testGeminiKey(k.key);
    if (t.ok) {
      k.lastError = "";
      k.lastErrorAt = "";
      clearKeyCooldown(k.id);
      saveConfig();
    }
    res.json({ ok: true, test: t, ...configView() });
  });

  /* ---- users ---- */
  r.get("/users", async (req, res) => {
    try {
      const offset = Math.max(0, Number(req.query.offset) || 0);
      const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 25));
      const q = typeof req.query.q === "string" ? req.query.q.trim().toLowerCase().slice(0, 30) : "";
      const { users, total } = await getStore().listUsers({ offset, limit, q });
      const list = users
        .filter((u) => !isAdminUsername(u.username))
        .map((u) => ({ ...publicUser(u), access: evaluate(u.role, false, u), devices: sessionsOf(u.username).map((x) => ({ device: x.device, since: x.createdAt })) }));
      res.json({ ok: true, users: list, total, offset, limit });
    } catch (e) {
      fail(res, e, true);
    }
  });

  // Dashboard numbers. Reading every user is expensive on a big sheet, so the answer is cached for 5 minutes.
  let statsCache: { at: number; value: Stats & { pendingPayments: number } } | null = null;
  const getStats = async (force = false) => {
    if (!force && statsCache && Date.now() - statsCache.at < 300_000) return statsCache.value;
    const st = await getStore().stats();
    const pending = (await getStore().listPayments({ status: "pending", limit: 100 })).length;
    statsCache = { at: Date.now(), value: { ...st, pendingPayments: pending } };
    return statsCache.value;
  };

  r.get("/stats", async (req, res) => {
    try {
      res.json({ ok: true, stats: await getStats(req.query.refresh === "1"), cachedAt: statsCache?.at || 0 });
    } catch (e) {
      fail(res, e, true);
    }
  });

  const target = (req: any, res: any): string | null => {
    const u = normalizeUsername(req.params.username);
    if (!u || isAdminUsername(u)) {
      res.status(400).json({ ok: false, error: "Invalid user." });
      return null;
    }
    return u;
  };

  r.patch("/users/:username", async (req, res) => {
    try {
      const u = target(req, res);
      if (!u) return;
      const patch: any = {};
      if (req.body?.status === "active" || req.body?.status === "disabled") patch.status = req.body.status;
      if (req.body?.role === "user" || req.body?.role === "admin") patch.role = req.body.role;
      if (!Object.keys(patch).length) return res.status(400).json({ ok: false, error: "Nothing to change." });
      if (!(await getStore().updateUser(u, patch))) return res.status(404).json({ ok: false, error: "User not found." });
      forgetUser(u);
      res.json({ ok: true });
    } catch (e) {
      fail(res, e, true);
    }
  });

  r.post("/users/:username/password", async (req, res) => {
    try {
      const u = target(req, res);
      if (!u) return;
      const pw = req.body?.password;
      if (typeof pw !== "string" || pw.length < MIN_PASSWORD || pw.length > MAX_PASSWORD)
        return res.status(400).json({ ok: false, error: `Password must be at least ${MIN_PASSWORD} characters.` });
      if (!(await getStore().updateUser(u, { passwordHash: await hashPassword(pw), clearResetPassword: true })))
        return res.status(404).json({ ok: false, error: "User not found." });
      forgetUser(u);
      clearUser(u); // the old password's sessions end
      res.json({ ok: true });
    } catch (e) {
      fail(res, e, true);
    }
  });

  // lost phone / shared account: sign the user out of every device
  r.delete("/users/:username/sessions", (req, res) => {
    const u = target(req, res);
    if (!u) return;
    res.json({ ok: true, signedOut: clearUser(u) });
  });

  r.post("/users/:username/subscription", async (req, res) => {
    try {
      const u = target(req, res);
      if (!u) return;
      const store = getStore();
      const user = await store.getUser(u);
      if (!user) return res.status(404).json({ ok: false, error: "User not found." });
      const action = req.body?.action;
      const days = Number(req.body?.days);
      let patch: { subscriptionEndsAt?: string; trialEndsAt?: string } = {};
      let message = "";
      if (action === "extend") {
        if (!Number.isInteger(days) || days < 1 || days > 3660) return res.status(400).json({ ok: false, error: "Days must be a whole number from 1 to 3660." });
        patch = { subscriptionEndsAt: extend(user.subscriptionEndsAt, days) };
        message = `The admin added ${days} day${days === 1 ? "" : "s"} to your subscription. It is now active until ${fmtDate(patch.subscriptionEndsAt!)}.`;
      } else if (action === "trial") {
        if (!Number.isInteger(days) || days < 1 || days > 365) return res.status(400).json({ ok: false, error: "Days must be a whole number from 1 to 365." });
        patch = { trialEndsAt: new Date(Date.now() + days * 86_400_000).toISOString() };
        message = `Your free trial was extended: ${days} more day${days === 1 ? "" : "s"}.`;
      } else if (action === "set") {
        const t = parseEnd(String(req.body?.endsAt || ""));
        if (t === null) return res.status(400).json({ ok: false, error: "Enter a valid date (YYYY-MM-DD)." });
        patch = { subscriptionEndsAt: new Date(t).toISOString() };
      } else if (action === "revoke") {
        patch = { subscriptionEndsAt: "", trialEndsAt: new Date(Date.now() - 1000).toISOString() };
      } else return res.status(400).json({ ok: false, error: "Unknown action." });
      await store.updateUser(u, patch);
      forgetUser(u);
      if (message) tell(u, "Subscription update", message, req.hostname);
      const fresh = await store.getUser(u);
      res.json({ ok: true, access: fresh ? evaluate(fresh.role, false, fresh) : null });
    } catch (e) {
      fail(res, e, true);
    }
  });

  r.delete("/users/:username", async (req, res) => {
    try {
      const u = target(req, res);
      if (!u) return;
      if (!(await getStore().deleteUser(u))) return res.status(404).json({ ok: false, error: "User not found." });
      forgetUser(u);
      clearUser(u);
      res.json({ ok: true });
    } catch (e) {
      fail(res, e, true);
    }
  });

  return r;
}
