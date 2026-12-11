// End-to-end acceptance tests against the production build, in a real Chrome.
// Usage: npm run build && npm run e2e
import { chromium } from 'playwright-core';
import { preview } from 'vite';
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const OUT = path.resolve('e2e-output');
await mkdir(OUT, { recursive: true });
const server = await preview({ preview: { port: 4173, strictPort: true, host: '127.0.0.1' }, logLevel: 'silent' });
const BASE = 'http://127.0.0.1:4173';

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok: !!ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
};

const browser = await chromium.launch({ channel: process.env.E2E_CHANNEL ?? 'chrome', headless: true });
const ANDROID_UA =
  'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const IPHONE_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';

const phone = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 3,
  isMobile: true,
  hasTouch: true,
  userAgent: ANDROID_UA,
  acceptDownloads: true,
});
const page = await phone.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => {
  if (m.type() !== 'error') return;
  const url = m.location()?.url ?? '';
  // Library photos that were never viewed are not cached, so they cannot load offline; the app shows a placeholder.
  if (/Failed to load resource/.test(m.text()) && url.includes('/exercise-media/')) return (expectedOffline404s += 1);
  errors.push(`${m.text()} ${url}`);
});
let expectedOffline404s = 0;

const shot = (name, p = page) => p.screenshot({ path: path.join(OUT, `${name}.png`) });
const text = (sel, p = page) => p.locator(sel).innerText();
const stats = async (p = page) => (await p.locator('.stat .stat-value').allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').trim());
const noHScroll = (p = page) => p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
const stored = (p = page) =>
  p.evaluate(() => {
    const d = JSON.parse(localStorage.getItem('gym-tracker:v1:data') ?? 'null');
    return d && { workouts: d.workouts.length, exercises: d.exercises.length };
  });
async function smallTargets(p = page) {
  return p.evaluate(() =>
    [...document.querySelectorAll('button, input, select, [role=tab]')]
      .filter((el) => {
        const r = el.getBoundingClientRect();
        const cs = getComputedStyle(el);
        if (!r.width || !r.height || cs.visibility === 'hidden' || el.type === 'checkbox' || el.type === 'file') return false;
        return r.height < 47.5 || r.width < 47.5;
      })
      .map((el) => `${el.tagName}.${el.className}:"${(el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 20)}" ${Math.round(el.getBoundingClientRect().width)}x${Math.round(el.getBoundingClientRect().height)}`),
  );
}
const nav = (label) => page.locator('.bottom-nav').getByRole('button', { name: label, exact: true });

// ---------------------------------------------------------------- 1 & 2
await page.goto(BASE);
await page.getByText('Ready to get stronger?').waitFor();
check('1. First launch shows 0 workouts / 0 exercises / 0 sets / 0 kg-reps', JSON.stringify(await stats()) === JSON.stringify(['0', '0', '0', '0 kg-reps']), (await stats()).join(' | '));
check(
  '1. Welcome copy + "Start Your First Workout"',
  (await page.getByText('Start your first workout and your progress will appear here.').count()) === 1 &&
    (await page.getByRole('button', { name: 'Start Your First Workout' }).count()) === 1,
);
await shot('01-home-empty');
const firstStore = await stored();
check('2. No seeded data in LocalStorage', !firstStore || (firstStore.workouts === 0 && firstStore.exercises === 0), JSON.stringify(firstStore));
await nav('History').click();
check('2. History empty state', (await page.getByText('No workouts recorded yet.').count()) === 1);
await nav('Progress').click();
check('2. Progress empty state', (await page.getByText('Complete your first workout to start tracking your progress.').count()) === 1);
await nav('Settings').click();
check('2. Exercise list starts empty', (await page.getByText('No exercises yet.', { exact: false }).count()) === 1);
await shot('02-settings');
check('5. Mobile: no horizontal scroll (settings)', await noHScroll());
await nav('Home').click();

// ---------------------------------------------------------------- 3
await page.getByRole('button', { name: 'Start Your First Workout' }).click();
await page.getByText('Add your first exercise').waitFor();
await page.getByRole('button', { name: 'Add Exercise' }).click();
await page.getByText('Your exercise list is empty.', { exact: false }).waitFor();
await shot('03-picker-empty');
await page.getByLabel('Exercise name').fill('Bench Press');
await page.getByRole('button', { name: /Create custom “Bench Press”/ }).click();
await page.locator('.ex-title h1', { hasText: 'Bench Press' }).waitFor();
check(
  '11. No previous workout → honest empty comparison',
  (await page.getByText('No previous workout available. Your performance will be recorded for future comparison.').count()) === 1,
);
const weight = page.locator('.stepper').nth(0).locator('input');
const reps = page.locator('.stepper').nth(1).locator('input');
check('5. Numeric keyboards', (await weight.getAttribute('inputmode')) === 'decimal' && (await reps.getAttribute('inputmode')) === 'numeric');
const inputFont = await weight.evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
check('5. Inputs ≥16px (no iOS focus zoom)', inputFont >= 16, `${inputFont}px`);
await weight.fill('60');
await reps.fill('8');
await page.getByRole('button', { name: 'Complete Set 1' }).click();
check('3. First set logged', (await page.locator('.set-row').count()) === 1);
check('PR: no celebration in a first-ever session', (await page.locator('.pr-pop').count()) === 0);
check('10. Rest timer auto-starts after a set', (await page.locator('.rest-running').count()) === 1);
await page.getByRole('button', { name: 'Increase Weight by 2.5' }).click();
check('4. Stepper + adds the configured increment', (await weight.inputValue()) === '62.5', await weight.inputValue());
await page.getByRole('button', { name: 'Complete Set 2' }).click();
await shot('04-active-workout');
check('5. Mobile: no horizontal scroll (active workout)', await noHScroll());

// ---------------------------------------------------------------- 9
const vp = page.viewportSize();
const dock = await page.locator('.action-dock .btn').boundingBox();
check(
  '9. Complete Set button sits in the thumb zone (bottom 30%, full width, ≥56px tall)',
  dock && dock.y > vp.height * 0.7 && dock.width > vp.width * 0.85 && dock.height >= 56,
  dock && `y=${Math.round(dock.y)} h=${Math.round(dock.height)} w=${Math.round(dock.width)}`,
);
const stepBtn = await page.locator('.step-btn').first().boundingBox();
check('9. Large weight/rep controls', stepBtn && stepBtn.height >= 60 && stepBtn.width >= 56, `${Math.round(stepBtn.width)}x${Math.round(stepBtn.height)}`);
const tiny = await smallTargets();
check('5. All touch targets ≥48px (active workout)', tiny.length === 0, tiny.join('; '));

// ---------------------------------------------------------------- 10
const t1 = await text('.rest-time strong');
await page.waitForTimeout(2200);
const t2 = await text('.rest-time strong');
const secs = (s) => s.split(':').reduce((m, x) => m * 60 + Number(x), 0);
check('10. Rest timer counts down', secs(t1) - secs(t2) >= 2 && secs(t1) - secs(t2) <= 3, `${t1} → ${t2}`);
await page.getByRole('button', { name: 'Add 15 seconds' }).click();
const t3 = await text('.rest-time strong');
check('10. +15s adjusts the timer', secs(t3) - secs(t2) >= 14, `${t2} → ${t3}`);

// ---------------------------------------------------------------- 4
await page.reload();
await page.locator('.ex-title h1', { hasText: 'Bench Press' }).waitFor();
check('4. Active workout restored after refresh (2 sets)', (await page.locator('.set-row').count()) === 2);
check('4. Rest timer survives refresh', (await page.locator('.rest-running').count()) === 1);
await page.getByRole('button', { name: 'Skip' }).click();
check('10. Skip stops the timer', (await page.locator('.rest-idle').count()) === 1);

await page.getByRole('button', { name: 'Finish' }).click();
await page.getByRole('button', { name: 'Finish & save' }).click();
await page.locator('.share-preview img').waitFor();
const shareImg = await page.locator('.share-preview img').evaluate((img) => ({ w: img.naturalWidth, h: img.naturalHeight }));
check('Share: finishing a workout shows the share card', (await text('.panel h2')).includes('Workout complete') && shareImg.w === 1080 && shareImg.h === 1350, JSON.stringify(shareImg));
check('Achievements: first workout unlocks "First rep" in the finish sheet', (await text('.earned')).includes('First rep'), await text('.earned'));
await shot('24-share-after-finish');
await page.keyboard.press('Escape');
await page.locator('.share-preview').waitFor({ state: 'detached' });
await page.getByText('Recent workouts').waitFor();
check('3. Finished workout reflected in dashboard', JSON.stringify(await stats()) === JSON.stringify(['1', '1', '2', '980 kg-reps']), (await stats()).join(' | '));
await page.reload();
await page.getByText('Recent workouts').waitFor();
check('4. Saved workout persists after refresh', (await stored())?.workouts === 1 && (await stats())[0] === '1');
check('Calendar: today highlighted, 1-week streak', (await page.locator('.cal-day.has-workout.is-today').count()) === 1 && /1 week/.test(await text('.streak-main')), await text('.streak-main'));
await page.locator('.cal-day.has-workout.is-today').click();
check('Calendar: tapping a training day opens the workout', (await page.locator('.panel .detail-ex').count()) >= 1);
await page.keyboard.press('Escape');
await shot('05-home-with-data');

// ---------------------------------------------------------------- 11
await page.getByRole('button', { name: 'Start Workout' }).click();
await page.getByRole('button', { name: 'Add Exercise' }).click();
await page.locator('.picker-item', { hasText: 'Bench Press' }).click();
await page.getByText('Last time', { exact: true }).waitFor();
const prevSets = await page.locator('.compare-sets li').allInnerTexts();
check('11. Comparison shows the real previous sets', prevSets.length === 2 && /60 kg × 8/.test(prevSets[0]) && /62\.5 kg × 8/.test(prevSets[1]), prevSets.join(' / '));
check('11. Next set pre-filled from last time', (await weight.inputValue()) === '60' && (await reps.inputValue()) === '8');
await weight.fill('65');
await page.getByRole('button', { name: 'Complete Set 1' }).click();
await page.locator('.pr-pop').waitFor({ timeout: 3000 });
check('PR: celebration for a heavier weight', /New personal record/.test(await text('.pr-pop')) && /65 kg × 8/.test(await text('.pr-pop')) && /was 62.5 kg/.test(await text('.pr-pop')), (await text('.pr-pop')).replace(/\s+/g, ' '));
check('PR: set marked with a trophy', (await page.locator('.set-row .pr-badge').count()) === 1);
await shot('20-pr');
await page.locator('.pr-pop').waitFor({ state: 'detached', timeout: 7000 });
check('PR: celebration hides by itself', true);
check('11. Per-set delta vs last time', /5kg/.test(await text('.set-row .set-deltas')), await text('.set-row .set-deltas'));
await shot('06-comparison');
await page.getByRole('button', { name: 'Add exercise' }).first().click();
await page.getByLabel('Exercise name').fill('Squat');
await page.keyboard.press('Enter');
await page.locator('.ex-title h1', { hasText: 'Squat' }).waitFor();
check('11. New exercise has no invented comparison', (await page.locator('.compare-empty').count()) === 1);
await page.getByRole('button', { name: 'Discard workout' }).click();
await page.getByRole('button', { name: 'Discard', exact: true }).click();
await page.getByRole('button', { name: 'Start empty workout' }).waitFor();
check('Discarding a workout leaves saved history intact', (await stored())?.workouts === 1);

// ---------------------------------------------------------------- 8
for (const [label, p, heading] of [
  ['Home', '/', 'Dashboard'],
  ['Workout', '/workout', 'Workout'],
  ['History', '/history', 'History'],
  ['Progress', '/progress', 'Progress'],
  ['Settings', '/settings', 'Settings'],
]) {
  await nav(label).click();
  await page.locator('h1', { hasText: heading }).first().waitFor();
  const url = new URL(page.url()).pathname;
  const navBox = await page.locator('.bottom-nav').boundingBox();
  check(`8. Bottom nav → ${label}`, url === p && navBox && Math.round(navBox.y + navBox.height) === vp.height, url);
  check(`5. ${label}: no horizontal scroll`, await noHScroll());
  const small = await smallTargets();
  check(`5. ${label}: touch targets ≥48px`, small.length === 0, small.join('; '));
}
await page.goBack();
check('8. Back button returns to previous screen', new URL(page.url()).pathname === '/progress');
await nav('Progress').click();
check('Progress shows chart for real data', (await page.locator('.chart svg').count()) >= 2);
await shot('07-progress');

// ---------------------------------------------------------------- 12
await nav('History').click();
await shot('08-history');
await page.locator('.only-mobile .list-card').first().click();
const [pdfDl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export PDF' }).last().click()]);
const pdfPath = path.join(OUT, pdfDl.suggestedFilename());
await pdfDl.saveAs(pdfPath);
const pdfHead = (await readFile(pdfPath)).subarray(0, 5).toString();
check('12. Single-workout PDF export', pdfHead === '%PDF-', pdfDl.suggestedFilename());
await page.keyboard.press('Escape');
const [pdfAll] = await Promise.all([page.waitForEvent('download'), page.locator('.page-head').getByRole('button', { name: 'Export PDF' }).click()]);
const pdfAllPath = path.join(OUT, pdfAll.suggestedFilename());
await pdfAll.saveAs(pdfAllPath);
check('12. Full-history PDF export', (await readFile(pdfAllPath)).subarray(0, 5).toString() === '%PDF-', pdfAll.suggestedFilename());

// ---------------------------------------------------------------- Body measurements
const isoDaysAgo = (n) => {
  const d = new Date(Date.now() - n * 864e5);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
await nav('Progress').click();
await page.getByRole('tab', { name: 'Body' }).click();
await page.getByText('No measurements recorded yet.').waitFor();
check('Body: starts empty, Progress tab stays highlighted', new URL(page.url()).pathname === '/body' && (await nav('Progress').getAttribute('aria-current')) === 'page');
await page.getByRole('button', { name: 'Log first measurements' }).click();
const sheet = page.locator('.panel');
await sheet.locator('input[type=date]').fill(isoDaysAgo(7));
const metricInput = (key) => sheet.locator(`.measure-field[data-metric=${key}] input`);
check('Body: all 7 measurements offered', (await sheet.locator('.measure-field').count()) === 7);
check(
  'Body: inches for body parts, kg for weight',
  /inches/.test(await sheet.locator('.measure-field[data-metric=chest]').innerText()) && /kg/.test(await sheet.locator('.measure-field[data-metric=weight]').innerText()),
);
check('Body: decimal keypad for measurements', (await metricInput('chest').getAttribute('inputmode')) === 'decimal');
await metricInput('weight').fill('80');
await metricInput('chest').fill('40');
await metricInput('arms').fill('14.5');
await metricInput('upperBelly').fill('35');
await metricInput('belly').fill('36');
await metricInput('waist').fill('34');
await metricInput('quads').fill('23');
await shot('15-body-form');
await sheet.getByRole('button', { name: 'Save' }).click();
await page.locator('.metric-tile', { hasText: 'Weight' }).waitFor();
await page.getByRole('button', { name: 'Log measurements' }).click();
check('Body: date defaults to today', (await sheet.locator('input[type=date]').inputValue()) === isoDaysAgo(0));
await metricInput('weight').fill('79.5');
await metricInput('waist').fill('33.25');
await sheet.getByRole('button', { name: 'Save' }).click();
await page.locator('.entry-card').nth(1).waitFor();
const weightTile = await page.locator('.metric-tile', { hasText: 'Weight' }).innerText();
const waistTile = await page.locator('.metric-tile', { hasText: 'Waist' }).innerText();
check('Body: latest values + change since last entry', /79\.5 kg/.test(weightTile) && /0\.5 kg/.test(weightTile) && /33\.25 in/.test(waistTile) && /0\.75 in/.test(waistTile), `${weightTile.replace(/\s+/g, ' ')} | ${waistTile.replace(/\s+/g, ' ')}`);
check('Body: chart drawn', (await page.locator('.chart svg').count()) === 1);
check('Body: no horizontal scroll', await noHScroll());
const smallBody = await smallTargets();
check('Body: touch targets ≥48px', smallBody.length === 0, smallBody.join('; '));
await shot('16-body');
await page.reload();
await page.locator('.entry-card').nth(1).waitFor();
check('Body: entries persist after refresh', (await page.locator('.entry-card').count()) === 2);
await page.locator('.entry-card').nth(1).locator('.entry-main').click();
check('Body: tapping an entry edits that date', (await sheet.locator('input[type=date]').inputValue()) === isoDaysAgo(7) && (await metricInput('chest').inputValue()) === '40');
await page.keyboard.press('Escape');

// ---------------------------------------------------------------- 13
await nav('Settings').click();
const [jsonDl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export backup (JSON)' }).click()]);
const jsonPath = path.join(OUT, jsonDl.suggestedFilename());
await jsonDl.saveAs(jsonPath);
const backup = JSON.parse(await readFile(jsonPath, 'utf8'));
check('13. JSON backup export', backup.format === 'gym-workout-tracker-backup' && backup.data.workouts.length === 1, jsonDl.suggestedFilename());
await page.getByRole('button', { name: 'Erase all data' }).click();
await page.getByRole('button', { name: 'Erase everything' }).click();
await nav('Home').click();
check('Erase all → back to empty dashboard', JSON.stringify(await stats()) === JSON.stringify(['0', '0', '0', '0 kg-reps']));
await nav('Settings').click();
await page.locator('input[type=file]').setInputFiles(jsonPath);
await page.getByRole('button', { name: 'Merge with my data' }).click();
await nav('Home').click();
check('13. JSON backup + restore includes body measurements', backup.data.measurements?.length === 2 && (await page.evaluate(() => JSON.parse(localStorage.getItem('gym-tracker:v1:data')).measurements.length)) === 2);
check('13. JSON restore brings data back', JSON.stringify(await stats()) === JSON.stringify(['1', '1', '2', '980 kg-reps']), (await stats()).join(' | '));

// ---------------------------------------------------------------- Templates
await nav('History').click();
await page.locator('.only-mobile .list-card').first().click();
await page.getByRole('button', { name: 'Share', exact: true }).click();
await page.locator('.share-preview img').waitFor();
const [pngDl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save image' }).click()]);
const pngPath = path.join(OUT, pngDl.suggestedFilename());
await pngDl.saveAs(pngPath);
const png = await readFile(pngPath);
check('Share: History → Share saves a PNG image', png.subarray(1, 4).toString() === 'PNG' && /^repx-workout-\d{4}-\d{2}-\d{2}\.png$/.test(pngDl.suggestedFilename()), pngDl.suggestedFilename());
await page.keyboard.press('Escape');
await page.locator('.share-preview').waitFor({ state: 'detached' });
await page.getByRole('button', { name: 'Save as template' }).click();
check('Templates: save a finished workout as a template', (await page.evaluate(() => JSON.parse(localStorage.getItem('gym-tracker:v1:data')).templates.length)) === 1);
await page.keyboard.press('Escape');
await nav('Workout').click();
await page.locator('.template-card').first().waitFor();
await page.locator('.template-card').first().getByRole('button', { name: /^Edit template/ }).click();
const tplName = page.locator('.panel').getByPlaceholder('e.g. Push Day');
await tplName.fill('Push Day');
await page.locator('.panel').getByRole('button', { name: 'More sets' }).first().click();
await page.locator('.panel').getByRole('button', { name: 'Add exercise' }).click();
await page.getByLabel('Exercise name').fill('plank');
await page.locator('.picker-item.lib', { hasText: /^Plank/ }).first().click();
const tplRows = await page.locator('.tpl-row').allInnerTexts();
check('Templates: editor lists exercises with set counts', tplRows.length === 2 && /3\s*sets/.test(tplRows[0]), JSON.stringify(tplRows));
await shot('21-template-editor');
await page.getByRole('button', { name: 'Save template' }).click();
await page.locator('.template-card', { hasText: 'Push Day' }).waitFor();
await page.getByRole('button', { name: 'Start Push Day' }).click();
await page.locator('.ex-title h1').waitFor();
check(
  'Templates: one tap starts the routine with planned sets',
  (await text('.workout-name')).includes('Push Day') && (await page.locator('.ex-tab').count()) === 3 && /of 3/.test(await text('.set-entry-head h2')) && (await text('.ex-tab.is-active .ex-tab-count')) === '0/3',
  `${await text('.set-entry-head h2')} | ${await text('.ex-tab.is-active .ex-tab-count')}`,
);
check('Templates: previous numbers pre-filled', (await weight.inputValue()) === '60' && (await reps.inputValue()) === '8');
await shot('22-template-workout');
await page.getByRole('button', { name: 'Discard workout' }).click();
await page.getByRole('button', { name: 'Discard', exact: true }).click();
await nav('Home').click();
check('Templates: quick start on Home', (await page.locator('.quick-tpl', { hasText: 'Push Day' }).count()) === 1);

// ---------------------------------------------------------------- Weekly goal
await page.getByRole('button', { name: 'Set a weekly goal' }).click();
const todayIdx = (new Date().getDay() + 6) % 7;
const goalDays = [todayIdx, (todayIdx + 2) % 7, (todayIdx + 4) % 7];
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
for (const d of goalDays) await page.locator('.panel').getByRole('button', { name: DAYS[d], exact: true }).click();
await shot('25-goal-sheet');
await page.getByRole('button', { name: 'Save goal' }).click();
await page.locator('.goal-box').waitFor();
const savedDays = await page.evaluate(() => JSON.parse(localStorage.getItem('gym-tracker:v1:data')).settings.trainingDays);
check('Goal: chosen weekdays saved', JSON.stringify(savedDays) === JSON.stringify([...goalDays].sort((a, b) => a - b)), JSON.stringify(savedDays));
check('Goal: streak card shows progress 1/3', /1\/3/.test(await text('.streak-side')) && (await page.locator('.goal-bar').getAttribute('aria-valuenow')) === '1', await text('.streak-side'));
check('Goal: this week strip marks today as trained', (await page.locator('.week-day.is-done.is-today').count()) === 1 && (await page.locator('.week-day').count()) === 7);
check('Goal: shows how many days are left', /2 more training days/.test(await text('.goal-box .streak-hint')), await text('.goal-box .streak-hint'));
const smallGoal = await smallTargets();
check('Goal: touch targets ≥48px', smallGoal.length === 0, smallGoal.join('; '));
await page.waitForTimeout(3500); // let toasts clear
await page.locator('.calendar-card').screenshot({ path: path.join(OUT, '23-home-calendar.png') });
await nav('Settings').click();
check('Goal: Settings shows the same days', (await page.locator('.day-picker .day-toggle[aria-pressed="true"]').count()) === 3);
await nav('Home').click();

// ---------------------------------------------------------------- Achievements
await page.locator('.trophy-card').click();
await page.locator('.shelf-item').first().waitFor();
check('Achievements: trophy shelf opens from Home', new URL(page.url()).pathname === '/achievements' && (await nav('Progress').getAttribute('aria-current')) === 'page');
const isOn = async (id) => (await page.locator(`[data-achievement="${id}"].is-on`).count()) === 1;
check('Achievements: workout, template and measurement badges unlocked', (await isOn('workouts-1')) && (await isOn('planner')) && (await isOn('measured')));
check('Achievements: locked badge shows progress', !(await isOn('workouts-10')) && /1 \/ 10 workouts/.test(await text('[data-achievement="workouts-10"]')), await text('[data-achievement="workouts-10"]'));
check('Achievements: no horizontal scroll', await noHScroll());
const smallAch = await smallTargets();
check('Achievements: touch targets ≥48px', smallAch.length === 0, smallAch.join('; '));
await shot('26-achievements');

// ---------------------------------------------------------------- Monthly recap
await nav('Home').click();
await page.getByRole('button', { name: 'Month so far' }).click();
await page.locator('.share-preview img').waitFor();
check('Recap: month summary with stats', /1\s*workout\b/.test(await text('.recap-stats')) && (await text('.panel h2')).includes('recap'), (await text('.recap-stats')).replace(/\s+/g, ' '));
await shot('27-recap');
const [recapDl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save image' }).click()]);
const recapPath = path.join(OUT, recapDl.suggestedFilename());
await recapDl.saveAs(recapPath);
check('Recap: saves a PNG image', (await readFile(recapPath)).subarray(1, 4).toString() === 'PNG' && /^repx-recap-\d{4}-\d{2}\.png$/.test(recapDl.suggestedFilename()), recapDl.suggestedFilename());
await page.keyboard.press('Escape');
await page.locator('.share-preview').waitFor({ state: 'detached' });

// ---------------------------------------------------------------- Supplements
await page.locator('.quick', { hasText: 'Supplements' }).click();
await page.getByText('No supplements yet.').waitFor();
check('Supplements: opens from Home, starts empty, Home tab stays active', new URL(page.url()).pathname === '/supplements' && (await nav('Home').getAttribute('aria-current')) === 'page');
await page.getByRole('button', { name: 'Add supplement' }).click();
const suppSheet = page.locator('.panel');
await suppSheet.getByRole('button', { name: 'Creatine', exact: true }).click();
check('Supplements: preset fills name and dose', (await suppSheet.getByPlaceholder('e.g. Creatine').inputValue()) === 'Creatine' && (await suppSheet.locator('input[inputmode=decimal]').inputValue()) === '5');
check('Supplements: dose field uses the decimal keypad', (await suppSheet.locator('input[inputmode=decimal]').count()) === 1);
await shot('30-supp-editor');
await suppSheet.getByRole('button', { name: 'Add supplement' }).click();
await page.locator('.dose-row').first().waitFor();
await page.getByRole('button', { name: 'Add supplement' }).click();
await suppSheet.getByPlaceholder('e.g. Creatine').fill('Fish oil');
await suppSheet.getByRole('button', { name: 'More times per day' }).click();
await suppSheet.getByRole('button', { name: 'Add supplement' }).click();
await page.locator('.dose-row', { hasText: 'Fish oil' }).waitFor();
check('Supplements: today checklist lists both', (await page.locator('.supp-day .dose-row').count()) === 2 && /0 of 3 doses/.test(await text('.supp-day-title')), await text('.supp-day-title'));
await page.getByRole('button', { name: 'Mark Creatine taken' }).click();
await page.getByRole('button', { name: 'Mark Fish oil taken (dose 1 of 2)' }).click();
check('Supplements: multi-dose shows 1/2', (await text('.dose-row[data-supplement="Fish oil"] .dose-count')) === '1/2');
await page.getByRole('button', { name: 'Mark Fish oil taken (dose 2 of 2)' }).click();
check('Supplements: all doses ticked off', /3 of 3 doses/.test(await text('.supp-day-title')) && (await page.locator('.supp-day .dose-row.is-done').count()) === 2, await text('.supp-day-title'));
await page.getByRole('button', { name: 'Undo Creatine' }).click();
check('Supplements: tapping a done item undoes it', /2 of 3 doses/.test(await text('.supp-day-title')));
await page.getByRole('button', { name: 'Mark Creatine taken' }).click();
await page.getByRole('button', { name: 'Previous day' }).click();
check('Supplements: can go back to yesterday', (await text('.supp-day-title')).includes('Yesterday'));
await page.getByRole('button', { name: 'Mark Creatine taken' }).click();
await page.getByRole('button', { name: 'Back to today' }).click();
await page.reload();
await page.locator('.supp-card').first().waitFor();
const suppStore = await page.evaluate(() => JSON.parse(localStorage.getItem('gym-tracker:v1:data')));
check('Supplements: saved and restored after refresh', suppStore.supplements.length === 2 && suppStore.supplementLogs.length === 4 && /3 of 3 doses/.test(await text('.supp-day-title')));
check('Supplements: 7-day strip per supplement', (await page.locator('.supp-card').first().locator('.supp-week li').count()) === 7);
check('Supplements: no horizontal scroll', await noHScroll());
const smallSupp = await smallTargets();
check('Supplements: touch targets ≥48px', smallSupp.length === 0, smallSupp.join('; '));
await page.waitForTimeout(3500); // let toasts clear
await shot('29-supplements');
await nav('Home').click();
await page.locator('.supp-today').waitFor();
check('Supplements: Home shows today\'s checklist', /3 of 3 doses taken/.test(await text('.supp-today')) && (await page.locator('.supp-today .dose-row').count()) === 2);
const suppBackup = await page.evaluate(() => localStorage.getItem('gym-tracker:v1:data'));
check('Supplements: included in saved data for JSON backup', JSON.parse(suppBackup).supplementLogs.length === 4);

// ---------------------------------------------------------------- 5 / 6 / 7 install
const manifest = await (await page.request.get(`${BASE}/manifest.webmanifest`)).json();
check(
  'Manifest: name, short_name, standalone, portrait, start_url, colors',
  manifest.name === 'REPX' &&
    manifest.short_name === 'REPX' &&
    manifest.display === 'standalone' &&
    manifest.orientation === 'portrait' &&
    manifest.start_url === '/' &&
    manifest.theme_color === '#1c1f24' &&
    manifest.background_color === '#1c1f24',
);
const sizes = manifest.icons.map((i) => `${i.sizes}:${i.purpose}`);
check('Manifest icons 192 + 512 (+ maskable)', ['192x192:any', '512x512:any', '512x512:maskable'].every((s) => sizes.includes(s)), sizes.join(', '));
for (const icon of manifest.icons) {
  const r = await page.request.get(BASE + icon.src);
  check(`Icon served: ${icon.src}`, r.ok() && r.headers()['content-type'] === 'image/png');
}
{
  // Chrome only evaluates installability outside incognito, so use a real (temporary) profile.
  const profile = await mkdtemp(path.join(os.tmpdir(), 'gym-e2e-'));
  const persistent = await chromium.launchPersistentContext(profile, { channel: process.env.E2E_CHANNEL ?? 'chrome', headless: true });
  const pp = persistent.pages()[0] ?? (await persistent.newPage());
  await pp.goto(BASE);
  await pp.evaluate(() => navigator.serviceWorker.ready);
  const cdpP = await persistent.newCDPSession(pp);
  const { installabilityErrors } = await cdpP.send('Page.getInstallabilityErrors');
  check('5. Chrome reports the app as installable (Android/desktop)', installabilityErrors.length === 0, JSON.stringify(installabilityErrors));
  const { url: manifestUrl, errors: manifestErrors } = await cdpP.send('Page.getAppManifest');
  check('5. Chrome parses the manifest without errors', manifestUrl && manifestErrors.length === 0, JSON.stringify(manifestErrors));
  await persistent.close();
  await rm(profile, { recursive: true, force: true });
}

// Simulate Android's beforeinstallprompt to verify the Install App button.
await page.evaluate(() => {
  localStorage.removeItem('gym-tracker:v1:install-dismissed');
  const ev = new Event('beforeinstallprompt', { cancelable: true });
  ev.prompt = async () => {
    window.__promptCalled = true;
  };
  ev.userChoice = Promise.resolve({ outcome: 'accepted' });
  window.dispatchEvent(ev);
});
await page.getByRole('button', { name: 'Install App' }).waitFor();
await shot('09-install-android');
await page.getByRole('button', { name: 'Install App' }).click();
check('5. Install App button triggers the native prompt', await page.evaluate(() => window.__promptCalled === true));

// Chrome cannot emulate display-mode over CDP, so simulate what each platform reports once installed.
for (const [platform, init, ua] of [
  [
    'Android/desktop (display-mode: standalone)',
    () => {
      const real = window.matchMedia.bind(window);
      window.matchMedia = (q) => (q.includes('display-mode: standalone') ? { matches: true, media: q, addEventListener() {}, removeEventListener() {} } : real(q));
    },
    ANDROID_UA,
  ],
  ['iPhone (navigator.standalone)', () => Object.defineProperty(navigator, 'standalone', { get: () => true }), IPHONE_UA],
]) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, userAgent: ua });
  await ctx.addInitScript(init);
  const sp = await ctx.newPage();
  await sp.goto(BASE);
  await sp.getByText('Ready to get stronger?').waitFor();
  await sp.evaluate(() => {
    const ev = new Event('beforeinstallprompt', { cancelable: true });
    ev.prompt = async () => {};
    ev.userChoice = Promise.resolve({ outcome: 'dismissed' });
    window.dispatchEvent(ev);
  });
  check(`7. Installed on ${platform}: no install prompt`, (await sp.locator('.install-card').count()) === 0);
  await sp.locator('.bottom-nav').getByRole('button', { name: 'Settings', exact: true }).click();
  check(`7. Installed on ${platform}: Settings says "Installed"`, (await sp.getByText('Installed.', { exact: false }).count()) === 1);
  await ctx.close();
}

const ios = await browser.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, userAgent: IPHONE_UA });
const ip = await ios.newPage();
await ip.goto(BASE);
await ip.getByRole('button', { name: 'How to install' }).click();
const guide = await ip.locator('.steps').innerText();
check(
  '6. iPhone Add to Home Screen guide (Safari → Share → Add to Home Screen → Add)',
  /Safari/.test(guide) && /Share/.test(guide) && /Add to Home Screen/.test(guide) && /Tap Add/.test(guide),
);
await ip.waitForTimeout(400); // let the sheet finish sliding in
await shot('10-ios-guide', ip);
const head = await ip.evaluate(() => ({
  capable: document.querySelector('meta[name=apple-mobile-web-app-capable]')?.content,
  touch: document.querySelector('link[rel=apple-touch-icon]')?.href,
  splash: document.querySelectorAll('link[rel=apple-touch-startup-image]').length,
  viewport: document.querySelector('meta[name=viewport]')?.content,
}));
check('6. iOS standalone meta + touch icon + launch images', head.capable === 'yes' && head.touch && head.splash >= 10 && /viewport-fit=cover/.test(head.viewport), `${head.splash} launch images`);
check('6. apple-touch-icon served', (await ip.request.get(head.touch)).ok());
await ios.close();

// ---------------------------------------------------------------- 14 offline
await nav('Home').click();
await page.evaluate(() => navigator.serviceWorker.ready);
await page.reload();
const controlled = await page.evaluate(() => !!navigator.serviceWorker.controller);
await phone.setOffline(true);
await page.goto(`${BASE}/history`);
await page.locator('h1', { hasText: 'History' }).waitFor();
check('14. App loads offline (deep link /history)', controlled && (await page.locator('.list-card').count()) >= 1);
await nav('Workout').click();
await page.getByRole('button', { name: 'Start empty workout' }).click();
await page.getByRole('button', { name: 'Add Exercise' }).click();
await page.getByLabel('Exercise name').fill('Deadlift');
await page.keyboard.press('Enter');
await weight.fill('100');
await reps.fill('5');
await page.getByRole('button', { name: 'Complete Set 1' }).click();
await page.getByRole('button', { name: 'Finish' }).click();
await page.getByRole('button', { name: 'Finish & save' }).click();
await page.locator('.share-preview img').waitFor();
check('14. Share card created offline', true);
await page.keyboard.press('Escape');
await page.getByText('Recent workouts').waitFor();
check('14. Full workout logged while offline', (await stored())?.workouts === 2 && (await stats())[0] === '2');
await nav('History').click();
await page.locator('.only-mobile .list-card').first().click();
const [offlinePdf] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export PDF' }).last().click()]);
check('14. PDF export works offline', !!offlinePdf.suggestedFilename());
await page.keyboard.press('Escape');
await phone.setOffline(false);

// ---------------------------------------------------------------- Recap offered at the start of a month
{
  const rc = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, userAgent: ANDROID_UA });
  const rp = await rc.newPage();
  await rp.clock.setFixedTime(new Date(2027, 0, 3, 10));
  const t0 = new Date(2026, 11, 14, 18).getTime();
  const seed = {
    schemaVersion: 1,
    exercises: [{ id: 'e1', name: 'Barbell Bench Press', createdAt: t0 }],
    workouts: [{ id: 'w1', name: 'Push', startedAt: t0, finishedAt: t0 + 3600_000, exercises: [{ id: 'we1', exerciseId: 'e1', sets: [{ id: 's1', weight: 100, reps: 3, completedAt: t0 }] }] }],
    measurements: [],
    templates: [],
    settings: {},
  };
  await rp.addInitScript((d) => {
    if (!localStorage.getItem('gym-tracker:v1:data')) localStorage.setItem('gym-tracker:v1:data', d);
  }, JSON.stringify(seed));
  await rp.goto(BASE + '/');
  await rp.locator('.recap-ready').waitFor();
  check('Recap: Home offers last month\'s recap in the first week', /December recap is ready/.test(await rp.locator('.recap-ready').innerText()));
  await rp.locator('.recap-open').click();
  await rp.locator('.share-preview img').waitFor();
  check('Recap: shows achievements unlocked that month', /100 kg bench/.test(await rp.locator('.earned').innerText()));
  await rp.locator('.share-preview img').screenshot({ path: path.join(OUT, '28-recap-card.png') });
  await rp.keyboard.press('Escape');
  await rp.reload();
  await rp.locator('.calendar-card').waitFor();
  check('Recap: card stays dismissed once opened', (await rp.locator('.recap-ready').count()) === 0);
  await rc.close();
}

