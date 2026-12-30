import { ORDER_CONFIG, isFirebaseConfigured } from "./config.js";
import {
  PRODUCTS,
  contentTypeForScreenshot,
  depositFrom,
  extensionForScreenshot,
  makeOrderRef,
  mapFirebaseError,
  screenshotProblem,
  toggleSelection,
  validateOrderFields,
} from "./logic.js";

const form = document.querySelector("#order-form");
const confirmCard = document.querySelector("#confirm");
const depositLine = document.querySelector("#deposit-line");
const countLine = document.querySelector("#pick-count");
const pickMessage = document.querySelector("#pick-message");
const formError = document.querySelector("#form-error");
const fileInput = document.querySelector("#screenshot");
const fileName = document.querySelector("#file-name");
const preview = document.querySelector("#preview");
const previewImg = document.querySelector("#preview-img");
const previewNote = document.querySelector("#preview-note");
const removeFileButton = document.querySelector("#remove-file");
const submitButton = document.querySelector("#submit-order");
const configNotice = document.querySelector("#config-notice");
const refNode = document.querySelector("#order-ref");
const copyButton = document.querySelector("#copy-ref");
const anotherButton = document.querySelector("#another-order");

const pickButtons = Array.from(document.querySelectorAll("[data-product]"));
let selected = [];
let previewUrl = "";
let submitting = false;
let confirmedRef = "";

let deposit = null;
try {
  deposit = depositFrom(ORDER_CONFIG.baseTotal, ORDER_CONFIG.depositPercent);
  depositLine.textContent = deposit.label;
} catch (error) {
  depositLine.textContent = "Price config is invalid. Check ORDER_CONFIG in js/config.js.";
  formError.textContent = error.message;
}

if (!isFirebaseConfigured()) {
  configNotice.hidden = false;
  configNotice.textContent = "Firebase is not connected yet. Paste the project keys in js/config.js before orders can be saved.";
}

function bindTilt(card) {
  const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!finePointer || reduce) return;

  const img = card.querySelector(".product-shot img");
  let frame = 0;

  function reset() {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    card.style.transition = "transform 420ms cubic-bezier(.2,.7,.2,1)";
    card.style.transform = "";
    if (img) {
      img.style.transition = "transform 420ms cubic-bezier(.2,.7,.2,1)";
      img.style.transform = "";
    }
  }

  card.addEventListener("pointerenter", (event) => {
    if (event.pointerType !== "mouse") return;
    card.style.transition = "transform 0s";
    if (img) img.style.transition = "transform 0s";
  });

  card.addEventListener("pointermove", (event) => {
    if (event.pointerType !== "mouse") return;
    const rect = card.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const x = (event.clientX - rect.left) / rect.width;
    const y = (event.clientY - rect.top) / rect.height;
    const rotateY = (x - 0.5) * 6;
    const rotateX = (0.5 - y) * 6;
    if (frame) cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      frame = 0;
      card.style.transform = `perspective(900px) rotateX(${rotateX.toFixed(2)}deg) rotateY(${rotateY.toFixed(2)}deg) translateZ(0)`;
      if (img) {
        const shiftX = ((x - 0.5) * -8).toFixed(2);
        const shiftY = ((y - 0.5) * -8).toFixed(2);
        img.style.transform = `scale(1.05) translate3d(${shiftX}px, ${shiftY}px, 0)`;
      }
    });
  });

  card.addEventListener("pointerleave", reset);
  card.addEventListener("pointercancel", reset);
}

document.querySelectorAll("[data-tilt]").forEach(bindTilt);

function renderPicks() {
  pickButtons.forEach((button) => {
    const on = selected.includes(button.dataset.product);
    button.classList.toggle("is-selected", on);
    button.classList.toggle("is-locked", selected.length >= 2 && !on);
    button.setAttribute("aria-pressed", on ? "true" : "false");
    const state = button.querySelector(".pick-state");
    state.textContent = on ? "Selected" : "Select";
  });
  countLine.textContent = `${selected.length} of 2 selected`;
}

pickButtons.forEach((button) => {
  button.addEventListener("click", () => {
    const result = toggleSelection(selected, button.dataset.product);
    selected = result.selected;
    pickMessage.textContent = result.message;
    const error = document.querySelector("#products-error");
    if (selected.length === 2) error.textContent = "";
    renderPicks();
  });
});

function syncPaymentStyles() {
  document.querySelectorAll(".choice").forEach((label) => {
    const input = label.querySelector("input");
    label.classList.toggle("is-selected", Boolean(input && input.checked));
  });
}

document.querySelectorAll('input[name="paymentMethod"]').forEach((input) => {
  input.addEventListener("change", () => {
    syncPaymentStyles();
    document.querySelector("#payment-error").textContent = "";
  });
});

function clearPreview() {
  if (previewUrl) URL.revokeObjectURL(previewUrl);
  previewUrl = "";
  previewImg.removeAttribute("src");
  previewImg.hidden = false;
  previewNote.textContent = "";
  preview.hidden = true;
  fileName.textContent = "No file chosen";
}

function showPreview(file) {
  clearPreview();
  fileName.textContent = file.name || "Payment screenshot";
  const ext = extensionForScreenshot(file);
  if (!ext) return;
  preview.hidden = false;
  if (ext === "heic" || ext === "heif") {
    previewImg.hidden = true;
    previewNote.textContent = "Preview is not available for this file. It will still be uploaded.";
    return;
  }
  previewUrl = URL.createObjectURL(file);
  previewImg.alt = "Selected payment screenshot";
  previewImg.src = previewUrl;
}

