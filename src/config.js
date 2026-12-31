// Public configuration for Sealed 2026. Never put private keys in this file.
export const CONFIG = {
  year: 2026,
  siteUrl: 'https://sealed2026.deed.page',
  siteHost: 'sealed2026.deed.page',
  supportEmail: '',
  supportUrl: 'https://github.com/zihaohe062-sudo/sealed-2026/issues',
  githubUrl: 'https://github.com/zihaohe062-sudo/sealed-2026',
  evmAddress: '0x25CbAD38389f744D5A59003e35991A88A1796e9A',
  tronAddress: 'TWvRcLqog2jzWZ3gX7dTsKAfLMDcBiiR8r',
  usdcBase: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913',
  usdtTron: 'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t',
  baseRpc: ['https://base-rpc.publicnode.com', 'https://base.drpc.org', 'https://1rpc.io/base', 'https://base.meowrpc.com'],
  tronApi: 'https://api.trongrid.io',
  openPaymentApi: 'https://api.openpayment.link',
  openPaymentSite: 'https://openpayment.link',
  deadlineIso: '2026-12-31T08:00:00+08:00',
  tiers: {
    keepsake: { id: 'keepsake', cents: 900, usdc: '9', usdt: 9, nameKey: 'keepsake' },
    heirloom: { id: 'heirloom', cents: 1900, usdc: '19', usdt: 19, nameKey: 'heirloom' },
    patron: { id: 'patron', cents: 2900, usdc: '29', usdt: 29, nameKey: 'patron' }
  }
};
export const TIER_ORDER = ['keepsake', 'heirloom', 'patron'];
