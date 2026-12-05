import {
  getMessaging,
  getToken,
  isSupported,
  MessagePayload,
  onMessage,
} from 'firebase/messaging';
import { app } from './firebase';
import { saveFcmDeviceToken } from '../services/alertaService';

export interface PushSetupResult {
  permission: NotificationPermission | 'unsupported';
  fcmToken: string | null;
  fcmSupported: boolean;
  vapidConfigured: boolean;
  message: string;
}

const VAPID_KEY = (import.meta.env.VITE_FIREBASE_VAPID_KEY as string | undefined)?.trim() || '';

function getDeviceLabel(): string {
  if (typeof navigator === 'undefined') return 'Navegador Operacional';
  const ua = navigator.userAgent;
  if (/Android/i.test(ua)) return 'Dispositivo Android (Web Push)';
  if (/iPhone|iPad/i.test(ua)) return 'Dispositivo iOS (Web Push)';
  if (/Edg/i.test(ua)) return 'Microsoft Edge (Desktop)';
  if (/Chrome/i.test(ua)) return 'Google Chrome (Desktop)';
  if (/Firefox/i.test(ua)) return 'Mozilla Firefox (Desktop)';
  return 'Navegador Web';
}

export async function registerSwAndRequestPush(userId: string): Promise<PushSetupResult> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return {
      permission: 'unsupported',
      fcmToken: null,
      fcmSupported: false,
      vapidConfigured: Boolean(VAPID_KEY),
      message: 'Este navegador não suporta a API de Notificações Web.',
    };
  }

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    return {
      permission,
      fcmToken: null,
      fcmSupported: await isSupported().catch(() => false),
      vapidConfigured: Boolean(VAPID_KEY),
      message:
        permission === 'denied'
          ? 'Permissão de notificações bloqueada no navegador. Libere nas configurações do site.'
          : 'Permissão de notificações não foi concedida.',
    };
  }

  let swRegistration: ServiceWorkerRegistration | undefined;
  if ('serviceWorker' in navigator) {
    try {
      swRegistration = await navigator.serviceWorker.register('/firebase-messaging-sw.js');
    } catch (err) {
      console.warn('Falha ao registrar Service Worker do FCM:', err);
    }
  }

  const fcmSupported = await isSupported().catch(() => false);
  if (!fcmSupported) {
    return {
      permission,
      fcmToken: null,
      fcmSupported: false,
      vapidConfigured: Boolean(VAPID_KEY),
      message:
        'Notificações do navegador ativadas. Alertas críticos imediatos funcionarão enquanto o painel estiver aberto.',
    };
  }

  if (!VAPID_KEY) {
    return {
      permission,
      fcmToken: null,
      fcmSupported: true,
      vapidConfigured: false,
      message:
        'Permissão concedida! Alertas imediatos no navegador ativos. Para gerar o token FCM em segundo plano, configure VITE_FIREBASE_VAPID_KEY.',
    };
  }

  try {
    const messaging = getMessaging(app);
    const token = await getToken(messaging, {
      vapidKey: VAPID_KEY,
      serviceWorkerRegistration: swRegistration,
    });

    if (token) {
      await saveFcmDeviceToken(userId, token, getDeviceLabel());
      return {
        permission,
        fcmToken: token,
        fcmSupported: true,
        vapidConfigured: true,
        message: 'Notificações FCM e alertas imediatos ativados com sucesso neste dispositivo.',
      };
    }

    return {
      permission,
      fcmToken: null,
      fcmSupported: true,
      vapidConfigured: true,
      message: 'Não foi possível obter o token FCM do navegador.',
    };
  } catch (err) {
    return {
      permission,
      fcmToken: null,
      fcmSupported: true,
      vapidConfigured: true,
      message: `Notificações locais ativas, mas houve erro ao registrar token FCM: ${(err as Error).message}`,
    };
  }
}

export async function subscribeForegroundFcmMessages(
  onPayload: (payload: MessagePayload) => void,
): Promise<() => void> {
  const supported = await isSupported().catch(() => false);
  if (!supported) return () => {};

  try {
    const messaging = getMessaging(app);
    return onMessage(messaging, (payload) => {
      onPayload(payload);
    });
  } catch {
    return () => {};
  }
}

export async function showImmediateBrowserNotification(params: {
  title: string;
  body: string;
  tag?: string;
}): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission !== 'granted') return false;

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration('/firebase-messaging-sw.js');
      if (reg) {
        await reg.showNotification(params.title, {
          body: params.body,
          tag: params.tag || 'sentinellog-alerta-critico',
          requireInteraction: true,
        });
        return true;
      }
    }

    new Notification(params.title, {
      body: params.body,
      tag: params.tag || 'sentinellog-alerta-critico',
    });
    return true;
  } catch {
    return false;
  }
}
