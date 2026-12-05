import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  deleteDoc,
  where,
  writeBatch,
  Unsubscribe,
} from 'firebase/firestore';
import {
  auth,
  db,
  deleteOcorrenciaMedia,
  handleFirestoreError,
  OperationType,
  uploadOcorrenciaMedia,
} from '../lib/firebase';
import {
  BLUEPRINT_LIMITS,
  BLUEPRINT_PATTERNS,
  Criticidade,
  MidiaAnexada,
  Ocorrencia,
  OcorrenciaFormData,
  PendingMediaFile,
  PessoaEnvolvida,
  TipoOcorrencia,
  VeiculoEnvolvido,
} from '../types/ocorrencia';

const COLLECTION_NAME = 'ocorrencias';

export function generateNextProtocolo(
  existingOcorrencias: Ocorrencia[],
  tipo: TipoOcorrencia,
): string {
  const year = new Date().getFullYear();
  const prefix = tipo === TipoOcorrencia.RPO ? 'RPO' : 'RO';
  const pattern = new RegExp(`^${prefix}-${year}-(\\d+)$`);

  let maxSeq = 0;
  for (const occ of existingOcorrencias) {
    const match = occ.protocolo.match(pattern);
    if (match) {
      const seq = parseInt(match[1], 10);
      if (!Number.isNaN(seq) && seq > maxSeq) {
        maxSeq = seq;
      }
    }
  }

  const nextSeq = String(maxSeq + 1).padStart(3, '0');
  return `${prefix}-${year}-${nextSeq}`;
}

