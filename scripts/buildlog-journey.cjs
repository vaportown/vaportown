// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const pw = require('playwright-core');
const { resolvePinnedBrowserPath, pinnedChromiumLaunchOptions } = require('./buildlog-browser.cjs');
const { createBuildlogEssayFixture } = require('./fixtures/buildlog-essay-fixture.cjs');
const {
  buildBuildlogVelocityModel,
  createBuildlogEssayAnalysis,
  selectBuildlogEssayProvider,
} = require('../packages/domain/src/index.ts');

const base = (process.env.VAPOR_URL || 'http://127.0.0.1:5173').replace(/\/$/, '');
const output = process.env.VLINT_WALK_DIR;
const contexts = [];
const captures = new WeakMap();
const exceptions = [];

function captureAsset(request) {
  if (!['fetch', 'xhr'].includes(request.resourceType())) return false;
  const pathname = new URL(request.url()).pathname;
  return (
    (pathname.startsWith('/assets/buildlog.generated-') && pathname.endsWith('.json')) ||
    pathname.endsWith('/data/buildlog.generated.json')
  );
}

async function frame(page, selector) {
  const locator = page.locator(selector).first();
  await locator.waitFor();
  await locator.evaluate(async (element) => {
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const configured = parseFloat(
      getComputedStyle(document.documentElement).getPropertyValue('--anchor-offset'),
    );
    window.scrollTo({
      top: Math.max(
        0,
        element.getBoundingClientRect().top +
          window.scrollY -
          (Number.isFinite(configured) ? configured + 12 : 120),
      ),
      behavior: 'instant',
    });
  });
}

async function screenshot(page, name, selector) {
  if (!output) return;
  await fs.mkdir(output, { recursive: true });
  await page.evaluate(() => document.fonts.ready);
  if (selector) await frame(page, selector);
  await page.screenshot({ path: path.join(output, name) });
}

async function browserExecutable() {
  const metadata = JSON.parse(
    await fs.readFile(
      path.join(path.dirname(require.resolve('playwright-core/package.json')), 'browsers.json'),
      'utf8',
    ),
  );
  const chromium = metadata.browsers.find((browser) => browser.name === 'chromium');
  assert.ok(chromium, 'The pinned Playwright package must specify Chromium.');
  const revisions = [chromium.revision, ...Object.values(chromium.revisionOverrides || {})];
  const executable = await resolvePinnedBrowserPath(pw.chromium.executablePath(), revisions);
  return { executable, version: chromium.browserVersion };
}

async function context(browser, options, source = {}) {
  const result = await browser.newContext({ reducedMotion: 'reduce', ...options });
  contexts.push(result);
  result.setDefaultTimeout(10000);
  const capture = { attempts: 0, urls: [] };
  captures.set(result, capture);
  await result.route('**/*', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (!['http:', 'https:'].includes(url.protocol)) return route.continue();
    if (url.origin !== new URL(base).origin) return route.abort();
    if (captureAsset(request)) {
      capture.attempts++;
      capture.urls.push(url.pathname);
      if (source.failOnce && capture.attempts === 1) {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: '{"schemaVersion":1}',
        });
      }
      if (source.fixture) return route.fulfill({ status: 200, json: source.fixture });
    }
    if (url.pathname === '/api/auth/me') {
      return route.fulfill({ status: 401, json: { ok: false, error: 'UNAUTHORIZED' } });
    }
    if (url.pathname === '/api/analytics') return route.fulfill({ status: 204 });
    if (url.pathname.startsWith('/api/')) {
      return route.fulfill({ status: 404, json: { ok: false } });
    }
    return route.continue();
  });
  result.on('page', (page) => page.on('pageerror', (error) => exceptions.push(error.message)));
  return result;
}

async function noOverflow(page, label) {
  const dims = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  assert.ok(
    dims.scrollWidth <= dims.innerWidth + 1,
    `${label}: horizontal overflow ${dims.scrollWidth} > ${dims.innerWidth}`,
  );
}

async function openBuildlog(page) {
  await page.goto(`${base}/buildlog`);
  await page.getByRole('heading', { level: 1 }).waitFor();
  await page.locator('.be-topline').waitFor();
  await page.evaluate(() => document.fonts.ready);
}

