import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import { isSupported, getAnalytics } from 'firebase/analytics';
import { isSupported as isMessagingSupported, getMessaging } from 'firebase/messaging';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID,
};

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
export const googleProvider = new GoogleAuthProvider();

// isSupported() resolves false instead of throwing where Analytics can't
// run (e.g. some browsers' tracking protection), so a blocked visitor just
// doesn't get counted rather than seeing an error.
isSupported().then((supported) => {
  if (supported) getAnalytics(app);
});

// Messaging isn't supported everywhere (e.g. some browsers' tracking
// protection, or non-browser environments), so this resolves null there
// instead of throwing — callers just treat push as unavailable.
export async function getMessagingIfSupported() {
  if (!(await isMessagingSupported())) return null;
  return getMessaging(app);
}
