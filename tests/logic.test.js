import assert from "node:assert/strict";
import test from "node:test";
import {
  depositFrom,
  cleanName,
  normalizePhone,
  toggleSelection,
  extensionForScreenshot,
  contentTypeForScreenshot,
  screenshotProblem,
  isValidScreenshotDataUrl,
  MAX_SCREENSHOT_DATA_URL_LENGTH,
  canonicalDepositLabel,
  validateOrderFields,
  makeOrderRef,
  filterOrders,
  sortOrders,
  formatTimestamp,
} from "../js/logic.js";

test("deposit label matches the required format", () => {
  const deposit = depositFrom(2450, 50);
  assert.equal(deposit.amount, 1225);
  assert.equal(deposit.label, "50% Deposit of 2450 = 1225 EGP");
});

test("deposit rounds half up for odd totals", () => {
  assert.equal(depositFrom(1001, 50).amount, 501);
  assert.equal(depositFrom(1001, 50).label, "50% Deposit of 1001 = 501 EGP");
});

test("names accept Arabic and hyphenated forms and reject junk", () => {
  assert.equal(cleanName("  Mary-Jane  "), "Mary-Jane");
  assert.equal(cleanName("O'Neil"), "O'Neil");
  assert.equal(cleanName("محمد"), "محمد");
  assert.equal(cleanName("A"), null);
  assert.equal(cleanName("Omar2"), null);
  assert.equal(cleanName(""), null);
});

test("phone numbers normalize to the national mobile form", () => {
  assert.equal(normalizePhone("01012345678"), "01012345678");
  assert.equal(normalizePhone("+20 11 1234 5678"), "01112345678");
  assert.equal(normalizePhone("00201212345678"), "01212345678");
  assert.equal(normalizePhone("201512345678"), "01512345678");
  assert.equal(normalizePhone("٠١٠١٢٣٤٥٦٧٨"), "01012345678");
  assert.equal(normalizePhone("0101234567"), null);
  assert.equal(normalizePhone("01312345678"), null);
});

test("product selection stops at exactly two", () => {
  let state = [];
  state = toggleSelection(state, "Cap").selected;
  state = toggleSelection(state, "Hoodie").selected;
  const blocked = toggleSelection(state, "T-shirt");
  assert.deepEqual(blocked.selected, ["Cap", "Hoodie"]);
  assert.match(blocked.message, /Deselect one item/);
  const removed = toggleSelection(blocked.selected, "Cap");
  assert.deepEqual(removed.selected, ["Hoodie"]);
  const replaced = toggleSelection(removed.selected, "Crewneck");
  assert.deepEqual(replaced.selected, ["Hoodie", "Crewneck"]);
});

test("validation blocks submit unless every field is valid", () => {
  const bad = validateOrderFields({
    firstName: "",
    lastName: "Ali",
    phone: "123",
    paymentMethod: "",
    products: ["Cap"],
    size: "",
    screenshotOk: false,
  });
  assert.equal(bad.ok, false);
  assert.ok(bad.errors.firstName);
  assert.ok(bad.errors.phone);
  assert.ok(bad.errors.paymentMethod);
  assert.ok(bad.errors.products);
  assert.ok(bad.errors.size);
  assert.ok(bad.errors.screenshot);

  const badSize = validateOrderFields({
    firstName: "Omar",
    lastName: "Hassan",
    phone: "+20 10 1234 5678",
    paymentMethod: "InstaPay",
    products: ["T-shirt", "Cap"],
    size: "XXL",
    screenshotOk: true,
  });
  assert.equal(badSize.ok, false);
  assert.ok(badSize.errors.size);

  const good = validateOrderFields({
    firstName: "Omar",
    lastName: "Hassan",
    phone: "+20 10 1234 5678",
    paymentMethod: "InstaPay",
    products: ["T-shirt", "Cap"],
    size: "L",
    screenshotOk: true,
  });
  assert.equal(good.ok, true);
  assert.equal(good.value.phone, "01012345678");
  assert.deepEqual(good.value.products, ["T-shirt", "Cap"]);
  assert.equal(good.value.size, "L");
});

test("duplicate products do not count as two items", () => {
  const result = validateOrderFields({
    firstName: "Omar",
    lastName: "Hassan",
    phone: "01012345678",
    paymentMethod: "InstaPay",
    products: ["Cap", "Cap"],
    size: "M",
    screenshotOk: true,
  });
  assert.equal(result.ok, false);
  assert.ok(result.errors.products);
});

test("screenshot rules accept images and reject other files", () => {
  assert.equal(extensionForScreenshot({ type: "image/png", size: 1200, name: "shot.png" }), "png");
  assert.equal(extensionForScreenshot({ type: "", size: 1200, name: "shot.HEIC" }), "heic");
  assert.equal(extensionForScreenshot({ type: "image/png", size: 9 * 1024 * 1024, name: "big.png" }), null);
  assert.equal(extensionForScreenshot({ type: "application/pdf", size: 1200, name: "file.pdf" }), null);
  assert.equal(extensionForScreenshot({ type: "application/pdf", size: 1200, name: "shot.png" }), null);
});

