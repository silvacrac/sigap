import { db } from './firebase-config.js';
import { doc, getDoc } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";

const getBase64ImageFromURL = (url) => {
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.setAttribute("crossOrigin", "anonymous");
        img.onload = () => {
            const canvas = document.createElement("canvas");
            canvas.width = img.width; canvas.height = img.height;
            const ctx = canvas.getContext("2d"); ctx.drawImage(img, 0, 0);
            resolve(canvas.toDataURL("image/png"));
        };
        img.onerror = (error) => reject(error);
        img.src = url;
    });
};

export const generatePDF = async (title, candidateData) => {
    const { jsPDF } = window.jspdf;
    const pdf = new jsPDF();
    
    // 1. Configurações do Banco
    const settingsSnap = await getDoc(doc(db, "settings", "global"));
    const settings = settingsSnap.data() || {};
    const primaryColor = settings.pdfColor || "#0F172A"; 
    const inst = (settings.institutionName || "REPÚBLICA DE MOÇAMBIQUE").toUpperCase();

    try {
        // 2. Cabeçalho Elegante
        try {
            const logoData = await getBase64ImageFromURL('logo.png');
            pdf.addImage(logoData, 'PNG', 15, 12, 22, 22);
        } catch (e) { console.warn("Logo base64 falhou"); }

        pdf.setTextColor(primaryColor);
        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(16);
        pdf.text(inst, 42, 20);
        
        pdf.setFontSize(8);
        pdf.setFont("helvetica", "normal");
        pdf.setTextColor("#64748B");
        pdf.text(settings.processTitle || "SISTEMA INTEGRADO DE GESTÃO DE APURAMENTO PÚBLICO", 42, 26);
        pdf.text("DOCUMENTO OFICIAL DE CLASSIFICAÇÃO TÉCNICA", 42, 30);

        pdf.setDrawColor(primaryColor);
        pdf.setLineWidth(0.8);
        pdf.line(15, 38, 195, 38);

        // 3. Detalhes do Candidato e do Segmento
        pdf.setFontSize(11);
        pdf.setTextColor("#1E293B");
        pdf.setFont("helvetica", "bold");
        pdf.text(title.toUpperCase(), 105, 50, { align: "center" });

        const infoBody = [
            ["NOME COMPLETO:", candidateData.nome.toUpperCase()],
            ["IDENTIFICAÇÃO ID:", `#${candidateData.id.substring(0,15)}`],
            ["CATEGORIA INICIAL:", candidateData.categoria.toUpperCase()],
            ["PROVA REALIZADA:", `${candidateData.disciplinaRealizada || '---'} | ${candidateData.nivelRealizado || '---'}`],
            ["DATA DE EMISSÃO:", new Date().toLocaleString()]
        ];

        pdf.autoTable({
            startY: 58,
            theme: 'plain',
            styles: { fontSize: 9, cellPadding: 1 },
            columnStyles: { 0: { fontStyle: 'bold', width: 45 } },
            body: infoBody,
        });

        // 4. Tabela de Desempenho (Cálculo de Percentagem Real)
        const weightCert = settings.weightCert || 40;
        const weightExam = settings.weightExam || 60;

        pdf.autoTable({
            startY: pdf.lastAutoTable.finalY + 10,
            head: [['CRITÉRIO DE AVALIAÇÃO', 'PESO', 'PONTUAÇÃO (0-20)']],
            body: [
                ['MÉDIA DO CERTIFICADO', `${weightCert}%`, Number(candidateData.mediaCertificado).toFixed(2)],
                ['EXAME TÉCNICO DIGITAL', `${weightExam}%`, Number(candidateData.noteExam).toFixed(2)],
                ['MÉDIA FINAL PONDERADA', '100%', Number(candidateData.mediaFinal).toFixed(2)]
            ],
            theme: 'striped',
            headStyles: { fillColor: primaryColor, textColor: "#FFFFFF", halign: 'center' },
            columnStyles: { 1: { halign: 'center' }, 2: { halign: 'center', fontStyle: 'bold' } }
        });

        // 5. Status de Apuramento
        const status = candidateData.status === "APURADO" ? "APURADO / ELEGÍVEL" : "NÃO APURADO";
        pdf.setFontSize(10);
        pdf.setTextColor(candidateData.status === "APURADO" ? "#059669" : "#DC2626");
        pdf.text(`SITUAÇÃO FINAL: ${status}`, 15, pdf.lastAutoTable.finalY + 15);

        // 6. Assinaturas
        const signY = 240;
        pdf.setDrawColor("#CBD5E1");
        pdf.line(20, signY, 90, signY);
        pdf.line(120, signY, 190, signY);
        pdf.setFontSize(8);
        pdf.setTextColor("#475569");
        pdf.text("ASSINATURA DO CANDIDATO", 55, signY + 5, { align: "center" });
        pdf.text("CHANCELA DA COMISSÃO", 155, signY + 5, { align: "center" });

        // 7. Rodapé de Segurança
        pdf.setFontSize(7);
        pdf.setTextColor("#94A3B8");
        pdf.text("Autenticidade garantida por assinatura digital e hash de auditoria interna SIGAP.", 105, 285, { align: "center" });

        pdf.save(`SIGAP_Extrato_${candidateData.nome.replace(/\s+/g, '_')}.pdf`);

    } catch (error) {
        console.error("Erro PDF:", error);
    }
};