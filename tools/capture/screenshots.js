// Takes the report screenshots of the running app (http://localhost:8000).
// Run from the repository root:  node tools/capture/screenshots.js
const path = require('path');
const ROOT = path.resolve(__dirname, '../..');
const { chromium } = require('playwright');
const out = path.join(ROOT, 'captures/screenshots');
require('fs').mkdirSync(out, { recursive: true });
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, acceptDownloads: true });
  const p = await ctx.newPage();
  const shot = (name, full = false) => p.screenshot({ path: `${out}/${name}.png`, fullPage: full });
  const tab = async (t) => { await p.getByRole('button', { name: new RegExp('^' + t) }).first().click(); await p.waitForTimeout(350); };
  const sample = async (i, mode = 'AI model') => {
    await p.getByRole('button', { name: 'Samples', exact: true }).click();
    await p.getByRole('button', { name: mode, exact: true }).click();
    await p.locator('input[type=radio]').nth(i).check();
    await p.getByRole('button', { name: /^read inquiry$/i }).click();
    await p.getByRole('button', { name: /^Line items/ }).waitFor({ timeout: 60000 }); await p.waitForTimeout(400);
  };
  await p.goto('http://localhost:8000'); await p.waitForTimeout(900);
  await shot('01_start');
  await p.locator('input[type=file]').setInputFiles([path.join(ROOT, 'data/inbox/case01_customer_T.txt')]);
  await p.waitForTimeout(300); await shot('02_upload_file_selected');
  await p.getByRole('button', { name: 'Paste text', exact: true }).click();
  await p.locator('textarea').fill(require('fs').readFileSync(path.join(ROOT, 'data/inbox/case02_customer_P.txt'), 'utf8'));
  await shot('03_paste_text');
  await p.getByRole('button', { name: 'Samples', exact: true }).click();
  await p.getByRole('button', { name: /Advanced/ }).click(); await p.waitForTimeout(200);
  await shot('04_samples_and_advanced_settings');
  await p.getByRole('button', { name: /Advanced/ }).click();
  // loading state: hold the answer back for a moment
  await p.route('**/api/analyze', async (r) => { await new Promise((ok) => setTimeout(ok, 2500)); await r.continue(); });
  await p.locator('input[type=radio]').nth(1).check();
  await p.getByRole('button', { name: /^read inquiry$/i }).click(); await p.waitForTimeout(700);
  await shot('05_reading_in_progress');
  await p.getByRole('button', { name: /^Line items/ }).waitFor({ timeout: 60000 }); await p.unroute('**/api/analyze');
  // case 1: on hold
  await sample(0);
  await shot('06_case1_on_hold_line_items', true);
  await tab('Review'); await shot('07_case1_review_missing', true);
  await tab('Customer reply'); await shot('08_case1_draft_customer_reply', true);
  await tab('Quotation'); await shot('09_case1_quotation_blocked');
  // case 2: ready, history, unit warning
  await sample(1);
  await shot('10_case2_ready_line_items', true);
  await tab('Quote history'); await shot('11_case2_quote_history', true);
  await tab('Review'); await shot('12_case2_review_age_owner_rule_unit_warning', true);
  await tab('Inquiry'); await shot('13_case2_inquiry_details_and_original', true);
  await tab('Evidence'); await shot('14_case2_evidence', true);
  await tab('Quotation'); await p.waitForTimeout(200);
  await shot('15_case2_quotation_no_prefill_owner_rule', true);
  const [dl] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: /Download quotation/ }).click()]);
  await dl.saveAs(`${out}/quotation_case02.docx`);
  // case 3: shorthand wording, no match
  await sample(2);
  await shot('17_case3_shorthand_line_items', true);
  await tab('Quote history'); await shot('18_case3_quote_history_no_match', true);
  // rules-only reader for comparison
  await sample(1, 'Rules only');
  await shot('19_case2_rules_only_reader', true);
  await b.close();
})();
