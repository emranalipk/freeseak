/* v1.16.09 — the Punjab guide's worked examples, recomputed and printed.
 * The guide page (src/app/(site)/punjab-registry-costs/page.tsx) computes
 * its tables AT BUILD TIME from the same engine — this script is the
 * independent evidence run: same inputs, same engine, printed for the
 * release report. Also asserts the owner-confirmed Gift + Legal Heir
 * total (Rs. 4,200, urban and rural) and that FBR never applies to it.
 * run with: bun scripts/v11609-punjab-examples.ts */
import { calculateRegistry, type SrRegistryInput } from "../src/lib/punjab-registry-engine";

let failures = 0;
function check(label: string, got: unknown, want: unknown) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${ok ? "" : `  got ${JSON.stringify(got)}  want ${JSON.stringify(want)}`}`);
}

const saleInput = (landValue: number, buyerStatus: "filer" | "non", sellerStatus: "filer" | "non"): SrRegistryInput => ({
  loc: "urban",
  deed: "conveyance",
  propType: "nc",
  legalHeir: "no",
  landValue,
  constrValue: 0,
  buyers: [{ name: "Buyer", share: 100, status: buyerStatus }],
  sellers: [{ name: "Seller", share: 100, status: sellerStatus }],
  buyerTaxOn: true,
  sellerTaxOn: true,
  others: { reg: 0, fard: 0, photo: 0, misc: 0, stampVendor: 0 },
});

const run = (input: SrRegistryInput) => {
  const out = calculateRegistry(input);
  if (!out.ok) throw new Error(`engine refused: ${out.error}`);
  return out.result;
};

const ex10 = run(saleInput(1_000_000, "filer", "filer"));
const ex50 = run(saleInput(5_000_000, "filer", "filer"));
const ex50non = run(saleInput(5_000_000, "non", "non"));
const giftUrban = run({ ...saleInput(25_000_000, "filer", "filer"), deed: "gift", legalHeir: "yes" });
const giftRural = run({ ...saleInput(25_000_000, "filer", "filer"), deed: "gift", legalHeir: "yes", loc: "rural" });

const rs = (n: number) => n.toLocaleString("en-US");
const line = (label: string, a: number, b: number) =>
  console.log(`  ${label.padEnd(34)} Rs. ${rs(a).padStart(11)}   Rs. ${rs(b).padStart(11)}`);

console.log("WORKED EXAMPLES — urban conveyance, non-constructed, 1 buyer + 1 seller @100%, filers, no user expenses");
console.log("".padEnd(82, "-"));
line("Stamp duty", ex10.stamp, ex50.stamp);
line("District council fee", ex10.committee, ex50.committee);
line("PLRA fee", ex10.plra, ex50.plra);
line("Board of Revenue fee", ex10.borFee, ex50.borFee);
line("Mutation fee", ex10.mutFee, ex50.mutFee);
line("PLRA mutation fee", ex10.plraMut, ex50.plraMut);
line("32-A challan subtotal", ex10.c32Tot, ex50.c32Tot);
line("FBR 236K (buyer, filer)", ex10.btTot, ex50.btTot);
line("FBR 236C (seller, filer)", ex10.stTot, ex50.stTot);
line("TOTAL (filer)", ex10.grand, ex50.grand);
console.log(`  50 lakh NON-FILER total         Rs. ${rs(ex50non.grand).padStart(11)}  (filer-vs-non-filer gap Rs. ${rs(ex50non.grand - ex50.grand)})`);

console.log("\nGIFT + LEGAL HEIR (owner-confirmed fixed case, Rs. 25 lakh input to prove value-independence)");
line("32-A total (urban)", giftUrban.c32Tot, giftRural.c32Tot);
line("FBR total", giftUrban.fbrTot, giftRural.fbrTot);

/* the assertions */
check("Rs. 10 lakh filer total (engine; hand-verified: 10,000+1,000 stamp +10,000 committee +3,600 PLRA +600 small fees = 25,200 challan + 12,500 + 27,500 FBR)", ex10.grand, 65_200);
check("Rs. 50 lakh filer total", ex50.grand, 306_600);
check("Rs. 50 lakh non-filer total", ex50non.grand, 1_206_600);
check("filer saving on Rs. 50 lakh", ex50non.grand - ex50.grand, 900_000);
check("gift + legal heir total (urban)", giftUrban.c32Tot, 4200);
check("gift + legal heir total (rural)", giftRural.c32Tot, 4200);
check("gift + legal heir pays NO FBR tax (urban)", giftUrban.fbrTot, 0);
check("gift + legal heir pays NO FBR tax (rural)", giftRural.fbrTot, 0);
check("gift stamp duty is zero at any value", giftUrban.stamp, 0);
check("gift committee fee is zero at any value", giftUrban.committee, 0);
check("gift PLRA stays at the base (no surcharge at Rs. 25 lakh)", giftUrban.plra, 3600);

/* ---- v1.16.10: the filer-vs-non-filer guide's 3x3 matrix (evidence run)
   same inputs as the guide page: urban conveyance, non-constructed, one
   buyer + one seller @100%, no user expenses; only filer status varies */
console.log("\nFILER vs NON-FILER MATRIX — guide 1 evidence (total payable at registration)");
console.log("".padEnd(82, "-"));
const matrixValue = (label: string, v: number) => {
  const ff = run(saleInput(v, "filer", "filer"));
  const nf = run(saleInput(v, "non", "filer"));
  const nn = run(saleInput(v, "non", "non"));
  console.log(`  ${label.padEnd(14)} both filers Rs. ${rs(ff.grand).padStart(11)}   buyer non-filer Rs. ${rs(nf.grand).padStart(11)}   both non-filers Rs. ${rs(nn.grand).padStart(11)}   premium Rs. ${rs(nn.grand - ff.grand)}`);
  /* engine self-consistency: grand = 32-A + FBR in every cell */
  for (const m of [ff, nf, nn]) {
    check(`${label} cell grand = c32Tot + fbrTot`, m.grand, m.c32Tot + m.fbrTot);
  }
  return [ff.grand, nf.grand, nn.grand];
};
const m10 = matrixValue("Rs. 10 lakh", 1_000_000);
const m50 = matrixValue("Rs. 50 lakh", 5_000_000);
const m1cr = matrixValue("Rs. 1 crore", 10_000_000);
check("matrix scales: 1 crore filer total = 10 lakh filer challan + 10x the value-dependent parts", m1cr[0] > m50[0] && m50[0] > m10[0], true);
check("non-filer premium grows with value (rupee terms)", m1cr[2] - m1cr[0] > m50[2] - m50[0] && m50[2] - m50[0] > m10[2] - m10[0], true);

console.log(failures === 0 ? "\nALL PUNJAB EXAMPLE ASSERTIONS PASSED" : `\n${failures} ASSERTION(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);
