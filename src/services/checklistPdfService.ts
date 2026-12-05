import { jsPDF } from 'jspdf';
import {
  ChecklistRonda,
  CONFERENCIA_LABELS,
  ConferenciaInicial,
} from '../types/checklist';

function formatBrDate(isoDate: string): string {
  if (!isoDate) return '—';
  const [y, m, d] = isoDate.split('-');
  if (!y || !m || !d) return isoDate;
  return `${d}/${m}/${y}`;
}

async function blobToJpegDataUrl(blob: Blob): Promise<{ dataUrl: string; width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      const maxDim = 1100;
      let width = img.naturalWidth || 800;
      let height = img.naturalHeight || 600;
      if (width > maxDim || height > maxDim) {
        const ratio = Math.min(maxDim / width, maxDim / height);
        width = Math.round(width * ratio);
        height = Math.round(height * ratio);
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        URL.revokeObjectURL(objectUrl);
        reject(new Error('Canvas context unavailable'));
        return;
      }
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0, width, height);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.84);
      URL.revokeObjectURL(objectUrl);
      resolve({ dataUrl, width, height });
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(objectUrl);
      reject(err);
    };
    img.src = objectUrl;
  });
}

async function loadImageForPdf(url: string): Promise<{ dataUrl: string; width: number; height: number } | null> {
  if (!url) return null;
  try {
    const response = await fetch(url, { mode: 'cors' });
    if (!response.ok) return null;
    const blob = await response.blob();
    return await blobToJpegDataUrl(blob);
  } catch {
    return null;
  }
}

export function buildChecklistShareSummary(checklist: ChecklistRonda): string {
  const totalKm =
    checklist.veiculo.totalUtilizado !== null
      ? `${checklist.veiculo.totalUtilizado} km`
      : checklist.veiculo.kmFinal !== null
        ? `${checklist.veiculo.kmFinal - checklist.veiculo.kmInicial} km`
        : 'Em andamento';

  const confKeys = Object.keys(CONFERENCIA_LABELS) as Array<keyof ConferenciaInicial>;
  const confLines = confKeys.map((key) => {
    const item = checklist.conferenciaInicial?.[key];
    const st =
      item?.status === 'Atencao'
        ? 'Atenção / Irregular'
        : item?.status === 'Critico'
          ? 'Crítico'
          : 'OK';
    return `• ${CONFERENCIA_LABELS[key]}: ${st}${item?.observacao ? ` (${item.observacao})` : ''}`;
  });

  const lines = [
    '*Checklist do Veículo de Ronda*',
    `Data: ${formatBrDate(checklist.data)} · Turno: ${checklist.turno.tipo} (${checklist.turno.horaInicio} às ${checklist.turno.horaTermino})`,
    `Posto de Trabalho: ${checklist.postoTrabalho}`,
    `Condutor: ${checklist.condutor.nome}`,
    `Veículo: ${checklist.veiculo.placa} · Km Inicial: ${checklist.veiculo.kmInicial} · Km Final: ${checklist.veiculo.kmFinal ?? '—'} · Total Utilizado: ${totalKm}`,
    `Status: ${checklist.status === 'finalizado' ? 'Turno Finalizado' : 'Em Andamento'}`,
    '',
    'Conferência Inicial do Veículo:',
    ...confLines,
    '',
    `Ocorrências do Turno (${checklist.ocorrencias.length}):`,
  ];

  if (checklist.ocorrencias.length === 0) {
    lines.push('• Sem apontamentos registrados durante o turno.');
  } else {
    checklist.ocorrencias.forEach((occ, idx) => {
      lines.push(
        `${idx + 1}. [${occ.hora}] ${occ.observacao}${occ.fotos.length > 0 ? ` (${occ.fotos.length} foto(s))` : ''}`,
      );
    });
  }

  return lines.join('\n');
}

