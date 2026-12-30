import { isFirebaseConfigured } from "./config.js";
import {
  canonicalDepositLabel,
  filterOrders,
  formatTimestamp,
  fullName,
  mapFirebaseError,
  sortOrders,
  timestampMillis,
} from "./logic.js";

const PATH_OK = /^payments\/FER-[A-Z2-9]{6}\/screenshot\.(jpg|png|webp|heic|heif)$/;

const authStatus = document.querySelector("#auth-status");
const loginView = document.querySelector("#login-view");
const dashboardView = document.querySelector("#dashboard-view");
const loginForm = document.querySelector("#login-form");
const loginError = document.querySelector("#login-error");
const loginButton = document.querySelector("#login-button");
const sessionLabel = document.querySelector("#session-label");
const orderCount = document.querySelector("#order-count");
const listError = document.querySelector("#list-error");
const orderList = document.querySelector("#order-list");
const searchInput = document.querySelector("#search");
const lightbox = document.querySelector("#lightbox");
const lightboxImg = document.querySelector("#lightbox-img");
const lightboxClose = document.querySelector("#lightbox-close");

let orders = [];
let sortMode = "date-desc";
let query = "";
let unsubscribe = null;
let authApi = null;
let storageApi = null;
let downloadUrl = null;
let storageRef = null;
const openIds = new Set();
const urlCache = new Map();
let lastFocus = null;
let signingIn = false;

function chevron() {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  svg.classList.add("chevron");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", "M6 9l6 6 6-6");
  path.setAttribute("fill", "none");
  path.setAttribute("stroke", "currentColor");
  path.setAttribute("stroke-width", "1.75");
  path.setAttribute("stroke-linecap", "round");
  path.setAttribute("stroke-linejoin", "round");
  svg.append(path);
  return svg;
}

function addDetail(list, term, value) {
  const termNode = document.createElement("dt");
  termNode.textContent = term;
  const valueNode = document.createElement("dd");
  if (value instanceof Node) valueNode.append(value);
  else valueNode.textContent = value;
  list.append(termNode, valueNode);
}

function mapDoc(docSnap) {
  const data = docSnap.data() || {};
  return {
    id: docSnap.id,
    orderRef: String(data.orderRef || ""),
    firstName: String(data.firstName || ""),
    lastName: String(data.lastName || ""),
    phone: String(data.phone || ""),
    paymentMethod: String(data.paymentMethod || ""),
    products: Array.isArray(data.products) ? data.products.map((item) => String(item)) : [],
    baseTotal: data.baseTotal,
    depositPercent: data.depositPercent,
    depositLabel: data.depositLabel,
    screenshotPath: String(data.screenshotPath || ""),
    createdAtMs: timestampMillis(data.createdAt),
  };
}

function buildItem(order) {
  const item = document.createElement("article");
  item.className = "order-item";
  item.dataset.id = order.id;
  if (PATH_OK.test(order.screenshotPath)) item.dataset.path = order.screenshotPath;
  if (openIds.has(order.id)) item.classList.add("is-open");

  const panelId = `order-panel-${order.id}`;
  const toggle = document.createElement("button");
  toggle.type = "button";
  toggle.className = "order-toggle";
  toggle.dataset.toggle = "true";
  toggle.setAttribute("aria-expanded", openIds.has(order.id) ? "true" : "false");
  toggle.setAttribute("aria-controls", panelId);
  const name = document.createElement("span");
  name.className = "order-name";
  name.textContent = fullName(order);
  toggle.append(name, chevron());

  const panel = document.createElement("div");
  panel.className = "order-panel";
  panel.id = panelId;
  panel.inert = !openIds.has(order.id);
  const inner = document.createElement("div");
  inner.className = "order-panel-inner";
  const details = document.createElement("dl");
  details.className = "detail-grid";
  addDetail(details, "Full name", fullName(order));
  addDetail(details, "Phone number", order.phone || "Not recorded");
  addDetail(details, "Payment method", order.paymentMethod || "Not recorded");
  addDetail(details, "Chosen products", order.products.length ? order.products.join(", ") : "Not recorded");
  addDetail(details, "Submitted", formatTimestamp(order.createdAtMs));
  addDetail(details, "Deposit", canonicalDepositLabel(order));
  addDetail(details, "Order reference", order.orderRef || "Not recorded");

  const frame = document.createElement("div");
  frame.dataset.shotFrame = "true";
  frame.textContent = "Open this order to load the screenshot.";
  addDetail(details, "Payment screenshot", frame);

  inner.append(details);
  panel.append(inner);
  item.append(toggle, panel);
  if (openIds.has(order.id)) loadShot(item);
  return item;
}

