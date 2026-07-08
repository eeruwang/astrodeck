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
  let host = req.get("host") || "";
  const forwardedHost = req.headers["x-forwarded-host"] as string;
  
  // If the app is run inside the AI Studio environment, the x-forwarded-host might point to the parent Google/AI Studio domains.
  // We MUST ignore these to ensure that OAuth redirects go directly to our Cloud Run (.run.app) or local container.
  if (forwardedHost && 
      !forwardedHost.includes("google.com") && 
      !forwardedHost.includes("aistudio") && 
      !forwardedHost.includes("googleusercontent.com")) {
    host = forwardedHost;
  }
  
  // Also check if the primary host is a google domain, and attempt to resolve it using referer or origin
  if (host.includes("google.com") || host.includes("aistudio") || host.includes("googleusercontent.com")) {
    const referer = req.headers.referer;
    if (referer) {
      try {
        const refUrl = new URL(referer);
        if (!refUrl.hostname.includes("google.com") && 
            !refUrl.hostname.includes("aistudio") && 
            !refUrl.hostname.includes("googleusercontent.com")) {
          host = refUrl.host;
        }
      } catch (e) {}
    }
    
    const origin = req.headers.origin;
    if (origin && (host.includes("google.com") || host.includes("aistudio") || host.includes("googleusercontent.com"))) {
      try {
        const originUrl = new URL(origin);
        if (!originUrl.hostname.includes("google.com") && 
            !originUrl.hostname.includes("aistudio") && 
            !originUrl.hostname.includes("googleusercontent.com")) {
          host = originUrl.host;
        }
      } catch (e) {}
    }
  }
  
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
    
    // The backend URL where callback should land (always this backend container)
    const backendBaseUrl = getBaseUrl(req);
    const redirectUri = `${backendBaseUrl}/api/callback/mastodon`;

    // The client frontend URL where the user should be returned (e.g. Cloudflare Workers, localhost, or this backend itself)
    const frontendUrlQuery = req.query.frontendUrl as string;
    const frontendUrl = frontendUrlQuery ? decodeURIComponent(frontendUrlQuery).replace(/\/+$/, "") : backendBaseUrl;

    // Retrieve or register dynamic application credentials (keyed by instance and backendBaseUrl)
    const appKey = `${instance}:${backendBaseUrl}`;
    let client = mastodonApps[appKey] || mastodonApps[instance];
    
    if (!client) {
      const registerRes = await fetch(`${instance}/api/v1/apps`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          client_name: "AstroDeck",
          redirect_uris: redirectUri,
          scopes: "read write follow",
          website: frontendUrl,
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
      mastodonApps[appKey] = client;
      saveMastodonApps();
    }

    // State encodes the target instance, platform, and frontendUrl so we know where to send user after callback
    const state = encodeURIComponent(JSON.stringify({ instance, type: platform, frontendUrl, backendBaseUrl }));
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

    const state = JSON.parse(decodeURIComponent(stateStr)) as { 
      instance: string; 
      type?: string; 
      baseUrl?: string; 
      frontendUrl?: string; 
      backendBaseUrl?: string; 
    };
    const instance = cleanInstanceUrl(state.instance);
    const type = state.type || "mastodon";
    
    const backendBaseUrl = state.backendBaseUrl || state.baseUrl || getBaseUrl(req);
    const frontendUrl = state.frontendUrl || state.baseUrl || getBaseUrl(req);
    
    const appKey = `${instance}:${backendBaseUrl}`;
    const client = mastodonApps[appKey] || mastodonApps[instance];

    if (!client) {
      res.status(400).send(`No application registered for instance ${instance}`);
      return;
    }

    const redirectUri = `${backendBaseUrl}/api/callback/mastodon`;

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

    // Redirect the user back to the frontend with the login parameters in query variables or postMessage
    res.send(`
      <html>
        <head>
          <title>AstroDeck 인증 완료</title>
          <style>
            body {
              font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
              display: flex;
              align-items: center;
              justify-content: center;
              height: 100vh;
              margin: 0;
              background-color: #f8fafc;
              color: #334155;
            }
            .card {
              background: white;
              padding: 24px;
              border-radius: 16px;
              box-shadow: 0 4px 6px -1px rgba(0,0,0,0.1), 0 2px 4px -2px rgba(0,0,0,0.1);
              text-align: center;
              max-width: 320px;
            }
            .spinner {
              border: 3px solid #f3f3f3;
              border-top: 3px solid #f97316;
              border-radius: 50%;
              width: 30px;
              height: 30px;
              animation: spin 1s linear infinite;
              margin: 0 auto 16px auto;
            }
            @keyframes spin {
              0% { transform: rotate(0deg); }
              100% { transform: rotate(360deg); }
            }
            h3 { margin: 0 0 8px 0; color: #0f172a; }
            p { margin: 0; font-size: 14px; color: #64748b; }
          </style>
        </head>
        <body>
          <div class="card">
            <div class="spinner"></div>
            <h3>인증 성공!</h3>
            <p>AstroDeck에 계정을 연결하고 있습니다. 잠시만 기다려주세요...</p>
          </div>
          <script>
            const authData = {
              type: 'OAUTH_AUTH_SUCCESS',
              login_success: 'true',
              type_param: '${type}',
              instance: '${instance}',
              token: '${accessToken}',
              username: '${userData.username}',
              displayName: '${userData.display_name || userData.username}',
              avatarUrl: '${userData.avatar}',
              acct: '${acct}'
            };
            if (window.opener) {
              window.opener.postMessage(authData, '*');
              setTimeout(() => {
                window.close();
              }, 800);
            } else {
              const returnUrl = "${frontendUrl}/?login_success=true&type=${type}&instance=" + encodeURIComponent("${instance}") + "&token=" + encodeURIComponent("${accessToken}") + "&username=" + encodeURIComponent("${userData.username}") + "&displayName=" + encodeURIComponent("${userData.display_name || userData.username}") + "&avatarUrl=" + encodeURIComponent("${userData.avatar}") + "&acct=" + encodeURIComponent("${acct}");
              window.location.href = returnUrl;
            }
          </script>
        </body>
      </html>
    `);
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
    
    // The backend URL where callback should land (always this backend container)
    const backendBaseUrl = getBaseUrl(req);
    
    // The client frontend URL where the user should be returned (e.g. Cloudflare Workers, localhost, or this backend itself)
    const frontendUrlQuery = req.query.frontendUrl as string;
    const frontendUrl = frontendUrlQuery ? decodeURIComponent(frontendUrlQuery).replace(/\/+$/, "") : backendBaseUrl;

    const sessionId = Math.random().toString(36).substring(2, 15);

    // Build callback URL pointing back to our backend, carrying the final frontendUrl
    const callbackUrl = `${backendBaseUrl}/api/callback/misskey?instance=${encodeURIComponent(
      instance
    )}&session=${sessionId}&type=${platform}&frontendUrl=${encodeURIComponent(frontendUrl)}`;

    const authUrl = `${instance}/miauth/${sessionId}?name=AstroDeck&permission=read:account,write:notes,drive&callback=${encodeURIComponent(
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
    
    // Support frontend-supplied frontendUrl or baseUrl in callback
    const frontendUrlQuery = (req.query.frontendUrl || req.query.baseUrl) as string;
    const frontendUrl = frontendUrlQuery ? decodeURIComponent(frontendUrlQuery).replace(/\/+$/, "") : getBaseUrl(req);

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

    // Redirect the user back to the frontend with the login parameters in query variables or postMessage
    res.send(`
      <html>
        <head>
          <title>AstroDeck 인증 완료</title>
          <style>
            body {
              font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
              display: flex;
              align-items: center;
              justify-content: center;
              height: 100vh;
              margin: 0;
              background-color: #f8fafc;
              color: #334155;
            }
            .card {
              background: white;
              padding: 24px;
              border-radius: 16px;
              box-shadow: 0 4px 6px -1px rgba(0,0,0,0.1), 0 2px 4px -2px rgba(0,0,0,0.1);
              text-align: center;
              max-width: 320px;
            }
            .spinner {
              border: 3px solid #f3f3f3;
              border-top: 3px solid #f97316;
              border-radius: 50%;
              width: 30px;
              height: 30px;
              animation: spin 1s linear infinite;
              margin: 0 auto 16px auto;
            }
            @keyframes spin {
              0% { transform: rotate(0deg); }
              100% { transform: rotate(360deg); }
            }
            h3 { margin: 0 0 8px 0; color: #0f172a; }
            p { margin: 0; font-size: 14px; color: #64748b; }
          </style>
        </head>
        <body>
          <div class="card">
            <div class="spinner"></div>
            <h3>인증 성공!</h3>
            <p>AstroDeck에 계정을 연결하고 있습니다. 잠시만 기다려주세요...</p>
          </div>
          <script>
            const authData = {
              type: 'OAUTH_AUTH_SUCCESS',
              login_success: 'true',
              type_param: '${type}',
              instance: '${instance}',
              token: '${checkData.token}',
              username: '${user.username}',
              displayName: '${user.name || user.username}',
              avatarUrl: '${user.avatarUrl}',
              acct: '${acct}'
            };
            if (window.opener) {
              window.opener.postMessage(authData, '*');
              setTimeout(() => {
                window.close();
              }, 800);
            } else {
              const returnUrl = "${frontendUrl}/?login_success=true&type=${type}&instance=" + encodeURIComponent("${instance}") + "&token=" + encodeURIComponent("${checkData.token}") + "&username=" + encodeURIComponent("${user.username}") + "&displayName=" + encodeURIComponent("${user.name || user.username}") + "&avatarUrl=" + encodeURIComponent("${user.avatarUrl}") + "&acct=" + encodeURIComponent("${acct}");
              window.location.href = returnUrl;
            }
          </script>
        </body>
      </html>
    `);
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