// ---------------------------------------------------------------- 15 desktop
const backupNow = await page.evaluate(() => localStorage.getItem('gym-tracker:v1:data'));
const desk = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const dp = await desk.newPage();
await dp.goto(BASE);
await dp.evaluate((d) => localStorage.setItem('gym-tracker:v1:data', d), backupNow);
await dp.reload();
await dp.getByText('Recent workouts').waitFor();
check('15. Desktop: sidebar visible, bottom nav hidden', (await dp.locator('.sidebar').isVisible()) && !(await dp.locator('.bottom-nav').isVisible()));
await shot('11-desktop-home', dp);
await dp.locator('.sidebar').getByRole('button', { name: 'History' }).click();
check('15. Desktop: history table', await dp.locator('table.table').isVisible());
await shot('12-desktop-history', dp);
await dp.locator('.sidebar').getByRole('button', { name: 'Progress' }).click();
check('15. Desktop: progress charts', (await dp.locator('.chart svg').count()) >= 2);
await shot('13-desktop-progress', dp);
await dp.locator('.sidebar').getByRole('button', { name: 'Workout' }).click();
await dp.getByRole('button', { name: 'Start empty workout' }).click();
await dp.getByRole('button', { name: 'Add Exercise' }).click();
await dp.locator('.picker-item', { hasText: 'Bench Press' }).click();
await dp.getByText('Last time', { exact: true }).waitFor();
check('15. Desktop: two-column workout with comparison panel', (await dp.locator('.workout-grid .workout-col').count()) === 2);
check('15. Desktop: no horizontal scroll', await noHScroll(dp));
await shot('14-desktop-workout', dp);
await desk.close();

