import { db, auth } from './firebase-config.js';
import { 
    collection, 
    addDoc, 
    getDoc, 
    getDocs, 
    updateDoc, 
    deleteDoc,
    setDoc, 
    doc, 
    query, 
    orderBy, 
    where,
    limit,
    onSnapshot, 
    serverTimestamp 
} from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";

// --- ALGORITMO ANTI-CÓPIA: Fisher-Yates Shuffle ---
const shuffleArray = (array) => {
    for (let i = array.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [array[i], array[j]] = [array[j], array[i]];
    }
    return array;
};

// --- 1. AUDITORIA (Rastreabilidade) ---
export const saveAudit = async (user, action, details) => {
    try {
        await addDoc(collection(db, "audit_logs"), {
            user: user || "DESCONHECIDO",
            action, 
            details, 
            timestamp: serverTimestamp()
        });
    } catch (e) { console.error("Erro no log:", e); }
};

export const getAuditLogs = (callback) => {
    const q = query(collection(db, "audit_logs"), orderBy("timestamp", "desc"), limit(50));
    return onSnapshot(q, (snapshot) => {
        callback(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
    });
};

// --- 2. GESTÃO DE CANDIDATOS ---
export const registerCandidate = async (data) => {
    const docRef = await addDoc(collection(db, "candidates"), {
        nome: data.nome.toUpperCase(),
        notaFinalCurso: parseFloat(data.notaFinalCurso),
        mediaCertificado: parseFloat(data.mediaCertificado),
        categoria: data.categoria, 
        tempoServico: parseInt(data.tempoServico),
        noteExam: null,   
        mediaFinal: null, 
        status: "AGUARDANDO PROVA",
        criadoEm: serverTimestamp()
    });
    await saveAudit("SISTEMA", "CADASTRO", `Candidato ${data.nome} inserido.`);
    return docRef;
};

export const getCandidates = (callback) => {
    const q = query(collection(db, "candidates"), orderBy("criadoEm", "desc"));
    return onSnapshot(q, (snapshot) => {
        callback(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
    });
};

export const deleteCandidate = async (id, nome) => {
    if (confirm(`Deseja eliminar permanentemente o registo de ${nome}?`)) {
        try {
            await deleteDoc(doc(db, "candidates", id));
            await saveAudit("ADMIN", "ELIMINAR", `Registo de ${nome} [${id}] removido.`);
            return true;
        } catch (e) { alert("Erro ao eliminar."); return false; }
    }
};

// --- 3. ESTÚDIO DE QUESTÕES ---
export const saveQuestion = async (data, id = null) => {
    if (!data.disciplina || !data.nivel) throw new Error("Disciplina e Nível são obrigatórios!");
    const qData = { ...data, atualizadoEm: serverTimestamp() };
    if (id) {
        await updateDoc(doc(db, "questions", id), qData);
        await saveAudit("ELABORADOR", "EDITAR_QUESTAO", `Questão ${id} alterada.`);
    } else {
        const docRef = await addDoc(collection(db, "questions"), { ...qData, criadoEm: serverTimestamp() });
        await saveAudit("ELABORADOR", "CRIAR_QUESTAO", `Nova questão: ${docRef.id}`);
    }
};

export const getQuestions = (callback) => {
    const q = query(collection(db, "questions"), orderBy("criadoEm", "desc"));
    return onSnapshot(q, (snapshot) => {
        callback(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
    });
};

// --- 4. MOTOR DE EXAME (CORRIGIDO PARA NÃO TRAVAR) ---
export const fetchQuestionsForExam = async (disciplinaId, nivel) => {
    const q = query(
        collection(db, "questions"), 
        where("disciplina", "==", disciplinaId),
        where("nivel", "==", nivel)
    );
    const snap = await getDocs(q);
    const questions = snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    return shuffleArray(questions); 
};

export const submitExam = async (candidateId, userAnswers, disciplinaId, nivel) => {
    let weightCert = 40;
    let weightExam = 60;

    try {
        const settingsSnap = await getDoc(doc(db, "settings", "global"));
        if (settingsSnap.exists()) {
            weightCert = Number(settingsSnap.data().weightCert) || 40;
            weightExam = Number(settingsSnap.data().weightExam) || 60;
        }
    } catch (e) { console.warn("Pesos padrão 40/60."); }

    try {
        const qry = query(collection(db, "questions"), where("disciplina", "==", disciplinaId), where("nivel", "==", nivel));
        const questionsSnap = await getDocs(qry);
        const questions = questionsSnap.docs.map(doc => ({ id: doc.id, ...doc.data() }));

        const candidateRef = doc(db, "candidates", candidateId);
        const candidateSnap = await getDoc(candidateRef);
        const candData = candidateSnap.data();

        let rawScore = 0;
        let totalPoints = 0;
        questions.forEach(q => {
            const val = parseFloat(q.pontuacao) || 1;
            totalPoints += val;
            if (userAnswers[q.id] === q.correta) rawScore += val;
        });

        const examGrade = totalPoints > 0 ? (rawScore / totalPoints) * 20 : 0;
        const mediaCert = Number(candData.mediaCertificado) || 0;
        const finalGrade = (mediaCert * (weightCert / 100)) + (examGrade * (weightExam / 100));

        await updateDoc(candidateRef, {
            noteExam: parseFloat(examGrade.toFixed(2)),
            mediaFinal: parseFloat(finalGrade.toFixed(2)),
            disciplinaRealizada: disciplinaId,
            nivelRealizado: nivel,
            answers: userAnswers,
            status: finalGrade >= 10 ? "APURADO" : "NÃO APURADO"
        });

        await saveAudit(candData.nome, "PROVA_CONCLUIDA", `Média: ${finalGrade.toFixed(2)}`);
        return finalGrade.toFixed(2);
    } catch (error) {
        alert("Erro no Servidor: " + error.message);
        throw error;
    }
};

// --- 5. CONFIGURAÇÕES ---
export const getSystemSettings = async () => {
    const docSnap = await getDoc(doc(db, "settings", "global"));
    return docSnap.exists() ? docSnap.data() : null;
};

export const updateSystemSettings = async (data) => {
    await setDoc(doc(db, "settings", "global"), data, { merge: true });
    await saveAudit("ADMIN", "CONFIG_SISTEMA", "Parâmetros atualizados.");
};

// --- 6. RANKING E POSIÇÃO (FUNÇÃO RESTAURADA) ---
export const getRankingPosition = async (finalGrade) => {
    try {
        const q = query(collection(db, "candidates"), orderBy("mediaFinal", "desc"));
        const snap = await getDocs(q);
        const candidates = snap.docs.map(doc => doc.data());
        // Conta quantos tem nota maior que o candidato atual e soma 1
        const position = candidates.filter(c => parseFloat(c.mediaFinal || 0) > parseFloat(finalGrade)).length + 1;
        return position;
    } catch (e) {
        console.error("Erro ao calcular posição:", e);
        return "---";
    }
};

export const syncRanking = (callback, disciplina = null, nivel = null) => {
    let q = query(collection(db, "candidates"), orderBy("mediaFinal", "desc"));
    if (disciplina && nivel) {
        q = query(collection(db, "candidates"), 
            where("disciplinaRealizada", "==", disciplina),
            where("nivelRealizado", "==", nivel),
            orderBy("mediaFinal", "desc"));
    }
    return onSnapshot(q, (snapshot) => {
        const candidates = snapshot.docs.map(doc => ({
            id: doc.id, ...doc.data(),
            mediaFinal: Number(doc.data().mediaFinal) || 0
        }));
        candidates.sort((a, b) => b.mediaFinal - a.mediaFinal);
        callback(candidates);
    });
};

// --- 7. VAGAS E ALOCAÇÃO ---
export const updateCandidateVacancy = async (candidateId, vacancyData) => {
    const ref = doc(db, "candidates", candidateId);
    await updateDoc(ref, { vacancy: vacancyData });
};

export const saveVaga = async (vagaData) => {
    const ref = doc(db, "vagas_disponiveis", vagaData.codigo.toUpperCase());
    await setDoc(ref, { ...vagaData, criadoEm: serverTimestamp() }, { merge: true });
};

export const deleteVaga = async (id) => { await deleteDoc(doc(db, "vagas_disponiveis", id)); };

// --- 8. GEOGRAFIA ---
export const addProvince = async (name) => {
    await setDoc(doc(db, "locations", name.toUpperCase()), { name: name.toUpperCase(), districts: [] }, { merge: true });
};

export const addDistrict = async (provinceName, districtName) => {
    const ref = doc(db, "locations", provinceName);
    const snap = await getDoc(ref);
    const districts = snap.data().districts || [];
    districts.push(districtName.toUpperCase());
    await updateDoc(ref, { districts: [...new Set(districts)] });
};

export const removeLocation = async (provinceName, districtName = null) => {
    const ref = doc(db, "locations", provinceName);
    if (!districtName) { await deleteDoc(ref); } 
    else {
        const snap = await getDoc(ref);
        const districts = snap.data().districts.filter(d => d !== districtName);
        await updateDoc(ref, { districts });
    }
};

// --- 9. CATEGORIAS ---
export const saveCategoriaGlobal = async (nome) => {
    const id = nome.toUpperCase().replace(/\s+/g, '_');
    await setDoc(doc(db, "categorias_profissionais", id), { nome: nome.toUpperCase(), id: id }, { merge: true });
};

export const deleteCategoriaGlobal = async (id) => { await deleteDoc(doc(db, "categorias_profissionais", id)); };

// --- 10. RECURSOS ---
export const submitRecurso = async (candidateId, candidateName, data) => {
    await addDoc(collection(db, "recursos"), {
        candidateId, candidateName, questaoId: data.questaoId, mensagem: data.mensagem, lido: false, timestamp: serverTimestamp()
    });
};

export const processarRecurso = async (recursoId, candidateId, acao, novaNota = null) => {
    const recursoRef = doc(db, "recursos", recursoId);
    const candidateRef = doc(db, "candidates", candidateId);
    if (acao === 'DEFERIR') {
        const updateData = { status: "APURADO", revisado: true };
        if (novaNota) updateData.mediaFinal = parseFloat(novaNota);
        await updateDoc(candidateRef, updateData);
        await updateDoc(recursoRef, { lido: true, veredito: 'DEFERIDO', dataResposta: serverTimestamp() });
    } else {
        await updateDoc(recursoRef, { lido: true, veredito: 'INDEFERIDO', dataResposta: serverTimestamp() });
    }
};

// --- 11. RESET E RECORREÇÃO ---
export const limparBancoDeDadosParaNovasProvas = async () => {
    if (!confirm("⚠️ RESET TOTAL: Apagar questões, recursos e notas?")) return;
    const colecoes = ["questions", "recursos", "audit_logs"];
    for (const nome of colecoes) {
        const snap = await getDocs(collection(db, nome));
        for (const d of snap.docs) await deleteDoc(doc(db, nome, d.id));
    }
    const candSnap = await getDocs(collection(db, "candidates"));
    for (const c of candSnap.docs) {
        await updateDoc(doc(db, "candidates", c.id), { noteExam: null, mediaFinal: null, status: "AGUARDANDO PROVA", answers: null });
    }
    location.reload();
};

export const recorrecaoGlobal = async () => {
    const settingsSnap = await getDoc(doc(db, "settings", "global"));
    const weightCert = settingsSnap.exists() ? settingsSnap.data().weightCert : 40;
    const weightExam = settingsSnap.exists() ? settingsSnap.data().weightExam : 60;
    const questionsSnap = await getDocs(collection(db, "questions"));
    const questions = questionsSnap.docs.map(d => ({ id: d.id, ...d.data() }));
    const candidatesSnap = await getDocs(collection(db, "candidates"));
    for (let cDoc of candidatesSnap.docs) {
        const c = cDoc.data();
        if (c.answers && c.disciplinaRealizada && c.nivelRealizado) {
            let rawScore = 0; let totalPoints = 0;
            const qFiltradas = questions.filter(q => q.disciplina === c.disciplinaRealizada && q.nivel === c.nivelRealizado);
            qFiltradas.forEach(q => {
                totalPoints += parseFloat(q.pontuacao || 1);
                if (c.answers[q.id] === q.correta) rawScore += parseFloat(q.pontuacao || 1);
            });
            const examGrade = totalPoints > 0 ? (rawScore / totalPoints) * 20 : 0;
            const finalGrade = (parseFloat(c.mediaCertificado) * (weightCert / 100)) + (examGrade * (weightExam / 100));
            await updateDoc(doc(db, "candidates", cDoc.id), {
                noteExam: parseFloat(examGrade.toFixed(2)), mediaFinal: parseFloat(finalGrade.toFixed(2)), status: finalGrade >= 10 ? "APURADO" : "NÃO APURADO"
            });
        }
    }
};