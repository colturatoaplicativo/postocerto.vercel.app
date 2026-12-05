/**
 * Security Rules Unit Tests ("Dirty Dozen" Payloads) for /ocorrencias/{ocorrenciaId}.
 * Intended to run against the Firebase Rules Unit Testing emulator suite.
 */
import { describe, it, beforeAll, afterAll, beforeEach } from 'vitest';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { doc, setDoc, getDoc, getDocs, updateDoc, collection, query, where, serverTimestamp } from 'firebase/firestore';
import fs from 'fs';

let testEnv: RulesTestEnvironment;

const baseValidOcorrencia = (userId: string) => ({
  userId,
  protocolo: 'RPO-2026-001',
  tipo: 'R.P.O',
  categoria: 'Iluminação Perimetral',
  criticidade: 'Média',
  status: 'Aberta',
  dataHoraFato: '2026-12-05T02:00',
  dataHoraRegistro: '2026-12-05T02:10',
  local: 'Portaria Norte / Guarita 01',
  turno: 'Noturno (18h-06h)',
  responsavel: 'Carlos Eduardo',
  oQueAconteceu: 'Falha no refletor do portão lateral.',
  possivelRisco: 'Ponto cego na vigilância.',
  oQueFoiFeito: 'Registradas fotos e comunicada manutenção.',
  desfechoPendencias: 'Substituição de lâmpadas.',
  envolvidosPessoas: [],
  envolvidosVeiculos: [],
  midias: [],
  createdAt: serverTimestamp(),
  updatedAt: serverTimestamp(),
});

describe('SentinelLog Firestore Security Rules', () => {
  beforeAll(async () => {
    testEnv = await initializeTestEnvironment({
      projectId: 'gen-lang-client-0973660418',
      firestore: {
        rules: fs.readFileSync('firestore.rules', 'utf8'),
      },
    });
  });

  afterAll(async () => {
    await testEnv.cleanup();
  });

  beforeEach(async () => {
    await testEnv.clearFirestore();
  });

  it('allows verified owner to create, read, update, and list own ocorrencia', async () => {
    const alice = testEnv.authenticatedContext('alice_uid', { email_verified: true });
    const ref = doc(alice.firestore(), 'ocorrencias', 'occ_001');
    await assertSucceeds(setDoc(ref, baseValidOcorrencia('alice_uid')));
    await assertSucceeds(getDoc(ref));
    await assertSucceeds(getDocs(query(collection(alice.firestore(), 'ocorrencias'), where('userId', '==', 'alice_uid'))));
    await assertSucceeds(updateDoc(ref, { status: 'Concluída', updatedAt: serverTimestamp() }));
  });

  it('Dirty 1: blocks unauthenticated create', async () => {
    const unauth = testEnv.unauthenticatedContext();
    await assertFails(setDoc(doc(unauth.firestore(), 'ocorrencias', 'occ_001'), baseValidOcorrencia('alice_uid')));
  });

  it('Dirty 2: blocks unverified email write', async () => {
    const unverified = testEnv.authenticatedContext('alice_uid', { email_verified: false });
    await assertFails(setDoc(doc(unverified.firestore(), 'ocorrencias', 'occ_001'), baseValidOcorrencia('alice_uid')));
  });

  it('Dirty 3: blocks identity spoofing on create', async () => {
    const alice = testEnv.authenticatedContext('alice_uid', { email_verified: true });
    await assertFails(setDoc(doc(alice.firestore(), 'ocorrencias', 'occ_001'), baseValidOcorrencia('bob_uid')));
  });

  it('Dirty 4: blocks cross-tenant get and unfiltered list', async () => {
    const alice = testEnv.authenticatedContext('alice_uid', { email_verified: true });
    const bob = testEnv.authenticatedContext('bob_uid', { email_verified: true });
    await setDoc(doc(alice.firestore(), 'ocorrencias', 'occ_001'), baseValidOcorrencia('alice_uid'));
    await assertFails(getDoc(doc(bob.firestore(), 'ocorrencias', 'occ_001')));
    await assertFails(getDocs(collection(bob.firestore(), 'ocorrencias')));
  });

  it('Dirty 5: blocks shadow/ghost field injection', async () => {
    const alice = testEnv.authenticatedContext('alice_uid', { email_verified: true });
    await assertFails(
      setDoc(doc(alice.firestore(), 'ocorrencias', 'occ_001'), {
        ...baseValidOcorrencia('alice_uid'),
        isAdmin: true,
      }),
    );
  });

  it('Dirty 6: blocks invalid ID poisoning', async () => {
    const alice = testEnv.authenticatedContext('alice_uid', { email_verified: true });
    await assertFails(setDoc(doc(alice.firestore(), 'ocorrencias', 'occ invalid$id'), baseValidOcorrencia('alice_uid')));
  });

  it('Dirty 7: blocks forged client createdAt timestamp', async () => {
    const alice = testEnv.authenticatedContext('alice_uid', { email_verified: true });
    await assertFails(
      setDoc(doc(alice.firestore(), 'ocorrencias', 'occ_001'), {
        ...baseValidOcorrencia('alice_uid'),
        createdAt: new Date('2020-01-01T00:00:00Z'),
      }),
    );
  });

  it('Dirty 8: blocks immutable userId mutation on update', async () => {
    const alice = testEnv.authenticatedContext('alice_uid', { email_verified: true });
    const ref = doc(alice.firestore(), 'ocorrencias', 'occ_001');
    await setDoc(ref, baseValidOcorrencia('alice_uid'));
    await assertFails(updateDoc(ref, { userId: 'bob_uid', updatedAt: serverTimestamp() }));
  });

  it('Dirty 9: blocks invalid tipo or criticidade enum', async () => {
    const alice = testEnv.authenticatedContext('alice_uid', { email_verified: true });
    await assertFails(
      setDoc(doc(alice.firestore(), 'ocorrencias', 'occ_001'), {
        ...baseValidOcorrencia('alice_uid'),
        criticidade: 'Extrema',
      }),
    );
  });

  it('Dirty 10: blocks oversized string overflow (>5000 chars)', async () => {
    const alice = testEnv.authenticatedContext('alice_uid', { email_verified: true });
    await assertFails(
      setDoc(doc(alice.firestore(), 'ocorrencias', 'occ_001'), {
        ...baseValidOcorrencia('alice_uid'),
        oQueAconteceu: 'a'.repeat(5001),
      }),
    );
  });

  it('Dirty 11: blocks array overflow (>30 midias)', async () => {
    const alice = testEnv.authenticatedContext('alice_uid', { email_verified: true });
    const midias = Array.from({ length: 31 }, (_, i) => ({
      id: `m_${i}`,
      url: 'https://example.com/a.jpg',
      storagePath: 'ocorrencias/alice_uid/occ_001/a.jpg',
      tipo: 'foto',
      nomeArquivo: 'a.jpg',
      legenda: '',
    }));
    await assertFails(
      setDoc(doc(alice.firestore(), 'ocorrencias', 'occ_001'), {
        ...baseValidOcorrencia('alice_uid'),
        midias,
      }),
    );
  });

  it('Dirty 12: blocks invalid protocol pattern', async () => {
    const alice = testEnv.authenticatedContext('alice_uid', { email_verified: true });
    await assertFails(
      setDoc(doc(alice.firestore(), 'ocorrencias', 'occ_001'), {
        ...baseValidOcorrencia('alice_uid'),
        protocolo: 'INVALIDO-123',
      }),
    );
  });
});
