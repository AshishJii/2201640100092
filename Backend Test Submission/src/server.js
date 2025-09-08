import express from "express";
import helmet from "helmet";
import cors from "cors";
import { customAlphabet } from "nanoid";
import requestIp from "request-ip";
import geoip from "geoip-lite";

import { createSchema } from "./validators.js";
import { hasCode, saveShortUrl, getShortUrl, addClick } from "./store.js";
import { nowIso, addMinutesToIso, isExpired } from "./util.js";

const app = express();

// Middleware
app.use(helmet());
app.use(cors());
app.use(express.json({ limit: "64kb" }));
app.use(requestIp.mw());

// Config
const DEFAULT_VALIDITY_MIN = 30;
const genCode = customAlphabet("0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ", 6);

// Helpers
function fullShortLink(req, code) {
  // e.g., https://hostname:port/abcd1
  return `${req.protocol}://${req.get("host")}/${code}`;
}

function getCoarseGeo(ip) {
  if (!ip) return null;
  const g = geoip.lookup(ip);
  if (!g) return null;
  return { country: g.country, region: g.region, city: g.city };
}

// Routes

// Create Short URL
app.post("/shorturls", (req, res) => {
  const parse = createSchema.safeParse(req.body);
  if (!parse.success) {
    return res.status(400).json({ error: "invalid_request", details: parse.error.flatten() });
  }

  const { url, validity, shortcode } = parse.data;
  let code = shortcode || genCode();

  // Collision handling for custom code or generated code
  if (shortcode && hasCode(code)) {
    return res.status(400).json({ error: "shortcode_unavailable", message: "shortcode already in use" });
  }
  if (!shortcode) {
    // Try a few times in the unlikely event of collision
    let attempts = 0;
    while (hasCode(code) && attempts < 5) {
      code = genCode();
      attempts++;
    }
    if (hasCode(code)) {
      return res.status(500).json({ error: "code_generation_failed" });
    }
  }

  const createdAt = nowIso();
  const minutes = validity ?? DEFAULT_VALIDITY_MIN;
  const expiresAt = addMinutesToIso(createdAt, minutes);

  const record = {
    code,
    url,
    createdAt,
    expiresAt,
    clicks: []
  };

  saveShortUrl(record);
  console.log(`created code=${code} url=${url} expiresAt=${expiresAt}`);

  return res.status(201).json({
    shortLink: fullShortLink(req, code),
    expiry: record.expiresAt
  });
});

// Retrieve Short URL Statistics
app.get("/shorturls/:code", (req, res) => {
  const code = req.params.code;
  const rec = getShortUrl(code);
  if (!rec) return res.status(404).json({ error: "not_found" });

  const payload = {
    code: rec.code,
    url: rec.url,
    createdAt: rec.createdAt,
    expiry: rec.expiresAt,
    totalClicks: rec.clicks.length,
    clicks: rec.clicks.map(c => ({
      timestamp: c.ts,
      referrer: c.referrer,
      geo: c.geo ? { country: c.geo.country, region: c.geo.region } : null
    }))
  };
  return res.json(payload);
});

// Redirect endpoint that records click stats
app.get("/:code", (req, res) => {
  const code = req.params.code;
  const rec = getShortUrl(code);
  if (!rec) return res.status(404).json({ error: "not_found" });

  if (isExpired(rec.expiresAt)) {
    return res.status(410).json({ error: "expired", message: "link has expired", expiry: rec.expiresAt });
  }

  const referrer = req.get("referer") || null; // header name spelled "referer" in practice
  const ip = req.clientIp || req.ip || null;
  const geo = getCoarseGeo(ip);

  addClick(code, {
    ts: nowIso(),
    referrer,
    ip,
    geo
  });

  // Temporary observability
  console.log(`click code=${code} ip=${ip} ref=${referrer}`);

  return res.redirect(302, rec.url);
});

// Error handler
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  console.error("unhandled_error", err);
  res.status(500).json({ error: "internal_error" });
});

// Boot
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`shortener listening on http://localhost:${PORT}`);
});