export function formatDateTimeLocalInput(date: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function sanitizeFormData(
  form: OcorrenciaFormData,
  userId: string,
  midias: MidiaAnexada[],
): Omit<Ocorrencia, 'id' | 'createdAt' | 'updatedAt'> {
  if (!BLUEPRINT_PATTERNS.userId.test(userId) || userId.length > BLUEPRINT_LIMITS.userIdMax) {
    throw new Error('Identificador de usuário inválido.');
  }

  const protocolo = form.protocolo.trim().toUpperCase();
  if (!BLUEPRINT_PATTERNS.protocolo.test(protocolo)) {
    throw new Error('Protocolo deve seguir o formato RPO-AAAA-NNN ou RO-AAAA-NNN.');
  }

  const pessoas: PessoaEnvolvida[] = form.envolvidosPessoas
    .filter((p) => p.nome.trim().length > 0)
    .slice(0, BLUEPRINT_LIMITS.pessoasMax)
    .map((p) => ({
      id: p.id.slice(0, 64),
      nome: p.nome.trim().slice(0, BLUEPRINT_LIMITS.pessoaNomeMax),
      documentoOuFuncao: p.documentoOuFuncao.trim().slice(0, BLUEPRINT_LIMITS.pessoaDocMax),
      vinculo: p.vinculo,
    }));

  const veiculos: VeiculoEnvolvido[] = form.envolvidosVeiculos
    .filter((v) => v.placa.trim().length > 0)
    .slice(0, BLUEPRINT_LIMITS.veiculosMax)
    .map((v) => ({
      id: v.id.slice(0, 64),
      placa: v.placa.trim().toUpperCase().slice(0, BLUEPRINT_LIMITS.veiculoPlacaMax),
      modelo: v.modelo.trim().slice(0, BLUEPRINT_LIMITS.veiculoModeloMax),
      cor: v.cor.trim().slice(0, BLUEPRINT_LIMITS.veiculoCorMax),
      transportadora: v.transportadora.trim().slice(0, BLUEPRINT_LIMITS.veiculoTransportadoraMax),
    }));

  const cleanMidias: MidiaAnexada[] = midias
    .slice(0, BLUEPRINT_LIMITS.midiasMax)
    .map((m) => ({
      id: m.id.slice(0, 64),
      url: m.url.slice(0, 2000),
      storagePath: m.storagePath.slice(0, 500),
      tipo: m.tipo,
      nomeArquivo: m.nomeArquivo.slice(0, BLUEPRINT_LIMITS.nomeArquivoMax),
      legenda: m.legenda.trim().slice(0, BLUEPRINT_LIMITS.legendaMax),
    }));

  return {
    userId,
    protocolo,
    tipo: form.tipo,
    categoria: form.categoria.trim().slice(0, BLUEPRINT_LIMITS.categoriaMax),
    criticidade: form.criticidade,
    status: form.status,
    dataHoraFato: form.dataHoraFato.trim().slice(0, 32),
    dataHoraRegistro: form.dataHoraRegistro.trim().slice(0, 32),
    local: form.local.trim().slice(0, BLUEPRINT_LIMITS.localMax),
    turno: form.turno.trim().slice(0, BLUEPRINT_LIMITS.turnoMax),
    responsavel: form.responsavel.trim().slice(0, BLUEPRINT_LIMITS.responsavelMax),
    oQueAconteceu: form.oQueAconteceu.trim().slice(0, BLUEPRINT_LIMITS.oQueAconteceuMax),
    possivelRisco:
      form.tipo === TipoOcorrencia.RPO
        ? form.possivelRisco.trim().slice(0, BLUEPRINT_LIMITS.possivelRiscoMax)
        : '',
    oQueFoiFeito: form.oQueFoiFeito.trim().slice(0, BLUEPRINT_LIMITS.oQueFoiFeitoMax),
    desfechoPendencias: form.desfechoPendencias.trim().slice(0, BLUEPRINT_LIMITS.desfechoPendenciasMax),
    envolvidosPessoas: pessoas,
    envolvidosVeiculos: veiculos,
    midias: cleanMidias,
  };
}

export function subscribeOcorrencias(
  uid: string,
  onData: (items: Ocorrencia[]) => void,
  onError: (err: Error) => void,
): Unsubscribe {
  const q = query(
    collection(db, COLLECTION_NAME),
    where('userId', '==', uid),
    limit(200),
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const list: Ocorrencia[] = snapshot.docs.map((docSnap) => {
        const data = docSnap.data();
        return {
          id: docSnap.id,
          userId: data.userId ?? uid,
          protocolo: data.protocolo ?? '',
          tipo: data.tipo ?? TipoOcorrencia.RPO,
          categoria: data.categoria ?? '',
          criticidade: data.criticidade,
          status: data.status,
          dataHoraFato: data.dataHoraFato ?? '',
          dataHoraRegistro: data.dataHoraRegistro ?? '',
          local: data.local ?? '',
          turno: data.turno ?? '',
          responsavel: data.responsavel ?? '',
          oQueAconteceu: data.oQueAconteceu ?? '',
          possivelRisco: data.possivelRisco ?? '',
          oQueFoiFeito: data.oQueFoiFeito ?? '',
          desfechoPendencias: data.desfechoPendencias ?? '',
          envolvidosPessoas: Array.isArray(data.envolvidosPessoas) ? data.envolvidosPessoas : [],
          envolvidosVeiculos: Array.isArray(data.envolvidosVeiculos) ? data.envolvidosVeiculos : [],
          midias: Array.isArray(data.midias) ? data.midias : [],
          createdAt: data.createdAt ?? null,
          updatedAt: data.updatedAt ?? null,
        } as Ocorrencia;
      });

      // Ordenação decrescente por dataHoraRegistro / createdAt
      list.sort((a, b) => {
        const dateA = a.dataHoraRegistro || a.dataHoraFato || '';
        const dateB = b.dataHoraRegistro || b.dataHoraFato || '';
        return dateB.localeCompare(dateA);
      });

      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, COLLECTION_NAME);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    },
  );
}

