import { initializeApp } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-app.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js";

const firebaseConfig = {
  apiKey: "AIzaSyCE-D_b3U0uj0nPahXNG7BQbrNAzdZ8sSw",
  authDomain: "sigap-38e26.firebaseapp.com",
  projectId: "sigap-38e26",
  storageBucket: "sigap-38e26.firebasestorage.app",
  messagingSenderId: "249723912147",
  appId: "1:249723912147:web:b195bf352dec9d81637926"
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const auth = getAuth(app);

export { db, auth };