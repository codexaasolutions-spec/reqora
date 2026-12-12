import { Setting } from '../models/index.js';
export const DEFAULT_SETTINGS = { platformName: 'REQORA', requireVerification: false, supportEmail: 'support@reqora.test', commissionRate: 5 };
export async function getSettings() {
  const rows = await Setting.find().lean();
  const out = { ...DEFAULT_SETTINGS };
  rows.forEach((r) => { out[r.key] = r.value; });
  return out;
}
