"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");

const { parseEventLine, toSubdomain, toPort } = require("../src/process");
const { noticeIfNoToken } = require("../download");

test("parseEventLine returns the public url from the online event", () => {
  // A realistic newline-delimited stream from `xtunel http --output json`.
  const stream = [
    "starting xtunel…", // non-JSON noise the CLI or a wrapper might print
    '{"event":"connecting","subdomain":"swift-otter-1234"}',
    '{"event":"online","url":"https://swift-otter-1234.xtunel.online","subdomain":"swift-otter-1234","port":8081,"kind":"http","mode":"developer"}',
  ];

  const actions = stream.map(parseEventLine);
  assert.equal(actions[0], null, "non-JSON noise is ignored");
  assert.equal(actions[1], null, "unrelated events are ignored");
  assert.deepEqual(actions[2], {
    type: "online",
    url: "https://swift-otter-1234.xtunel.online",
  });
});

test("parseEventLine maps reconnecting and error events", () => {
  assert.deepEqual(
    parseEventLine('{"event":"reconnecting","reason":"closed","in_s":2}'),
    { type: "reconnecting" }
  );
  assert.deepEqual(
    parseEventLine('{"event":"error","message":"unknown subdomain","in_s":2}'),
    { type: "error", message: "unknown subdomain" }
  );
});

test("parseEventLine tolerates blank lines, junk, and an online event missing a url", () => {
  assert.equal(parseEventLine(""), null);
  assert.equal(parseEventLine("   "), null);
  assert.equal(parseEventLine(null), null);
  assert.equal(parseEventLine("not json at all"), null);
  assert.equal(parseEventLine('{"event":"online"}'), null, "no url -> not online yet");
});

test("toSubdomain prefers subdomain, else derives a label from hostname", () => {
  assert.equal(toSubdomain({ subdomain: "myapp" }), "myapp");
  assert.equal(toSubdomain({ hostname: "myapp.xtunel.online" }), "myapp");
  assert.equal(
    toSubdomain({ subdomain: "explicit", hostname: "other.xtunel.online" }),
    "explicit"
  );
  assert.equal(toSubdomain({}), null);
});

test("toPort parses a port from number, string, and host:port", () => {
  assert.equal(toPort(8081), 8081);
  assert.equal(toPort("8081"), 8081);
  assert.equal(toPort("localhost:8081"), 8081);
});

test("noticeIfNoToken never throws and stays quiet when a token is set", () => {
  const saved = { t: process.env.XTUNEL_TOKEN, k: process.env.XTUNEL_API_KEY };
  try {
    // No token: prints a friendly notice, must not throw.
    delete process.env.XTUNEL_TOKEN;
    delete process.env.XTUNEL_API_KEY;
    assert.doesNotThrow(() => noticeIfNoToken());

    // Token present: still must not throw.
    process.env.XTUNEL_TOKEN = "xtk_example";
    assert.doesNotThrow(() => noticeIfNoToken());
  } finally {
    if (saved.t === undefined) delete process.env.XTUNEL_TOKEN;
    else process.env.XTUNEL_TOKEN = saved.t;
    if (saved.k === undefined) delete process.env.XTUNEL_API_KEY;
    else process.env.XTUNEL_API_KEY = saved.k;
  }
});
