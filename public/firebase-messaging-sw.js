/* eslint-disable no-undef */
importScripts('https://www.gstatic.com/firebasejs/13.4.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/13.4.0/firebase-messaging-compat.js');

firebase.initializeApp({
  apiKey: 'AIzaSyDnsTtAGPr17fB4NjK2fblAGgmGQDv10SQ',
  authDomain: 'gen-lang-client-0973660418.firebaseapp.com',
  projectId: 'gen-lang-client-0973660418',
  storageBucket: 'gen-lang-client-0973660418.firebasestorage.app',
  messagingSenderId: '35812794982',
  appId: '1:35812794982:web:ef10a65d81ffee89ecc3a7',
});

const messaging = firebase.messaging();

messaging.onBackgroundMessage((payload) => {
  const title = payload?.notification?.title || 'Alerta Crítico de Ocorrência';
  const body =
    payload?.notification?.body ||
    'Uma nova ocorrência com criticidade Crítica foi registrada para a supervisão.';
  const data = payload?.data || {};

  self.registration.showNotification(title, {
    body,
    tag: data.protocolo || 'sentinellog-alerta-critico',
    requireInteraction: true,
    vibrate: [250, 120, 250],
    data,
  });
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = '/';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    }),
  );
});
