// Firebase configuration for JOINT MOTION SYSTEM
// Firebase Compat SDK scripts must be loaded before this file.
const firebaseConfig = {
  apiKey: "AIzaSyAP_wzv05lZDO5JwlWx1YbEQSXRljRxIJs",
  authDomain: "smart-joint-senser.firebaseapp.com",
  databaseURL: "https://smart-joint-senser-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "smart-joint-senser",
  storageBucket: "smart-joint-senser.firebasestorage.app",
  messagingSenderId: "1078398581671",
  appId: "1:1078398581671:web:e13aab70f23a1a900e5482",
  measurementId: "G-Z3SNECGNBG"
};

// Prevent "Firebase App named '[DEFAULT]' already exists" if this file
// is accidentally included more than once on a page.
if (!firebase.apps.length) {
  firebase.initializeApp(firebaseConfig);
}

// Shared Firebase services used by the existing pages.
var auth = firebase.auth();
var database = firebase.database();
var rtdb = database;

// Firestore is used by the Admin dashboard. It is initialized only when
// the Firestore compat SDK is loaded on the page.
var firestoreDB = (typeof firebase.firestore === "function")
  ? firebase.firestore()
  : null;

// Storage is optional on pages that do not load the Storage compat SDK.
var storage = (typeof firebase.storage === "function")
  ? firebase.storage()
  : null;