test("order references use the FER prefix and stay stable for a seed", () => {
  assert.equal(makeOrderRef([0, 1, 2, 3, 4, 5]), "FER-ABCDEF");
  assert.match(makeOrderRef(), /^FER-[A-Z2-9]{6}$/);
});

test("search matches first name, last name, and phone without shuffling", () => {
  const orders = [
    { firstName: "Mona", lastName: "Adel", phone: "01011111111", orderRef: "FER-AAAAAA", createdAtMs: 300 },
    { firstName: "Omar", lastName: "Hassan", phone: "01122222222", orderRef: "FER-BBBBBB", createdAtMs: 100 },
    { firstName: "Lina", lastName: "Omar", phone: "01233333333", orderRef: "FER-CCCCCC", createdAtMs: 200 },
  ];
  assert.deepEqual(filterOrders(orders, "omar").map((order) => order.orderRef), ["FER-BBBBBB", "FER-CCCCCC"]);
  assert.deepEqual(filterOrders(orders, "011").map((order) => order.orderRef), ["FER-BBBBBB"]);
  assert.deepEqual(filterOrders(orders, "٠١١").map((order) => order.orderRef), ["FER-BBBBBB"]);
  assert.deepEqual(filterOrders(orders, "+20 11 2222 2222").map((order) => order.orderRef), ["FER-BBBBBB"]);
  assert.deepEqual(filterOrders(orders, "").map((order) => order.orderRef), ["FER-AAAAAA", "FER-BBBBBB", "FER-CCCCCC"]);
});

test("sort modes keep a stable order", () => {
  const orders = [
    { firstName: "Mona", lastName: "Adel", phone: "01011111111", orderRef: "FER-AAAAAA", createdAtMs: 300 },
    { firstName: "Omar", lastName: "Hassan", phone: "01122222222", orderRef: "FER-BBBBBB", createdAtMs: 100 },
    { firstName: "Lina", lastName: "Nabil", phone: "01233333333", orderRef: "FER-CCCCCC", createdAtMs: 200 },
  ];
  assert.deepEqual(sortOrders(orders, "name-asc").map((order) => order.firstName), ["Lina", "Mona", "Omar"]);
  assert.deepEqual(sortOrders(orders, "name-desc").map((order) => order.firstName), ["Omar", "Mona", "Lina"]);
  assert.deepEqual(sortOrders(orders, "date-desc").map((order) => order.orderRef), ["FER-AAAAAA", "FER-CCCCCC", "FER-BBBBBB"]);
  assert.deepEqual(sortOrders(orders, "date-asc").map((order) => order.orderRef), ["FER-BBBBBB", "FER-CCCCCC", "FER-AAAAAA"]);
});

test("screenshot messages and stored deposit labels stay exact", () => {
  assert.equal(contentTypeForScreenshot({ type: "application/octet-stream" }, "png"), "image/png");
  assert.equal(contentTypeForScreenshot({ type: "image/jpg" }, "jpg"), "image/jpeg");
  assert.equal(screenshotProblem(null), "Upload a payment screenshot.");
  assert.equal(screenshotProblem({ type: "image/png", size: 10, name: "a.png" }), "");
  assert.equal(canonicalDepositLabel({ baseTotal: 2450, depositPercent: 50, depositLabel: "wrong" }), "50% Deposit of 2450 = 1225 EGP");
});

test("cairo timestamps format with a date and a time", () => {
  const label = formatTimestamp(Date.UTC(2026, 11, 30, 10, 5));
  assert.match(label, /30/);
  assert.match(label, /2026/);
  assert.match(label, /\d{2}:\d{2}/);
});

test("screenshot data URL validator accepts compressed images and rejects unsafe values", () => {
  const validJpeg = `data:image/jpeg;base64,${"A".repeat(64)}`;
  const validPng = `data:image/png;base64,${"B".repeat(64)}`;
  const validWebp = `data:image/webp;base64,${"C".repeat(64)}`;
  assert.equal(isValidScreenshotDataUrl(validJpeg), true);
  assert.equal(isValidScreenshotDataUrl(validPng), true);
  assert.equal(isValidScreenshotDataUrl(validWebp), true);
  assert.equal(isValidScreenshotDataUrl(""), false);
  assert.equal(isValidScreenshotDataUrl("https://example.com/a.jpg"), false);
  assert.equal(isValidScreenshotDataUrl(`data:image/svg+xml;base64,${"A".repeat(64)}`), false);
  assert.equal(isValidScreenshotDataUrl("javascript:alert(1)"), false);
  assert.equal(
    isValidScreenshotDataUrl(`data:image/jpeg;base64,${"A".repeat(MAX_SCREENSHOT_DATA_URL_LENGTH)}`),
    false
  );
});
