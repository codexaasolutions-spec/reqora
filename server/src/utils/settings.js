import { Setting } from '../models/index.js';
export const DEFAULT_SETTINGS = {
  platformName: 'REQORA', requireVerification: false, supportEmail: 'support@reqora.test', commissionRate: 5,
  requireProductApproval: true,   // new listings wait for an admin before they appear in the catalogue
  requestValidityDays: 14,        // open requests expire after this many days
  escalationHours: 48,            // requests with no seller offer after this many hours go to suppliers automatically
  deliveryFee: 200,               // flat delivery charge per seller on catalogue orders (Rs)
  // Online payments: 'test' = JazzCash, Easypaisa and card run in a clearly labelled test mode (no real money);
  // 'off' = cash on delivery only. A live mode needs merchant accounts and gateway keys.
  paymentMode: 'test',
};
export const SETTING_KEYS = Object.keys(DEFAULT_SETTINGS);
export async function getSettings() {
  const rows = await Setting.find({ key: { $in: SETTING_KEYS } }).lean();
  const out = { ...DEFAULT_SETTINGS };
  rows.forEach((r) => { if (SETTING_KEYS.includes(r.key)) out[r.key] = r.value; });
  return out;
}
