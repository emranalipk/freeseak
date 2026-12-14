/* V1.16.04 registry engine verification — run with: bun scripts/test-registry-v100.ts
 * The gift-to-legal-heir case is ONE shared case now (owner-confirmed
 * 14 Dec 2026): urban and rural identical, Rs. 4,200 in 32-A fees at
 * any value. This suite is the owner's acceptance list 1-9 plus the
 * normal-deed regressions (conveyance and gift-to-non-heir unchanged).
 * Covers: the fixed gift-heir case at four values/locations, gift +
 * legal heir = NO unchanged, conveyance unchanged, FBR zero lines
 * visible through the shared row model, and history entries keeping
 * their saved numbers. */
import { calculateRegistry, type SrRegistryInput } from '../src/lib/punjab-registry-engine';
import { buildRows } from '../src/lib/sr-export';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = (rel: string) => readFileSync(join(root, rel), 'utf8');

let failures = 0;
function check(label: string, got: unknown, want: unknown) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failures++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}: got ${JSON.stringify(got)}${ok ? '' : `  want ${JSON.stringify(want)}`}`);
}

function party(name: string, share: number, status: 'filer' | 'non' = 'filer') {
  return { name, share, status };
}

function base(over: Partial<SrRegistryInput>): SrRegistryInput {
  return {
    loc: 'urban', deed: 'conveyance', propType: 'nc', legalHeir: 'no',
    landValue: 5_000_000, constrValue: 0,
    buyers: [party('Buyer', 100)], sellers: [party('Seller', 100)],
    buyerTaxOn: false, sellerTaxOn: false,
    others: { reg: 0, fard: 0, photo: 0, misc: 0, stampVendor: 0 },
    ...over,
  };
}

/* ---- the gift-heir helper: every line of the owner's target ---- */
function checkGiftHeir(label: string, input: SrRegistryInput) {
  const r = calculateRegistry(input);
  if (!r.ok) { console.log(`FAIL  ${label}: rejected (${r.error})`); failures++; return; }
  const x = r.result;
  console.log(`--- ${label} ---`);
  check(`${label}: gh flag`, x.gh, true);
  check(`${label}: stamp duty Rs. 0 flat`, x.stamp, 0);
  check(`${label}: committee fee Rs. 0`, x.committee, 0);
  check(`${label}: PLRA Rs. 3,600 fixed (no surcharge)`, x.plra, 3600);
  check(`${label}: Board of Revenue Rs. 100`, x.borFee, 100);
  check(`${label}: mutation fee Rs. 300`, x.mutFee, 300);
  check(`${label}: PLRA mutation Rs. 200`, x.plraMut, 200);
  check(`${label}: FBR 236K/236C Rs. 0 (never applies)`, x.fbrTot, 0);
  check(`${label}: fbrOk false`, x.fbrOk, false);
  check(`${label}: filer saving Rs. 0`, x.filerSaving, 0);
  check(`${label}: 32-A total Rs. 4,200`, x.c32Tot, 4200);
  check(`${label}: grand total = 32-A before other expenses`, x.grand, 4200);
}

// 1) ACCEPTANCE 1 — Gift + Heir Yes + Urban + Rs. 100,000
checkGiftHeir('case 1: urban gift-heir, Rs. 1,00,000', base({ deed: 'gift', legalHeir: 'yes', landValue: 100_000, buyers: [party('A', 30)] }));

// 2) ACCEPTANCE 2 — Gift + Heir Yes + Rural + Rs. 100,000
checkGiftHeir('case 2: rural gift-heir, Rs. 1,00,000', base({ loc: 'rural', deed: 'gift', legalHeir: 'yes', landValue: 100_000, buyers: [party('A', 30)] }));

// 3) ACCEPTANCE 3 — Gift + Heir Yes + Urban + Rs. 50,00,000 CONSTRUCTED (no committee %, no PLRA surcharge)
checkGiftHeir('case 3: urban gift-heir, constructed 50L', base({ deed: 'gift', legalHeir: 'yes', propType: 'c', landValue: 4_000_000, constrValue: 1_000_000 }));

// 4) ACCEPTANCE 4 — Gift + Heir Yes + Rural + Rs. 1 crore (still 4,200)
checkGiftHeir('case 4: rural gift-heir, Rs. 1 crore', base({ loc: 'rural', deed: 'gift', legalHeir: 'yes', landValue: 10_000_000 }));

// 4b) share validation stays skipped for gh (30% shares accepted)
{
  const r = calculateRegistry(base({ loc: 'rural', deed: 'gift', legalHeir: 'yes', buyers: [party('Heir', 25)], sellers: [party('Donor', 40)] }));
  check('gh: 25%/40% shares accepted (validation skipped)', r.ok, true);
}

// 5) ACCEPTANCE 5 — Gift + Heir NO (both locations) — UNCHANGED regression
{
  const r = calculateRegistry(base({ deed: 'gift', legalHeir: 'no', buyerTaxOn: true }));
  const x = r.ok ? r.result : null;
  console.log('--- case 5a: urban gift to NON-heir (unchanged) ---');
  check('gh false', x?.gh ?? 'x', false);
  check('stamp (1% + 1000)', x?.stamp ?? 0, 51_000);
  check('committee (1%)', x?.committee ?? 0, 50_000);
  check('plra (3600 + 14×100)', x?.plra ?? 0, 5_000);
  check('c32Tot', x?.c32Tot ?? 0, 106_600);
  check('buyer 236K applies (filer 1.25%)', x?.btTot ?? 0, 62_500);
  check('fbrOk true', x?.fbrOk ?? false, true);
}
{
  const r = calculateRegistry(base({ loc: 'rural', deed: 'gift', legalHeir: 'no', landValue: 100_000 }));
  const x = r.ok ? r.result : null;
  console.log('--- case 5b: rural gift to NON-heir, Rs. 1,00,000 (unchanged) ---');
  check('stamp (1% + 500 base)', x?.stamp ?? 0, 1_500);
  check('committee (1%)', x?.committee ?? 0, 1_000);
  check('plra base', x?.plra ?? 0, 3_600);
  check('c32Tot', x?.c32Tot ?? 0, 6_700);
}

// 6) ACCEPTANCE 6 — Conveyance (both locations) — UNCHANGED regression
{
  const r = calculateRegistry(base({ buyerTaxOn: true, sellerTaxOn: true }));
  const x = r.ok ? r.result : null;
  console.log('--- case 6a: urban conveyance, filers (unchanged) ---');
  check('gh false', x?.gh ?? 'x', false);
  check('fbrOk true', x?.fbrOk ?? false, true);
  check('stamp (1% + 1000)', x?.stamp ?? 0, 51_000);
  check('committee', x?.committee ?? 0, 50_000);
  check('plra', x?.plra ?? 0, 5_000);
  check('buyer 236K filer 1.25%', x?.btTot ?? 0, 62_500);
  check('seller 236C filer 2.75%', x?.stTot ?? 0, 137_500);
  check('c32Tot', x?.c32Tot ?? 0, 106_600);
}
{
  const r = calculateRegistry(base({ loc: 'rural', landValue: 800_000, buyers: [party('B', 100)] }));
  const x = r.ok ? r.result : null;
  console.log('--- case 6b: rural conveyance Rs. 8,00,000 (unchanged) ---');
  check('stamp (1% + 1000)', x?.stamp ?? 0, 9_000);
  check('committee', x?.committee ?? 0, 8_000);
  check('plra (base)', x?.plra ?? 0, 3_600);
  check('c32Tot', x?.c32Tot ?? 0, 21_200);
}

// 7) ACCEPTANCE 7 — FBR lines show Rs. 0 for gift-heir; filer saving hidden/0
{
  const r = calculateRegistry(base({ deed: 'gift', legalHeir: 'yes', buyerTaxOn: true, sellerTaxOn: true }));
  const x = r.ok ? r.result : null;
  console.log('--- case 7: gift-heir FBR zeros (toggles ON, still zero) ---');
  check('btTot 0 with buyer toggle ON', x?.btTot ?? -1, 0);
  check('stTot 0 with seller toggle ON', x?.stTot ?? -1, 0);
  check('fbrTot 0', x?.fbrTot ?? -1, 0);
  check('filerSaving 0 (hidden by the > 0 guards)', x?.filerSaving ?? -1, 0);
  check('component hides the saving box when 0', /result\.filerSaving > 0/.test(src('src/components/tools/punjab-registry-estimator.tsx')), true);
}

// 8) ACCEPTANCE 8 — every export surface shows the same Rs. 4,200 breakdown
{
  const r = calculateRegistry(base({ loc: 'rural', deed: 'gift', legalHeir: 'yes', landValue: 100_000 }));
  if (!r.ok) { console.log('FAIL  case 8 rejected'); failures++; }
  else {
    console.log('--- case 8: the shared row model (card, JPG, PDF, print, WhatsApp) ---');
    const en = buildRows(r.result, 'en');
    const stampRow = en.find((row) => row.lbl === 'Stamp Duty');
    const committeeRow = en.find((row) => row.lbl === 'Committee / District Council Fee');
    const fbrRow = en.find((row) => row.group === 'fbr');
    const c32Row = en.find((row) => row.lbl === '32-A Total' || /32-A/i.test(row.lbl));
    check('Stamp Duty line VISIBLE at Rs. 0', [stampRow?.val, stampRow !== undefined], ['Rs. 0', true]);
    check('Committee line VISIBLE at Rs. 0', [committeeRow?.val, committeeRow !== undefined], ['Rs. 0', true]);
    check('FBR line VISIBLE at Rs. 0 with the N/A note', [fbrRow?.val, (fbrRow?.lbl ?? '').includes('not applicable')], ['Rs. 0', true]);
    check('the 32-A total row is Rs. 4,200', c32Row?.val ?? '', 'Rs. 4,200');
    check('PLRA line Rs. 3,600 (visible, non-zero)', en.find((row) => row.lbl?.includes('PLRA') && !row.lbl?.includes('Mutation'))?.val ?? '', 'Rs. 3,600');
    const ur = buildRows(r.result, 'ur');
    const urFbr = ur.find((row) => row.group === 'fbr');
    check('Urdu rows carry the same numbers (FBR Rs. 0)', [urFbr?.val, (urFbr?.lbl ?? '').includes('قانونی وارث')], ['Rs. 0', true]);
    check('one shared buildRows feeds every surface (card + canvas + print + WhatsApp)', [
      src('src/components/tools/punjab-registry-estimator.tsx').includes('buildRows(result, lang)'),
      src('src/lib/sr-export.ts').includes('buildRows(res: SrRegistryResult'),
    ], [true, true]);
  }
}

// 9) ACCEPTANCE 9 — history: entries save the computed result; reopen applies
//    the SAVED result (no recalculation) — old entries keep their numbers
{
  console.log('--- case 9: history entries keep their saved numbers ---');
  const component = src('src/components/tools/punjab-registry-estimator.tsx');
  check('a history entry saves the computed result (not inputs alone)', /res: outcome\.result/.test(component), true);
  check('reopen applies the SAVED result — old entries are never recalculated', /setResult\(e\.res\)/.test(component), true);
  check('no migration/rewrite of stored history anywhere', /map\(\(e: HistEntry\)|history\.map\(/.test(component) && /res = calculate/.test(component) === false, true);
}

// 10) share validation still enforced for non-gh deeds
{
  const r = calculateRegistry(base({ buyers: [party('A', 30)] }));
  console.log(`${!r.ok && r.error === 'buyerShares' ? 'PASS' : 'FAIL'}  case 10: buyerShares enforced for conveyance`);
  if (!(!r.ok && r.error === 'buyerShares')) failures++;
}

// 11) the rates: nothing else moved (spot-check the untouched rate set)
{
  const rates = src('src/lib/punjab-rates.ts');
  console.log('--- case 11: no other rate, fee or label moved ---');
  check('rates effective label untouched', /ratesEffective: 'Nov 2026'/.test(rates), true);
  check('conveyance stamp rates untouched (1% / 2% / 500 / 1000)', /constrRateTotal: 0\.01,/.test(rates) && /baseLow: 500,/.test(rates) && /baseHigh: 1000,/.test(rates), true);
  check('committee rates untouched (1% / 1%)', /urbanRate: 0\.01,/.test(rates) && /ruralRate: 0\.01,/.test(rates), true);
  check('PLRA surcharge untouched for normal deeds (3.6M / 100 / 100k)', /thresh: 3600000,/.test(rates) && /incAmt: 100,/.test(rates), true);
  check('FBR rates untouched (1.25 / 10.5 / 2.75 / 11.5)', /filer: 0\.0125,/.test(rates) && /non: 0\.105,/.test(rates) && /filer: 0\.0275,/.test(rates) && /non: 0\.115,/.test(rates), true);
  check('the old flat gift stamps and rural overrides are gone', /ruralGiftHeir|urbanGiftHeir/.test(rates), false);
}

console.log(failures === 0 ? '\nALL REGISTRY TESTS PASSED' : `\n${failures} TEST(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);
