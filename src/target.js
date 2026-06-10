"use strict";
// Map the running platform/arch to an xtunel-client-binary release asset.
// Mirrors the target table in xtunel-client-binary/install.sh.

const REPO = "xtunel/xtunel-client-binary";

// The xtunel CLI release this package expects (it needs `xtunel http --output
// json`, added in v0.2.0). Override with XTUNEL_VERSION (e.g. "latest").
const DEFAULT_VERSION = "v0.2.0";

function resolveTarget(platform = process.platform, arch = process.arch) {
  let cpu;
  if (arch === "x64") cpu = "x86_64";
  else if (arch === "arm64") cpu = "aarch64";
  else throw new Error(`xtunel-expo: unsupported architecture '${arch}'`);

  if (platform === "linux") {
    return { target: `${cpu}-unknown-linux-musl`, ext: "tar.gz", exe: "xtunel" };
  }
  if (platform === "darwin") {
    return { target: `${cpu}-apple-darwin`, ext: "tar.gz", exe: "xtunel" };
  }
  if (platform === "win32") {
    // Only an x64 Windows build is published; arm64 Windows runs it emulated.
    return { target: "x86_64-pc-windows-msvc", ext: "zip", exe: "xtunel.exe" };
  }
  throw new Error(`xtunel-expo: unsupported platform '${platform}'`);
}

function assetName(t = resolveTarget()) {
  return `xtunel-${t.target}.${t.ext}`;
}

function downloadUrl(version, t = resolveTarget()) {
  const v = version || process.env.XTUNEL_VERSION || DEFAULT_VERSION;
  const asset = assetName(t);
  const path =
    v === "latest"
      ? `releases/latest/download/${asset}`
      : `releases/download/${v}/${asset}`;
  return `https://github.com/${REPO}/${path}`;
}

module.exports = { REPO, DEFAULT_VERSION, resolveTarget, assetName, downloadUrl };
