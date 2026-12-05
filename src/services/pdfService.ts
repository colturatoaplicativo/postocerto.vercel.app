import { jsPDF } from 'jspdf';
import {
  MidiaAnexada,
  Ocorrencia,
  PendingMediaFile,
  TipoOcorrencia,
} from '../types/ocorrencia';

interface PdfInput {
  ocorrencia: Omit<Ocorrencia, 'id'> & { id?: string };
  pendingFiles?: PendingMediaFile[];
}

function formatBrDateTime(isoLocal: string): string {
  if (!isoLocal) return '—';
  const [datePart, timePart] = isoLocal.split('T');
  if (!datePart) return isoLocal;
  const [year, month, day] = datePart.split('-');
  if (!year || !month || !day) return isoLocal;
  return `${day}/${month}/${year}${timePart ? ` às ${timePart.slice(0, 5)}` : ''}`;
}

async function blobToJpegDataUrl(blob: Blob): Promise<{ dataUrl: string; width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      const maxDim = 1200;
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
  try {
    const response = await fetch(url, { mode: 'cors' });
    if (!response.ok) return null;
    const blob = await response.blob();
    return await blobToJpegDataUrl(blob);
  } catch {
    return null;
  }
}

export async function generateOcorrenciaPdfBlob({
  ocorrencia,
  pendingFiles = [],
}: PdfInput): Promise<{ blob: Blob; fileName: string }> {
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

  const isRPO = ocorrencia.tipo === TipoOcorrencia.RPO;
  const fullTitle = isRPO
    ? 'Relatório Preventivo de Ocorrências - R.P.O'
    : 'Relatório de Ocorrências - R.O';

  const ensureSpace = (neededHeight: number) => {
    if (y + neededHeight > pageHeight - 16) {
      doc.addPage();
      y = 16;
    }
  };

  // Cabeçalho institucional limpo e de alto contraste para impressão/leitura
  doc.setFillColor(15, 23, 42); // Slate 900
  doc.rect(margin, y, contentWidth, 22, 'F');

  doc.setTextColor(248, 250, 252);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text(fullTitle, margin + 5, y + 8.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(148, 163, 184);
  doc.text('Registro Operacional de Segurança, Portaria e Controle de Pátio/Balança', margin + 5, y + 14.5);

  doc.setFont('courier', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(56, 189, 248);
  doc.text(ocorrencia.protocolo || 'SEM-PROTOCOLO', pageWidth - margin - 5, y + 10, {
    align: 'right',
  });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(226, 232, 240);
  doc.text(`Criticidade: ${ocorrencia.criticidade}  |  Status: ${ocorrencia.status}`, pageWidth - margin - 5, y + 16, {
    align: 'right',
  });

  y += 27;

  // Bloco de Metadados Gerais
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
    let maxRowHeight = 0;

    const prepared = pairs.map((p) => {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.5);
      const lines = doc.splitTextToSize(p.value || '—', colWidth - 4) as string[];
      const blockHeight = 4.5 + lines.length * 4.2 + 2;
      if (blockHeight > maxRowHeight) maxRowHeight = blockHeight;
      return { ...p, lines };
    });

    ensureSpace(maxRowHeight + 2);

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

    y += maxRowHeight + 1;
    doc.setDrawColor(226, 232, 240);
    doc.line(margin, y - 1, pageWidth - margin, y - 1);
    y += 2;
  };

  drawSectionHeader('1. Dados Gerais e Classificação');
  drawKeyValueRow([
    { label: 'Data e Hora do Fato', value: formatBrDateTime(ocorrencia.dataHoraFato) },
    { label: 'Data e Hora do Registro', value: formatBrDateTime(ocorrencia.dataHoraRegistro) },
    { label: 'Turno', value: ocorrencia.turno || '—' },
  ]);
  drawKeyValueRow([
    { label: 'Local / Setor / Posto', value: ocorrencia.local || '—' },
    { label: 'Responsável pelo Registro', value: ocorrencia.responsavel || '—' },
  ]);
  drawKeyValueRow([
    { label: 'Tipo de Relatório', value: `${ocorrencia.tipo} (${isRPO ? 'Preventivo' : 'Ocorrência'})` },
    { label: 'Categoria', value: ocorrencia.categoria || '—' },
    { label: 'Criticidade / Status', value: `${ocorrencia.criticidade} · ${ocorrencia.status}` },
  ]);

  // Envolvidos e Veículos
  drawSectionHeader('2. Pessoas e Veículos Envolvidos');
  if (ocorrencia.envolvidosPessoas.length === 0 && ocorrencia.envolvidosVeiculos.length === 0) {
    ensureSpace(8);
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(9);
    doc.setTextColor(100, 116, 139);
    doc.text('Nenhuma pessoa ou veículo envolvido informado.', margin + 2, y + 3);
    y += 8;
  } else {
    if (ocorrencia.envolvidosPessoas.length > 0) {
      ensureSpace(8);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(51, 65, 85);
      doc.text('Pessoas Envolvidas:', margin + 1, y + 3);
      y += 5.5;

      ocorrencia.envolvidosPessoas.forEach((p, idx) => {
        const line = `${idx + 1}. ${p.nome} — Vínculo: ${p.vinculo}${p.documentoOuFuncao ? ` — Doc./Função: ${p.documentoOuFuncao}` : ''}`;
        const wrapped = doc.splitTextToSize(line, contentWidth - 4) as string[];
        ensureSpace(wrapped.length * 4.5 + 2);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9);
        doc.setTextColor(15, 23, 42);
        doc.text(wrapped, margin + 3, y + 2.5);
        y += wrapped.length * 4.5 + 1.5;
      });
      y += 2;
    }

    if (ocorrencia.envolvidosVeiculos.length > 0) {
      ensureSpace(8);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(51, 65, 85);
      doc.text('Veículos Envolvidos:', margin + 1, y + 3);
      y += 5.5;

      ocorrencia.envolvidosVeiculos.forEach((v, idx) => {
        const parts = [
          `Placa: ${v.placa}`,
          v.modelo ? `Modelo: ${v.modelo}` : '',
          v.cor ? `Cor: ${v.cor}` : '',
          v.transportadora ? `Transportadora: ${v.transportadora}` : '',
        ].filter(Boolean);
        const line = `${idx + 1}. ${parts.join('  |  ')}`;
        const wrapped = doc.splitTextToSize(line, contentWidth - 4) as string[];
        ensureSpace(wrapped.length * 4.5 + 2);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9);
        doc.setTextColor(15, 23, 42);
        doc.text(wrapped, margin + 3, y + 2.5);
        y += wrapped.length * 4.5 + 1.5;
      });
      y += 2;
    }
  }

  // Relato e Providências
  const drawTextBlock = (heading: string, body: string) => {
    ensureSpace(14);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(30, 41, 59);
    doc.text(heading, margin + 1, y + 3.5);
    y += 6;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    const lines = doc.splitTextToSize(body?.trim() || 'Não informado.', contentWidth - 4) as string[];

    for (const line of lines) {
      ensureSpace(5);
      doc.text(line, margin + 2, y + 2.5);
      y += 4.6;
    }
    y += 4;
  };

  drawSectionHeader('3. Relato Operacional e Providências');
  drawTextBlock(isRPO ? 'O que foi constatado:' : 'O que aconteceu:', ocorrencia.oQueAconteceu);

  if (isRPO) {
    drawTextBlock('Possível risco envolvido:', ocorrencia.possivelRisco);
  }

  drawTextBlock('O que foi feito (Providências adotadas):', ocorrencia.oQueFoiFeito);
  drawTextBlock(
    isRPO ? 'Pendência / Recomendação:' : 'Desfecho / Pendências:',
    ocorrencia.desfechoPendencias,
  );

  // Fotos e Vídeos Anexados
  const savedFotos: MidiaAnexada[] = ocorrencia.midias.filter((m) => m.tipo === 'foto');
  const savedVideos: MidiaAnexada[] = ocorrencia.midias.filter((m) => m.tipo === 'video');
  const pendingFotos = pendingFiles.filter((f) => f.tipo === 'foto');
  const pendingVideos = pendingFiles.filter((f) => f.tipo === 'video');

  if (
    savedFotos.length > 0 ||
    pendingFotos.length > 0 ||
    savedVideos.length > 0 ||
    pendingVideos.length > 0
  ) {
    drawSectionHeader('4. Evidências Fotográficas e Vídeos Anexados');

    // Renderizar Fotos
    const allPhotos: Array<{
      nomeArquivo: string;
      legenda: string;
      url?: string;
      file?: File;
    }> = [
      ...savedFotos.map((f) => ({
        nomeArquivo: f.nomeArquivo,
        legenda: f.legenda,
        url: f.url,
      })),
      ...pendingFotos.map((f) => ({
        nomeArquivo: f.nomeArquivo,
        legenda: f.legenda,
        file: f.file,
      })),
    ];

    if (allPhotos.length > 0) {
      ensureSpace(8);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(30, 41, 59);
      doc.text(`Fotos Anexadas (${allPhotos.length})`, margin + 1, y + 3);
      y += 6;

      for (let i = 0; i < allPhotos.length; i++) {
        const photo = allPhotos[i];
        const loaded = photo.file
          ? await blobToJpegDataUrl(photo.file).catch(() => null)
          : photo.url
            ? await loadImageForPdf(photo.url)
            : null;

        if (loaded) {
          const maxImgW = contentWidth * 0.72;
          const maxImgH = 72;
          const scale = Math.min(maxImgW / loaded.width, maxImgH / loaded.height, 1);
          const renderW = loaded.width * scale;
          const renderH = loaded.height * scale;

          ensureSpace(renderH + 14);
          doc.setDrawColor(203, 213, 225);
          doc.rect(margin + 1, y, renderW + 2, renderH + 2, 'S');
          doc.addImage(loaded.dataUrl, 'JPEG', margin + 2, y + 1, renderW, renderH);
          y += renderH + 5;
        } else {
          ensureSpace(10);
        }

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.5);
        doc.setTextColor(51, 65, 85);
        doc.text(
          `Foto ${i + 1}: ${photo.nomeArquivo}${photo.legenda ? ` — ${photo.legenda}` : ''}`,
          margin + 2,
          y + 2,
        );
        y += 5;

        if (!loaded && photo.url) {
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(7.5);
          doc.setTextColor(2, 132, 199);
          doc.textWithLink('Abrir imagem armazenada', margin + 2, y + 1.5, { url: photo.url });
          y += 5;
        }
        y += 2;
      }
    }

    // Lista/Referência de Vídeos
    const allVideos = [
      ...savedVideos.map((v) => ({
        nomeArquivo: v.nomeArquivo,
        legenda: v.legenda,
        url: v.url,
      })),
      ...pendingVideos.map((v) => ({
        nomeArquivo: v.nomeArquivo,
        legenda: v.legenda,
        url: '',
      })),
    ];

    if (allVideos.length > 0) {
      ensureSpace(12);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(30, 41, 59);
      doc.text(`Vídeos Anexados (${allVideos.length})`, margin + 1, y + 3);
      y += 6;

      allVideos.forEach((vid, idx) => {
        ensureSpace(11);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9);
        doc.setTextColor(15, 23, 42);
        const label = `${idx + 1}. [VÍDEO] ${vid.nomeArquivo}${vid.legenda ? ` — Legenda: ${vid.legenda}` : ''}`;
        const wrapped = doc.splitTextToSize(label, contentWidth - 4) as string[];
        doc.text(wrapped, margin + 2, y + 2.5);
        y += wrapped.length * 4.5 + 1;

        if (vid.url) {
          doc.setFontSize(8);
          doc.setTextColor(2, 132, 199);
          doc.textWithLink('Acessar vídeo no armazenamento', margin + 5, y + 1.5, { url: vid.url });
          y += 5;
        }
      });
    }
  }

  // Rodapé com paginação em todas as páginas
  const totalPages = doc.getNumberOfPages();
  const generatedLabel = `Gerado em ${new Date().toLocaleString('pt-BR')} · Protocolo ${ocorrencia.protocolo}`;
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(226, 232, 240);
    doc.line(margin, pageHeight - 12, pageWidth - margin, pageHeight - 12);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(generatedLabel, margin, pageHeight - 7);
    doc.text(`Página ${p} de ${totalPages}`, pageWidth - margin, pageHeight - 7, {
      align: 'right',
    });
  }

  const safeProtocolo = (ocorrencia.protocolo || 'ocorrencia').replace(/[^a-zA-Z0-9_-]/g, '_');
  const fileName = `${safeProtocolo}.pdf`;
  const blob = doc.output('blob');
  return { blob, fileName };
}

export function triggerPdfDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function shareOcorrenciaPdf(
  blob: Blob,
  fileName: string,
  ocorrencia: Pick<Ocorrencia, 'protocolo' | 'tipo' | 'local' | 'criticidade' | 'responsavel'>,
): Promise<'shared' | 'downloaded'> {
  const file = new File([blob], fileName, { type: 'application/pdf' });
  const title = `${ocorrencia.tipo} ${ocorrencia.protocolo}`;
  const text = `${ocorrencia.tipo === TipoOcorrencia.RPO ? 'Relatório Preventivo de Ocorrências' : 'Relatório de Ocorrências'} · Protocolo ${ocorrencia.protocolo} · Local: ${ocorrencia.local || 'N/I'} · Criticidade: ${ocorrencia.criticidade}`;

  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    const canShareFiles =
      typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] });

    if (canShareFiles) {
      try {
        await navigator.share({
          title,
          text,
          files: [file],
        });
        return 'shared';
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') {
          return 'shared';
        }
      }
    }
  }

  triggerPdfDownload(blob, fileName);
  return 'downloaded';
}
