import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Unsubscribe,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  deleteObject,
  getDownloadURL,
  ref,
  uploadBytesResumable,
} from 'firebase/storage';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
  storage,
} from '../lib/firebase';
import {
  CHECKLIST_LIMITS,
  ChecklistFoto,
  ChecklistFormHeader,
  ChecklistOcorrenciaItem,
  ChecklistRonda,
  ConferenciaInicial,
  PendingChecklistFoto,
} from '../types/checklist';

const COLLECTION_NAME = 'checklists';

function sanitizeFileName(name: string): string {
  const cleaned = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9._-]/g, '_');
  return cleaned.slice(0, 120) || 'foto.jpg';
}

export function getTodayDateInput(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function getCurrentTimeInput(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(now.getHours())}:${pad(now.getMinutes())}`;
}

export async function uploadChecklistPhoto(
  userId: string,
  checklistId: string,
  pending: PendingChecklistFoto,
  onProgress?: (percent: number) => void,
): Promise<ChecklistFoto> {
  const safeName = `${Date.now()}_${sanitizeFileName(pending.nomeArquivo)}`;
  const storagePath = `checklists/${userId}/${checklistId}/${safeName}`;
  const storageRef = ref(storage, storagePath);

  return new Promise((resolve, reject) => {
    const task = uploadBytesResumable(storageRef, pending.file, {
      contentType: pending.file.type || 'image/jpeg',
    });

    task.on(
      'state_changed',
      (snapshot) => {
        if (snapshot.totalBytes > 0 && onProgress) {
          onProgress(Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100));
        }
      },
      (err) => reject(err),
      async () => {
        try {
          const url = await getDownloadURL(task.snapshot.ref);
          resolve({
            id: pending.id,
            url,
            storagePath,
            nomeArquivo: (pending.nomeArquivo.trim() || 'foto.jpg').slice(0, CHECKLIST_LIMITS.nomeArquivoMax),
            legenda: pending.legenda.trim().slice(0, CHECKLIST_LIMITS.legendaMax),
          });
        } catch (err) {
          reject(err);
        }
      },
    );
  });
}

export async function uploadConferenciaPhoto(
  userId: string,
  checklistId: string,
  itemKey: string,
  file: File,
): Promise<{ url: string; storagePath: string }> {
  const safeName = `${Date.now()}_inspecao_${itemKey}_${sanitizeFileName(file.name)}`;
  const storagePath = `checklists/${userId}/${checklistId}/${safeName}`;
  const storageRef = ref(storage, storagePath);
  const task = await uploadBytesResumable(storageRef, file, {
    contentType: file.type || 'image/jpeg',
  });
  const url = await getDownloadURL(task.ref);
  return { url, storagePath };
}

export async function deleteChecklistStorageFile(storagePath: string): Promise<void> {
  if (!storagePath) return;
  try {
    await deleteObject(ref(storage, storagePath));
  } catch (error: unknown) {
    const code = (error as { code?: string })?.code;
    if (code === 'storage/object-not-found') return;
    throw error;
  }
}

function sanitizeConferencia(conf: ConferenciaInicial): ConferenciaInicial {
  const clean = (item?: ConferenciaInicial[keyof ConferenciaInicial]) => ({
    status: item?.status === 'Atencao' || item?.status === 'Critico' ? item.status : ('OK' as const),
    observacao: (item?.observacao || '').trim().slice(0, CHECKLIST_LIMITS.conferenciaObsMax),
    fotoUrl: (item?.fotoUrl || '').slice(0, 2000),
    storagePath: (item?.storagePath || '').slice(0, 500),
  });
  return {
    pneus: clean(conf?.pneus),
    iluminacao: clean(conf?.iluminacao),
    freios: clean(conf?.freios),
    oleoAgua: clean(conf?.oleoAgua),
    documentacao: clean(conf?.documentacao),
  };
}

function sanitizeOcorrencias(ocorrencias: ChecklistOcorrenciaItem[]): ChecklistOcorrenciaItem[] {
  return ocorrencias.slice(0, CHECKLIST_LIMITS.ocorrenciasMax).map((o, idx) => ({
    id: (o.id || `oc_${Date.now()}_${idx}`).slice(0, 64),
    hora: /^[0-9]{2}:[0-9]{2}$/.test(o.hora) ? o.hora : getCurrentTimeInput(),
    observacao: (o.observacao || '').trim().slice(0, CHECKLIST_LIMITS.ocorrenciaObsMax) || 'Sem observação',
    fotos: (Array.isArray(o.fotos) ? o.fotos : [])
      .slice(0, CHECKLIST_LIMITS.fotosPorOcorrenciaMax)
      .filter((f) => Boolean(f?.url && f?.storagePath))
      .map((f, fIdx) => ({
        id: (f.id || `cf_${Date.now()}_${fIdx}`).slice(0, 64),
        url: f.url.slice(0, 2000),
        storagePath: f.storagePath.slice(0, 500),
        nomeArquivo: ((f.nomeArquivo || '').trim() || 'foto.jpg').slice(0, CHECKLIST_LIMITS.nomeArquivoMax),
        legenda: (f.legenda || '').trim().slice(0, CHECKLIST_LIMITS.legendaMax),
      })),
  }));
}

function sanitizeHeaderPayload(form: ChecklistFormHeader, allowFallbackPlaca = false) {
  const kmInicialNum = form.kmInicial.trim() === '' ? 0 : Number(form.kmInicial);
  if (Number.isNaN(kmInicialNum) || kmInicialNum < 0 || kmInicialNum > CHECKLIST_LIMITS.kmMax) {
    throw new Error('Informe um Km inicial válido (0 a 9.999.999).');
  }

  let kmFinalNum: number | null = null;
  let totalUtilizado: number | null = null;
  if (form.kmFinal.trim() !== '') {
    kmFinalNum = Number(form.kmFinal);
    if (Number.isNaN(kmFinalNum) || kmFinalNum < 0 || kmFinalNum > CHECKLIST_LIMITS.kmMax) {
      throw new Error('Informe um Km final válido.');
    }
    if (kmFinalNum < kmInicialNum) {
      throw new Error('O Km final não pode ser menor que o Km inicial.');
    }
    totalUtilizado = Number((kmFinalNum - kmInicialNum).toFixed(2));
  }

  const rawPlaca = form.placa.trim().toUpperCase().slice(0, CHECKLIST_LIMITS.placaMax);
  const placa = rawPlaca.length === 0 && allowFallbackPlaca ? 'SEM-PLACA' : rawPlaca;
  if (placa.length < 3) {
    throw new Error('Informe a placa do veículo de ronda (mínimo 3 caracteres).');
  }

  const postoTrabalho = form.postoTrabalho.trim().slice(0, CHECKLIST_LIMITS.postoMax);
  if (!postoTrabalho) {
    throw new Error('Informe o posto de trabalho.');
  }

  const condutorNome = form.condutorNome.trim().slice(0, CHECKLIST_LIMITS.condutorMax);
  if (!condutorNome) {
    throw new Error('Informe o nome do condutor/responsável.');
  }

  if (!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(form.data)) {
    throw new Error('Informe uma data válida.');
  }
  if (!/^[0-9]{2}:[0-9]{2}$/.test(form.horaInicio) || !/^[0-9]{2}:[0-9]{2}$/.test(form.horaTermino)) {
    throw new Error('Informe os horários de início e término do turno no formato HH:MM.');
  }

  return {
    data: form.data,
    turno: {
      tipo: form.turnoTipo,
      horaInicio: form.horaInicio,
      horaTermino: form.horaTermino,
    },
    postoTrabalho,
    condutor: {
      nome: condutorNome,
    },
    veiculo: {
      placa,
      kmInicial: kmInicialNum,
      kmFinal: kmFinalNum,
      totalUtilizado,
    },
    conferenciaInicial: sanitizeConferencia(form.conferenciaInicial),
  };
}

export function subscribeChecklists(
  uid: string,
  onData: (items: ChecklistRonda[]) => void,
  onError: (err: Error) => void,
): Unsubscribe {
  const q = query(
    collection(db, COLLECTION_NAME),
    where('userId', '==', uid),
    limit(100),
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const list: ChecklistRonda[] = snapshot.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          id: docSnap.id,
          userId: d.userId ?? uid,
          status: d.status ?? 'em_andamento',
          data: d.data ?? '',
          turno: d.turno ?? { tipo: 'Noturno', horaInicio: '18:00', horaTermino: '06:00' },
          postoTrabalho: d.postoTrabalho ?? '',
          condutor: d.condutor ?? { nome: '' },
          veiculo: d.veiculo ?? { placa: '', kmInicial: 0, kmFinal: null, totalUtilizado: null },
          conferenciaInicial: d.conferenciaInicial,
          ocorrencias: Array.isArray(d.ocorrencias) ? d.ocorrencias : [],
          createdAt: d.createdAt ?? null,
          updatedAt: d.updatedAt ?? null,
        } as ChecklistRonda;
      });

      list.sort((a, b) => {
        if (a.status !== b.status) {
          return a.status === 'em_andamento' ? -1 : 1;
        }
        return (b.data || '').localeCompare(a.data || '');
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

export async function createChecklistRonda(
  form: ChecklistFormHeader,
  initialOcorrencias: ChecklistOcorrenciaItem[] = [],
  existingChecklistId?: string,
  initialStatus: 'em_andamento' | 'finalizado' = 'em_andamento',
): Promise<ChecklistRonda> {
  const user = auth.currentUser;
  if (!user) throw new Error('Usuário não autenticado.');

  const docRef = existingChecklistId
    ? doc(db, COLLECTION_NAME, existingChecklistId)
    : doc(collection(db, COLLECTION_NAME));
  const sanitized = sanitizeHeaderPayload(form, initialStatus === 'finalizado');

  const cleanOcorrencias = sanitizeOcorrencias(initialOcorrencias);

  try {
    await setDoc(docRef, {
      userId: user.uid,
      status: initialStatus,
      ...sanitized,
      ocorrencias: cleanOcorrencias,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `${COLLECTION_NAME}/${docRef.id}`);
  }

  return {
    id: docRef.id,
    userId: user.uid,
    status: initialStatus,
    ...sanitized,
    ocorrencias: cleanOcorrencias,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
}

export function preGenerateChecklistId(): string {
  return doc(collection(db, COLLECTION_NAME)).id;
}

export async function updateChecklistHeader(
  checklistId: string,
  form: ChecklistFormHeader,
  ocorrencias: ChecklistOcorrenciaItem[],
): Promise<void> {
  const sanitized = sanitizeHeaderPayload(form);
  const cleanOcorrencias = sanitizeOcorrencias(ocorrencias);

  try {
    await updateDoc(doc(db, COLLECTION_NAME, checklistId), {
      ...sanitized,
      ocorrencias: cleanOcorrencias,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `${COLLECTION_NAME}/${checklistId}`);
  }
}

export async function saveChecklistOcorrenciasList(
  checklistId: string,
  ocorrencias: ChecklistOcorrenciaItem[],
): Promise<void> {
  const cleanOcorrencias = sanitizeOcorrencias(ocorrencias);

  try {
    await updateDoc(doc(db, COLLECTION_NAME, checklistId), {
      ocorrencias: cleanOcorrencias,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `${COLLECTION_NAME}/${checklistId}`);
  }
}

export async function finalizeChecklistRonda(
  checklistId: string,
  form: ChecklistFormHeader,
  ocorrencias: ChecklistOcorrenciaItem[],
): Promise<void> {
  const sanitized = sanitizeHeaderPayload(form, true);
  const cleanOcorrencias = sanitizeOcorrencias(ocorrencias);

  try {
    await updateDoc(doc(db, COLLECTION_NAME, checklistId), {
      ...sanitized,
      ocorrencias: cleanOcorrencias,
      status: 'finalizado',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `${COLLECTION_NAME}/${checklistId}`);
  }
}

export async function deleteChecklistAndMedia(checklist: ChecklistRonda): Promise<void> {
  const storagePaths: string[] = [];

  Object.values(checklist.conferenciaInicial).forEach((item) => {
    if (item?.storagePath) storagePaths.push(item.storagePath);
  });

  checklist.ocorrencias.forEach((occ) => {
    occ.fotos.forEach((f) => {
      if (f.storagePath) storagePaths.push(f.storagePath);
    });
  });

  if (storagePaths.length > 0) {
    await Promise.allSettled(storagePaths.map((p) => deleteChecklistStorageFile(p)));
  }

  try {
    await deleteDoc(doc(db, COLLECTION_NAME, checklist.id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `${COLLECTION_NAME}/${checklist.id}`);
  }
}