fileInput.addEventListener("change", () => {
  const file = fileInput.files && fileInput.files[0];
  const problem = screenshotProblem(file || null);
  document.querySelector("#screenshot-error").textContent = file && problem ? problem : "";
  if (!file) {
    clearPreview();
    return;
  }
  showPreview(file);
});

previewImg.addEventListener("error", () => {
  previewImg.hidden = true;
});

removeFileButton.addEventListener("click", () => {
  fileInput.value = "";
  clearPreview();
  document.querySelector("#screenshot-error").textContent = "";
});

function clearFieldErrors() {
  document.querySelectorAll(".field-error").forEach((node) => {
    node.textContent = "";
  });
  formError.textContent = "";
  document.querySelectorAll("[aria-invalid]").forEach((node) => node.removeAttribute("aria-invalid"));
}

function showFieldErrors(errors) {
  const map = {
    firstName: ["#first-name", "#first-name-error"],
    lastName: ["#last-name", "#last-name-error"],
    phone: ["#phone", "#phone-error"],
    paymentMethod: ["#payment-method", "#payment-error"],
    products: ["#products", "#products-error"],
    screenshot: ["#screenshot-trigger", "#screenshot-error"],
  };
  let firstInvalid = null;
  Object.entries(map).forEach(([key, [fieldSelector, errorSelector]]) => {
    if (!errors[key]) return;
    const field = document.querySelector(fieldSelector);
    const error = document.querySelector(errorSelector);
    if (error) error.textContent = errors[key];
    if (field && field.matches("input, button, fieldset, label")) field.setAttribute("aria-invalid", "true");
    if (key === "screenshot") {
      const input = document.querySelector("#screenshot");
      if (input) input.setAttribute("aria-invalid", "true");
    }
    if (!firstInvalid && field) firstInvalid = field;
  });
  if (errors.form) formError.textContent = errors.form;
  if (firstInvalid && typeof firstInvalid.focus === "function") firstInvalid.focus();
}

function currentPayment() {
  const checked = document.querySelector('input[name="paymentMethod"]:checked');
  return checked ? checked.value : "";
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (submitting) return;
  clearFieldErrors();

  const file = fileInput.files && fileInput.files[0] ? fileInput.files[0] : null;
  const shotMessage = screenshotProblem(file);
  const result = validateOrderFields({
    firstName: document.querySelector("#first-name").value,
    lastName: document.querySelector("#last-name").value,
    phone: document.querySelector("#phone").value,
    paymentMethod: currentPayment(),
    products: selected.slice(),
    screenshotOk: shotMessage === "",
    screenshotMessage: shotMessage,
    honeypot: document.querySelector("#company").value,
  });

  if (!deposit) {
    formError.textContent = "Price config is invalid. Check ORDER_CONFIG in js/config.js.";
    return;
  }
  if (!result.ok) {
    showFieldErrors(result.errors);
    return;
  }
  if (!isFirebaseConfigured()) {
    formError.textContent = "Add your Firebase keys in js/config.js before this order can be saved.";
    return;
  }

  submitting = true;
  submitButton.disabled = true;
  submitButton.textContent = "Saving order";
  const orderRef = makeOrderRef();
  const ext = extensionForScreenshot(file);
  const screenshotPath = `payments/${orderRef}/screenshot.${ext}`;

  try {
    const { getFirebaseApp } = await import("./firebase-app.js");
    const { getFirestore, addDoc, collection, serverTimestamp } = await import("https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js");
    const { getStorage, ref, uploadBytes } = await import("https://www.gstatic.com/firebasejs/10.14.1/firebase-storage.js");
    const app = getFirebaseApp();
    const storage = getStorage(app);
    await uploadBytes(ref(storage, screenshotPath), file, {
      contentType: contentTypeForScreenshot(file, ext),
    });
    const db = getFirestore(app);
    await addDoc(collection(db, "orders"), {
      orderRef,
      firstName: result.value.firstName,
      lastName: result.value.lastName,
      phone: result.value.phone,
      paymentMethod: result.value.paymentMethod,
      products: result.value.products,
      baseTotal: deposit.baseTotal,
      depositPercent: deposit.depositPercent,
      depositAmount: deposit.amount,
      depositLabel: deposit.label,
      screenshotPath,
      createdAt: serverTimestamp(),
    });
    confirmedRef = orderRef;
    refNode.textContent = orderRef;
    form.hidden = true;
    confirmCard.hidden = false;
    confirmCard.focus();
  } catch (error) {
    console.error(error);
    formError.textContent = `${mapFirebaseError(error)} Reference ${orderRef} was not confirmed.`;
  } finally {
    submitting = false;
    submitButton.disabled = false;
    submitButton.textContent = "Submit order";
  }
});

copyButton.addEventListener("click", async () => {
  if (!confirmedRef) return;
  try {
    await navigator.clipboard.writeText(confirmedRef);
    copyButton.textContent = "Copied";
  } catch {
    copyButton.textContent = "Select the reference above";
  }
});

anotherButton.addEventListener("click", () => {
  form.reset();
  selected = [];
  renderPicks();
  pickMessage.textContent = "";
  clearPreview();
  clearFieldErrors();
  syncPaymentStyles();
  copyButton.textContent = "Copy reference";
  confirmCard.hidden = true;
  form.hidden = false;
  document.querySelector("#first-name").focus();
});

renderPicks();
syncPaymentStyles();

const missing = PRODUCTS.filter((name) => !pickButtons.some((button) => button.dataset.product === name));
if (missing.length) {
  formError.textContent = "The product list on this page is incomplete.";
}