async function verifyVelocityPage(page, feed, { isPhone = false, saveCheckpoints = false } = {}) {
  const velocity = buildBuildlogVelocityModel(feed);
  const analysis = createBuildlogEssayAnalysis(
    feed.operator?.events ?? [],
    feed.operator?.attribution ?? {
      deliveries: [],
      verifiedPullRequests: 0,
      ambiguousPullRequests: 0,
      unlinkedPullRequests: 0,
    },
  );

  // Confirm refocused section order and removal of duplicated #ratchet section.
  const sectionIds = await page.locator('article.be-essay > header[id], article.be-essay > section[id]').evaluateAll(
    (els) => els.map((el) => el.id),
  );
  assert.deepEqual(sectionIds, ['velocity', 'projects', 'days', 'sources']);
  assert.equal(await page.locator('#ratchet').count(), 0);
  await page
    .locator('a[href="/blog/formal-verification-and-testing"]')
    .first()
    .waitFor();

  await page.locator('#velocity .bv-prompts[href="/prompts"]').waitFor();

  // Verify topline KPIs.
  const commitsCard = await page.locator('.be-topline [data-metric="commits"] dd').innerText();
  assert.equal(commitsCard.replaceAll(',', ''), String(feed.stats.totalCommits));
  const promptsCard = await page.locator('.be-topline [data-metric="prompts"] dd').innerText();
  assert.equal(promptsCard.replaceAll(',', ''), String(analysis.totals.prompts));

  // Exercise unified 4-signal daily velocity overlay controls, SVG visibility, and all-off reset.
  const dailySignals = page.getByRole('group', { name: 'Daily measures', exact: true });
  for (const sig of ['tokens', 'lines', 'prs', 'prompts']) {
    const btn = dailySignals.locator(`button[data-signal="${sig}"]`);
    assert.equal(await btn.getAttribute('aria-pressed'), 'true');
  }
  const dailyPromptsBtn = dailySignals.locator('button[data-signal="prompts"]');
  assert.equal(await page.locator('#velocity .bv-combo-line-prompts').count(), 1);
  await dailyPromptsBtn.click();
  assert.equal(await dailyPromptsBtn.getAttribute('aria-pressed'), 'false');
  assert.equal(await page.locator('#velocity .bv-combo-line-prompts').count(), 0);
  // Toggling off the remaining 3 signals must automatically restore all 4 signals on.
  for (const sig of ['tokens', 'lines', 'prs']) {
    await dailySignals.locator(`button[data-signal="${sig}"]`).click();
  }
  for (const sig of ['tokens', 'lines', 'prs', 'prompts']) {
    assert.equal(await dailySignals.locator(`button[data-signal="${sig}"]`).getAttribute('aria-pressed'), 'true');
  }
  assert.equal(await page.locator('#velocity .bv-combo-line-prompts').count(), 1);

  assert.equal(await page.locator('#velocity .bv-combo-svg-daily .bv-combo-hit').count(), velocity.daily.length);
  assert.equal(await page.locator('#velocity .bv-table tbody tr').count(), velocity.daily.length);
  await noOverflow(page, isPhone ? 'phone velocity' : 'desktop velocity');
  if (saveCheckpoints) {
    await screenshot(page, isPhone ? '05-phone-velocity.png' : '01-desktop-velocity.png', '#velocity');
  }

  // Exercise project x day matrix and filtering.
  const projectMetricGroup = page.getByRole('group', { name: 'Project measure', exact: true });
  for (const label of ['Commits', 'PRs', 'File changes', 'Changed lines']) {
    const btn = projectMetricGroup.getByRole('button', { name: label, exact: true });
    await btn.click();
    assert.equal(await btn.getAttribute('aria-pressed'), 'true');
  }
  assert.equal(await page.locator('.bv-matrix-table tbody tr').count(), velocity.projects.rows.length);
  const fontOf = selector => page.locator(selector).first().evaluate(el => getComputedStyle(el).fontFamily);
  const hourNote = '.bv-hour-heading > :last-child';
  assert.match(await fontOf('.bv-toolbar-note'), /IBM Plex Sans/);
  assert.match(await fontOf('.bv-hour-heading > :first-child'), /OpenMono Nerd/);
  assert.match(await fontOf(hourNote), /IBM Plex Sans/);
  const firstProject = velocity.projects.rows[0].repoId;
  const excerptLinks = await page.locator('.bv-excerpts').count();
  if (excerptLinks > 0) assert.match(await fontOf('.bv-excerpts'), /OpenMono Nerd/);
  const firstRepoBtn = page.locator('.bv-matrix-table tbody .bv-repo-btn').first();
  await firstRepoBtn.click();
  assert.equal(await firstRepoBtn.getAttribute('aria-pressed'), 'true');
  await page.locator('#projects .bv-filter-pill').getByText(firstProject).waitFor();
  assert.equal(await page.locator('.bv-excerpts').count(), 0, 'A project filter must not show whole-day excerpt counts.');
  assert.match(await fontOf(hourNote), /OpenMono Nerd/);
  if (saveCheckpoints && !isPhone) {
    await screenshot(page, '02-project-matrix.png', '#projects');
  }
  await page.locator('#projects .bv-filter-pill button', { hasText: 'All projects' }).click();
  assert.equal(await page.locator('#projects .bv-filter-pill').count(), 0);
  assert.equal(await page.locator('.bv-excerpts').count(), excerptLinks);
  assert.match(await fontOf(hourNote), /IBM Plex Sans/);

  // Exercise compact 24-hour activity overlays and work summaries (no bulky hour-receipt drawer).
  const dayCards = page.locator('.bv-day-card');
  assert.equal(await dayCards.count(), velocity.days.length);
  const firstCardId = await dayCards.first().getAttribute('id');
  assert.equal(firstCardId, `day-${velocity.days.at(-1).date}`);
  assert.equal(await page.locator('.bv-hour-detail').count(), 0);
  assert.equal(await page.locator('.bv-hour-cell').count(), 0);

  for (let i = 0; i < velocity.days.length; i++) {
    const hourHits = dayCards.nth(i).locator('.bv-combo-svg-hourly .bv-combo-hit');
    assert.equal(await hourHits.count(), 24, `Day ${velocity.days[i].date} must plot all 24 hours.`);
  }

  // Verify shared signal toggles stay synchronized between #days and #velocity.
  const hourlySignals = page.getByRole('group', { name: 'Hourly measures', exact: true });
  const hourlyPromptsBtn = hourlySignals.locator('button[data-signal="prompts"]');
  await hourlyPromptsBtn.click();
  assert.equal(await hourlyPromptsBtn.getAttribute('aria-pressed'), 'false');
  assert.equal(await dailySignals.locator('button[data-signal="prompts"]').getAttribute('aria-pressed'), 'false');
  await hourlyPromptsBtn.click();
  assert.equal(await hourlyPromptsBtn.getAttribute('aria-pressed'), 'true');

  const orderGroup = page.getByRole('group', { name: 'Day sort order', exact: true });
  assert.equal(await dayCards.first().getAttribute('id'), `day-${velocity.days.at(-1).date}`);
  await orderGroup.getByRole('button', { name: 'Oldest first', exact: true }).click();
  assert.equal(await dayCards.first().getAttribute('id'), `day-${velocity.days[0].date}`);
  await orderGroup.getByRole('button', { name: 'Newest first', exact: true }).click();
  assert.equal(await dayCards.first().getAttribute('id'), `day-${velocity.days.at(-1).date}`);
  await orderGroup.getByRole('button', { name: 'Oldest first', exact: true }).click();
  assert.equal(await dayCards.first().getAttribute('id'), `day-${velocity.days[0].date}`);

  // Confirm initial peak hour matches Day 1 summary, then pin a distinct hour and verify readout updates.
  const firstDay = velocity.days[0];
  assert.ok(firstDay.summary.busiestHour, 'Day 1 must have a recorded busiest hour.');
  const peakHour = firstDay.summary.busiestHour.hour;
  const peakHh = String(peakHour).padStart(2, '0');
  const readout = dayCards.first().locator('.bv-combo-readout');
  await readout.getByText(`${peakHh}:00–${peakHh}:59`).waitFor();
  await readout.locator('.bv-combo-tag', { hasText: 'peak' }).waitFor();

  const otherHourCell =
    firstDay.hours.find((h) => h.hour !== peakHour && h.commits > 0) ??
    firstDay.hours.find((h) => h.hour !== peakHour);
  assert.ok(otherHourCell, 'Expected a distinct hour to inspect on Day 1.');
  const otherHh = String(otherHourCell.hour).padStart(2, '0');
  const otherHit = dayCards.first().locator('.bv-combo-svg-hourly .bv-combo-hit').nth(otherHourCell.hour);
  await otherHit.scrollIntoViewIfNeeded();
  await otherHit.click();
  await readout.getByText(`${otherHh}:00–${otherHh}:59`).waitFor();
  await readout.locator('.bv-combo-tag', { hasText: 'pinned' }).waitFor();
  assert.equal(await dayCards.first().locator('.bv-hour-detail').count(), 0);
  // Click again to unpin and confirm peak readout returns.
  await otherHit.click();
  await readout.getByText(`${peakHh}:00–${peakHh}:59`).waitFor();
  await noOverflow(page, isPhone ? 'phone daily overlay' : 'desktop daily overlay');
  if (saveCheckpoints && !isPhone) {
    await screenshot(page, '03-daily-hourly-overlay.png', `#day-${firstDay.date}`);
  }

  // Check tokens and provider distributions drawer.
  if (!isPhone) {
    const tokenLedger = page.locator('details.be-token-ledger');
    await tokenLedger.locator('summary').click();
    await tokenLedger.locator('.be-token-table').first().waitFor();
    assert.equal(await tokenLedger.locator('.be-caption').innerText(),
      'Antigravity and Claude separate fresh input from cache reads (with Claude cache writes included once in input). ' +
      'Codex includes cache reads in input and reasoning in output.');
    const returnsDetails = page.locator('details#returns');
    await returnsDetails.locator('summary').click();
    const sourceGroup = page.getByRole('group', { name: 'Explore an agent source', exact: true });
    for (const provider of ['antigravity', 'codex', 'claude']) {
      await sourceGroup.locator(`button[data-provider="${provider}"]`).click();
      const sel = selectBuildlogEssayProvider(analysis, provider);
      await page
        .locator('.be-selection-label')
        .filter({ hasText: `${sel.summary.prompts} prompts` })
        .waitFor();
    }
    await sourceGroup.getByRole('button', { name: /^All sources/ }).click();
    await noOverflow(page, 'desktop sources');
    if (saveCheckpoints) {
      await screenshot(page, '04-tokens-and-sources.png', '#sources');
    }
  }
}

