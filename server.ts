import express from "express";
import path from "path";
import fs from "fs";
import { createServer as createViteServer } from "vite";

const app = express();
const PORT = 3000;

app.use(express.json());

// In-memory + file persistence for registered Mastodon client credentials
const APPS_FILE = path.join(process.cwd(), "mastodon_apps.json");
let mastodonApps: Record<string, { client_id: string; client_secret: string }> = {};

try {
  if (fs.existsSync(APPS_FILE)) {
    mastodonApps = JSON.parse(fs.readFileSync(APPS_FILE, "utf8"));
  }
} catch (e) {
  console.error("Failed to load mastodon_apps.json", e);
}

function saveMastodonApps() {
  try {
    fs.writeFileSync(APPS_FILE, JSON.stringify(mastodonApps, null, 2), "utf8");
  } catch (e) {
    console.error("Failed to save mastodon_apps.json", e);
  }
}

// Utility to clean and format instance URLs
function cleanInstanceUrl(url: string): string {
  let clean = url.trim();
  if (!/^https?:\/\//i.test(clean)) {
    clean = "https://" + clean;
  }
  try {
    const parsed = new URL(clean);
    return `${parsed.protocol}//${parsed.host}`;
  } catch (e) {
    return clean.replace(/\/+$/, "");
  }
}

// Utility to get the base URL of this application deployment
function getBaseUrl(req: express.Request): string {
  const proto = (req.headers["x-forwarded-proto"] as string) || (req.secure ? "https" : "http");
  const host = (req.headers["x-forwarded-host"] as string) || req.get("host");
  return `${proto}://${host}`;
}

// API: Start OAuth for Mastodon family (Mastodon, Pixelfed, Pleroma)
app.get("/api/auth/:platform/start", async (req, res, next) => {
  const platform = req.params.platform;
  if (!["mastodon", "pixelfed", "pleroma"].includes(platform)) {
    return next(); // Pass to Misskey/Firefish handler
  }

  try {
    const instanceQuery = req.query.instance as string;
    if (!instanceQuery) {
      res.status(400).send("Missing instance query parameter");
      return;
    }

    const instance = cleanInstanceUrl(instanceQuery);
    const baseUrl = getBaseUrl(req);
    const redirectUri = `${baseUrl}/api/callback/mastodon`;

    // Retrieve or register dynamic application credentials
    let client = mastodonApps[instance];
    if (!client) {
      const registerRes = await fetch(`${instance}/api/v1/apps`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          client_name: "PubDeck",
          redirect_uris: redirectUri,
          scopes: "read write follow",
          website: baseUrl,
        }),
      });

      if (!registerRes.ok) {
        const errorText = await registerRes.text();
        throw new Error(`Failed to register ${platform} app on ${instance}: ${errorText}`);
      }

      const clientData = (await registerRes.json()) as { client_id: string; client_secret: string };
      client = {
        client_id: clientData.client_id,
        client_secret: clientData.client_secret,
      };
      mastodonApps[instance] = client;
      saveMastodonApps();
    }

    // State encodes the target instance and platform so we know where to complete the callback
    const state = encodeURIComponent(JSON.stringify({ instance, type: platform }));
    const authUrl = `${instance}/oauth/authorize?client_id=${client.client_id}&redirect_uri=${encodeURIComponent(
      redirectUri
    )}&response_type=code&scope=read+write+follow&state=${state}`;

    res.redirect(authUrl);
  } catch (error: any) {
    console.error(`${platform} auth start error:`, error);
    res.status(500).send(`Authentication failed to start: ${error.message}`);
  }
});

