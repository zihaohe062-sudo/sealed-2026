// Payment and verification helpers for Sealed 2026.
// Public addresses only. No private keys ever reach the browser.
import QRCode from 'qrcode';
import { CONFIG } from './config.js';

export const TRANSFER_TOPIC = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';

export function tierForAmount(amount) {
  const n = Number(amount || 0);
  if (n >= CONFIG.tiers.patron.usdt - 0.000001) return 'patron';
  if (n >= CONFIG.tiers.heirloom.usdt - 0.000001) return 'heirloom';
  if (n >= CONFIG.tiers.keepsake.usdt - 0.000001) return 'keepsake';
  return null;
}

export function orderRef() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = '';
  for (let i = 0; i < 6; i++) s += chars[Math.floor(Math.random() * chars.length)];
  return s;
}

async function fetchJson(url, opts = {}, timeoutMs = 15000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...opts, signal: ctrl.signal });
    const text = await res.text();
    let data;
    try { data = JSON.parse(text); } catch { throw new Error('Non-JSON response (' + res.status + ')'); }
    if (!res.ok) throw new Error(data.message || data.error || ('HTTP ' + res.status));
    return data;
  } finally { clearTimeout(t); }
}

// ---------- OpenPayment (USDC on Base, hosted checkout + automatic polling) ----------
export async function createOpenPayment(tierId) {
  const tier = CONFIG.tiers[tierId];
  if (!tier) throw new Error('Unknown edition');
  const ref = orderRef();
  const data = await fetchJson(CONFIG.openPaymentApi + '/x-payments', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      type: 'SINGLE_USE',
      price: tier.usdc,
      payTo: CONFIG.evmAddress,
      network: 'eip155:8453',
      description: 'Sealed 2026 · ' + tierId + ' edition · ' + ref
    })
  }, 20000);
  if (!data.paymentId) throw new Error('Payment provider did not return an order');
  return {
    paymentId: data.paymentId,
    url: CONFIG.openPaymentSite + '/pay/?paymentId=' + encodeURIComponent(data.paymentId),
    tier: tierId,
    ref
  };
}

export async function checkOpenPayment(paymentId) {
  const [payment, receipts] = await Promise.all([
    fetchJson(CONFIG.openPaymentApi + '/x-payments/' + encodeURIComponent(paymentId)),
    fetchJson(CONFIG.openPaymentApi + '/x-payments/' + encodeURIComponent(paymentId) + '/receipts').catch(() => null)
  ]);
  const rc = receipts && Array.isArray(receipts.receipts) ? receipts.receipts : [];
  const status = String(payment && payment.status || '').toLowerCase();
  const paid = rc.length > 0 || (payment && Number(payment.usageCount || 0) > 0) ||
    ['paid', 'completed', 'complete', 'success', 'succeeded', 'settled', 'confirmed'].includes(status);
  return { paid: !!paid, status: status || 'pending', receipt: rc[0] || null, payment };
}

// ---------- Base RPC ----------
async function baseRpc(method, params) {
  let lastErr = null;
  for (const url of CONFIG.baseRpc) {
    try {
      const data = await fetchJson(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params })
      }, 12000);
      if (data.error) throw new Error(data.error.message || 'RPC error');
      return data.result;
    } catch (e) { lastErr = e; }
  }
  throw lastErr || new Error('Base RPC unavailable');
}

function addressTopic(addr) {
  return '0x' + '0'.repeat(24) + String(addr).replace(/^0x/, '').toLowerCase();
}

export async function verifyBaseTx(txHash, opts = {}) {
  const hash = String(txHash || '').trim().toLowerCase();
  if (!/^0x[0-9a-f]{64}$/.test(hash)) return { ok: false, reason: 'format' };
  const token = (opts.token || CONFIG.usdcBase).toLowerCase();
  const to = (opts.to || CONFIG.evmAddress).toLowerCase();
  let receipt;
  try { receipt = await baseRpc('eth_getTransactionReceipt', [hash]); }
  catch (e) { return { ok: false, reason: 'rpc', error: e.message }; }
  if (!receipt) return { ok: false, reason: 'pending' };
  if (receipt.status !== '0x1') return { ok: false, reason: 'reverted' };
  let total = 0;
  for (const log of receipt.logs || []) {
    if (String(log.address || '').toLowerCase() !== token) continue;
    const topics = log.topics || [];
    if (String(topics[0] || '').toLowerCase() !== TRANSFER_TOPIC) continue;
    if (String(topics[2] || '').toLowerCase() !== addressTopic(to)) continue;
    try { total += Number(BigInt(log.data)) / 1e6; } catch {}
  }
  if (!(total > 0)) return { ok: false, reason: 'no_transfer' };
  return { ok: true, amount: total, tier: tierForAmount(total), txHash: hash, chain: 'base', block: receipt.blockNumber };
}

