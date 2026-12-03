import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyAZ_qYf58hUAz1zQRbDuBvLYvuxK4urFIc",
  authDomain: "weekly-room-budget-tracker.firebaseapp.com",
  projectId: "weekly-room-budget-tracker",
  storageBucket: "weekly-room-budget-tracker.firebasestorage.app",
  messagingSenderId: "942532127474",
  appId: "1:942532127474:web:bf5a40e4bfa403d4c5fe6b",
  measurementId: "G-009BYGJBJK"
};

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);