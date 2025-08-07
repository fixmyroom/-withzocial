import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, signInWithEmailAndPassword, GoogleAuthProvider, signInWithPopup } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore, doc, getDoc } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

// Firebase config
const firebaseConfig = {
  apiKey: "AIzaSyC7D-JCIAJdsecrluDKEFKr7XBeOb3RkO4",
  authDomain: "fixmyroom-7a518.firebaseapp.com",
  projectId: "fixmyroom-7a518",
  storageBucket: "fixmyroom-7a518.appspot.com",
  messagingSenderId: "128618384581",
  appId: "1:128618384581:web:2560232e41345b39d974ac"
};

// Initialize
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

// Login button
document.getElementById("loginBtn").addEventListener("click", async () => {
  const email = document.getElementById("email").value;
  const password = document.getElementById("password").value;

  try {
    const result = await signInWithEmailAndPassword(auth, email, password);
    redirectToDashboard(result.user.uid);
  } catch (error) {
    alert("Login Failed: " + error.message);
  }
});

// Google login
document.getElementById("googleBtn").addEventListener("click", async () => {
  const provider = new GoogleAuthProvider();
  try {
    const result = await signInWithPopup(auth, provider);
    redirectToDashboard(result.user.uid);
  } catch (error) {
    alert("Google Login Failed: " + error.message);
  }
});

// Redirect user based on role
async function redirectToDashboard(uid) {
  const docRef = doc(db, "users", uid);
  const snap = await getDoc(docRef);
  if (!snap.exists()) return window.location.href = "/withzocial/profile.html";

  const role = snap.data().role || "customer";
  switch (role) {
    case "admin": window.location.href = "/withzocial/admin.html"; break;
    case "painter":
    case "plumber":
    case "electrician": window.location.href = "/withzocial/worker.html"; break;
    case "store": window.location.href = "/withzocial/store.html"; break;
    default: window.location.href = "/withzocial/customer.html";
  }
}