// ---------- Tron (USDT TRC20) ----------
export async function verifyTronTx(txHash, opts = {}) {
  const hash = String(txHash || '').trim().replace(/^0x/i, '').toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(hash)) return { ok: false, reason: 'format' };
  const to = opts.to || CONFIG.tronAddress;
  const token = opts.token || CONFIG.usdtTron;
  const url = CONFIG.tronApi + '/v1/accounts/' + encodeURIComponent(to) +
    '/transactions/trc20?limit=200&contract_address=' + encodeURIComponent(token) + '&only_to=true';
  let data;
  try { data = await fetchJson(url, {}, 15000); }
  catch (e) { return { ok: false, reason: 'rpc', error: e.message }; }
  const rows = Array.isArray(data.data) ? data.data : [];
  let total = 0;
  for (const t of rows) {
    if (String(t.transaction_id || '').toLowerCase() !== hash) continue;
    if (t.type !== 'Transfer') continue;
    if (String(t.to || '') !== String(to)) continue;
    if (String(t.token_info && t.token_info.address || '') !== String(token)) continue;
    total += Number(t.value || 0) / 1e6;
  }
  if (!(total > 0)) return { ok: false, reason: 'not_found' };
  return { ok: true, amount: total, tier: tierForAmount(total), txHash: hash, chain: 'tron' };
}

export async function verifyAnyTx(txHash) {
  const raw = String(txHash || '').trim();
  if (/^0x[0-9a-fA-F]{64}$/.test(raw)) return verifyBaseTx(raw);
  if (/^[0-9a-fA-F]{64}$/.test(raw)) return verifyTronTx(raw);
  return { ok: false, reason: 'format' };
}

// ---------- Public wallet balances (used by the mission page) ----------
export async function getWalletBalances() {
  const out = { usdcBase: 0, usdtTron: 0, total: 0, errors: [] };
  try {
    const data = '0x70a08231' + addressTopic(CONFIG.evmAddress).slice(2);
    const result = await baseRpc('eth_call', [{ to: CONFIG.usdcBase, data }, 'latest']);
    out.usdcBase = Number(BigInt(result || '0x0')) / 1e6;
  } catch (e) { out.errors.push('base: ' + e.message); }
  try {
    const data = await fetchJson(CONFIG.tronApi + '/wallet/triggerconstantcontract', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        owner_address: CONFIG.tronAddress,
        contract_address: CONFIG.usdtTron,
        function_selector: 'balanceOf(address)',
        parameter: tronAddressHexParameter(CONFIG.tronAddress),
        visible: true
      })
    }, 12000);
    const hex = data && data.constant_result && data.constant_result[0];
    out.usdtTron = hex ? Number(BigInt('0x' + hex)) / 1e6 : 0;
  } catch (e) { out.errors.push('tron: ' + e.message); }
  out.total = Math.round((out.usdcBase + out.usdtTron) * 1e6) / 1e6;
  return out;
}

function tronAddressHexParameter(base58) {
  // Base58 Tron address -> hex (41 + 20 bytes); strip the 41 prefix, pad to 32 bytes.
  const alphabet = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
  let n = 0n;
  for (const ch of base58) n = n * 58n + BigInt(alphabet.indexOf(ch));
  let hex = n.toString(16);
  hex = hex.padStart(42, '0');
  const body = hex.slice(2);
  return body.padStart(64, '0');
}

export async function makeQr(text) {
  return QRCode.toDataURL(text, {
    margin: 1,
    width: 360,
    errorCorrectionLevel: 'M',
    color: { dark: '#221b15', light: '#f7efdf' }
  });
}

export function openPaymentUrl(paymentId) {
  return CONFIG.openPaymentSite + '/pay/?paymentId=' + encodeURIComponent(paymentId);
}
