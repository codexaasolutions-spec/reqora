import api from './api';

// Browser push for this device: register the service worker, ask permission, subscribe with the server's key.
const supported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const toBytes = (b64) => {
  const s = atob((b64 + '='.repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
};
export async function pushStatus() {
  if (!supported()) return 'unsupported';
  const reg = await navigator.serviceWorker.getRegistration('/');
  const sub = await reg?.pushManager.getSubscription();
  return sub ? 'on' : 'off';
}
export async function enablePush() {
  if (!supported()) throw new Error('This browser does not support push notifications.');
  const { data } = await api.get('/notifications/push/key');
  if (!data.publicKey) throw new Error('Push notifications have not been turned on by the admin yet.');
  if ((await window.Notification.requestPermission()) !== 'granted') throw new Error('Notifications are blocked for this site in your browser settings.');
  const reg = await navigator.serviceWorker.register('/sw.js');
  await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toBytes(data.publicKey) });
  await api.post('/notifications/push/subscribe', { subscription: sub.toJSON() });
}
export async function disablePush() {
  const reg = await navigator.serviceWorker.getRegistration('/');
  const sub = await reg?.pushManager.getSubscription();
  if (!sub) return;
  await api.post('/notifications/push/unsubscribe', { endpoint: sub.endpoint }).catch(() => {});
  await sub.unsubscribe();
}
