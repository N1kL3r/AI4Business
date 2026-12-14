// Records the captioned demo video of the running app (http://localhost:8000).
// Run from the repository root:  node tools/capture/demo_video.js
const path = require('path');
const ROOT = path.resolve(__dirname, '../..');
const { chromium } = require('playwright');
const fs = require('fs');
const dir = path.join(ROOT, 'captures/video');
fs.mkdirSync(dir, { recursive: true });
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, recordVideo: { dir, size: { width: 1440, height: 900 } }, acceptDownloads: true });
  await ctx.addInitScript(() => {
    window.addEventListener('DOMContentLoaded', () => {
      const c = document.createElement('div');
      c.id = '__cursor';
      c.style.cssText = 'position:fixed;left:0;top:0;width:22px;height:22px;margin:-3px 0 0 -3px;z-index:99999;pointer-events:none;transition:transform .08s';
      c.innerHTML = '<svg width="22" height="22" viewBox="0 0 22 22"><path d="M3 2l14 9-6.5 1.3L7 19z" fill="#101828" stroke="#fff" stroke-width="1.4" stroke-linejoin="round"/></svg>';
      document.body.appendChild(c);
      document.addEventListener('mousemove', (e) => { c.style.left = e.clientX + 'px'; c.style.top = e.clientY + 'px'; });
      document.addEventListener('mousedown', () => c.style.transform = 'scale(.8)');
      document.addEventListener('mouseup', () => c.style.transform = '');
      const cap = document.createElement('div');
      cap.id = '__caption';
      cap.style.cssText = 'position:fixed;left:50%;bottom:28px;transform:translateX(-50%);max-width:880px;z-index:99998;pointer-events:none;background:rgba(16,24,40,.92);color:#fff;font:500 17px/1.45 Geist Variable,system-ui,sans-serif;padding:12px 20px;border-radius:12px;box-shadow:0 8px 24px rgba(0,0,0,.18);opacity:0;transition:opacity .35s;text-align:center';
      document.body.appendChild(cap);
    });
  });
  const p = await ctx.newPage();
  const wait = (ms) => p.waitForTimeout(ms);
  const say = async (text, ms = 3200) => { await p.evaluate((t) => { const c = document.getElementById('__caption'); c.textContent = t; c.style.opacity = t ? '1' : '0'; }, text); if (ms) await wait(ms); };
  const pos = { x: 720, y: 450 };
  const moveTo = async (loc) => {
    await loc.scrollIntoViewIfNeeded(); const bb = await loc.boundingBox();
    const x = bb.x + bb.width / 2, y = bb.y + bb.height / 2;
    await p.mouse.move(x, y, { steps: 28 }); pos.x = x; pos.y = y; await wait(250);
  };
  const click = async (loc) => { await moveTo(loc); await p.mouse.down(); await wait(90); await p.mouse.up(); await wait(450); };
  const btn = (name, exact = true) => p.getByRole('button', { name, exact });
  const tab = (t) => p.getByRole('button', { name: new RegExp('^' + t) }).first();
  const scroll = async (dy) => { await p.mouse.move(1000, 600, { steps: 12 }); for (let i = 0; i < 8; i++) { await p.mouse.wheel(0, dy / 8); await wait(60); } await wait(500); };
  const readSample = async (i) => {
    await click(p.locator('input[type=radio]').nth(i));
    await click(btn(/^read inquiry$/i, false));
    await tab('Line items').waitFor({ timeout: 60000 }); await wait(900);
  };

  await p.goto('http://localhost:8000'); await wait(1200);
  await p.mouse.move(720, 450);
  await say('Quote Assistant: reads a customer inquiry, checks it, and prepares the quotation.', 3800);
  await say('It runs on the company’s own computer. No inquiry leaves the firm.', 3400);
  await click(btn('Upload'));
  await say('Inquiries come in as files: email, PDF, Word, Excel or chat exports.', 1200);
  await p.locator('input[type=file]').setInputFiles([path.join(ROOT, 'data/inbox/case01_customer_T.txt')]); await wait(2200);
  await click(btn('Paste text'));
  await say('Or the text can be pasted in directly.', 2400);
  await click(btn('Samples'));
  await say('For this demo we use three real, masked inquiries from the testbed firm.', 3200);
  await say('The local AI model has read these emails before; its saved answers open instantly.', 3400);

  // Case 1
  await p.route('**/api/analyze', async (r) => { await new Promise((ok) => setTimeout(ok, 1800)); await r.continue(); });
  await say('Case 1: a repeat customer asks for two parts.', 0);
  await readSample(0);
  await say('The material is not in the email, so the inquiry is put on hold.', 3600);
  await moveTo(p.getByText('Not stated').first()); await wait(800);
  await say('Both parts were quoted before: the tool shows the record, its age and the last price to this customer.', 4200);
  await moveTo(p.getByText(/R28/).first()); await wait(1200);
  await click(tab('Review'));
  await say('Everything that needs a person’s attention is listed in one place.', 3200);
  await click(tab('Customer reply'));
  await say('A reply asking the customer for the missing material is already drafted. It is edited and sent by a person.', 4600);

  // Case 2
  await say('Case 2: four parts, with sets and pieces mixed in one inquiry.', 0);
  await readSample(1);
  await say('Nothing essential is missing, so the inquiry is ready for pricing.', 3200);
  await moveTo(p.getByText('2 pcs per set').first()); await wait(600);
  await say('Two parts were quoted before, but more than a year ago: following the owner’s rule, those prices are recalculated.', 4800);
  await moveTo(p.getByText(/recalculate/).first()); await wait(1000);
  await say('Two parts only resemble earlier parts. A similar part is a reference for the process, so no price is shown.', 4800);
  await moveTo(p.getByText('process reference only').first()); await wait(1000);
  await click(tab('Quote history'));
  await say('Quote history shows the past records behind each match, newest first.', 3600);
  await scroll(500); await wait(800); await scroll(-500);
  await click(tab('Review'));
  await say('Each match carries the owner’s rule: a price older than a year must be recalculated.', 4200);
  await scroll(700);
  await say('And it warns when the past price is per set but the new line is per piece.', 4200);
  await scroll(-700);
  await click(tab('Inquiry'));
  await say('The details read from the email sit next to the original message.', 3800);
  await click(tab('Evidence'));
  await say('Every value comes with the exact words in the email it was taken from.', 4000);
  await click(tab('Quotation'));
  await say('A price is suggested only from the same part quoted within the last year. Here none qualifies, so a person calculates every line.', 4800);
  await scroll(500);
  await click(btn(/Download quotation/, false));
  await say('The quotation is downloaded as a Word file, with a signature line.', 3400);
  await scroll(-500);

  // Case 3
  await say('Case 3: a Chinese inquiry with shorthand part names.', 0);
  await readSample(2);
  await say('Shorthand like “RNG/LANTERN” is still matched to the lantern record. Parts with no history say so.', 4600);
  await click(tab('Quote history'));
  await scroll(600); await wait(1200); await scroll(-600);

  // Rules only
  await click(btn('Rules only'));
  await say('A rules-only reader without AI is kept for comparison.', 0);
  await click(btn(/^read inquiry$/i, false)); await tab('Line items').waitFor(); await wait(600);
  await p.locator('input[type=radio]').nth(1).check();
  await click(btn(/^read inquiry$/i, false)); await tab('Line items').waitFor(); await wait(900);
  await say('On the same email it finds five lines instead of four and cuts the material short.', 4200);
  await click(btn('AI model'));
  await say('Quote Assistant: the tool reads and finds. People decide and sign.', 4200);
  await say('', 600);
  const v = p.video(); await ctx.close(); await b.close();
  fs.renameSync(await v.path(), `${dir}/Quote_Assistant_demo.webm`);
  console.log('Saved', `${dir}/Quote_Assistant_demo.webm`);
})();
