import test from "node:test";
import assert from "node:assert/strict";
import {
  buildNewProductPushPayload,
  isValidPushSubscription,
} from "../src/lib/push.js";

test("isValidPushSubscription validates Web Push subscription objects", () => {
  assert.equal(
    isValidPushSubscription({
      endpoint: "https://fcm.googleapis.com/fcm/send/abc123",
      keys: { p256dh: "p256dh-key", auth: "auth-key" },
    }),
    true,
  );
  assert.equal(isValidPushSubscription({ endpoint: "http://insecure.example/push", keys: { p256dh: "a", auth: "b" } }), false);
  assert.equal(isValidPushSubscription({ endpoint: "https://fcm.googleapis.com/fcm/send/abc", keys: {} }), false);
  assert.equal(isValidPushSubscription(null), false);
});

test("buildNewProductPushPayload formats Navi-style message and respects guest privacy", () => {
  const listing = {
    _id: "676f1234567890abcdef1234",
    fish_name: "Rohu",
    category: "Fresh Fish",
    price: 220,
    unit: "kg",
    quantity: 150,
    image_url: "https://example.com/rohu.jpg",
    farm: {
      name: "Mondal Aqua Farm",
      location: { city: "Kharagpur", district: "Paschim Midnapore", state: "West Bengal" },
    },
  };

  const memberPayload = buildNewProductPushPayload(listing, { forGuest: false });
  assert.match(memberPayload.title, /New Rohu/);
  assert.match(memberPayload.body, /Mondal Aqua Farm/);
  assert.equal(memberPayload.badge, "/kbtech-badge-96.png");
  assert.equal(memberPayload.icon, "/kbtech-notif-icon-192.png");
  assert.equal(memberPayload.image, "https://example.com/rohu.jpg");
  assert.equal(memberPayload.actions.length, 2);

  const guestPayload = buildNewProductPushPayload({ ...listing, image_url: "data:image/jpeg;base64,abc" }, { forGuest: true });
  assert.doesNotMatch(guestPayload.body, /Mondal Aqua Farm/);
  assert.doesNotMatch(guestPayload.body, /Kharagpur/);
  assert.match(guestPayload.body, /West Bengal/);
  assert.equal(guestPayload.image, undefined);
});