// API: Mastodon Family OAuth Callback
app.get("/api/callback/mastodon", async (req, res) => {
  try {
    const code = req.query.code as string;
    const stateStr = req.query.state as string;

    if (!code || !stateStr) {
      res.status(400).send("Missing code or state parameters");
      return;
    }

    const state = JSON.parse(decodeURIComponent(stateStr)) as { instance: string; type?: string };
    const instance = cleanInstanceUrl(state.instance);
    const type = state.type || "mastodon";
    const client = mastodonApps[instance];

    if (!client) {
      res.status(400).send(`No application registered for instance ${instance}`);
      return;
    }

    const baseUrl = getBaseUrl(req);
    const redirectUri = `${baseUrl}/api/callback/mastodon`;

    // Exchange authorization code for access token
    const tokenRes = await fetch(`${instance}/oauth/token`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        client_id: client.client_id,
        client_secret: client.client_secret,
        redirect_uri: redirectUri,
        code,
        grant_type: "authorization_code",
      }),
    });

    if (!tokenRes.ok) {
      const errorText = await tokenRes.text();
      throw new Error(`Failed to exchange token on ${instance}: ${errorText}`);
    }

    const tokenData = (await tokenRes.json()) as { access_token: string };
    const accessToken = tokenData.access_token;

    // Verify credentials to fetch account details
    const verifyRes = await fetch(`${instance}/api/v1/accounts/verify_credentials`, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });

    if (!verifyRes.ok) {
      throw new Error("Failed to verify user credentials");
    }

    const userData = (await verifyRes.json()) as {
      username: string;
      display_name: string;
      avatar: string;
      acct: string;
    };

    // Extract correct ACCT format (ensure it contains host if foreign)
    let acct = userData.acct;
    if (!acct.includes("@")) {
      const hostName = new URL(instance).hostname;
      acct = `${acct}@${hostName}`;
    }

    // Redirect the user back to the frontend with the login parameters in query variables
    const returnUrl = `${baseUrl}/?login_success=true&type=${type}&instance=${encodeURIComponent(
      instance
    )}&token=${encodeURIComponent(accessToken)}&username=${encodeURIComponent(
      userData.username
    )}&displayName=${encodeURIComponent(userData.display_name || userData.username)}&avatarUrl=${encodeURIComponent(
      userData.avatar
    )}&acct=${encodeURIComponent(acct)}`;

    res.redirect(returnUrl);
  } catch (error: any) {
    console.error("Mastodon family callback error:", error);
    res.status(500).send(`Authentication failed: ${error.message}`);
  }
});

// API: Start Misskey/Firefish Family Authorization (MiAuth)
app.get("/api/auth/:platform/start", (req, res, next) => {
  const platform = req.params.platform;
  if (!["misskey", "firefish"].includes(platform)) {
    return next();
  }

  try {
    const instanceQuery = req.query.instance as string;
    if (!instanceQuery) {
      res.status(400).send("Missing instance query parameter");
      return;
    }

    const instance = cleanInstanceUrl(instanceQuery);
    const baseUrl = getBaseUrl(req);
    const sessionId = Math.random().toString(36).substring(2, 15);

    // Build call back query params containing instance details and type
    const callbackUrl = `${baseUrl}/api/callback/misskey?instance=${encodeURIComponent(
      instance
    )}&session=${sessionId}&type=${platform}`;

    const authUrl = `${instance}/miauth/${sessionId}?name=PubDeck&permission=read:account,write:notes,drive&callback=${encodeURIComponent(
      callbackUrl
    )}`;

    res.redirect(authUrl);
  } catch (error: any) {
    console.error(`${platform} auth start error:`, error);
    res.status(500).send(`Authentication failed to start: ${error.message}`);
  }
});

