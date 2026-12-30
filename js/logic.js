/** Pure order rules shared by the form, the admin list, and tests. */

export const PRODUCTS = ["Cap", "Hoodie", "T-shirt", "Crewneck"];

export const SIZES = ["S", "M", "L", "XL"];

export const PAYMENT_METHODS = [
  "InstaPay",
  "Vodafone Cash",
  "Cash on Delivery / School",
];

export const MAX_SCREENSHOT_BYTES = 8 * 1024 * 1024;
export const MAX_SCREENSHOT_DATA_URL_LENGTH = 700000;
export const TARGET_SCREENSHOT_DATA_URL_LENGTH = 300000;

export const SCREENSHOT_TYPES = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/heic": "heic",
  "image/heif": "heif",
};

const DATA_URL_RE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;

export function isValidScreenshotDataUrl(value) {
  if (typeof value !== "string") return false;
  if (value.length <= 30 || value.length > MAX_SCREENSHOT_DATA_URL_LENGTH) return false;
  return DATA_URL_RE.test(value);
}

const ORDER_REF_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function depositFrom(baseTotal, depositPercent) {
  if (!Number.isInteger(baseTotal) || baseTotal <= 0 || baseTotal > 999999) {
    throw new Error("Base total must be a positive whole number.");
  }
  if (!Number.isInteger(depositPercent) || depositPercent <= 0 || depositPercent > 100) {
    throw new Error("Deposit percent must be a whole number from 1 to 100.");
  }
  const amount = Math.round((baseTotal * depositPercent) / 100);
  const label = `${depositPercent}% Deposit of ${baseTotal} = ${amount} EGP`;
  return { baseTotal, depositPercent, amount, label };
}

