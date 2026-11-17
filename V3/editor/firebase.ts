import { getApp, getApps, initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";

const firebaseConfig = {
  apiKey: "AIzaSyBeqB1IL3DENo3pRQ8B_0ozMLRcQn1Ppzk",
  authDomain: "real-time-editor-8824b.firebaseapp.com",
  projectId: "real-time-editor-8824b",
  storageBucket: "real-time-editor-8824b.firebasestorage.app",
  messagingSenderId: "166772649209",
  appId: "1:166772649209:web:cef9b2e515f842aa6c0628"
};

const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();
const db = getFirestore(app);
const auth = getAuth(app);

// Auth note: the browser never signs in with email/password. A Clerk session
// is bridged to Firebase Auth via a custom token minted by /api/firebase-auth
// (see components/FirebaseGate.tsx). Rules depend on request.auth.uid being
// the Clerk user's email — never change the minted uid format without
// updating firestore.rules.

export { db, auth };