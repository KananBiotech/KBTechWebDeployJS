import test from "node:test";
import assert from "node:assert/strict";
import {
  computeProximity,
  eventTypeForOrderStatus,
  haversineKm,
  rankListings,
  redactListingForGuest,
  statusLabel,
} from "../src/routes/community.js";

test("haversineKm computes accurate distance between Kolkata and Howrah", () => {
  const dist = haversineKm(22.5726, 88.3639, 22.5958, 88.2636);
  assert.ok(dist > 8 && dist < 15, `Expected ~10.6 km, got ${dist}`);
});

test("computeProximity falls back to district and state when GPS missing", () => {
  assert.equal(
    computeProximity({ district: "Nadia", state: "West Bengal" }, { district: "nadia", state: "West Bengal" }).tier,
    1,
  );
  assert.equal(
    computeProximity({ district: "Bankura", state: "West Bengal" }, { district: "Nadia", state: "West Bengal" }).tier,
    2,
  );
});

test("rankListings prefers nearby location 1st, then price LOW to HIGH", () => {
  const buyer = { lat: 22.5726, lon: 88.3639, district: "Kolkata", state: "West Bengal" };
  const listings = [
    {
      id: "far-cheap",
      fish_name: "Rohu",
      category: "Fresh Fish",
      price: 120,
      status: "available",
      farm: { location: { lat: 26.8467, lon: 80.9462, district: "Lucknow", state: "UP" } },
      created_at: "2026-12-26T10:00:00Z",
    },
    {
      id: "near-expensive",
      fish_name: "Rohu",
      category: "Fresh Fish",
      price: 220,
      status: "available",
      farm: { location: { lat: 22.59, lon: 88.37, district: "Kolkata", state: "West Bengal" } },
      created_at: "2026-12-26T10:00:00Z",
    },
    {
      id: "near-cheaper",
      fish_name: "Rohu",
      category: "Fresh Fish",
      price: 185,
      status: "available",
      farm: { location: { lat: 22.61, lon: 88.35, district: "Kolkata", state: "West Bengal" } },
      created_at: "2026-12-26T09:00:00Z",
    },
    {
      id: "mid-cheap",
      fish_name: "Rohu",
      category: "Fresh Fish",
      price: 150,
      status: "available",
      farm: { location: { lat: 22.9, lon: 88.45, district: "North 24 Parganas", state: "West Bengal" } },
      created_at: "2026-12-26T10:00:00Z",
    },
  ];

  const ranked = rankListings(listings, { query: "Rohu", buyerLoc: buyer, sort: "recommended" });
  assert.deepEqual(
    ranked.map((r) => r.id),
    ["near-cheaper", "near-expensive", "mid-cheap", "far-cheap"],
  );
  assert.equal(ranked[0].is_best_match, true);
  assert.equal(ranked[0].is_lowest_nearby, true);
});

test("statusLabel returns appropriate labels for delivery vs pickup", () => {
  assert.equal(statusLabel("packed", "Local Delivery"), "Harvested & Packed");
  assert.equal(statusLabel("out_for_delivery", "Local Delivery"), "Out for Delivery");
  assert.equal(statusLabel("out_for_delivery", "Farm Pickup"), "Ready for Pickup");
  assert.equal(statusLabel("delivered", "Farm Pickup"), "Picked Up");
  assert.equal(statusLabel("completed", "Local Delivery"), "Delivered");
});

test("redactListingForGuest hides farm name, owner, phone, and exact location", () => {
  const redacted = redactListingForGuest({
    id: "abc",
    fish_name: "Rohu",
    price: 200,
    farm: {
      name: "Mondal Aqua Farm",
      owner_name: "Arindam Mondal",
      phone: "9876543210",
      whatsapp: "9876543210",
      farm_size: "3 acres",
      location: {
        area: "Arjuni",
        city: "Kharagpur",
        district: "Paschim Midnapore",
        state: "West Bengal",
        country: "India",
        pincode: "721301",
        display_name: "Arjuni, Paschim Midnapore, West Bengal",
        lat: 22.34,
        lon: 87.23,
      },
    },
  });
  assert.equal(redacted.privacy_locked, true);
  assert.equal(redacted.farm.phone, "");
  assert.equal(redacted.farm.whatsapp, "");
  assert.equal(redacted.farm.location.area, "");
  assert.equal(redacted.farm.location.district, "");
  assert.equal(redacted.farm.location.pincode, "");
  assert.equal(redacted.farm.location.display_name, "");
  assert.equal(redacted.farm.location.lat, null);
  assert.equal(redacted.farm.location.lon, null);
});

test("eventTypeForOrderStatus maps every order transition accurately", () => {
  assert.equal(eventTypeForOrderStatus("confirmed", "pending"), "order_confirmed");
  assert.equal(eventTypeForOrderStatus("packed", "confirmed"), "order_packed");
  assert.equal(eventTypeForOrderStatus("out_for_delivery", "packed"), "order_out_for_delivery");
  assert.equal(eventTypeForOrderStatus("delivered", "out_for_delivery"), "order_delivered");
  assert.equal(eventTypeForOrderStatus("cancelled", "confirmed"), "order_cancelled");
  assert.equal(eventTypeForOrderStatus("packed", "packed"), "tracking_updated");
});