// ---------------------------------------------------------------- Exercise library
const lib = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, userAgent: ANDROID_UA });
const lp = await lib.newPage();
lp.on('pageerror', (e) => errors.push(e.message));
await lp.goto(BASE);
await lp.getByText('Ready to get stronger?').waitFor();
check('Library does not seed "My exercises" or stats', JSON.stringify(await stats(lp)) === JSON.stringify(['0', '0', '0', '0 kg-reps']));
await lp.getByRole('button', { name: /Exercise library/ }).click();
await lp.getByText('880 exercises', { exact: true }).waitFor();
check('Library: 880 open-source exercises', true);
await lp.getByLabel('Search exercises').fill('barbell deadlift');
await lp.locator('.lib-item').first().waitFor();
check('Library: search ranks exact name first', (await lp.locator('.lib-item strong').first().innerText()) === 'Barbell Deadlift');
await lp.getByLabel('Muscle').selectOption('hamstrings');
check('Library: muscle filter', (await lp.locator('.lib-item').count()) >= 1);
await lp.getByLabel('Muscle').selectOption('');
await shot('17-library', lp);
await lp.locator('.lib-item').first().click();
await lp.locator('.howto li').first().waitFor();
await lp.waitForFunction(() => [...document.querySelectorAll('.exanim img')].every((i) => i.complete && i.naturalWidth > 0));
const anim = await lp.evaluate(() => ({
  frames: document.querySelectorAll('.exanim img').length,
  name: getComputedStyle(document.querySelector('.exanim-b')).animationName,
}));
check('Library: animation alternates start/end frames', anim.frames === 2 && anim.name === 'exanim-frame', JSON.stringify(anim));
check('Library: step-by-step instructions', (await lp.locator('.howto li').count()) >= 3);
await lp.waitForTimeout(1400);
await shot('18-library-howto', lp);
await lp.getByRole('button', { name: 'Start workout with this' }).click();
await lp.locator('.ex-title h1', { hasText: 'Barbell Deadlift' }).waitFor();
check('Library: exercise added to a new workout', new URL(lp.url()).pathname === '/workout');
await lp.getByRole('button', { name: 'How to do it' }).click();
await lp.locator('.panel .exanim').waitFor();
check('Workout: "How to do it" opens the animation', (await lp.locator('.panel .howto li').count()) >= 3);
await lp.keyboard.press('Escape');
await lp.getByRole('button', { name: 'Add exercise' }).first().click();
await lp.getByLabel('Exercise name').fill('plank');
await lp.locator('.picker-section', { hasText: 'From the exercise library' }).waitFor();
await shot('19-picker-library', lp);
await lp.locator('.picker-item.lib', { hasText: /^Plank/ }).first().click();
await lp.locator('.ex-title h1', { hasText: 'Plank' }).waitFor();
const linked = await lp.evaluate(() => JSON.parse(localStorage.getItem('gym-tracker:v1:data')).exercises.map((e) => e.catalogId));
check('Picker: library exercises linked for instructions', linked.includes('Barbell_Deadlift') && linked.length === 2, JSON.stringify(linked));
await lp.evaluate(() => navigator.serviceWorker.ready);
await lp.reload();
await lp.locator('.ex-title h1').waitFor();
await lib.setOffline(true);
await lp.goto(`${BASE}/exercises`);
await lp.getByLabel('Search exercises').fill('barbell deadlift');
await lp.locator('.lib-item').first().click();
await lp.locator('.howto li').first().waitFor();
const offlineImgs = await lp.waitForFunction(() => [...document.querySelectorAll('.exanim img')].every((i) => i.complete && i.naturalWidth > 0), null, { timeout: 5000 }).then(() => true, () => false);
check('Library: works offline, viewed animations cached', offlineImgs);
await lib.setOffline(false);
await lib.close();

check('No console errors', errors.length === 0, errors.slice(0, 3).join(' | '));
console.log(`(ignored ${expectedOffline404s} uncached library thumbnails while offline)`);

await browser.close();
await new Promise((r) => server.httpServer.close(r));
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed. Screenshots in ${OUT}`);
process.exit(failed.length ? 1 : 0);
