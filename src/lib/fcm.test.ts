import assert from "node:assert/strict";
import { test } from "node:test";
import { fcmBody, isGone, parseServiceAccount } from "./fcm";

test("a Firebase key file is read, anything else turns notifications off", () => {
  const key = { project_id: "p", client_email: "a@b", private_key: "k" };
  assert.deepEqual(parseServiceAccount(JSON.stringify(key)), key);
  assert.equal(parseServiceAccount(undefined), null);
  assert.equal(parseServiceAccount(" "), null);
  assert.equal(parseServiceAccount("{oops"), null);
  assert.equal(parseServiceAccount('{"project_id":"p"}'), null);
});

test("only a token that can never work again is forgotten", () => {
  assert.equal(isGone(404, '{"errorCode":"UNREGISTERED"}'), true);
  assert.equal(isGone(403, '{"errorCode":"SENDER_ID_MISMATCH"}'), true);
  assert.equal(isGone(403, "PERMISSION_DENIED"), false);
  assert.equal(isGone(400, "INVALID_ARGUMENT"), false);
  assert.equal(isGone(503, "UNAVAILABLE"), false);
});

test("the message carries its tag, channel and tap data", () => {
  const { message } = fcmBody("t", { title: "T", body: "B", tag: "x", channel: "c", ttlSeconds: 60, data: { url: "/" } });
  assert.equal(message.token, "t");
  assert.equal(message.android.ttl, "60s");
  assert.deepEqual(message.data, { url: "/" });
  assert.deepEqual(message.android.notification, { tag: "x", channel_id: "c" });
});
