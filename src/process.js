"use strict";
// Drives the `xtunel` CLI to provide the @expo/ngrok module surface.
//
// xtunel has no local control API (unlike ngrok): `xtunel http <port> --output
// json` creates one tunnel and streams JSON events on stdout. We spawn one
// child per tunnel and parse those events.

const readline = require("readline");
const { spawn, execFile } = require("child_process");
const { getBinaryPath } = require("./binary");

// url -> child process
const tunnels = new Map();
let activeProcess = null;
let storedToken = null;

/**
 * Normalize the @expo/ngrok-style options into a plain object with a numeric
 * local port. Accepts a port number, a string, or an options object.
 */
function normalize(optsOrPort) {
  let opts = optsOrPort;
  if (opts == null) opts = { proto: "http", addr: 80 };
  if (typeof opts === "number" || typeof opts === "string") {
    opts = { proto: "http", addr: opts };
  }
  opts = Object.assign({}, opts);
  if (!opts.proto) opts.proto = "http";
  if (opts.addr == null) opts.addr = opts.port != null ? opts.port : opts.host != null ? opts.host : 80;
  return opts;
}

/** Extract a local port from addr/port/host (xtunel forwards to 127.0.0.1:port). */
function toPort(addr) {
  if (typeof addr === "number") return addr;
  const s = String(addr);
  const m = s.match(/(\d+)\s*$/); // trailing digits: "8081", "localhost:8081"
  if (!m) throw new Error(`xtunel-expo: could not parse a port from addr '${addr}'`);
  return Number(m[1]);
}

/**
 * Resolve the subdomain label to pass to `xtunel http --subdomain <label>`.
 * Expo may hand us either a bare `subdomain` label or a full `hostname`; xtunel
 * only takes a label, so from a hostname we use the first DNS label
 * (e.g. "swift-otter.xtunel.online" -> "swift-otter").
 */
function toSubdomain(opts) {
  if (opts.subdomain) return String(opts.subdomain);
  if (opts.hostname) return String(opts.hostname).split(".")[0];
  return null;
}

/**
 * Parse one newline-delimited `xtunel http --output json` event line.
 * The CLI emits one JSON object per line; the tunnel is live once it emits
 * `{ "event": "online", "url": "https://…", … }`. Returns a normalized action:
 *   { type: "online", url }        tunnel is live at `url`
 *   { type: "reconnecting" }        connection dropped, retrying
 *   { type: "error", message }      the CLI reported a tunnel error
 *   null                            blank/non-JSON noise or an unrelated event
 */
function parseEventLine(line) {
  const text = String(line == null ? "" : line).trim();
  if (!text) return null;
  let evt;
  try {
    evt = JSON.parse(text);
  } catch {
    return null; // non-JSON noise
  }
  if (!evt || typeof evt !== "object") return null;
  if (evt.event === "online" && evt.url) return { type: "online", url: evt.url };
  if (evt.event === "reconnecting") return { type: "reconnecting" };
  if (evt.event === "error") {
    return { type: "error", message: evt.message || "xtunel: tunnel error" };
  }
  return null;
}

