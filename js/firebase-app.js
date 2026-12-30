import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { FIREBASE_CONFIG, isFirebaseConfigured } from "./config.js";

let app = null;

export function getFirebaseApp() {
  if (!isFirebaseConfigured()) {
    throw new Error("Firebase config is missing. Paste your keys in js/config.js.");
  }
  if (!app) app = initializeApp(FIREBASE_CONFIG);
  return app;
}
