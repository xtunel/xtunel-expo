"use strict";
// Resolve the xtunel binary to spawn: the downloaded one, an XTUNEL_BIN
// override, or `xtunel` on PATH.

const fs = require("fs");
const path = require("path");
const { resolveTarget } = require("./target");

function getBinaryPath() {
  if (process.env.XTUNEL_BIN) return process.env.XTUNEL_BIN;

  try {
    const { exe } = resolveTarget();
    const downloaded = path.join(__dirname, "..", "bin", exe);
    if (fs.existsSync(downloaded)) return downloaded;
  } catch {
    // unknown platform — fall through to PATH
  }

  // Fall back to whatever `xtunel` is on PATH.
  return process.platform === "win32" ? "xtunel.exe" : "xtunel";
}

module.exports = { getBinaryPath };