export async function generateChecklistPdfBlob(
  checklist: ChecklistRonda,
): Promise<{ blob: Blob; fileName: string }> {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;
  let y = 14;

  const ensureSpace = (needed: number) => {
    if (y + needed > pageHeight - 16) {
      doc.addPage();
      y = 16;
    }
  };

  // Cabeçalho
  doc.setFillColor(15, 23, 42);
  doc.rect(margin, y, contentWidth, 22, 'F');

  doc.setTextColor(248, 250, 252);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text('Checklist do Veículo de Ronda', margin + 5, y + 8.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(148, 163, 184);
  doc.text(
    `Data: ${formatBrDate(checklist.data)}  |  Turno ${checklist.turno.tipo} (${checklist.turno.horaInicio} – ${checklist.turno.horaTermino})`,
    margin + 5,
    y + 15,
  );

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(56, 189, 248);
  doc.text(
    checklist.status === 'finalizado' ? 'TURNO FINALIZADO' : 'EM ANDAMENTO',
    pageWidth - margin - 5,
    y + 10,
    { align: 'right' },
  );

  doc.setFont('courier', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(226, 232, 240);
  doc.text(checklist.veiculo.placa, pageWidth - margin - 5, y + 16, { align: 'right' });

  y += 27;

  const drawSectionHeader = (title: string) => {
    ensureSpace(12);
    doc.setFillColor(241, 245, 249);
    doc.rect(margin, y, contentWidth, 7, 'F');
    doc.setDrawColor(203, 213, 225);
    doc.rect(margin, y, contentWidth, 7, 'S');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text(title, margin + 3, y + 4.8);
    y += 10;
  };

  const drawKeyValueRow = (pairs: Array<{ label: string; value: string }>) => {
    const colWidth = contentWidth / pairs.length;
    let maxH = 0;
    const prepared = pairs.map((p) => {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.5);
      const lines = doc.splitTextToSize(p.value || '—', colWidth - 4) as string[];
      const h = 4.5 + lines.length * 4.2 + 2;
      if (h > maxH) maxH = h;
      return { ...p, lines };
    });

    ensureSpace(maxH + 2);
    prepared.forEach((item, idx) => {
      const x = margin + idx * colWidth;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(100, 116, 139);
      doc.text(item.label, x + 1, y + 3.2);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.5);
      doc.setTextColor(15, 23, 42);
      doc.text(item.lines, x + 1, y + 7.5);
    });
    y += maxH + 1;
    doc.setDrawColor(226, 232, 240);
    doc.line(margin, y - 1, pageWidth - margin, y - 1);
    y += 2;
  };

  drawSectionHeader('1. Turno, Posto de Trabalho e Veículo');
  drawKeyValueRow([
    { label: 'Posto de Trabalho', value: checklist.postoTrabalho },
    { label: 'Condutor / Responsável', value: checklist.condutor.nome },
  ]);

  const totalKmText =
    checklist.veiculo.totalUtilizado !== null
      ? `${checklist.veiculo.totalUtilizado} km`
      : checklist.veiculo.kmFinal !== null
        ? `${checklist.veiculo.kmFinal - checklist.veiculo.kmInicial} km`
        : 'Em andamento';

  drawKeyValueRow([
    { label: 'Placa do Veículo', value: checklist.veiculo.placa },
    { label: 'Km Inicial', value: `${checklist.veiculo.kmInicial} km` },
    {
      label: 'Km Final',
      value: checklist.veiculo.kmFinal !== null ? `${checklist.veiculo.kmFinal} km` : 'Pendente',
    },
    { label: 'Total Utilizado', value: totalKmText },
  ]);

  drawSectionHeader('2. Conferência Rápida Inicial do Veículo');
  const keys = Object.keys(CONFERENCIA_LABELS) as Array<keyof ConferenciaInicial>;
  for (const key of keys) {
    const item = checklist.conferenciaInicial[key];
    const statusLabel =
      item.status === 'OK' ? 'OK' : item.status === 'Atencao' ? 'Atenção / Irregular' : 'Crítico';
    const textLine = `${CONFERENCIA_LABELS[key]}: ${statusLabel}${item.observacao ? ` — ${item.observacao}` : ''}`;
    const wrapped = doc.splitTextToSize(textLine, contentWidth - 4) as string[];
    ensureSpace(wrapped.length * 4.5 + 3);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(15, 23, 42);
    doc.text(wrapped, margin + 2, y + 3);
    y += wrapped.length * 4.5 + 2;

    if (item.fotoUrl) {
      const loaded = await loadImageForPdf(item.fotoUrl);
      if (loaded) {
        const scale = Math.min(70 / loaded.width, 45 / loaded.height, 1);
        const w = loaded.width * scale;
        const h = loaded.height * scale;
        ensureSpace(h + 5);
        doc.addImage(loaded.dataUrl, 'JPEG', margin + 4, y, w, h);
        y += h + 4;
      }
    }
  }
  y += 2;

  drawSectionHeader(`3. Ocorrências Registradas no Turno (${checklist.ocorrencias.length})`);
  if (checklist.ocorrencias.length === 0) {
    ensureSpace(8);
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(9);
    doc.setTextColor(100, 116, 139);
    doc.text('Nenhuma ocorrência apontada durante este turno.', margin + 2, y + 3);
    y += 8;
  } else {
    for (let i = 0; i < checklist.ocorrencias.length; i++) {
      const occ = checklist.ocorrencias[i];
      ensureSpace(14);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(15, 23, 42);
      doc.text(`${i + 1}. Horário: ${occ.hora}`, margin + 2, y + 3.5);
      y += 6;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.2);
      const obsLines = doc.splitTextToSize(occ.observacao, contentWidth - 6) as string[];
      for (const line of obsLines) {
        ensureSpace(5);
        doc.text(line, margin + 4, y + 2.5);
        y += 4.5;
      }
      y += 2;

      for (let fIdx = 0; fIdx < occ.fotos.length; fIdx++) {
        const foto = occ.fotos[fIdx];
        const loaded = await loadImageForPdf(foto.url);
        if (loaded) {
          const maxImgW = contentWidth * 0.65;
          const maxImgH = 62;
          const scale = Math.min(maxImgW / loaded.width, maxImgH / loaded.height, 1);
          const rw = loaded.width * scale;
          const rh = loaded.height * scale;
          ensureSpace(rh + 10);
          doc.setDrawColor(203, 213, 225);
          doc.rect(margin + 4, y, rw + 2, rh + 2, 'S');
          doc.addImage(loaded.dataUrl, 'JPEG', margin + 5, y + 1, rw, rh);
          y += rh + 5;
        }
        ensureSpace(6);
        doc.setFont('helvetica', 'italic');
        doc.setFontSize(8);
        doc.setTextColor(71, 85, 105);
        doc.text(
          `Foto ${fIdx + 1}: ${foto.nomeArquivo}${foto.legenda ? ` — ${foto.legenda}` : ''}`,
          margin + 4,
          y + 1.5,
        );
        y += 5;
      }
      y += 3;
    }
  }

  const totalPages = doc.getNumberOfPages();
  const footerText = `Checklist do Veículo de Ronda · ${formatBrDate(checklist.data)} · ${checklist.veiculo.placa}`;
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(226, 232, 240);
    doc.line(margin, pageHeight - 12, pageWidth - margin, pageHeight - 12);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(footerText, margin, pageHeight - 7);
    doc.text(`Página ${p} de ${totalPages}`, pageWidth - margin, pageHeight - 7, {
      align: 'right',
    });
  }

  const safePlaca = checklist.veiculo.placa.replace(/[^a-zA-Z0-9_-]/g, '_');
  const fileName = `Checklist_Ronda_${checklist.data}_${safePlaca}.pdf`;
  const blob = doc.output('blob');
  return { blob, fileName };
}

export async function shareChecklistPackage(
  checklist: ChecklistRonda,
  blob: Blob,
  fileName: string,
): Promise<'shared' | 'downloaded'> {
  const file = new File([blob], fileName, { type: 'application/pdf' });
  const text = buildChecklistShareSummary(checklist);
  const title = `Checklist do Veículo de Ronda · ${checklist.veiculo.placa} (${formatBrDate(checklist.data)})`;

  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    const canShareFiles =
      typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] });
    if (canShareFiles) {
      try {
        await navigator.share({ title, text, files: [file] });
        return 'shared';
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') return 'shared';
      }
    }
    try {
      await navigator.share({ title, text });
      return 'shared';
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') return 'shared';
    }
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return 'downloaded';
}
