import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import dotenv from "dotenv";

dotenv.config({ path: ".env.local", quiet: true });
dotenv.config({ path: ".env", quiet: true });
const base = process.env.APP_BASE_URL ?? "http://127.0.0.1:3000";
let token;
async function call(path, method = "GET", body, extra = {}) {
  const response = await fetch(base + path, {
    method,
    headers: {
      ...(token ? { Authorization: "Bearer " + token } : {}),
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...extra
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    signal: AbortSignal.timeout(15000)
  });
  const data = await response.json();
  assert.ok(response.ok, method + " " + path + " returned " + response.status + " " + (data.error?.code ?? ""));
  return data;
}
const issued = await call("/api/eval/token", "POST", {
  externalUserId: "lifecycle-test-" + randomUUID(),
  name: "Lifecycle test",
  dietaryPreference: "VEG",
  defaultAddress: "Simulated test delivery",
  lat: 12.9716, lng: 77.6101,
  ttlSeconds: 300
}, process.env.EVAL_BOOTSTRAP_KEY ? { "x-eval-key": process.env.EVAL_BOOTSTRAP_KEY } : {});
token = issued.token;
console.log("Isolated test account created");
const menu = await call("/api/restaurants/sattvik-leaf-kitchen/menu");
const item = menu.items.find(i => i.isAvailable && i.isVeg && i.safeForUser !== false);
assert.ok(item, "No available vegetarian item");
const cart = await call("/api/cart/items", "POST", { menuItemId: item.id, quantity: 1 });
assert.equal(cart.items.length, 1);
const preview = await call("/api/orders/preview", "POST", { deliveryAddress: "Simulated test delivery" });
assert.ok(preview.confirmationId);
assert.ok(preview.totalPaise > 0);
assert.equal(preview.requiresHighValueReconfirm, false);
console.log("Cart and itemized preview passed");
const order = await call("/api/orders", "POST", { confirmationId: preview.confirmationId, autoSimEnabled: false });
assert.equal(order.status, "PLACED");
assert.equal(order.totalPaise, preview.totalPaise);
assert.equal(order.items[0].menuItemId, item.id);
assert.equal((await call("/api/cart")).isEmpty, true);
console.log("Simulated placement and cart clearing passed");
const controller = new AbortController();
const timer = setTimeout(() => controller.abort(), 25000);
try {
  const response = await fetch(base + "/api/orders/" + order.id + "/stream", {
    headers: { Authorization: "Bearer " + token }, signal: controller.signal
  });
  assert.equal(response.status, 200);
  assert.ok(response.headers.get("content-type").includes("text/event-stream"));
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  async function nextOrder() {
    while (true) {
      const end = buffer.indexOf("\n\n");
      if (end >= 0) {
        const event = buffer.slice(0, end);
        buffer = buffer.slice(end + 2);
        if (event.startsWith("event: order")) {
          const line = event.split("\n").find(x => x.startsWith("data: "));
          return JSON.parse(line.slice(6));
        }
      } else {
        const chunk = await reader.read();
        assert.ok(!chunk.done, "Stream ended before expected update");
        buffer += decoder.decode(chunk.value, { stream: true });
      }
    }
  }
  const initial = await nextOrder();
  assert.equal(initial.status, "PLACED");
  const advanced = await call("/api/orders/" + order.id + "/advance", "POST");
  assert.notEqual(advanced.status, initial.status);
  const update = await nextOrder();
  assert.equal(update.status, advanced.status);
  console.log("Live SSE status update passed:", initial.status, "→", update.status);
  await reader.cancel();
} finally {
  clearTimeout(timer);
  controller.abort();
}
let latest = await call("/api/orders/" + order.id);
for (let i = 0; i < 8 && latest.status !== "DELIVERED"; i++) {
  latest = await call("/api/orders/" + order.id + "/advance", "POST");
}
assert.equal(latest.status, "DELIVERED");
assert.equal(latest.progressPct, 100);
assert.ok(latest.events.length >= 4);
const history = await call("/api/orders");
assert.ok(history.orders.some(o => o.id === order.id && o.status === "DELIVERED"));
console.log("Delivery lifecycle and order history passed:", latest.events.map(e => e.status).join(" → "));

await call("/api/cart/items", "POST", { menuItemId: item.id, quantity: 1 });
const secondPreview = await call("/api/orders/preview", "POST", {});
const second = await call("/api/orders", "POST", { confirmationId: secondPreview.confirmationId, autoSimEnabled: false });
const cancelled = await call("/api/orders/" + second.id + "/cancel", "POST", { reason: "Simulated lifecycle test" });
assert.equal(cancelled.status, "CANCELLED");
assert.equal((await call("/api/orders/" + second.id)).status, "CANCELLED");
console.log("Simulated cancellation passed");

