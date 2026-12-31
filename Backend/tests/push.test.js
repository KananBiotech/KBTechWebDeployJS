import test from "node:test";
import assert from "node:assert/strict";
import {
  buildNewProductPushPayload,
  buildRestockPushPayload,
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

test("buildRestockPushPayload formats Back in Stock message with unique tag and privacy", () => {
  const listing = {
    _id: "676f1234567890abcdef1234",
    fish_name: "Chingri Fish",
    category: "Fresh Fish",
    price: 450,
    unit: "kg",
    quantity: 20,
    restocked_at: new Date("2026-12-31T16:15:00.000Z"),
    image_url: "https://example.com/chingri.jpg",
    farm: {
      name: "Kanan Aqua Farm",
      location: { city: "Haldia", district: "Purba Medinipur", state: "West Bengal" },
    },
  };

  const memberPayload = buildRestockPushPayload(listing, { forGuest: false });
  assert.match(memberPayload.title, /Back in Stock/);
  assert.match(memberPayload.title, /Chingri Fish/);
  assert.match(memberPayload.body, /available again/);
  assert.match(memberPayload.body, /Kanan Aqua Farm/);
  assert.equal(memberPayload.type, "product-restock");
  assert.match(memberPayload.tag, /^kbtech-restock-676f1234567890abcdef1234-/);
  assert.equal(memberPayload.badge, "/kbtech-badge-96.png");
  assert.equal(memberPayload.actions[0].title, "Buy Now ✅");

  const guestPayload = buildRestockPushPayload(listing, { forGuest: true });
  assert.doesNotMatch(guestPayload.body, /Kanan Aqua Farm/);
  assert.doesNotMatch(guestPayload.body, /Haldia/);
  assert.match(guestPayload.body, /West Bengal/);
});