export async function createOcorrenciaWithMedia(
  form: OcorrenciaFormData,
  pendingFiles: PendingMediaFile[],
  onUploadProgress?: (fileIndex: number, total: number, percent: number) => void,
): Promise<Ocorrencia> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Usuário não autenticado.');
  }

  const newDocRef = doc(collection(db, COLLECTION_NAME));
  const ocorrenciaId = newDocRef.id;

  const uploadedMidias: MidiaAnexada[] = [];
  for (let i = 0; i < pendingFiles.length; i++) {
    const fileItem = pendingFiles[i];
    const uploaded = await uploadOcorrenciaMedia(user.uid, ocorrenciaId, fileItem, (pct) => {
      onUploadProgress?.(i, pendingFiles.length, pct);
    });
    uploadedMidias.push(uploaded);
  }

  const allMidias = [...form.midias, ...uploadedMidias];
  const payload = sanitizeFormData(form, user.uid, allMidias);

  const batch = writeBatch(db);
  batch.set(newDocRef, {
    ...payload,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  if (payload.criticidade === Criticidade.CRITICA) {
    const alertaRef = doc(collection(db, 'alertas'));
    const resumoBase = `${payload.tipo} ${payload.protocolo} · ${payload.local}: ${payload.oQueAconteceu}`;
    const hasFcmSw =
      typeof navigator !== 'undefined' &&
      'serviceWorker' in navigator &&
      Boolean(import.meta.env.VITE_FIREBASE_VAPID_KEY);

    batch.set(alertaRef, {
      userId: user.uid,
      ocorrenciaId,
      protocolo: payload.protocolo,
      tipo: payload.tipo,
      categoria: payload.categoria,
      local: payload.local,
      responsavel: payload.responsavel,
      resumo: resumoBase.slice(0, 490),
      criticidade: 'Crítica',
      lido: false,
      canal: hasFcmSw ? 'FCM+Navegador' : 'Navegador',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `${COLLECTION_NAME}/${ocorrenciaId}`);
  }

  return {
    id: ocorrenciaId,
    ...payload,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
}

export async function updateOcorrenciaWithMedia(
  ocorrenciaId: string,
  form: OcorrenciaFormData,
  pendingFiles: PendingMediaFile[],
  removedMidias: MidiaAnexada[],
  onUploadProgress?: (fileIndex: number, total: number, percent: number) => void,
): Promise<Ocorrencia> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Usuário não autenticado.');
  }

  // Upload das novas mídias
  const uploadedMidias: MidiaAnexada[] = [];
  for (let i = 0; i < pendingFiles.length; i++) {
    const fileItem = pendingFiles[i];
    const uploaded = await uploadOcorrenciaMedia(user.uid, ocorrenciaId, fileItem, (pct) => {
      onUploadProgress?.(i, pendingFiles.length, pct);
    });
    uploadedMidias.push(uploaded);
  }

  const allMidias = [...form.midias, ...uploadedMidias];
  const payload = sanitizeFormData(form, user.uid, allMidias);

  try {
    await updateDoc(doc(db, COLLECTION_NAME, ocorrenciaId), {
      protocolo: payload.protocolo,
      tipo: payload.tipo,
      categoria: payload.categoria,
      criticidade: payload.criticidade,
      status: payload.status,
      dataHoraFato: payload.dataHoraFato,
      dataHoraRegistro: payload.dataHoraRegistro,
      local: payload.local,
      turno: payload.turno,
      responsavel: payload.responsavel,
      oQueAconteceu: payload.oQueAconteceu,
      possivelRisco: payload.possivelRisco,
      oQueFoiFeito: payload.oQueFoiFeito,
      desfechoPendencias: payload.desfechoPendencias,
      envolvidosPessoas: payload.envolvidosPessoas,
      envolvidosVeiculos: payload.envolvidosVeiculos,
      midias: payload.midias,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `${COLLECTION_NAME}/${ocorrenciaId}`);
  }

  // Remove arquivos excluídos do Firebase Storage após sucesso no Firestore
  if (removedMidias.length > 0) {
    await Promise.allSettled(removedMidias.map((m) => deleteOcorrenciaMedia(m.storagePath)));
  }

  return {
    id: ocorrenciaId,
    ...payload,
    updatedAt: new Date(),
  };
}

export async function removeMediaFromExistingOcorrencia(
  ocorrencia: Ocorrencia,
  mediaToDelete: MidiaAnexada,
): Promise<MidiaAnexada[]> {
  const updatedMidias = ocorrencia.midias.filter((m) => m.id !== mediaToDelete.id);

  try {
    await updateDoc(doc(db, COLLECTION_NAME, ocorrencia.id), {
      midias: updatedMidias,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `${COLLECTION_NAME}/${ocorrencia.id}`);
  }

  await deleteOcorrenciaMedia(mediaToDelete.storagePath);
  return updatedMidias;
}

export async function deleteOcorrenciaAndMedia(ocorrencia: Ocorrencia): Promise<void> {
  if (ocorrencia.midias.length > 0) {
    await Promise.allSettled(ocorrencia.midias.map((m) => deleteOcorrenciaMedia(m.storagePath)));
  }

  try {
    await deleteDoc(doc(db, COLLECTION_NAME, ocorrencia.id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `${COLLECTION_NAME}/${ocorrencia.id}`);
  }
}