function render() {
  const visible = sortOrders(filterOrders(orders, query), sortMode);
  orderCount.textContent = orders.length === 0
    ? "No orders yet."
    : `Showing ${visible.length} of ${orders.length} orders`;
  orderList.replaceChildren();
  if (orders.length === 0) return;
  if (visible.length === 0) {
    const empty = document.createElement("p");
    empty.className = "empty";
    empty.textContent = "No orders match that search.";
    orderList.append(empty);
    return;
  }
  const fragment = document.createDocumentFragment();
  visible.forEach((order) => fragment.append(buildItem(order)));
  orderList.append(fragment);
}

async function loadShot(item) {
  const frame = item.querySelector("[data-shot-frame]");
  const path = item.dataset.path || "";
  if (!frame) return;
  if (!PATH_OK.test(path)) {
    frame.textContent = "No payment screenshot was stored with this order.";
    return;
  }
  if (frame.dataset.loaded === "true" || frame.dataset.loading === "true") return;
  frame.dataset.loading = "true";
  frame.textContent = "Loading screenshot...";
  try {
    let url = urlCache.get(path);
    if (!url) {
      url = await downloadUrl(storageRef(storageApi, path));
      if (!String(url).startsWith("https://")) throw new Error("Bad screenshot URL");
      urlCache.set(path, url);
    }
    const button = document.createElement("button");
    button.type = "button";
    button.className = "shot-button";
    button.dataset.shot = "true";
    button.dataset.src = url;
    const image = document.createElement("img");
    image.src = url;
    image.alt = `Payment screenshot for ${item.querySelector(".order-name").textContent}`;
    const label = document.createElement("span");
    label.textContent = "View full size";
    image.addEventListener("error", () => {
      const note = document.createElement("p");
      note.className = "hint";
      note.textContent = "Preview is not supported in this browser (for example HEIC images).";
      const link = document.createElement("a");
      link.className = "btn btn-secondary";
      link.href = url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = "Open screenshot";
      frame.replaceChildren(note, link);
    }, { once: true });
    button.append(image, label);
    frame.replaceChildren(button);
    frame.dataset.loaded = "true";
  } catch (error) {
    console.error(error);
    frame.textContent = "The screenshot could not be loaded. Check that you are signed in as the organizer email in storage.rules.";
  } finally {
    delete frame.dataset.loading;
  }
}

function openLightbox(src, alt, opener) {
  if (!String(src).startsWith("https://")) return;
  lastFocus = opener;
  lightboxImg.src = src;
  lightboxImg.alt = alt || "Payment screenshot, full size";
  lightbox.hidden = false;
  document.body.classList.add("no-scroll");
  lightboxClose.focus();
}

function closeLightbox() {
  if (lightbox.hidden) return;
  lightbox.hidden = true;
  lightboxImg.removeAttribute("src");
  document.body.classList.remove("no-scroll");
  if (lastFocus) lastFocus.focus();
}

orderList.addEventListener("click", (event) => {
  const shot = event.target.closest("[data-shot]");
  if (shot) {
    openLightbox(shot.dataset.src, shot.querySelector("img") ? shot.querySelector("img").alt : "", shot);
    return;
  }
  const toggle = event.target.closest("[data-toggle]");
  if (!toggle) return;
  const item = toggle.closest(".order-item");
  const willOpen = !item.classList.contains("is-open");
  item.classList.toggle("is-open", willOpen);
  toggle.setAttribute("aria-expanded", willOpen ? "true" : "false");
  const panel = item.querySelector(".order-panel");
  if (panel) panel.inert = !willOpen;
  if (willOpen) {
    openIds.add(item.dataset.id);
    loadShot(item);
  } else {
    openIds.delete(item.dataset.id);
  }
});

