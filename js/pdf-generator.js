import { db } from './firebase-config.js';
import { doc, getDoc } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";

// Função para converter o logo em Base64
const getBase64ImageFromURL = (url) => {
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.setAttribute("crossOrigin", "anonymous");
        img.onload = () => {
            const canvas = document.createElement("canvas");
            canvas.width = img.width;
            canvas.height = img.height;
            const ctx = canvas.getContext("2d");
            ctx.drawImage(img, 0, 0);
            resolve(canvas.toDataURL("image/png"));
        };
        img.onerror = (error) => reject(error);
        img.src = url;
    });
};

export const generatePDF = async (title, candidateData) => {
    const { jsPDF } = window.jspdf;
    const pdf = new jsPDF(); // Renomeado de 'doc' para 'pdf' para evitar conflitos
    
    // 1. Buscar Configurações de Estilo no Firebase
    const settingsSnap = await getDoc(doc(db, "settings", "global"));
    const settings = settingsSnap.data() || {};
    const primaryColor = settings.pdfColor || "#0F172A"; 
    const institution = settings.institutionName || "REPÚBLICA DE MOÇAMBIQUE";
    const subTitle = settings.processTitle || "SISTEMA INTELIGENTE DE GESTÃO DE APURAMENTO PÚBLICO";

    try {
        // 2. Cabeçalho com Logo
        try {
            const logoData = await getBase64ImageFromURL('logo.png');
            pdf.addImage(logoData, 'PNG', 15, 10, 20, 20);
        } catch (e) { console.warn("Logo não encontrado."); }

        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(14);
        pdf.setTextColor(primaryColor);
        pdf.text(institution.toUpperCase(), 40, 18);
        pdf.setFontSize(8);
        pdf.setFont("helvetica", "normal");
        pdf.text(subTitle, 40, 24);
        
        pdf.setDrawColor(primaryColor);
        pdf.setLineWidth(0.5);
        pdf.line(15, 35, 195, 35);

        // 3. Título
        pdf.setFontSize(14);
        pdf.setFont("helvetica", "bold");
        pdf.text(title.toUpperCase(), 105, 50, { align: "center" });

        // 4. Identificação
        pdf.autoTable({
            startY: 60,
            theme: 'plain',
            styles: { fontSize: 9, cellPadding: 1 },
            columnStyles: { 0: { fontStyle: 'bold', width: 40 } },
            body: [
                ["NOME COMPLETO:", candidateData.nome.toUpperCase()],
                ["IDENTIFICAÇÃO ID:", candidateData.id],
                ["CATEGORIA:", candidateData.categoria.toUpperCase()],
                ["DATA DE EMISSÃO:", new Date().toLocaleDateString()],
            ],
        });

        // 5. Tabela de Notas
        pdf.autoTable({
            startY: pdf.lastAutoTable.finalY + 10,
            head: [['CRITÉRIO', 'PESO', 'PONTUAÇÃO']],
            body: [
                ['MÉDIA DO CERTIFICADO', `${settings.weightCert || 40}%`, candidateData.mediaCertificado],
                ['NOTA DA PROVA TÉCNICA', `${settings.weightExam || 60}%`, candidateData.noteExam || "0.00"],
                ['MÉDIA FINAL DE APURAMENTO', '100%', candidateData.mediaFinal]
            ],
            theme: 'striped',
            headStyles: { fillColor: primaryColor, textColor: "#FFFFFF" },
            columnStyles: { 1: { halign: 'center' }, 2: { halign: 'right' } }
        });

        // 6. Área de Assinaturas
        const finalY = pdf.lastAutoTable.finalY + 40;
        pdf.setDrawColor("#CBD5E1");
        pdf.line(25, finalY, 90, finalY);
        pdf.line(120, finalY, 185, finalY);
        
        pdf.setFontSize(8);
        pdf.text("ASSINATURA DO CANDIDATO", 57.5, finalY + 5, { align: "center" });
        pdf.text("AUTENTICAÇÃO DA COMISSÃO", 152.5, finalY + 5, { align: "center" });

        // 7. Rodapé
        pdf.setFontSize(7);
        pdf.setTextColor("#94A3B8");
        pdf.text("Documento gerado automaticamente pelo Sistema SIGAP Enterprise. Integridade garantida por base de dados imutável.", 105, 285, { align: "center" });

        pdf.save(`Extrato_${candidateData.nome}.pdf`);

    } catch (error) {
        console.error("Erro interno no gerador:", error);
    }
};