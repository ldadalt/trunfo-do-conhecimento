import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getFirestore, collection, addDoc, query, where, orderBy, limit, getDocs, serverTimestamp,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import {
  getAuth, signInAnonymously, onAuthStateChanged, signOut,
  GoogleAuthProvider, signInWithPopup, linkWithPopup,
  EmailAuthProvider, createUserWithEmailAndPassword, signInWithEmailAndPassword, linkWithCredential,
  RecaptchaVerifier, signInWithPhoneNumber, linkWithPhoneNumber,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getAnalytics, isSupported as analyticsIsSupported } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-analytics.js";

// Config do projeto Firebase "game-memoria-c08e0" (Console > Configurações do projeto > Seus apps).
const firebaseConfig = {
  apiKey: "AIzaSyDzSpmbth-263cmzXEi1JajwuO_uEMNq6M",
  authDomain: "game-memoria-c08e0.firebaseapp.com",
  projectId: "game-memoria-c08e0",
  storageBucket: "game-memoria-c08e0.firebasestorage.app",
  messagingSenderId: "708636101489",
  appId: "1:708636101489:web:29fe61c193014c4e0b84d0",
  measurementId: "G-TXFS9GHYGM",
};

let app = null;
let db = null;
let auth = null;
let authReadyPromise = null;
let recaptchaVerifier = null;
let phoneConfirmation = null;

export function isFirebaseConfigured() {
  return Boolean(firebaseConfig.apiKey) && firebaseConfig.apiKey !== "SUA_API_KEY";
}

function initFirebase() {
  if (authReadyPromise) return authReadyPromise;

  if (!isFirebaseConfigured()) {
    authReadyPromise = Promise.resolve(null);
    return authReadyPromise;
  }

  try {
    app = initializeApp(firebaseConfig);
    db = getFirestore(app);
    auth = getAuth(app);

    analyticsIsSupported()
      .then((ok) => { if (ok) getAnalytics(app); })
      .catch(() => {});

    authReadyPromise = new Promise((resolve) => {
      onAuthStateChanged(auth, (user) => {
        if (user) {
          resolve(user);
        } else {
          signInAnonymously(auth).catch((err) => {
            console.warn("Autenticação anônima indisponível (verifique se 'Anônimo' está habilitado em Authentication > Sign-in method):", err);
            resolve(null);
          });
        }
      });
    });
  } catch (err) {
    console.warn("Firebase indisponível:", err);
    authReadyPromise = Promise.resolve(null);
  }

  return authReadyPromise;
}

export function onAuthChange(callback) {
  initFirebase();
  if (!isFirebaseConfigured()) {
    callback(null);
    return () => {};
  }
  return onAuthStateChanged(auth, callback);
}

export function getCurrentUser() {
  return auth?.currentUser || null;
}

export async function loginComGoogle() {
  await initFirebase();
  const provider = new GoogleAuthProvider();
  const user = auth.currentUser;
  if (user && user.isAnonymous) {
    const result = await linkWithPopup(user, provider);
    return result.user;
  }
  const result = await signInWithPopup(auth, provider);
  return result.user;
}

export async function loginComEmail(email, senha, criarConta) {
  await initFirebase();
  const user = auth.currentUser;
  if (criarConta) {
    if (user && user.isAnonymous) {
      const cred = EmailAuthProvider.credential(email, senha);
      const result = await linkWithCredential(user, cred);
      return result.user;
    }
    const result = await createUserWithEmailAndPassword(auth, email, senha);
    return result.user;
  }
  const result = await signInWithEmailAndPassword(auth, email, senha);
  return result.user;
}

export async function enviarCodigoTelefone(numeroE164) {
  await initFirebase();
  if (!recaptchaVerifier) {
    recaptchaVerifier = new RecaptchaVerifier(auth, "recaptcha-container", { size: "invisible" });
  }
  const user = auth.currentUser;
  if (user && user.isAnonymous) {
    phoneConfirmation = await linkWithPhoneNumber(user, numeroE164, recaptchaVerifier);
  } else {
    phoneConfirmation = await signInWithPhoneNumber(auth, numeroE164, recaptchaVerifier);
  }
}

export async function confirmarCodigoTelefone(codigo) {
  if (!phoneConfirmation) throw new Error("Nenhuma verificação de telefone em andamento.");
  const result = await phoneConfirmation.confirm(codigo);
  phoneConfirmation = null;
  return result.user;
}

export async function logout() {
  await initFirebase();
  await signOut(auth);
  return signInAnonymously(auth).catch(() => null);
}

export async function submitScore({ tema, grid, apelido, tempoMs, erros, maxCombo, score }) {
  if (!isFirebaseConfigured()) return { ok: false, reason: "not_configured" };
  const user = await initFirebase();
  if (!user) return { ok: false, reason: "no_auth" };
  await addDoc(collection(db, "scores"), {
    tema, grid, apelido, tempoMs, erros, maxCombo, score,
    uid: user.uid, criadoEm: serverTimestamp(),
  });
  return { ok: true };
}

export async function fetchTopScores(tema, grid, top = 10) {
  if (!isFirebaseConfigured()) return [];
  await initFirebase();
  try {
    const q = query(
      collection(db, "scores"),
      where("tema", "==", tema),
      where("grid", "==", grid),
      orderBy("score", "desc"),
      limit(top),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data());
  } catch (err) {
    console.warn("Falha ao buscar ranking global:", err);
    return [];
  }
}

export async function submitDailyScore({ date, tema, grid, apelido, tempoMs, erros, score }) {
  if (!isFirebaseConfigured()) return { ok: false, reason: "not_configured" };
  const user = await initFirebase();
  if (!user) return { ok: false, reason: "no_auth" };
  await addDoc(collection(db, "daily_scores"), {
    date, tema, grid, apelido, tempoMs, erros, score,
    uid: user.uid, criadoEm: serverTimestamp(),
  });
  return { ok: true };
}

export async function fetchDailyTopScores(date, top = 10) {
  if (!isFirebaseConfigured()) return [];
  await initFirebase();
  try {
    const q = query(
      collection(db, "daily_scores"),
      where("date", "==", date),
      orderBy("score", "desc"),
      limit(top),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data());
  } catch (err) {
    console.warn("Falha ao buscar ranking do desafio diário:", err);
    return [];
  }
}
