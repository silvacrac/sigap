import { db } from './firebase-config.js';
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

// --- 1. AUDITORIA (Item 12 do PDF) ---
export const saveAudit = async (user, action, details) => {
    try {
        await addDoc(collection(db, "audit_logs"), {
            user, action, details, timestamp: serverTimestamp()
        });
    } catch (e) { console.error("Erro no log:", e); }
};

// Busca logs para a tela de Auditoria
export const getAuditLogs = (callback) => {
    const q = query(collection(db, "audit_logs"), orderBy("timestamp", "desc"), limit(50));
    return onSnapshot(q, (snapshot) => {
        callback(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
    });
};

// --- 2. GESTÃO DE CANDIDATOS (Etapa 1 do PDF) ---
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

// NOVA: Eliminar Candidato (Botão Lixo)
export const deleteCandidate = async (id, nome) => {
    if (confirm(`Deseja eliminar permanentemente o registo de ${nome}?`)) {
        try {
            await deleteDoc(doc(db, "candidates", id));
            await saveAudit("ADMIN", "ELIMINAR", `Registo de ${nome} [${id}] removido.`);
            return true;
        } catch (e) { alert("Erro ao eliminar."); return false; }
    }
};

// --- 3. ESTÚDIO DE QUESTÕES (Módulos 3 e 4) ---
export const saveQuestion = async (data, id = null) => {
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

// --- 4. MOTOR DE EXAME (Itens 5, 6, 11) ---
export const fetchQuestionsForExam = async () => {
    const snap = await getDocs(collection(db, "questions"));
    const questions = snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    return questions.sort(() => Math.random() - 0.5); 
};

export const submitExam = async (candidateId, userAnswers) => {
    const settingsSnap = await getDoc(doc(db, "settings", "global"));
    const { weightCert, weightExam } = settingsSnap.data();
    
    const questionsSnap = await getDocs(collection(db, "questions"));
    const questions = questionsSnap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    
    const candidateRef = doc(db, "candidates", candidateId);
    const candidateSnap = await getDoc(candidateRef);
    const { mediaCertificado, nome } = candidateSnap.data();

    let rawScore = 0;
    let totalPoints = 0;

    questions.forEach(q => {
        totalPoints += parseFloat(q.pontuacao);
        if (userAnswers[q.id] === q.correta) {
            rawScore += parseFloat(q.pontuacao);
        }
    });

    const examGrade = (rawScore / totalPoints) * 20;
    const finalGrade = (parseFloat(mediaCertificado) * (weightCert / 100)) + (examGrade * (weightExam / 100));

    await updateDoc(candidateRef, {
        noteExam: parseFloat(examGrade.toFixed(2)),   
        mediaFinal: parseFloat(finalGrade.toFixed(2)), 
        status: finalGrade >= 10 ? "APURADO" : "NÃO APURADO"
    });

    await saveAudit("SISTEMA", "PROVA_CONCLUIDA", `Candidato ${nome} finalizou o exame.`);
    return finalGrade.toFixed(2);
};

// --- 5. CONFIGURAÇÕES GERAIS (Coração do Sistema) ---
export const getSystemSettings = async () => {
    const docSnap = await getDoc(doc(db, "settings", "global"));
    return docSnap.exists() ? docSnap.data() : null;
};

export const updateSystemSettings = async (data) => {
    await updateDoc(doc(db, "settings", "global"), data);
    await saveAudit("ADMIN", "CONFIG_SISTEMA", "Parâmetros globais e PDF Studio atualizados.");
};

// --- 6. RANKING E POSIÇÃO ---
export const getRankingPosition = async (finalGrade) => {
    const q = query(collection(db, "candidates"), orderBy("mediaFinal", "desc"));
    const snap = await getDocs(q);
    const candidates = snap.docs.map(doc => doc.data());
    const position = candidates.filter(c => parseFloat(c.mediaFinal) > parseFloat(finalGrade)).length + 1;
    return position;
};

export const syncRanking = (callback) => {
    const q = query(collection(db, "candidates"), orderBy("mediaFinal", "desc"));

    return onSnapshot(q, (snapshot) => {
        const candidates = snapshot.docs.map(doc => {
            const data = doc.data();
            return {
                id: doc.id,
                ...data,
                // FORÇAR conversão para número para evitar erro de ordenação texto
                mediaFinal: Number(data.mediaFinal) || 0,
                noteExam: Number(data.noteExam) || 0
            };
        });

        // Re-ordenar no cliente para garantir perfeição matemática
        candidates.sort((a, b) => b.mediaFinal - a.mediaFinal);

        callback(candidates);
    });
};

// --- 7. GESTÃO DE VAGAS (Aba 02) ---
export const updateCandidateVacancy = async (candidateId, vacancyData) => {
    const ref = doc(db, "candidates", candidateId);
    await updateDoc(ref, { vacancy: vacancyData });
    await saveAudit("ADMIN", "VINCULAR_VAGA", `Candidato ${candidateId} vinculado à vaga ${vacancyData.codigo}`);
};

// --- 8. BUSCAR LOGS FILTRADOS (Aba 04) ---
export const getFilteredLogs = async (filterText) => {
    const q = query(collection(db, "audit_logs"), orderBy("timestamp", "desc"));
    const snap = await getDocs(q);
    // Filtro manual para simplificar a busca por strings dentro do objeto
    return snap.docs
        .map(doc => doc.data())
        .filter(log => log.details.toLowerCase().includes(filterText.toLowerCase()));
};
// --- 9. GESTÃO GEOGRÁFICA (Províncias e Distritos) ---
export const addProvince = async (name) => {
    const ref = doc(db, "locations", name.toUpperCase());
    await setDoc(ref, { name: name.toUpperCase(), districts: [] });
    await saveAudit(auth.currentUser.email, "ADICIONAR_PROVINCIA", `Província ${name} criada.`);
};

export const addDistrict = async (provinceName, districtName) => {
    const ref = doc(db, "locations", provinceName);
    const snap = await getDoc(ref);
    const districts = snap.data().districts || [];
    districts.push(districtName.toUpperCase());
    await updateDoc(ref, { districts: [...new Set(districts)] }); // Remove duplicados
    await saveAudit(auth.currentUser.email, "ADICIONAR_DISTRITO", `${districtName} adicionado a ${provinceName}`);
};

export const removeLocation = async (provinceName, districtName = null) => {
    const ref = doc(db, "locations", provinceName);
    if (!districtName) {
        if(confirm(`Eliminar a província ${provinceName} e todos os seus distritos?`)) {
            await deleteDoc(ref);
        }
    } else {
        const snap = await getDoc(ref);
        const districts = snap.data().districts.filter(d => d !== districtName);
        await updateDoc(ref, { districts });
    }
};
// --- 10. GESTÃO DE CATEGORIAS PROFISSIONAIS ---
export const addCategory = async (name) => {
    const ref = doc(db, "categories", name.toUpperCase().replace(/\s+/g, '_'));
    await setDoc(ref, { name: name.toUpperCase() });
    await saveAudit(auth.currentUser?.email || "SISTEMA", "ADD_CATEGORIA", `Categoria ${name} adicionada.`);
};

// --- 11. SUBMISSÃO DE RECURSO (INFORMA O ADMIN) ---
export const submitRecurso = async (candidateId, candidateName, data) => {
    await addDoc(collection(db, "recursos"), {
        candidateId,
        candidateName,
        questaoId: data.questaoId,
        mensagem: data.mensagem,
        lido: false, // O Admin verá como "Não Lido"
        timestamp: serverTimestamp()
    });
    await saveAudit(candidateName, "RECURSO_SUBMETIDO", `Solicitou revisão da questão ${data.questaoId}`);
};

// --- ACTUALIZAÇÃO MÓDULO 13: PROCESSAMENTO DE RECURSOS ---

export const processarRecurso = async (recursoId, candidateId, acao, novaNota = null) => {
    const recursoRef = doc(db, "recursos", recursoId);
    const candidateRef = doc(db, "candidates", candidateId);

    if (acao === 'DEFERIR') {
        // Se o admin decidir dar uma nova nota manualmente ou ajustar
        const updateData = { 
            status: "APURADO", // Geralmente deferir implica apuramento ou melhora
            revisado: true 
        };
        if (novaNota) updateData.mediaFinal = parseFloat(novaNota);
        
        await updateDoc(candidateRef, updateData);
        await updateDoc(recursoRef, { lido: true, veredito: 'DEFERIDO', dataResposta: serverTimestamp() });
        
        await saveAudit("ADMIN", "RECURSO_DEFERIDO", `Candidato ${candidateId} teve nota revisada.`);
    } else {
        // Indeferir (Manter nota actual)
        await updateDoc(recursoRef, { lido: true, veredito: 'INDEFERIDO', dataResposta: serverTimestamp() });
        await saveAudit("ADMIN", "RECURSO_INDEFERIDO", `Recurso ${recursoId} rejeitado.`);
    }
};

// Função para Recalcular Notas de Todos (Caso uma questão do banco seja corrigida)
export const recorrecaoGlobal = async () => {
    const settingsSnap = await getDoc(doc(db, "settings", "global"));
    const { weightCert, weightExam } = settingsSnap.data();
    
    const questionsSnap = await getDocs(collection(db, "questions"));
    const questions = questionsSnap.docs.map(d => ({ id: d.id, ...d.data() }));

    const candidatesSnap = await getDocs(collection(db, "candidates"));
    
    for (let cDoc of candidatesSnap.docs) {
        const c = cDoc.data();
        if (c.answers) { // Só recalcula se tivermos as respostas salvas
            let rawScore = 0;
            let totalPoints = 0;
            questions.forEach(q => {
                totalPoints += parseFloat(q.pontuacao);
                if (c.answers[q.id] === q.correta) rawScore += parseFloat(q.pontuacao);
            });
            const examGrade = (rawScore / totalPoints) * 20;
            const finalGrade = (parseFloat(c.mediaCertificado) * (weightCert / 100)) + (examGrade * (weightExam / 100));
            
            await updateDoc(doc(db, "candidates", cDoc.id), {
                noteExam: parseFloat(examGrade.toFixed(2)),
                mediaFinal: parseFloat(finalGrade.toFixed(2)),
                status: finalGrade >= 10 ? "APURADO" : "NÃO APURADO"
            });
        }
    }
    await saveAudit("SISTEMA", "RECORRECAO_GLOBAL", "Todas as notas foram recalculadas.");
};
export const cadastrarVagaNoSistema = async (vagaData) => {
    const ref = doc(db, "vagas_disponiveis", vagaData.codigo);
    await setDoc(ref, {
        ...vagaData,
        status: "DISPONÍVEL",
        criadoEm: serverTimestamp()
    });
};
// --- GESTÃO DE VAGAS ---
export const saveVaga = async (vagaData) => {
    const ref = doc(db, "vagas_disponiveis", vagaData.codigo.toUpperCase());
    await setDoc(ref, {
        ...vagaData,
        codigo: vagaData.codigo.toUpperCase(),
        criadoEm: serverTimestamp()
    });
    await saveAudit("ADMIN", "CADASTRO_VAGA", `Vaga ${vagaData.codigo} criada.`);
};

export const deleteVaga = async (id) => {
    await deleteDoc(doc(db, "vagas_disponiveis", id));
    await saveAudit("ADMIN", "REMOVER_VAGA", `Vaga ${id} eliminada.`);
};

// --- GESTÃO DE CATEGORIAS ---
export const saveCategoriaGlobal = async (nome) => {
    const id = nome.toUpperCase().replace(/\s+/g, '_');
    await setDoc(doc(db, "categorias_profissionais", id), {
        nome: nome.toUpperCase(),
        id: id
    });
};

export const deleteCategoriaGlobal = async (id) => {
    await deleteDoc(doc(db, "categorias_profissionais", id));
};