export function cleanName(input) {
  const name = String(input ?? "")
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .replace(/[’‘]/g, "'")
    .replace(/\s+/g, " ")
    .trim();
  if (name.length < 2 || name.length > 40) return null;
  if (!/^[\p{L}][\p{L}\s.'-]{1,39}$/u.test(name)) return null;
  return name;
}

/**
 * Accepts Egyptian mobile numbers as 01XXXXXXXXX, +20 1X..., 201X..., or 0020 1X...
 * Stores the national form 01XXXXXXXXX so admin search stays consistent.
 */
const ARABIC_DIGITS = {
  "٠": "0", "١": "1", "٢": "2", "٣": "3", "٤": "4",
  "٥": "5", "٦": "6", "٧": "7", "٨": "8", "٩": "9",
  "۰": "0", "۱": "1", "۲": "2", "۳": "3", "۴": "4",
  "۵": "5", "۶": "6", "۷": "7", "۸": "8", "۹": "9",
};

function toWesternDigits(value) {
  return String(value).replace(/[٠-٩۰-۹]/g, (digit) => ARABIC_DIGITS[digit] || digit);
}

export function normalizePhone(input) {
  let raw = toWesternDigits(input).trim().replace(/[\s().-]/g, "");
  if (raw.startsWith("+")) raw = raw.slice(1);
  if (raw.startsWith("00")) raw = raw.slice(2);
  if (raw.startsWith("20") && raw.length === 12) raw = `0${raw.slice(2)}`;
  if (/^01[0125]\d{8}$/.test(raw)) return raw;
  return null;
}

export function toggleSelection(selected, product) {
  const current = Array.isArray(selected) ? selected.slice() : [];
  if (!PRODUCTS.includes(product)) {
    return { selected: current, message: "That item is not part of this order." };
  }
  if (current.includes(product)) {
    return {
      selected: current.filter((item) => item !== product),
      message: "",
    };
  }
  if (current.length >= 2) {
    return {
      selected: current,
      message: "Deselect one item before choosing another. Exactly 2 of 4.",
    };
  }
  return { selected: current.concat(product), message: "" };
}

export function extensionForScreenshot(file) {
  if (!file || typeof file !== "object") return null;
  if (typeof file.size === "number" && file.size > MAX_SCREENSHOT_BYTES) return null;
  if (typeof file.size === "number" && file.size <= 0) return null;
  const type = String(file.type || "").toLowerCase();
  const fromType = SCREENSHOT_TYPES[type];
  if (fromType) return fromType;
  const name = String(file.name || "").toLowerCase();
  const match = name.match(/\.(jpe?g|png|webp|heic|heif)$/);
  if (!match) return null;
  // A PDF renamed to .png must not pass. Empty and generic types still do,
  // because phones often send HEIC that way.
  const generic = type === "" || type === "application/octet-stream" || type === "image/pjpeg";
  if (type && !generic) return null;
  if (match[1] === "jpeg") return "jpg";
  return match[1];
}

export function contentTypeForScreenshot(file, ext) {
  const type = String((file && file.type) || "").toLowerCase();
  if (type === "image/jpg" || type === "image/pjpeg") return "image/jpeg";
  if (SCREENSHOT_TYPES[type]) return type;
  if (ext === "jpg") return "image/jpeg";
  return `image/${ext}`;
}

export function screenshotProblem(file) {
  if (!file) return "Upload a payment screenshot.";
  if (typeof file.size === "number" && file.size <= 0) {
    return "That file is empty. Choose the payment screenshot again.";
  }
  if (typeof file.size === "number" && file.size > MAX_SCREENSHOT_BYTES) {
    return "The screenshot must be an image under 8 MB.";
  }
  if (!extensionForScreenshot(file)) return "Use a JPG, PNG, WEBP, or HEIC image.";
  return "";
}

export function canonicalDepositLabel(order) {
  const base = order && order.baseTotal;
  const pct = order && order.depositPercent;
  if (Number.isInteger(base) && Number.isInteger(pct)) {
    try {
      return depositFrom(base, pct).label;
    } catch {
      /* Fall through to the stored label. */
    }
  }
  const stored = order && typeof order.depositLabel === "string" ? order.depositLabel.trim() : "";
  return stored || "Deposit not recorded";
}

export function validateOrderFields(fields) {
  const errors = {};
  const firstName = cleanName(fields.firstName);
  const lastName = cleanName(fields.lastName);
  const phone = normalizePhone(fields.phone);
  const paymentMethod = String(fields.paymentMethod || "");
  const products = Array.isArray(fields.products) ? fields.products.slice() : [];
  const size = String(fields.size || "").trim().toUpperCase();

  if (!firstName) errors.firstName = "Enter a first name, 2 to 40 letters.";
  if (!lastName) errors.lastName = "Enter a last name, 2 to 40 letters.";
  if (!phone) errors.phone = "Enter a valid Egyptian mobile number, for example 01012345678.";
  if (!PAYMENT_METHODS.includes(paymentMethod)) {
    errors.paymentMethod = "Choose a payment method.";
  }
  const uniqueProducts = products.filter((item, index) => PRODUCTS.includes(item) && products.indexOf(item) === index);
  if (uniqueProducts.length !== 2 || products.length !== 2) {
    errors.products = "Select exactly 2 of the 4 items.";
  }
  if (!SIZES.includes(size)) {
    errors.size = "Choose a size (S, M, L, or XL).";
  }
  if (!fields.screenshotOk) {
    errors.screenshot = fields.screenshotMessage || "Upload a payment screenshot.";
  }
  if (fields.honeypot) {
    errors.form = "This order could not be submitted.";
  }

  return {
    ok: Object.keys(errors).length === 0,
    errors,
    value: {
      firstName: firstName || "",
      lastName: lastName || "",
      phone: phone || "",
      paymentMethod,
      products: uniqueProducts,
      size: SIZES.includes(size) ? size : "",
    },
  };
}

export function makeOrderRef(bytes) {
  const source = bytes || crypto.getRandomValues(new Uint8Array(6));
  if (source.length < 6) throw new Error("Order reference needs 6 random bytes.");
  let ref = "FER-";
  for (let index = 0; index < 6; index += 1) {
    ref += ORDER_REF_ALPHABET[source[index] % ORDER_REF_ALPHABET.length];
  }
  return ref;
}

export function fullName(order) {
  const first = String(order.firstName || "").trim();
  const last = String(order.lastName || "").trim();
  const name = `${first} ${last}`.trim();
  return name || "Unnamed order";
}

export function timestampMillis(value) {
  if (!value) return 0;
  if (typeof value.toDate === "function") {
    const date = value.toDate();
    return date instanceof Date && !Number.isNaN(date.getTime()) ? date.getTime() : 0;
  }
  if (typeof value.seconds === "number") return value.seconds * 1000;
  if (typeof value === "number" && Number.isFinite(value)) return value;
  return 0;
}

export function formatTimestamp(millis, locales = "en-GB") {
  if (!millis) return "Unknown time";
  const date = new Date(millis);
  if (Number.isNaN(date.getTime())) return "Unknown time";
  return new Intl.DateTimeFormat(locales, {
    timeZone: "Africa/Cairo",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(date);
}

export function filterOrders(orders, query) {
  const q = toWesternDigits(String(query || "")).trim().toLowerCase();
  if (!q) return orders.slice();
  const digits = q.replace(/\D/g, "");
  const normalized = normalizePhone(q);
  return orders.filter((order) => {
    const first = String(order.firstName || "").toLowerCase();
    const last = String(order.lastName || "").toLowerCase();
    const full = `${first} ${last}`.trim();
    const phone = String(order.phone || "");
    const nameHit = first.includes(q) || last.includes(q) || full.includes(q);
    // Prefix or ending digits only. A middle slice of 01011111111 must not count as 011.
    const phoneHit =
      (normalized !== null && phone === normalized) ||
      (digits.length > 0 && (phone.startsWith(digits) || phone.endsWith(digits)));
    return nameHit || phoneHit;
  });
}

export function sortOrders(orders, mode) {
  const list = orders.slice();
  const nameKey = (order) => fullName(order).toLocaleLowerCase();
  const timeKey = (order) => order.createdAtMs || 0;
  list.sort((a, b) => {
    if (mode === "name-asc") {
      return nameKey(a).localeCompare(nameKey(b)) || timeKey(a) - timeKey(b) || String(a.orderRef).localeCompare(String(b.orderRef));
    }
    if (mode === "name-desc") {
      return nameKey(b).localeCompare(nameKey(a)) || timeKey(b) - timeKey(a) || String(a.orderRef).localeCompare(String(b.orderRef));
    }
    if (mode === "date-asc") {
      return timeKey(a) - timeKey(b) || nameKey(a).localeCompare(nameKey(b)) || String(a.orderRef).localeCompare(String(b.orderRef));
    }
    return timeKey(b) - timeKey(a) || nameKey(a).localeCompare(nameKey(b)) || String(a.orderRef).localeCompare(String(b.orderRef));
  });
  return list;
}

export function mapFirebaseError(error) {
  const code = error && error.code ? String(error.code) : "";
  const message = String(error && error.message || "");
  if (/failed to fetch|dynamically imported module/i.test(message)) {
    return "Network problem. Check your connection and try again.";
  }
  if (code.includes("auth/invalid-credential") || code.includes("auth/wrong-password") || code.includes("auth/user-not-found") || code.includes("auth/invalid-email")) {
    return "Email or password is incorrect.";
  }
  if (code.includes("auth/too-many-requests")) {
    return "Too many sign-in attempts. Wait a moment and try again.";
  }
  if (code.includes("auth/network-request-failed") || code.includes("storage/retry-limit-exceeded") || code.includes("unavailable")) {
    return "Network problem. Check your connection and try again.";
  }
  if (code.includes("permission-denied") || code.includes("storage/unauthorized")) {
    return "Firebase blocked this request. Deploy the Firestore rules, then try again.";
  }
  if (code.includes("storage/canceled")) {
    return "The upload was canceled.";
  }
  if (code.includes("auth/operation-not-allowed")) {
    return "Email and password sign-in is not enabled in Firebase Authentication.";
  }
  return "Something went wrong before the order was saved. Nothing was confirmed. Try again.";
}