async function connect(optsOrPort) {
  const opts = normalize(optsOrPort);

  const proto = String(opts.proto).toLowerCase();
  if (proto !== "http" && proto !== "https") {
    throw new Error(
      `xtunel-expo: only http tunnels are supported (got proto='${opts.proto}')`
    );
  }

  const port = toPort(opts.addr);

  const args = ["http", String(port), "--output", "json"];
  const subdomain = toSubdomain(opts);
  if (subdomain) args.push("--subdomain", subdomain);
  if (opts.prod === true) args.push("--prod");

  // xtunel authenticates with its own `xtk_` API key, NOT Expo's ngrok
  // `authtoken`. Credential precedence mirrors the CLI: XTUNEL_API_KEY ->
  // XTUNEL_TOKEN (both inherited from process.env below) -> saved config
  // (~/.config/xtunel from `xtunel login`). Expo's `opts.authtoken` is
  // deliberately ignored so an ngrok token never leaks into xtunel. A token set
  // programmatically via this module's authtoken() is used only as a last
  // resort, when no xtunel env credential is present.
  const env = Object.assign({}, process.env);
  if (!env.XTUNEL_API_KEY && !env.XTUNEL_TOKEN && storedToken) {
    env.XTUNEL_TOKEN = storedToken;
  }
  if (opts.server) env.XTUNEL_SERVER = String(opts.server);

  const child = spawn(getBinaryPath(), args, { env, windowsHide: true });

  return await new Promise((resolve, reject) => {
    let settled = false;
    let stderr = "";

    const rl = readline.createInterface({ input: child.stdout });
    rl.on("line", (line) => {
      const text = line.trim();
      if (!text) return;
      if (opts.onLogEvent) opts.onLogEvent(text);

      const action = parseEventLine(text);
      if (!action) return; // blank/non-JSON noise or an unrelated event

      if (action.type === "online") {
        if (!settled) {
          settled = true;
          activeProcess = child;
          tunnels.set(action.url, child);
          resolve(action.url);
        }
        if (opts.onStatusChange) opts.onStatusChange("connected");
      } else if (action.type === "reconnecting") {
        if (opts.onStatusChange) opts.onStatusChange("closed");
      } else if (action.type === "error" && !settled) {
        settled = true;
        child.kill();
        reject(new Error(action.message));
      }
    });

    child.stderr.on("data", (d) => {
      stderr += d.toString();
    });

    child.on("error", (err) => {
      if (!settled) {
        settled = true;
        reject(err);
      }
    });

    child.on("exit", (code) => {
      // Remove from the registry on exit.
      for (const [url, c] of tunnels) if (c === child) tunnels.delete(url);
      if (child === activeProcess) activeProcess = tunnels.size ? activeProcess : null;
      if (!settled) {
        settled = true;
        reject(
          new Error(
            `xtunel exited (code ${code}) before the tunnel came online` +
              (stderr ? `:\n${stderr.trim()}` : "")
          )
        );
      }
    });
  });
}

async function disconnect(url) {
  if (!url) {
    await Promise.all([...tunnels.keys()].map((u) => disconnect(u)));
    return;
  }
  const child = tunnels.get(url);
  if (!child) throw new Error(`there is no tunnel with url: ${url}`);
  await killChild(child);
  tunnels.delete(url);
}

async function kill() {
  await Promise.all([...tunnels.values()].map(killChild));
  tunnels.clear();
  activeProcess = null;
}

function killChild(child) {
  return new Promise((resolve) => {
    if (!child || child.exitCode != null || child.signalCode != null) return resolve();
    child.once("exit", () => resolve());
    child.kill();
  });
}

/** @expo/ngrok: persist an authtoken for later connects. */
async function authtoken(tokenOrOpts) {
  storedToken = typeof tokenOrOpts === "string" ? tokenOrOpts : tokenOrOpts && tokenOrOpts.authtoken;
}

function getActiveProcess() {
  return activeProcess;
}

function getUrl() {
  return tunnels.size ? [...tunnels.keys()][0] : null;
}

/** No local control API in xtunel — kept for interface compatibility. */
function getApi() {
  return null;
}

function getVersion() {
  return new Promise((resolve, reject) => {
    execFile(getBinaryPath(), ["--version"], (err, stdout) => {
      if (err) return reject(err);
      resolve(String(stdout).replace(/^xtunel\s*/i, "").trim());
    });
  });
}

// Kill any tunnels when the host process exits.
process.on("exit", () => {
  for (const child of tunnels.values()) {
    try {
      child.kill();
    } catch {
      /* ignore */
    }
  }
});

module.exports = {
  connect,
  disconnect,
  kill,
  authtoken,
  getActiveProcess,
  getUrl,
  getApi,
  getVersion,
  // Exported for unit testing.
  parseEventLine,
  toSubdomain,
  toPort,
};
