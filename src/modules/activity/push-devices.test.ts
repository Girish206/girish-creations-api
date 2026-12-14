import assert from "node:assert/strict";
import { test } from "node:test";
import { devicesInUse } from "./push-devices";

const account = {
  id: 1n,
  isActive: true,
  passwordHash: "x",
  sessionVersion: null,
  hasExpensesAccess: true,
  hasSavingsAccess: false,
};
const device = { id: "t", adminUserId: 1n, sessionVersion: 0 };

test("a signed-in phone gets notifications", () => {
  assert.deepEqual(devicesInUse([device], [account]), [device]);
});

test("a phone whose session has ended doesn't", () => {
  assert.deepEqual(devicesInUse([device], [{ ...account, sessionVersion: 1 }]), []);
  assert.deepEqual(devicesInUse([device], [{ ...account, isActive: false }]), []);
  assert.deepEqual(devicesInUse([device], [{ ...account, passwordHash: null }]), []);
  assert.deepEqual(devicesInUse([device], [{ ...account, hasExpensesAccess: false }]), []);
  assert.deepEqual(devicesInUse([device], []), []);
});
