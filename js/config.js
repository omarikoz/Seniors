/**
 * FUTURES EL REHAB SENIORS
 * ------------------------------------------------------------------
 * SETUP (read this first)
 *
 * 1. Create a Firebase project at https://console.firebase.google.com
 * 2. Add a Web App and paste its config into FIREBASE_CONFIG below.
 * 3. Enable these products in that project:
 *      - Cloud Firestore (native mode)
 *      - Storage
 *      - Authentication → Sign-in method → Email/Password
 * 4. In Authentication → Users, create one organizer account.
 *    Put that same email, in lowercase, where firestore.rules and
 *    storage.rules say PASTE_ADMIN_EMAIL. Only that account can read
 *    orders and payment screenshots. The admin login is /admin
 * 5. From this folder, install the Firebase CLI, then:
 *      firebase login
 *      firebase use --add
 *      firebase deploy --only firestore:rules,storage,hosting
 * 6. LOGO: replace assets/logo.svg
 *    (The slot is marked LOGO SLOT in index.html.)
 * 7. MERCH PHOTOS: replace the four files in assets/merch/
 *    or change the src paths marked MERCH PHOTOS in index.html.
 * 8. FAVICON: replace assets/favicon.svg
 *    or point the <link rel="icon"> tags at your own .ico file.
 * 9. CUSTOM DOMAIN: add it in Firebase Hosting. Clean URLs are already
 *    set, so /admin, /privacy, and /terms work without extra rewrites.
 * 10. PRICE: change ORDER_CONFIG.baseTotal below. The deposit line
 *     updates everywhere from that one number.
 * ------------------------------------------------------------------
 */

/** Paste your Firebase web app keys here. Leave no PASTE_HERE values. */
export const FIREBASE_CONFIG = {
  apiKey: "PASTE_HERE",
  authDomain: "PASTE_HERE",
  projectId: "PASTE_HERE",
  storageBucket: "PASTE_HERE",
  messagingSenderId: "PASTE_HERE",
  appId: "PASTE_HERE",
};

/**
 * PRICE CONFIG
 * Edit baseTotal when the bundle price changes.
 * depositPercent stays 50 unless you also update the wording you want.
 * Example with the defaults: 50% Deposit of 2450 = 1225 EGP
 */
export const ORDER_CONFIG = {
  baseTotal: 2450,
  depositPercent: 50,
};

/** Shown on legal pages. Replace with a real inbox if you publish one. */
export const ORGANIZER = {
  name: "Futures El Rehab Seniors",
  contactEmail: "",
};

export function isFirebaseConfigured(config = FIREBASE_CONFIG) {
  const required = [
    config.apiKey,
    config.authDomain,
    config.projectId,
    config.storageBucket,
    config.appId,
  ];
  return required.every((value) => {
    return typeof value === "string" && value.trim() !== "" && !value.includes("PASTE_HERE");
  });
}
