# xtunel-expo

Use [**xtunel**](https://xtunel.app) as the tunnel provider for **Expo** — a
drop-in replacement for [`@expo/ngrok`](https://github.com/expo/ngrok). So
`npx expo start --tunnel` exposes Metro on a public `*.xtunel.online` URL instead
of ngrok.

## How it works

Expo's CLI resolves the module named `@expo/ngrok` and calls
`connect()` / `disconnect()` / `kill()` on it. This package exposes the same
interface, but under the hood it drives the `xtunel` CLI (downloaded
automatically on install). Install it **under the `@expo/ngrok` name** with an
alias so Expo picks it up.

## Install

```bash
# in your Expo app
npm i @expo/ngrok@github:xtunel/xtunel-expo
# or:  yarn add @expo/ngrok@github:xtunel/xtunel-expo
```

The `postinstall` step downloads the matching `xtunel` binary into the package.

## Authenticate

Unlike ngrok's anonymous free tier, **xtunel requires an account token**. Get one
from the dashboard at <https://app.xtunel.app> ("Get CLI token"), then either:

```bash
export XTUNEL_TOKEN=<your-token>     # preferred for CI / one-off
# …or run once and it's saved to ~/.config/xtunel/config.json:
xtunel login
```

## Use

```bash
XTUNEL_TOKEN=<token> npx expo start --tunnel
# → Metro is reachable at https://<subdomain>.xtunel.online
```

## Programmatic API

Mirrors the `@expo/ngrok` surface:

```js
const xtunel = require("xtunel-expo");

// Authenticate via the XTUNEL_TOKEN / XTUNEL_API_KEY env or a prior `xtunel login`.
const url = await xtunel.connect({ addr: 8081 });
// → "https://swift-otter-1234.xtunel.online"

await xtunel.disconnect(url); // stop one
await xtunel.kill();          // stop all
```

`connect(opts)` options (the relevant subset of `@expo/ngrok`):

| option | behavior |
| --- | --- |
| `addr` / `port` / `host` | local port to forward to (xtunel forwards to `127.0.0.1:<port>`) |
| `proto` | only `http`/`https` (xtunel is HTTP-only; other protos throw) |
| `subdomain` | bind a specific subdomain (must be allocated to your account; otherwise one is auto-assigned) |
| `hostname` | a full hostname; its first DNS label is used as the `subdomain` |
| `authtoken` | **ignored** — this is Expo's ngrok credential. xtunel uses its own `xtk_` token from `XTUNEL_API_KEY` / `XTUNEL_TOKEN` env or a prior `xtunel login` |
| `server` | self-hosted agent endpoint `host:port` |
| `onLogEvent(line)` | receives each raw CLI event line |
| `onStatusChange(status)` | `"connected"` / `"closed"` |

Returns the public URL. Also exported: `kill`, `authtoken`, `getUrl`,
`getActiveProcess`, `getVersion`, `getApi` (always `null` — xtunel has no local
control API).

## Differences from `@expo/ngrok`

- **Account required** — set `XTUNEL_TOKEN` or run `xtunel login`.
- **HTTP only** — no `tcp`/`tls` tunnels.
- Request inspection is in the xtunel dashboard, not a local `4040` API.

## Environment variables

| var | purpose |
| --- | --- |
| `XTUNEL_TOKEN` | tunnel token used for the session |
| `XTUNEL_VERSION` | xtunel CLI release to download (default: pinned; `latest` allowed) |
| `XTUNEL_BIN` | path to an existing `xtunel` binary (skips the bundled one) |
| `XTUNEL_FORCE_DOWNLOAD` | re-download the binary on install |
| `XTUNEL_SKIP_DOWNLOAD` | skip the postinstall download (use `XTUNEL_BIN` / PATH) |

## License

MIT