document.querySelectorAll("[data-sort]").forEach((button) => {
  button.addEventListener("click", () => {
    sortMode = button.dataset.sort;
    document.querySelectorAll("[data-sort]").forEach((item) => {
      item.setAttribute("aria-pressed", item === button ? "true" : "false");
    });
    render();
  });
});

searchInput.addEventListener("input", () => {
  query = searchInput.value;
  render();
});

lightboxClose.addEventListener("click", closeLightbox);
lightbox.addEventListener("click", (event) => {
  if (event.target === lightbox) closeLightbox();
});
lightbox.addEventListener("keydown", (event) => {
  if (event.key !== "Tab" || lightbox.hidden) return;
  event.preventDefault();
  lightboxClose.focus();
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") closeLightbox();
});

function showLogin() {
  authStatus.hidden = true;
  dashboardView.hidden = true;
  loginView.hidden = false;
}

function showDashboard(email) {
  authStatus.hidden = true;
  loginView.hidden = true;
  dashboardView.hidden = false;
  sessionLabel.textContent = email ? `Signed in as ${email}` : "Signed in";
}

async function start() {
  if (!isFirebaseConfigured()) {
    authStatus.hidden = true;
    loginView.hidden = false;
    loginButton.disabled = true;
    loginError.textContent = "Paste your Firebase keys in js/config.js, turn on Email/Password sign-in, create an organizer user, then deploy the Firestore and Storage rules.";
    return;
  }

  const { getFirebaseApp } = await import("./firebase-app.js");
  const { getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut } = await import("https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js");
  const { getFirestore, collection, onSnapshot } = await import("https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js");
  const storageModule = await import("https://www.gstatic.com/firebasejs/10.14.1/firebase-storage.js");
  const app = getFirebaseApp();
  const auth = getAuth(app);
  const db = getFirestore(app);
  storageApi = storageModule.getStorage(app);
  downloadUrl = storageModule.getDownloadURL;
  storageRef = storageModule.ref;
  authApi = { auth, signInWithEmailAndPassword, signOut };

  onAuthStateChanged(auth, (user) => {
    if (unsubscribe) {
      unsubscribe();
      unsubscribe = null;
    }
    if (!user) {
      orders = [];
      openIds.clear();
      urlCache.clear();
      query = "";
      searchInput.value = "";
      orderList.replaceChildren();
      showLogin();
      return;
    }
    showDashboard(user.email || "");
    unsubscribe = onSnapshot(collection(db, "orders"), (snap) => {
      listError.textContent = "";
      orders = snap.docs.map(mapDoc);
      render();
    }, (error) => {
      console.error(error);
      const code = String(error && error.code || "");
      listError.textContent = code.includes("permission-denied")
        ? "This sign-in cannot read orders. Replace PASTE_ADMIN_EMAIL in firestore.rules and storage.rules with your organizer email, deploy those rules, then sign in again."
        : mapFirebaseError(error);
    });
  });

  loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (signingIn) return;
    loginError.textContent = "";
    const email = document.querySelector("#email").value.trim();
    const password = document.querySelector("#password").value;
    if (!email || !password) {
      loginError.textContent = "Enter the organizer email and password.";
      return;
    }
    signingIn = true;
    loginButton.disabled = true;
    try {
      await signInWithEmailAndPassword(auth, email, password);
    } catch (error) {
      console.error(error);
      loginError.textContent = mapFirebaseError(error);
    } finally {
      signingIn = false;
      loginButton.disabled = false;
    }
  });

  document.querySelector("#sign-out").addEventListener("click", async () => {
    closeLightbox();
    try {
      await signOut(auth);
    } catch (error) {
      console.error(error);
      listError.textContent = mapFirebaseError(error);
    }
  });
}

start().catch((error) => {
  console.error(error);
  authStatus.hidden = true;
  loginView.hidden = false;
  loginButton.disabled = true;
  loginError.textContent = mapFirebaseError(error);
});
