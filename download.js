"use strict";
// postinstall: fetch the matching xtunel binary into ./bin.
//
// Downloads the release asset for this platform from xtunel-client-binary,
// extracts it with the system `tar` (bsdtar on macOS/Windows handles .zip too;
// GNU tar on Linux handles the .tar.gz), and leaves ./bin/xtunel[.exe].
//
// Env:
//   XTUNEL_VERSION         release tag to fetch (default: pinned, see src/target.js)
//   XTUNEL_FORCE_DOWNLOAD  re-download even if a binary is already present
//   XTUNEL_SKIP_DOWNLOAD   skip entirely (e.g. you provide XTUNEL_BIN at runtime)

const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFileSync } = require("child_process");
const { resolveTarget, assetName, downloadUrl } = require("./src/target");

const BIN_DIR = path.join(__dirname, "bin");

async function main() {
  if (truthy(process.env.XTUNEL_SKIP_DOWNLOAD)) {
    console.log("xtunel-expo: XTUNEL_SKIP_DOWNLOAD set — skipping binary download.");
    return;
  }

  const t = resolveTarget();
  const binPath = path.join(BIN_DIR, t.exe);
  if (fs.existsSync(binPath) && !truthy(process.env.XTUNEL_FORCE_DOWNLOAD)) {
    return; // already installed
  }

  fs.mkdirSync(BIN_DIR, { recursive: true });
  const url = downloadUrl(undefined, t);
  const archivePath = path.join(BIN_DIR, assetName(t));

  console.log(`xtunel-expo: downloading ${url}`);
  const res = await fetch(url, { redirect: "follow" });
  if (!res.ok) throw new Error(`download failed: HTTP ${res.status} for ${url}`);
  const buf = Buffer.from(await res.arrayBuffer());
  fs.writeFileSync(archivePath, buf);

  // Extract: GNU tar (Linux) reads .tar.gz; bsdtar (macOS/Win10+) also reads .zip.
  execFileSync("tar", ["-xf", archivePath, "-C", BIN_DIR], { stdio: "ignore" });

  // The archive contains xtunel-<target>/<exe>; move it up to bin/<exe>.
  const extractedDir = path.join(BIN_DIR, `xtunel-${t.target}`);
  const extractedBin = path.join(extractedDir, t.exe);
  if (!fs.existsSync(extractedBin)) {
    throw new Error(`binary not found after extracting ${assetName(t)}`);
  }
  fs.copyFileSync(extractedBin, binPath);
  if (os.platform() !== "win32") fs.chmodSync(binPath, 0o755);

  // Tidy up.
  fs.rmSync(archivePath, { force: true });
  fs.rmSync(extractedDir, { recursive: true, force: true });

  console.log(`xtunel-expo: installed ${binPath}`);
}

function truthy(v) {
  return v && v !== "0" && v.toLowerCase() !== "false";
}

main().catch((err) => {
  // Don't hard-fail the install — the runtime can fall back to `xtunel` on PATH
  // or an XTUNEL_BIN override.
  console.warn(
    `xtunel-expo: could not download the xtunel binary (${err.message}).\n` +
      "  Install it yourself (https://xtunel.app/install.sh) or set XTUNEL_BIN, " +
      "and it will be used at runtime."
  );
});
