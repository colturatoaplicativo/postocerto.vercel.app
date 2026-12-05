import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  Unsubscribe,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { TipoOcorrencia } from '../types/ocorrencia';

export type CanalAlerta = 'FCM' | 'Navegador' | 'FCM+Navegador';

export interface AlertaSupervisao {
  id: string;
  userId: string;
  ocorrenciaId: string;
  protocolo: string;
  tipo: TipoOcorrencia;
  categoria: string;
  local: string;
  responsavel: string;
  resumo: string;
  criticidade: 'Crítica';
  lido: boolean;
  canal: CanalAlerta;
  createdAt?: Timestamp | Date | null;
  updatedAt?: Timestamp | Date | null;
}

export interface FcmTokenRecord {
  id: string;
  userId: string;
  token: string;
  dispositivo: string;
  ativo: boolean;
  createdAt?: Timestamp | Date | null;
  updatedAt?: Timestamp | Date | null;
}

const ALERTAS_COLLECTION = 'alertas';
const TOKENS_COLLECTION = 'fcmTokens';

export function subscribeAlertas(
  uid: string,
  onData: (items: AlertaSupervisao[]) => void,
  onError: (err: Error) => void,
): Unsubscribe {
  const q = query(
    collection(db, ALERTAS_COLLECTION),
    where('userId', '==', uid),
    limit(50),
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const list: AlertaSupervisao[] = snapshot.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          id: docSnap.id,
          userId: d.userId ?? uid,
          ocorrenciaId: d.ocorrenciaId ?? '',
          protocolo: d.protocolo ?? '',
          tipo: d.tipo ?? TipoOcorrencia.RO,
          categoria: d.categoria ?? '',
          local: d.local ?? '',
          responsavel: d.responsavel ?? '',
          resumo: d.resumo ?? '',
          criticidade: 'Crítica',
          lido: Boolean(d.lido),
          canal: d.canal ?? 'Navegador',
          createdAt: d.createdAt ?? null,
          updatedAt: d.updatedAt ?? null,
        };
      });

      list.sort((a, b) => {
        const msA =
          a.createdAt instanceof Timestamp
            ? a.createdAt.toMillis()
            : a.createdAt instanceof Date
              ? a.createdAt.getTime()
              : 0;
        const msB =
          b.createdAt instanceof Timestamp
            ? b.createdAt.toMillis()
            : b.createdAt instanceof Date
              ? b.createdAt.getTime()
              : 0;
        return msB - msA;
      });

      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, ALERTAS_COLLECTION);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    },
  );
}

export async function markAlertaAsLido(alertaId: string): Promise<void> {
  try {
    await updateDoc(doc(db, ALERTAS_COLLECTION, alertaId), {
      lido: true,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `${ALERTAS_COLLECTION}/${alertaId}`);
  }
}

export async function markAllAlertasAsLido(alertas: AlertaSupervisao[]): Promise<void> {
  const unread = alertas.filter((a) => !a.lido);
  if (unread.length === 0) return;

  const batch = writeBatch(db);
  unread.forEach((a) => {
    batch.update(doc(db, ALERTAS_COLLECTION, a.id), {
      lido: true,
      updatedAt: serverTimestamp(),
    });
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, ALERTAS_COLLECTION);
  }
}

export async function deleteAlerta(alertaId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, ALERTAS_COLLECTION, alertaId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `${ALERTAS_COLLECTION}/${alertaId}`);
  }
}

export function subscribeFcmTokens(
  uid: string,
  onData: (items: FcmTokenRecord[]) => void,
  onError: (err: Error) => void,
): Unsubscribe {
  const q = query(
    collection(db, TOKENS_COLLECTION),
    where('userId', '==', uid),
    limit(20),
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items: FcmTokenRecord[] = snapshot.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          id: docSnap.id,
          userId: d.userId ?? uid,
          token: d.token ?? '',
          dispositivo: d.dispositivo ?? 'Navegador Web',
          ativo: Boolean(d.ativo),
          createdAt: d.createdAt ?? null,
          updatedAt: d.updatedAt ?? null,
        };
      });
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, TOKENS_COLLECTION);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    },
  );
}

function hashTokenToId(token: string): string {
  let hash = 2166136261;
  for (let i = 0; i < token.length; i++) {
    hash ^= token.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `fcm_${(hash >>> 0).toString(16)}`;
}

export async function saveFcmDeviceToken(
  userId: string,
  token: string,
  dispositivo: string,
): Promise<string> {
  const docId = hashTokenToId(token);
  const path = `${TOKENS_COLLECTION}/${docId}`;
  try {
    await setDoc(doc(db, TOKENS_COLLECTION, docId), {
      userId,
      token: token.slice(0, 512),
      dispositivo: dispositivo.slice(0, 160),
      ativo: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return docId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function removeFcmDeviceToken(tokenId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, TOKENS_COLLECTION, tokenId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `${TOKENS_COLLECTION}/${tokenId}`);
  }
}
