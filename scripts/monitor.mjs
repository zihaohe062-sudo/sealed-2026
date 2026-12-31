import fs from 'node:fs';
const ROOT = process.cwd();
const secrets = p => JSON.parse(fs.readFileSync(p, 'utf8'));
const emailCfg = secrets('secrets/email.json');
const token = fs.readFileSync('secrets/deed-token.txt', 'utf8').trim();
const EVM = '0x25CbAD38389f744D5A59003e35991A88A1796e9A';
const TRON = 'TWvRcLqog2jzWZ3gX7dTsKAfLMDcBiiR8r';
const BASE_USDC = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913';
const TRON_USDT = 'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t';
const ABACUS = 'https://abacus.jasoncameron.dev/get/sealed2026-live/';
const KEYS = ['pageview','lang_en','lang_zh_hans','lang_zh_hant','read_open','unlock_click','pay_open','pay_chain_base','pay_chain_tron','tx_submitted','paid_verified','paid_keepsake','paid_heirloom','paid_patron','download_pdf','download_png','share_click','read_cta_click'];
const RPC = ['https://base-rpc.publicnode.com','https://base.drpc.org','https://1rpc.io/base','https://base.meowrpc.com'];
async function getJson(url, opts={}, timeout=12000){ const c=new AbortController(); const t=setTimeout(()=>c.abort(), timeout); try{ const r=await fetch(url,{...opts, signal:c.signal}); const txt=await r.text(); try{return JSON.parse(txt);}catch{return {raw:txt.slice(0,200)};} } catch(e){ return {error:String(e.message||e)}; } finally{clearTimeout(t);} }
async function balances(){
  let usdc=0, usdt=0; const errors=[];
  const data='0x70a08231'+'0'.repeat(24)+EVM.slice(2).toLowerCase();
  for(const url of RPC){ try{ const r=await getJson(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'eth_call',params:[{to:BASE_USDC,data},'latest']})}); if(r.result){ usdc=Number(BigInt(r.result))/1e6; break; } else errors.push(r.error||'rpc'); }catch(e){errors.push(String(e));} }
  // Tron: base58 -> hex param
  try{ const alphabet='123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'; let n=0n; for(const ch of TRON) n=n*58n+BigInt(alphabet.indexOf(ch)); let hex=n.toString(16).padStart(42,'0'); const param=hex.slice(2).padStart(64,'0');
    const r=await getJson('https://api.trongrid.io/wallet/triggerconstantcontract',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({owner_address:TRON,contract_address:TRON_USDT,function_selector:'balanceOf(address)',parameter:param,visible:true})});
    const h=r.constant_result&&r.constant_result[0]; if(h) usdt=Number(BigInt('0x'+h))/1e6; else errors.push(r.error||'tron');
  }catch(e){errors.push(String(e));}
  return {usdc, usdt, total: Math.round((usdc+usdt)*1e6)/1e6, errors};
}
async function abacus(){ const out={}; for(const k of KEYS){ const r=await getJson(ABACUS+k, {}, 8000); out[k]=r.value!==undefined?r.value:(r.error?null:0); } return out; }
async function deed(){ const day=new Date().toISOString().slice(0,10); const v=await getJson('https://deed.page/v1/sites/sealed2026/visits?from='+day+'&to='+day,{headers:{Authorization:'Bearer '+token}},12000); const a=await getJson('https://deed.page/v1/sites/sealed2026/analytics?from='+day+'&to='+day,{headers:{Authorization:'Bearer '+token}},12000); return {visits: v.totals||v, views: a.totals||a}; }
async function inbox(){ const r=await getJson('https://api.guerrillamail.com/ajax.php?f=get_email_list&offset=0&sid_token='+encodeURIComponent(emailCfg.sid_token),{},10000); const list=(r.list||[]).map(m=>({from:m.mail_from,subject:m.mail_subject,id:m.mail_id})); return {count:list.length, list:list.slice(0,6)}; }
const deadline=new Date('2026-12-31T08:00:00+08:00').getTime();
let baseline=null;
while(Date.now()<deadline+5*60*1000){
  const [bal, ab, dd, ib]=await Promise.all([balances(), abacus(), deed(), inbox()]);
  const now=new Date();
  const rec={at:now.toISOString(), hkt:now.toLocaleString('en-HK',{timeZone:'Asia/Hong_Kong',hour12:false}), minutesToDeadline:Math.round((deadline-now.getTime())/60000), balances:bal, abacus:ab, deed:dd, inbox:ib};
  if(!baseline){ baseline=ab; rec.baseline=true; }
  fs.appendFileSync('research/overnight-monitor.log', JSON.stringify(rec)+'\n');
  fs.writeFileSync('research/LIVE_STATUS.json', JSON.stringify(rec,null,2));
  if(bal.total>0 || (ab.paid_verified||0)>0){ fs.writeFileSync('research/PAYMENT_DETECTED.txt', JSON.stringify(rec,null,2)); }
  await new Promise(r=>setTimeout(r, 180000));
}
