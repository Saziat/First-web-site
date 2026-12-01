// Admin-entered contact details -> safe, normalised values (or an error message).

/** WhatsApp: any number format -> digits only, with country code (e.g. 8801712345678). */
export function normalizeWhatsapp(raw: string): string {
  const v = raw.trim();
  if (!v) return "";
  const digits = v.replace(/[\s()+-]/g, "");
  if (!/^\d{8,15}$/.test(digits)) throw new Error("WhatsApp number must be 8-15 digits with the country code, e.g. 8801712345678.");
  return digits;
}

/** Facebook: profile link, username or numeric id -> https://facebook.com/... */
export function normalizeFacebook(raw: string): string {
  const v = raw.trim();
  if (!v) return "";
  const link = /^(?:https?:\/\/)?(?:www\.|m\.|web\.)?(?:facebook|fb)\.com\/([^\s]+)$/i.exec(v);
  if (link) {
    const rest = link[1].replace(/[?#].*$/, (m) => (/^\?id=\d+/.test(m) ? m.split("&")[0] : ""));
    if (!/^[A-Za-z0-9._\-\/]+(\?id=\d+)?$/.test(rest) || rest.includes("..")) throw new Error("That Facebook link does not look right.");
    return `https://www.facebook.com/${rest}`;
  }
  if (/^\d{5,20}$/.test(v)) return `https://www.facebook.com/profile.php?id=${v}`;
  if (/^[A-Za-z0-9.]{5,50}$/.test(v)) return `https://www.facebook.com/${v}`;
  throw new Error("Enter a Facebook profile link, a username, or a numeric profile ID.");
}
