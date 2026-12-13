import nodemailer from 'nodemailer';
import mongoose from 'mongoose';
import { Setting } from '../models/index.js';
import { env } from '../config/env.js';
import { encrypt, decrypt } from './ai-settings.js';

// Email notifications through any SMTP server (Gmail app password, Brevo, Outlook, Zoho...), configured in
// Admin -> Settings -> Email. The SMTP password is encrypted in Mongo and never sent to the browser.
const KEY = 'email';
let cache = { at: 0, value: undefined };
export const clearEmailCache = () => { cache = { at: 0, value: undefined }; };

export async function getStoredEmail() {
  if (mongoose.connection.readyState !== 1) return null;
  return (await Setting.findOne({ key: KEY }).lean())?.value || null;
}
async function emailConfig() {
  if (cache.value !== undefined && Date.now() - cache.at < 30000) return cache.value;
  let value = null;
  try {
    const v = await getStoredEmail();
    if (v?.enabled && v.host && v.from) value = { ...v, pass: v.passEnc ? decrypt(v.passEnc) : '' };
  } catch { value = null; }
  cache = { at: Date.now(), value };
  return value;
}

export function publicEmailView(v) {
  return { enabled: !!v?.enabled, host: v?.host || '', port: v?.port || 587, secure: !!v?.secure, user: v?.user || '', from: v?.from || '', siteUrl: v?.siteUrl || '', hasPassword: !!v?.passEnc };
}
export function validateEmailInput(body, previous) {
  const host = String(body?.host || '').trim().slice(0, 200);
  const port = Number(body?.port) || 587;
  if (port < 1 || port > 65535) return { error: 'Invalid port' };
  const siteUrl = String(body?.siteUrl || '').trim().replace(/\/+$/, '');
  if (siteUrl && !/^https?:\/\/\S+$/i.test(siteUrl)) return { error: 'Site URL must start with http:// or https://' };
  const value = { enabled: !!body?.enabled, host, port, secure: !!body?.secure, user: String(body?.user || '').trim().slice(0, 200), from: String(body?.from || '').trim().slice(0, 200), siteUrl: siteUrl.slice(0, 300), passEnc: previous?.passEnc || '' };
  if (typeof body?.password === 'string' && body.password) value.passEnc = encrypt(body.password.slice(0, 500));
  if (value.enabled && (!value.host || !value.from)) return { error: 'SMTP host and From address are required' };
  return { value };
}
export async function saveEmail(value) { await Setting.updateOne({ key: KEY }, { value }, { upsert: true }); clearEmailCache(); }

const transport = (c) => nodemailer.createTransport({ host: c.host, port: c.port, secure: c.secure, auth: c.user ? { user: c.user, pass: c.pass } : undefined, connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 15000 });
const escape = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));

export async function sendEmail(to, subject, text, link, configOverride) {
  const c = configOverride || await emailConfig();
  if (!c || !to) return false;
  const base = c.siteUrl || env.clientOrigin;
  const url = link ? (link.startsWith('http') ? link : `${base}${link}`) : base;
  await transport(c).sendMail({
    from: c.from, to, subject,
    text: `${text}\n\nOpen: ${url}\n\nYou can turn off email notifications in your REQORA settings.`,
    html: `<div style="font-family:Arial,sans-serif;font-size:15px;color:#1c1917"><p>${escape(text)}</p><p><a href="${escape(url)}" style="background:#1d4ed8;color:#fff;padding:10px 16px;border-radius:8px;text-decoration:none">Open in REQORA</a></p><p style="color:#78716c;font-size:12px">You can turn off email notifications in your REQORA settings.</p></div>`,
  });
  return true;
}
// Sends with the form's unsaved values (a blank password keeps the saved one).
export async function testEmail(value, to) {
  return sendEmail(to, 'REQORA test email', 'Email notifications are working.', '/', { ...value, pass: value.passEnc ? decrypt(value.passEnc) : '' });
}