async function main() {
  const { executable, version } = await browserExecutable();
  const browser = await pw.chromium.launch(pinnedChromiumLaunchOptions(executable));
  try {
    const feedRes = await fetch(`${base}/buildlog.json`);
    assert.equal(feedRes.status, 200, 'Expected /buildlog.json to be served.');
    const feed = await feedRes.json();

    // 1. Desktop canonical capture
    const desktopCtx = await context(browser, { viewport: { width: 1280, height: 900 } });
    const desktopPage = await desktopCtx.newPage();
    await openBuildlog(desktopPage);
    await verifyVelocityPage(desktopPage, feed, { isPhone: false, saveCheckpoints: true });

    // 2. Phone 320px dark touch capture
    const phoneCtx = await context(browser, {
      viewport: { width: 320, height: 568 },
      hasTouch: true,
      isMobile: true,
      colorScheme: 'dark',
    });
    const phonePage = await phoneCtx.newPage();
    await openBuildlog(phonePage);
    await verifyVelocityPage(phonePage, feed, { isPhone: true, saveCheckpoints: true });

    // 3. Malformed capture recovery + synthetic 3-provider fixture
    const { dataset: synthetic } = createBuildlogEssayFixture();
    const recoveryCtx = await context(
      browser,
      { viewport: { width: 1280, height: 900 } },
      { failOnce: true, fixture: synthetic },
    );
    const recoveryPage = await recoveryCtx.newPage();
    await recoveryPage.goto(`${base}/buildlog`);
    await recoveryPage.getByRole('alert').getByText('The recorded capture could not be opened.').waitFor();
    await screenshot(recoveryPage, '06-recovery.png');
    await recoveryPage.getByRole('button', { name: 'Try the capture again', exact: true }).click();
    await recoveryPage.locator('.be-topline').waitFor();
    await verifyVelocityPage(recoveryPage, synthetic, { isPhone: false, saveCheckpoints: false });
    await recoveryPage.locator('.be-topline [data-metric="prompts"]').getByText('No priced calls').waitFor();
    assert.equal(await recoveryPage.locator('#velocity .bv-table').getByText('Not priced').count(), 2);
    await screenshot(recoveryPage, '07-synthetic-capture.png', '#velocity');

    assert.deepEqual(exceptions, [], `Uncaught page errors: ${exceptions.join('; ')}`);
    console.log(
      JSON.stringify({
        ok: true,
        browser: version,
        days: buildBuildlogVelocityModel(feed).dates.length,
        repos: feed.repos.length,
      }),
    );
  } finally {
    await Promise.allSettled(contexts.map((ctx) => ctx.close()));
    await browser.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
