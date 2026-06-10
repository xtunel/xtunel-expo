"use strict";
// xtunel-expo — a drop-in replacement for @expo/ngrok that tunnels via xtunel.
//
// Install it under the @expo/ngrok name so Expo's CLI picks it up:
//   npm i @expo/ngrok@github:xtunel/xtunel-expo
// Then:  XTUNEL_TOKEN=<token>  npx expo start --tunnel

const {
  connect,
  disconnect,
  kill,
  authtoken,
  getActiveProcess,
  getUrl,
  getApi,
  getVersion,
} = require("./src/process");

// Kept for interface parity with @expo/ngrok (xtunel has no NgrokClient).
class NgrokClientError extends Error {}

module.exports = {
  connect,
  disconnect,
  authtoken,
  kill,
  getUrl,
  getApi,
  getActiveProcess,
  getVersion,
  NgrokClientError,
};
