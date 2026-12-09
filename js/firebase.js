const firebaseConfig = {
  projectId: "gen-lang-client-0524071957",
  appId: "1:654434089611:web:b2d7c2d7a7ab8ae1b0b28e",
  apiKey: "AIzaSyBj2zBWePwYc3Mb0vTz0N-UnoKG4v3byDE",
  authDomain: "gen-lang-client-0524071957.firebaseapp.com",
  firestoreDatabaseId: "ai-studio-ramoginnovation-7bbff9df-fb44-4b11-a1c1-d0f74de9fd1e",
  storageBucket: "gen-lang-client-0524071957.firebasestorage.app",
  messagingSenderId: "654434089611",
  measurementId: "",
  oAuthClientId: "654434089611-thbtjl0pjdtmbjebs7qmkvlg6kaml58k.apps.googleusercontent.com",
  recaptchaSiteKey: ""
};

let app = null;
if (window.firebase) {
  if (!window.firebase.apps.length) {
    app = window.firebase.initializeApp(firebaseConfig);
  } else {
    app = window.firebase.app();
  }
}

export const db = (window.firebase && app) ? window.firebase.firestore(app, firebaseConfig.firestoreDatabaseId) : null;

// Test connection and seed connection doc if missing
export async function testFirestoreConnection() {
  if (!db) return;
  try {
    const ref = db.collection('test').doc('connection');
    await ref.get();
  } catch (err) {
    if (err.code === 'permission-denied' || err.code === 'not-found') {
      try {
        const ref = db.collection('test').doc('connection');
        await ref.set({ active: true, updatedAt: new Date().toISOString() });
      } catch {
        // ignore setup failure if offline
      }
    }
  }
}

export function handleFirestoreError(error, operationType, path) {
  const info = {
    error: error?.message || String(error),
    code: error?.code,
    operationType,
    path
  };
  console.error('Firestore Error:', info);
  return info;
}

export async function saveBooking(data) {
  if (!db) {
    return { ok: false, message: 'Firebase database client not initialized.' };
  }
  try {
    const colRef = db.collection('bookings');
    const docRef = await colRef.add({
      ...data,
      createdAt: new Date().toISOString()
    });
    return { ok: true, id: docRef.id };
  } catch (err) {
    handleFirestoreError(err, 'create', 'bookings');
    return { ok: false, message: err.message || 'Failed to save booking to database.' };
  }
}

export async function saveOrder(data) {
  if (!db) {
    return { ok: false, message: 'Firebase database client not initialized.' };
  }
  try {
    const colRef = db.collection('orders');
    const docRef = await colRef.add({
      ...data,
      createdAt: new Date().toISOString()
    });
    return { ok: true, id: docRef.id };
  } catch (err) {
    handleFirestoreError(err, 'create', 'orders');
    return { ok: false, message: err.message || 'Failed to save order to database.' };
  }
}

export async function saveContact(data) {
  if (!db) {
    return { ok: false, message: 'Firebase database client not initialized.' };
  }
  try {
    const colRef = db.collection('contacts');
    const docRef = await colRef.add({
      ...data,
      createdAt: new Date().toISOString()
    });
    return { ok: true, id: docRef.id };
  } catch (err) {
    handleFirestoreError(err, 'create', 'contacts');
    return { ok: false, message: err.message || 'Failed to save message to database.' };
  }
}