// API: Misskey/Firefish Family Callback (MiAuth Check)
app.get("/api/callback/misskey", async (req, res) => {
  try {
    const instanceQuery = req.query.instance as string;
    const session = req.query.session as string;
    const type = (req.query.type as string) || "misskey";

    if (!instanceQuery || !session) {
      res.status(400).send("Missing instance or session parameters");
      return;
    }

    const instance = cleanInstanceUrl(instanceQuery);
    const baseUrl = getBaseUrl(req);

    // Check with the instance to retrieve the authorized token
    const checkRes = await fetch(`${instance}/api/miauth/${session}/check`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({}),
    });

    if (!checkRes.ok) {
      const errorText = await checkRes.text();
      throw new Error(`Failed to check ${type} session: ${errorText}`);
    }

    const checkData = (await checkRes.json()) as {
      ok: boolean;
      token?: string;
      user?: {
        id: string;
        username: string;
        name: string | null;
        avatarUrl: string;
      };
    };

    if (!checkData.ok || !checkData.token || !checkData.user) {
      throw new Error("Authorization check failed or returned invalid data");
    }

    const user = checkData.user;
    const hostName = new URL(instance).hostname;
    const acct = `${user.username}@${hostName}`;

    const returnUrl = `${baseUrl}/?login_success=true&type=${type}&instance=${encodeURIComponent(
      instance
    )}&token=${encodeURIComponent(checkData.token)}&username=${encodeURIComponent(
      user.username
    )}&displayName=${encodeURIComponent(user.name || user.username)}&avatarUrl=${encodeURIComponent(
      user.avatarUrl
    )}&acct=${encodeURIComponent(acct)}`;

    res.redirect(returnUrl);
  } catch (error: any) {
    console.error("Misskey/Firefish callback error:", error);
    res.status(500).send(`Authentication failed: ${error.message}`);
  }
});

// API: Detect Platform from instance URL
app.get("/api/detect-platform", async (req, res) => {
  try {
    const instanceQuery = req.query.instance as string;
    if (!instanceQuery) {
      res.status(400).json({ error: "Missing instance query parameter" });
      return;
    }

    const instance = cleanInstanceUrl(instanceQuery);

    // Try 1: NodeInfo Protocol (.well-known/nodeinfo)
    try {
      const nodeinfoMetaRes = await fetch(`${instance}/.well-known/nodeinfo`, {
        headers: { Accept: "application/json" },
      });
      if (nodeinfoMetaRes.ok) {
        const meta = (await nodeinfoMetaRes.json()) as any;
        const link = meta.links?.find((l: any) => l.href && l.rel?.includes("nodeinfo"));
        if (link && link.href) {
          const nodeinfoRes = await fetch(link.href);
          if (nodeinfoRes.ok) {
            const info = (await nodeinfoRes.json()) as any;
            const softwareName = info.software?.name?.toLowerCase();
            if (softwareName) {
              if (softwareName.includes("mastodon")) {
                res.json({ platform: "mastodon" });
                return;
              }
              if (softwareName.includes("misskey")) {
                res.json({ platform: "misskey" });
                return;
              }
              if (softwareName.includes("firefish") || softwareName.includes("calckey")) {
                res.json({ platform: "firefish" });
                return;
              }
              if (softwareName.includes("pixelfed")) {
                res.json({ platform: "pixelfed" });
                return;
              }
              if (softwareName.includes("pleroma")) {
                res.json({ platform: "pleroma" });
                return;
              }
            }
          }
        }
      }
    } catch (e) {
      console.warn("Nodeinfo detection failed, trying direct APIs...", e);
    }

    // Try 2: Direct API signatures
    // Mastodon: GET /api/v1/instance
    try {
      const mastodonRes = await fetch(`${instance}/api/v1/instance`);
      if (mastodonRes.ok) {
        const data = (await mastodonRes.json()) as any;
        if (data.version?.toLowerCase().includes("pixelfed")) {
          res.json({ platform: "pixelfed" });
          return;
        }
        if (data.version?.toLowerCase().includes("pleroma")) {
          res.json({ platform: "pleroma" });
          return;
        }
        res.json({ platform: "mastodon" });
        return;
      }
    } catch (e) {}

    // Misskey: POST /api/meta
    try {
      const misskeyRes = await fetch(`${instance}/api/meta`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      if (misskeyRes.ok) {
        const data = (await misskeyRes.json()) as any;
        if (data.version && /firefish|calckey/i.test(data.version)) {
          res.json({ platform: "firefish" });
          return;
        }
        res.json({ platform: "misskey" });
        return;
      }
    } catch (e) {}

    // Default fallback (or return unknown)
    res.json({ platform: "mastodon" });
  } catch (error: any) {
    console.error("Detect platform error:", error);
    res.json({ platform: "mastodon", error: error.message });
  }
});

// Setup Vite Dev Server Middleware or static assets in production
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
