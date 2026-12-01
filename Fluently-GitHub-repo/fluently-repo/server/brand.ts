// Public brand endpoints (name, logo, app icons, web-app manifest). The logo is uploaded by the admin.
import fs from "fs";
import path from "path";
import { Router } from "express";
import { APP_ROOT, DATA_DIR, getConfig, saveConfig } from "./config";
import { markDirty } from "./persist";

const LOGO_FILE = () => path.join(DATA_DIR, "logo.png");
const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/** Default icons ship with the app: dist/brand in production, public/brand in development. */
function defaultIcon(size: 192 | 512): string {
  const prod = process.env.NODE_ENV === "production";
  return path.join(APP_ROOT, prod ? "dist" : "public", "brand", `default-${size}.png`);
}

export function saveLogo(dataUrl: string) {
  const m = /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  if (!m) throw new Error("Please upload a PNG image.");
  const buf = Buffer.from(m[1], "base64");
  if (buf.length > 1_500_000) throw new Error("Image is too large (max 1.5 MB).");
  if (buf.length < 100 || !buf.subarray(0, 8).equals(PNG_SIG)) throw new Error("That file is not a valid PNG.");
  const w = buf.readUInt32BE(16);
  const h = buf.readUInt32BE(20);
  if (w !== h) throw new Error(`The logo must be square (yours is ${w}x${h}). Use 512x512 pixels.`);
  if (w < 192) throw new Error(`The logo is too small (${w}px). Use at least 192x192, ideally 512x512.`);
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(LOGO_FILE(), buf);
  markDirty("logo");
  getConfig().logoV = Date.now();
  saveConfig();
}

export function removeLogo() {
  try {
    fs.unlinkSync(LOGO_FILE());
  } catch {
    /* nothing to remove */
  }
  markDirty("logo");
  getConfig().logoV = 0;
  saveConfig();
}

const AL_FILE = () => path.join(DATA_DIR, "assetlinks.json");

/** The file an Android (APK) wrapper needs at /.well-known/assetlinks.json to open the app without a browser bar. */
export function saveAssetLinks(text: string) {
  let j: unknown;
  try {
    j = JSON.parse(text);
  } catch {
    throw new Error("That is not valid JSON.");
  }
  if (!Array.isArray(j) || !j.length) throw new Error("Expected a JSON list (the assetlinks.json your APK builder gives you).");
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(AL_FILE(), JSON.stringify(j, null, 2));
  markDirty("assetlinks");
}
export function removeAssetLinks() {
  try {
    fs.unlinkSync(AL_FILE());
  } catch {
    /* nothing to remove */
  }
  markDirty("assetlinks");
}
export const hasAssetLinks = () => fs.existsSync(AL_FILE());

export function createBrandRouter() {
  const r = Router();

  const icon = (size: 192 | 512) => (_req: any, res: any) => {
    res.setHeader("Cache-Control", "public, max-age=300");
    const custom = getConfig().logoV > 0 && fs.existsSync(LOGO_FILE());
    res.type("png").sendFile(custom ? LOGO_FILE() : defaultIcon(size), (err: any) => {
      if (err && !res.headersSent) res.status(404).end();
    });
  };
  r.get("/brand/logo.png", icon(512));
  r.get("/brand/icon-512.png", icon(512));
  r.get("/brand/icon-192.png", icon(192));

  // express.static ignores dot-folders, so /.well-known is served here
  r.get("/.well-known/assetlinks.json", (_req, res) => {
    if (!hasAssetLinks()) return res.status(404).end();
    res.type("application/json").sendFile(AL_FILE());
  });

  // Installable web app (also what Android APK builders read)
  r.get("/manifest.webmanifest", (_req, res) => {
    const name = getConfig().brandName;
    const v = getConfig().logoV;
    res.type("application/manifest+json").setHeader("Cache-Control", "no-cache").json({
      id: "/",
      name: `${name} IELTS`,
      short_name: name,
      description: "IELTS study planner and speaking practice",
      start_url: "/",
      scope: "/",
      display: "standalone",
      orientation: "portrait",
      background_color: "#ffffff",
      theme_color: "#4338ca",
      icons: [
        { src: `/brand/icon-192.png?v=${v}`, sizes: "192x192", type: "image/png", purpose: "any" },
        { src: `/brand/icon-512.png?v=${v}`, sizes: "512x512", type: "image/png", purpose: "any" },
      ],
    });
  });
  return r;
}
