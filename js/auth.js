import { auth, db } from './firebase-config.js';
import { 
    signInWithEmailAndPassword, 
    createUserWithEmailAndPassword, 
    signOut, 
    onAuthStateChanged 
} from "https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js";
import { doc, getDoc, setDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";
import { saveAudit } from './database.js';



// --- 1. LOGIN ---
export const loginUser = async (email, password) => {
    const userCredential = await signInWithEmailAndPassword(auth, email, password);
    const user = userCredential.user;
    
    // Busca o papel (role) do usuário
    const userDoc = await getDoc(doc(db, "users", user.uid));
    const userData = userDoc.data();

    await saveAudit(email, "LOGIN", "Acesso ao sistema validado.");
    
    // Redirecionamento baseado no Role
    if (userData.role === 'admin') {
        window.location.href = 'dashboard.html';
    } else {
        window.location.href = `portal.html?id=${user.uid}`;
    }
};

// --- 2. INSCRIÇÃO DE CANDIDATO (Auth + Role + Ficha) ---
export const registerCandidateFull = async (email, password, formData) => {
    // 1. Cria usuário no Firebase Auth
    const userCredential = await createUserWithEmailAndPassword(auth, email, password);
    const uid = userCredential.user.uid;

    // 2. Define o papel no Firestore (users)
    await setDoc(doc(db, "users", uid), {
        email: email,
        role: "candidate",
        name: formData.nome
    });

    // 3. Cria a ficha técnica na coleção candidates (com o mesmo UID para linkar)
    await setDoc(doc(db, "candidates", uid), {
        ...formData,
        id: uid,
        noteExam: null,
        mediaFinal: null,
        status: "AGUARDANDO PROVA",
        criadoEm: serverTimestamp()
    });

    await saveAudit(email, "AUTOREGISTO", "Candidato criou conta e ficha técnica.");
    return uid;
};

// --- 3. LOGOUT ---
// js/auth.js

export const logoutUser = async () => {
    try {
        await signOut(auth);
        console.log("Sessão encerrada.");
        window.location.href = 'index.html';
    } catch (error) {
        console.error("Erro ao sair:", error);
    }
};

// --- 4. PROTEÇÃO DE ROTAS (Route Guard) ---
export const protectPage = (allowedRole) => {
    onAuthStateChanged(auth, async (user) => {
        if (!user) {
            window.location.href = 'index.html';
        } else {
            const userDoc = await getDoc(doc(db, "users", user.uid));
            const role = userDoc.data()?.role;
            if (allowedRole && role !== allowedRole) {
                alert("Acesso Negado: Você não tem permissão para esta área.");
                window.location.href = role === 'admin' ? 'index.html' : 'portal.html';
            }
        }
    });
};