// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from 'node:assert/strict';
import { enterpriseStatus, ENTERPRISE_RESEND_DELAY_MS } from '../packages/domain/src/enterprise.ts';
import { tsImport } from 'tsx/esm/api';
import { mkdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const require = createRequire(import.meta.url);
const { CLI_TERMS, FREE_FEATURES, PRICING, PRO_FEATURES } = await tsImport('../apps/web/src/data/plan-features.ts', import.meta.url);
const { openBrowser, inspectPage } = await import(pathToFileURL(join(dirname(require.resolve('@vaportown/vlint/package.json')), 'dist/index.js')));
const goal = process.argv[2];
const base = process.env.VAPOR_JOURNEY_URL;
assert.ok(base && /^http:\/\/127\.0\.0\.1:\d+$/.test(base), 'Start scripts/serve-cloud-journeys.mjs and pass its VAPOR_JOURNEY_URL.');
const output = resolve(process.env.VLINT_WALK_DIR ?? `artifacts/cloud-journeys/${goal}`);
await mkdir(output, { recursive: true });
const owned = await openBrowser({ from: process.cwd(), timeout: 15000 });
console.log(JSON.stringify({ browser: owned.receipt }));
let context;
try {
  context = await owned.browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const page = await context.newPage();
  const booking = goal === 'enterprise-booking';
  let authenticated = goal !== 'billing-signin' && !booking, active = false, checkoutCalls = 0;
  let intent, requestedPlan, portalCalls = 0;
  const now = Date.now();
  const failedAttempt = now - ENTERPRISE_RESEND_DELAY_MS;
  let call = { state: 'idle' };
  let unavailableReads = 0;
  const actions = [];
  const plans = [
    { id: 'monthly', amountCents: 1000, interval: 'month', currency: 'usd' },
    { id: 'annual', amountCents: 9600, interval: 'year', currency: 'usd' },
  ];
  let publicPlans = plans;
  let devices = [{ id: 'fixture-phone', name: 'Fixture iPhone', kind: 'ios', hostId: null, hasPushToken: true, apnsEnvironment: 'sandbox', createdAtMs: now, lastSeenAtMs: now }];
  const user = { id: 'fixture-user', email: 'fixture@example.test' };
  const errors = [];
  page.on('pageerror', (error) => errors.push(String(error)));
  await page.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== base) { await route.abort(); return; }
    if (!url.pathname.startsWith('/api/')) { await route.continue(); return; }
    const respond = (json, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(json) });
    switch (url.pathname) {
      case '/api/auth/session': return respond({ authenticated, authMode: 'live', user: authenticated ? user : null, session: null, passkeys: [] });
      case '/api/auth/logout': authenticated = false; return respond({ ok: true });
      case '/api/auth/magic-link':
        intent = route.request().postDataJSON().intent;
        return respond({ ok: true, message: 'Check your inbox for your sign-in link.' });
      case '/api/auth/verify':
        authenticated = true;
        if (intent === 'enterprise') call = enterpriseStatus({ state: 'waiting', requestedAtMs: now, attemptedAtMs: null }, now);
        return respond({ ok: true, user, intent });
      case '/api/account/enterprise': {
        if (route.request().method() === 'GET' && unavailableReads > 0) {
          unavailableReads--;
          return respond({ ok: false }, 503);
        }
        if (route.request().method() === 'POST') {
          const action = route.request().postDataJSON();
          actions.push(action);
          if (action.action === 'request') call = enterpriseStatus({ state: 'failed', requestedAtMs: failedAttempt, attemptedAtMs: failedAttempt }, now);
          if (action.action === 'resend') call = enterpriseStatus({ state: 'sent', requestedAtMs: failedAttempt, attemptedAtMs: now }, now);
        }
        return respond(call);
      }
      case '/api/billing/plans': return publicPlans ? respond({ ok: true, plans: publicPlans }) : respond({ ok: false }, 503);
      case '/api/billing/status': return respond({ plan: active ? 'pro' : 'free', status: active ? 'active' : 'inactive', active, currentPeriodEndMs: null, cancelAtPeriodEnd: false, configured: true, trialEligible: !active, plans });
      case '/api/billing/portal':
        portalCalls++;
        return respond({ ok: true, url: `${base}/account?portal=returned` });
      case '/api/billing/checkout':
        checkoutCalls++;
        requestedPlan = route.request().postDataJSON().plan;
        if (goal === 'billing-recovery' && checkoutCalls === 1) return respond({ ok: false, error: { code: 'STRIPE_ERROR', message: 'Checkout is temporarily unavailable. Please try again.' } }, 503);
        // Eligibility can change between presenting the offer and checking out.
        // The two declined trials must leave both screens on their original URL.
        if (goal === 'billing-recovery' && checkoutCalls <= 3) {
          return respond({ ok: true, trial: false, url: `${base}/account?checkout=unexpected` });
        }
        active = !booking;
        return respond({ ok: true, trial: goal !== 'billing-recovery', url: `${base}/account?checkout=success` });
      case '/api/devices': return respond({ devices });
      case '/api/iphone-beta':
        assert.equal(route.request().method(), 'GET');
        return respond({ userId: user.id, requestedAtMs: null });
      case '/api/devices/fixture-phone': devices = []; return respond({ ok: true, id: 'fixture-phone' });
      case '/api/device/approve': {
        const body = route.request().postDataJSON();
        if (body.userCode === 'ABCD-EFGH') return respond({ ok: false, error: { code: 'EXPIRED', message: 'Pairing code expired. Start again on your device for a new code.' } }, 410);
        assert.equal(body.userCode, 'WXYZ-2345'); return respond({ ok: true, device: { name: 'Fixture iPhone', kind: 'ios' } });
      }
      default: return respond({ ok: false, error: { code: 'UNMOCKED_ENDPOINT' } }, 404);
    }
  });
  const shot = async (name) => {
    await page.evaluate(() => document.fonts.ready);
    const inspection = await page.evaluate(inspectPage, { scope: null, touch: true, tapTarget: 24, scroll: false, scripts: false });
    const offCenter = inspection.findings.filter((f) => f.kind === 'off-center');
    assert.deepEqual(offCenter, [], `Vertical alignment findings at ${name}`);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `Horizontal overflow at ${name}`);
    await page.screenshot({ path: join(output, name), fullPage: true });
  };
  // Full-page pictures can hide a reply below the fold or behind the header.
  const checkVisible = async (notice) => {
    await notice.waitFor();
    const bounds = await notice.evaluate(node => {
      const { top, bottom } = node.getBoundingClientRect();
      const header = document.querySelector('.ui-sticky-header').getBoundingClientRect().bottom;
      return { top, bottom, header, height: innerHeight };
    });
    assert.ok(bounds.top >= bounds.header && bounds.bottom <= bounds.height + 1,
      `Show feedback in the viewport: ${JSON.stringify(bounds)}`);
  };
  const checkFeedback = async (text) => {
    await checkVisible(page.getByText(text, { exact: true }));
    assert.equal(await page.locator('.plans .status-banner').count(), 1, 'Show one result for the latest action');
  };
  const button = (name) => page.getByRole('button', { name, exact: true });
  const cta = () => button('Start your free month');
  const activated = () => page.getByText(/Vapor Pro is active/).waitFor();
  const requestAndRetry = async () => {
    const send = button('Email booking link');
    await send.evaluate(node => node.scrollIntoView({ block: 'center', behavior: 'instant' }));
    await send.click();
    await checkVisible(page.getByText(/couldn’t confirm delivery/));
    if (booking) await shot('06-delivery-recovery.png');
    await button('Send another copy').click();
    await checkVisible(page.getByText(/Booking link sent/));
    assert.equal(checkoutCalls, 1);
    assert.deepEqual(actions, [{ action: 'request', accountId: user.id },
      { action: 'resend', accountId: user.id, attemptedAtMs: failedAttempt }]);
  };
  if (goal === 'billing-signin') {
    await page.addInitScript(() => {
      if (location.pathname === '/auth') Object.defineProperty(window, 'PublicKeyCredential', { value: undefined, configurable: true });
    });
    await page.goto(`${base}/auth`);
    await page.getByText('This browser does not support passkeys. Use an email sign-in link instead.', { exact: true }).waitFor();
    assert.equal(await button('Sign in with a passkey').count(), 0);
    await page.locator('#auth-email').fill(user.email);
    const [link] = await Promise.all([
      page.waitForRequest(`${base}/api/auth/magic-link`),
      button('Send sign-in link').click(),
    ]);
    assert.equal(link.method(), 'POST');
    assert.deepEqual(link.postDataJSON(), { email: user.email });
    await page.getByText('Check your inbox for your sign-in link.', { exact: true }).waitFor();
    await shot('00-signin-email.png');

    await page.goto(`${base}/pricing`);
    await cta().waitFor();
    await page.evaluate(() => document.fonts.ready);
    await checkVisible(page.locator('.pricing-free a[href="/download"]'));
    await checkVisible(page.getByText('$10/month', { exact: true }));
    await checkVisible(cta());
    await checkVisible(page.locator('.pricing-billing .plan-note'));
    for (const copy of Object.values(PRICING)) await page.getByText(copy, { exact: true }).waitFor();
    assert.equal(await page.getByRole('link', { name: PRICING.guide }).getAttribute('href'), '/docs/cloud-relay');
    const compare = page.locator('.pricing-features summary');
    assert.equal(await page.locator('.pricing-features[open]').count(), 0);
    await shot('01-pricing.png');
    await compare.press('Enter');
    await page.getByText(CLI_TERMS, { exact: true }).waitFor();
    const features = page.locator('.plan-features');
    assert.equal(await features.count(), 2);
    for (const { title, detail } of PRO_FEATURES) {
      const row = features.last().getByRole('listitem').filter({ has: page.getByText(title + '.', { exact: true }) });
      assert.ok((await row.innerText()).includes(detail), title);
    }
    assert.deepEqual(await features.first().getByRole('listitem').allTextContents(), [...FREE_FEATURES]);
    const beta = features.last().getByRole('link', { name: 'iOS test build', exact: true });
    assert.equal(await beta.getAttribute('href'), '/account?ios=1');
    assert.match(await beta.locator('..').innerText(), /request iPhone beta access for free/);
    await shot('01a-comparison.png');
    await beta.click();
    await page.waitForURL('**/account?ios=1');
    await page.getByRole('heading', { name: 'Request iPhone beta access', exact: true }).waitFor();
    await page.getByText(/Testing is free/).first().waitFor();
    assert.equal(checkoutCalls, 0);
    await shot('01a-iphone.png');
    await page.goBack();
    await cta().waitFor();
    if (await page.locator('.pricing-features[open]').count()) await compare.click();
    // spec[verify vapor-pro.plans.monthly-annual]
    await page.getByRole('radio', { name: /Monthly/ }).press('ArrowRight');
    const yearly = page.getByRole('radio', { name: /Yearly/ });
    assert.ok(await yearly.isChecked());
    await page.getByText(/charges \$96\/year after 30 days/).waitFor();
    await cta().click();
    const email = page.getByLabel('Email address');
    assert.ok(await email.evaluate(input => document.activeElement === input), 'Focus the email field on entry');
    await email.fill(user.email);
    await email.press('Escape');
    assert.ok(await cta().evaluate(button => document.activeElement === button));
    await cta().press('Enter');
    await button('Back').click();
    assert.ok(await yearly.isChecked());
    await cta().click();
    assert.equal(await email.inputValue(), user.email);
    assert.equal(checkoutCalls, 0);
    await shot('01b-yearly.png');
    await email.press('Enter');
    await checkFeedback('Check your inbox for your sign-in link.');
    assert.ok(await email.evaluate(input => document.activeElement === input), 'Keep keyboard focus in the email field');
    await shot('02-signin-sent.png');

    // A delayed retry cannot pull the reader back after they leave the form.
    await page.setViewportSize({ width: 320, height: 560 });
    const retry = Promise.withResolvers();
    await page.route('**/api/auth/magic-link', route => retry.promise.then(() => route.fulfill({
      status: 503, json: { ok: false, error: { message: 'Try again later.' } },
    })), { times: 1 });
    const request = page.waitForRequest('**/api/auth/magic-link');
    await button('Send sign-in link').click();
    await request;
    const licensing = page.locator('.plans a[href="#licensing"]');
    await licensing.focus();
    await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
    retry.resolve();
    await page.getByText('Try again later.', { exact: true }).waitFor();
    assert.ok(await licensing.evaluate(link => document.activeElement === link && scrollY === 0),
      'A late reply preserves focus and reading position');
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${base}/auth/verify?token=fixture-link`);
    await page.waitForURL('**/account?checkout=success');
    await activated();
    assert.equal(checkoutCalls, 1);
    assert.equal(requestedPlan, 'annual');
    await shot('03-account-active.png');
    await requestAndRetry();
  } else if (goal === 'billing-recovery') {
    // spec[verify vapor-pro.price.from-billing]
    publicPlans = null;
    await page.goto(`${base}/pricing`);
    const retryPricing = page.getByRole('link', { name: 'Reload pricing' });
    await retryPricing.waitFor();
    assert.equal(await page.locator('.plan-pro button').count(), 0);
    assert.doesNotMatch(await page.locator('.plan-pro').innerText(), /\$/);
    await checkVisible(page.locator('.pricing-free a[href="/download"]'));
    await shot('00-pricing-unavailable.png');
    publicPlans = [{ ...plans[0], amountCents: 1250 }];
    await retryPricing.click();
    await page.getByText('$12.50/month', { exact: true }).waitFor();
    await page.getByText(/charges \$12\.50\/month after 30 days/).waitFor();
    assert.equal(await page.getByRole('radio').count(), 0);
    assert.equal(checkoutCalls, 0);
    await shot('00a-price-recovered.png');
    publicPlans = plans;
    await page.goto(`${base}/pricing?checkout=canceled`);
    await page.getByText(/canceled\. No charge was made/).waitFor(); await shot('01-checkout-canceled.png');
    await cta().click();
    await checkFeedback('Checkout is temporarily unavailable. Please try again.');
    await shot('02-checkout-error.png');
    const declinedTrial = async (attempt, next, image) => {
      const url = page.url();
      await cta().click();
      await checkFeedback('This checkout has no free trial. Choose the plan again to continue at the listed price.');
      await button(next).waitFor();
      assert.equal(await cta().count(), 0);
      await shot(image);
      assert.equal(checkoutCalls, attempt);
      assert.equal(page.url(), url);
      assert.equal(active, false);
    };
    await declinedTrial(2, 'Start Vapor Pro', '03-pricing-no-trial.png');
    await page.goto(`${base}/account`);
    await declinedTrial(3, 'Upgrade to Vapor Pro', '04-billing-no-trial.png');
    await button('Upgrade to Vapor Pro').click();
    await page.waitForURL('**/account?checkout=success'); await activated();
    assert.equal(checkoutCalls, 4); await shot('05-checkout-recovered.png');
    // The adjacent pairing link has its own destination, even within the billing row.
    await page.setViewportSize({ width: 320, height: 420 });
    const portal = Promise.withResolvers();
    await page.route('**/api/billing/portal', route => portal.promise.then(() => route.fulfill({
      status: 503, json: { ok: false },
    })), { times: 1 });
    await button('Manage billing').click();
    const pair = page.getByRole('link', { name: 'Pair a device' });
    const position = await pair.evaluate(link => {
      link.focus({ preventScroll: true });
      link.scrollIntoView({ block: 'end', behavior: 'instant' });
      return scrollY;
    });
    portal.resolve();
    await page.getByText('Billing redirect failed.').waitFor();
    assert.ok(await pair.evaluate((link, y) => document.activeElement === link && scrollY === y, position),
      'A late billing error must leave the pairing link in place');
    await page.setViewportSize({ width: 390, height: 844 });
    // Open and dismiss the confirmation with the synthetic subscription intact.
    await button('Delete my Vapor account').click();
    await page.getByText(/Vapor requests cancellation of the Pro subscriptions it finds/).waitFor();
    await page.getByRole('link', { name: 'Read about deletion and refunds' }).waitFor();
    assert.equal(await button('Delete account').isDisabled(), true);
    await button('Keep my account').click();
    await button('Delete my Vapor account').waitFor();
    assert.equal(await page.locator('#delete-confirm').count(), 0);
    assert.equal(checkoutCalls, 4);
    assert.equal(active, true);
    await button('Revoke').click();
    await page.getByText('No devices paired.').waitFor();
    assert.ok(await page.getByText('Device revoked.').isVisible());
  } else if (booking) {
    await page.setViewportSize({ width: 320, height: 740 });
    await page.goto(base);
    const homePlans = page.locator('nav[aria-label="Resources"]');
    const pricing = homePlans.getByRole('link', { name: "Pricing", exact: true });
    assert.equal(await pricing.getAttribute('href'), '/pricing');
    await pricing.focus();
    await homePlans.screenshot({ path: join(output, '00-home.png'), animations: 'disabled' });
    await pricing.click();
    await page.waitForURL('**/pricing');
    await cta().waitFor();
    await page.locator('.plans a[href="#enterprise"]').click();
    await page.waitForURL('**/pricing#enterprise');
    const offer = page.locator('#enterprise');
    await offer.getByText('Booking requires Vapor Pro.', { exact: true }).waitFor();
    await offer.locator('summary').click();
    await offer.getByText(/Subscribe to Vapor Pro/).waitFor();
    assert.equal(await offer.getByRole('listitem').count(), 3);
    await shot('00a-booking-steps.png');
    const book = offer.getByRole('link', { name: 'Book a call', exact: true });
    assert.equal(await book.getAttribute('href'), '/account?enterprise=1');
    await page.evaluate(() => document.fonts.ready);
    await book.focus();
    const box = await book.boundingBox();
    assert.equal(await book.evaluate(link => link.getClientRects().length), 1, 'Keep the booking link in one focus ring.');
    assert.ok(box && box.height >= 24, 'Give the call link a full tap target.');
    await page.goto(`${base}/account`);
    await page.getByText('$10/month or $96/year', { exact: true }).waitFor();
    await page.getByRole('link', { name: 'Book an Enterprise call' }).waitFor();
    assert.equal(await page.getByRole('region', { name: /Enterprise call|Subscription/ }).count(), 0);
    assert.equal(checkoutCalls, 0);
    await page.setViewportSize({ width: 1280, height: 920 });
    await page.goto(`${base}/pricing`);
    await cta().waitFor();
    await page.getByText('From $5,000/month for small teams').waitFor();
    assert.equal(await page.getByRole('link', { name: 'Ben Guo' }).getAttribute('href'), 'https://www.linkedin.com/in/hraness');
    await shot('01-offer.png');
    await page.getByRole('link', { name: 'Book a call', exact: true }).click();
    await page.waitForURL('**/account?enterprise=1');
    const hero = page.locator('.plans .section-head');
    await hero.getByText(/Booking requires Vapor Pro/).waitFor();
    await page.setViewportSize({ width: 320, height: 740 });
    await page.goto(`${base}/pricing#licensing`);
    await cta().waitFor();
    // A direct link must reach the offer before Playwright scrolls to click it.
    await page.waitForFunction(() => {
      const link = document.querySelector('.plans #licensing .btn');
      if (!link) return false;
      const { top, bottom } = link.getBoundingClientRect();
      return top >= 0 && bottom <= innerHeight;
    }, null, { timeout: 5000 });
    await page.goto(`${base}/pricing`);
    await cta().waitFor();
    await page.locator('.plans a[href="#licensing"]').click();
    await page.waitForURL('**/pricing#licensing');
    const licensing = page.locator('#licensing');
    const discuss = licensing.getByRole('link', { name: 'Discuss licensing' });
    await licensing.getByText(/Booking requires Vapor Pro/).waitFor();
    assert.doesNotMatch(await licensing.innerText(), /\$|checkout/i);
    await shot('01-licensing.png');
    // spec[verify vapor-pro.price.from-billing]
    publicPlans = [];
    await discuss.click();
    await page.waitForURL('**/account?enterprise=1');
    await hero.getByText(/commercial licensing/i).waitFor();
    const email = page.getByLabel('Email address');
    await hero.getByText('Pro pricing is unavailable.').waitFor();
    assert.equal(await hero.getByText(/\$/).count(), 0, 'Never reuse the previous prices when the plan list is empty');
    await email.fill(user.email);
    await shot('02-unavailable.png');
    publicPlans = null;
    const failed = page.waitForResponse((response) => new URL(response.url()).pathname === '/api/billing/plans' && response.status() === 503);
    await button('Reload pricing').click();
    await failed;
    await button('Reload pricing').waitFor();
    publicPlans = [{ ...plans[0], amountCents: 1250 }];
    await button('Reload pricing').click();
    await hero.getByText('$12.50/month', { exact: true }).waitFor();
    assert.equal(await email.inputValue(), user.email, 'Reloading prices preserves the sign-in form');
    assert.equal(intent, undefined);
    assert.equal(checkoutCalls, 0);
    publicPlans = plans;
    await page.reload();
    const prices = hero.getByText('$10/month or $96/year', { exact: true });
    const trial = hero.getByText('Eligible accounts get the first 30 days free.', { exact: true });
    await prices.waitFor();
    await trial.waitFor();
    await page.evaluate(() => document.fonts.ready);
    const input = await email.boundingBox();
    for (const offer of [prices, trial]) {
      const bounds = await offer.boundingBox();
      assert.ok(bounds && input && bounds.y >= 0 && bounds.y + bounds.height <= Math.min(input.y, 740),
        'Show the Pro price and trial before email entry in the initial phone viewport');
    }
    await page.getByText('From $5,000/month for small teams').waitFor();
    await email.fill(user.email);
    await shot('02-verify.png');
    const emailTop = () => email.evaluate(node => node.getBoundingClientRect().top + scrollY);
    const before = await emailTop();
    await button('Send verification link').click();
    await checkFeedback(/for a one-time verification link/);
    assert.equal(await emailTop(), before, 'Keep the email field in place');
    assert.equal(intent, 'enterprise');
    assert.deepEqual(actions, []);
    // The verified token, not local storage, must carry the request between browsers.
    await page.evaluate(() => localStorage.clear());
    await page.goto(`${base}/auth/verify?token=fixture-link`);
    await page.waitForURL('**/account?enterprise=1');
    await page.getByText('Email verified · Call requested').waitFor();
    assert.ok(call.expiresAtMs > Date.now(), 'The requested call must have time left for checkout');
    await page.getByRole('radio', { name: /Yearly/ }).check();
    await page.getByText(/charges \$96\/year/).waitFor();
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    await shot('03-subscribe.png');
    await cta().click();
    await page.waitForURL('**/account?checkout=success');
    await page.getByText(/Waiting for Stripe/).waitFor();
    assert.equal(requestedPlan, 'annual');
    assert.equal(await cta().count(), 0);
    assert.equal(await page.getByText(/Booking link sent/).count(), 0);
    await shot('04-confirming.png');
    active = true;
    call = enterpriseStatus({ state: 'sent', requestedAtMs: now, attemptedAtMs: now }, now);
    await activated();
    await page.getByText(/Booking link sent/).waitFor();
    assert.deepEqual(actions, []);
    await shot('05-booking-sent.png');
    // Pro can be active before the separate delivery status is readable.
    const delivery = page.getByRole('region', { name: 'Enterprise call' });
    unavailableReads = 20;
    await page.reload();
    await activated();
    await delivery.getByRole('alert').waitFor({ timeout: 5000 });
    assert.equal(await button('Manage billing').isVisible(), true);
    assert.deepEqual(await delivery.getByRole('button').allTextContents(), ['Refresh status']);
    assert.equal(await page.getByText(/Booking link sent/).count(), 0);
    assert.equal(await cta().count(), 0);
    await shot('05a-booking-status.png');
    unavailableReads = 0;
    await delivery.getByRole('button', { name: 'Refresh status' }).click();
    await page.getByText(/Booking link sent/).waitFor();
    // A transient failure also recovers when the reader leaves the page open.
    unavailableReads = 1;
    await page.reload();
    await activated();
    await page.getByText(/Booking link sent/).waitFor({ timeout: 10000 });
    assert.equal(unavailableReads, 0);
    assert.equal(checkoutCalls, 1);
    assert.deepEqual(actions, [], 'Reloading status must not send another booking email');
    // A refresh can fail to read devices with or without an available subscription.
    const failOnce = path => page.route('**/api/' + path,
      route => route.fulfill({ status: 503, json: { ok: false } }), { times: 1 });
    const subscription = page.getByRole('region', { name: 'Subscription' });
    for (const missingPlan of [true, false]) {
      await failOnce('billing/portal');
      await button('Manage billing').click();
      await subscription.getByText('Billing redirect failed.').waitFor();
      await failOnce('devices');
      if (missingPlan) await failOnce('billing/status');
      await delivery.getByRole('button', { name: 'Refresh status' }).click();
      await page.getByText(/Could not load paired devices|No devices paired/).first().waitFor();
      const warning = /Could not load paired devices/;
      assert.equal(await page.getByRole('alert').filter({ hasText: warning }).count(), 1);
      assert.equal(await subscription.getByText(warning).count(), 0);
      assert.equal(await page.getByText(/No devices paired|Billing redirect failed/).count(), 0);
      assert.match(await delivery.innerText(), /Booking link sent/);
      assert.doesNotMatch(await delivery.innerText(), /subscribe to Vapor Pro/i);
      await (missingPlan ? subscription.getByRole('button', { name: 'Try again' })
        : delivery.getByRole('button', { name: 'Refresh status' })).click();
      await button('Revoke').waitFor();
      assert.equal(await page.getByText(warning).count(), 0);
    }
    await button('Manage billing').click();
    await page.waitForURL('**/account?portal=returned');
    await button('Manage billing').waitFor();
    assert.equal(portalCalls, 1);
    await page.setViewportSize({ width: 1100, height: 840 });
    // Keep a verified request and a known free plan distinct from an unread plan.
    active = false;
    for (const requested of [false, true]) {
      call = enterpriseStatus(requested ? { state: 'waiting', requestedAtMs: now, attemptedAtMs: null } : null, now);
      await failOnce('billing/status');
      await page.goto(`${base}/account?enterprise=1`);
      await subscription.getByText('Could not load your subscription.').waitFor();
      assert.doesNotMatch(await delivery.innerText(), /subscribe to Vapor Pro|you have Vapor Pro/i);
      assert.deepEqual(await delivery.getByRole('button').allTextContents(), requested ? ['Cancel request'] : []);
      if (requested) assert.match(await delivery.innerText(), /Call requested/);
      await subscription.getByRole('button', { name: 'Try again' }).click();
      await delivery.getByText(/subscribe to Vapor Pro/i).waitFor();
    }
    // Lose a reply after the request has left the page.
    const holdSubmission = async (name) => {
      const submitted = Promise.withResolvers();
      const respond = Promise.withResolvers();
      const outage = async route => {
        if (route.request().method() !== 'POST') return route.fallback();
        submitted.resolve();
        await respond.promise;
        await route.fulfill({ status: 503, json: { state: 'unavailable' } });
      };
      await page.route('**/api/account/enterprise', outage);
      await button(name).click();
      await submitted.promise;
      return async () => {
        respond.resolve();
        await delivery.getByRole('alert').waitFor();
        await page.unroute('**/api/account/enterprise', outage);
      };
    };
    // A pending call must finish before a subscription refresh can switch viewers.
    call = { state: 'idle' };
    await page.goto(`${base}/account?checkout=success`);
    await button('Request a call').waitFor();
    const finish = await holdSubmission('Request a call');
    assert.ok(await subscription.getByRole('button', { name: 'Refresh status' }).isDisabled());
    await finish();
    active = true;
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto(`${base}/account`);
    await button('Email booking link').waitFor();
    assert.deepEqual(actions, [], 'Navigation must not send mail');
    // Check both reading order and on-screen placement with the device and beta sections present.
    const belowPlan = () => delivery.evaluate(node => {
      const plan = document.querySelector('section[aria-label="Subscription"]');
      return plan && Boolean(plan.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING)
        && plan.getBoundingClientRect().bottom <= node.getBoundingClientRect().top;
    });
    assert.ok(await belowPlan(), 'The optional booking form starts below the subscription.');
    // An uncertain reply calls for a status read, never another submission.
    const release = await holdSubmission('Email booking link');
    const other = page.getByRole('link', { name: 'Pair a device' });
    await other.focus();
    await release();
    assert.ok(await other.evaluate(node => document.activeElement === node), 'A late result must preserve focus.');
    assert.deepEqual(await delivery.getByRole('button').allTextContents(), ['Refresh status']);
    // An unavailable mail service returns 503 on submit, then 200 unavailable on read.
    call = { state: 'unavailable' };
    await delivery.getByRole('button', { name: 'Refresh status' }).click();
    await subscription.locator('button:enabled').waitFor();
    await checkVisible(delivery.getByText('Booking email is unavailable. Try again later.'));
    await failOnce('billing/portal');
    await button('Manage billing').click();
    await subscription.getByText('Billing redirect failed.').waitFor();
    assert.deepEqual(await delivery.getByRole('button').allTextContents(), ['Refresh status']);
    call = enterpriseStatus({ state: 'sent', requestedAtMs: now, attemptedAtMs: now }, now);
    await delivery.getByRole('button', { name: 'Refresh status' }).click();
    await checkVisible(delivery.getByText(/Booking link sent/));
    assert.ok(await belowPlan(), 'Reading a receipt keeps the request below the subscription that preceded it.');
    assert.deepEqual(actions, [], 'Recover a lost result without resending.');
    call = { state: 'idle' };
    await page.goto(`${base}/pricing#licensing`);
    await discuss.click();
    await requestAndRetry();
    await shot('07-recovered.png');
    // Let each response finish reading its bytes before logout. Even a late
    // JSON result from a completed request must respect the current account.
    for (const endpoint of ['/api/auth/session', '/api/account/enterprise']) {
      authenticated = true;
      await page.goto(`${base}/account?checkout=success`);
      await activated();
      const refresh = delivery.getByRole('button', { name: 'Refresh status' });
      await refresh.waitFor();
      await page.evaluate((path) => {
        const decode = Response.prototype.json;
        Response.prototype.json = async function () {
          const value = await decode.call(this);
          if (new URL(this.url).pathname === path) {
            Response.prototype.json = decode;
            await new Promise((resume) => { window.finishAccountRead = resume; });
          }
          return value;
        };
      }, endpoint);
      await refresh.click();
      await page.waitForFunction(() => typeof window.finishAccountRead === 'function');
      await button('Sign out').click();
      await page.locator('#account-email').waitFor();
      await page.evaluate(async () => {
        window.finishAccountRead();
        await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
      });
      assert.equal(await page.locator('#account-email').isVisible(), true, endpoint);
      assert.equal(await page.getByText('Signed out.', { exact: true }).isVisible(), true, endpoint);
      assert.equal(await page.getByText(user.email, { exact: true }).count(), 0, endpoint);
      assert.equal(await button('Sign out').count(), 0, endpoint);
      assert.equal(await page.getByText(/Vapor Pro is active/).count(), 0, endpoint);
      assert.equal(await delivery.count(), 0, endpoint);
      assert.equal(await subscription.count(), 0, endpoint);
    }
    assert.equal(checkoutCalls, 1);
    assert.equal(actions.length, 2);
    await shot('08-signed-out.png');
  } else if (goal === 'device-recovery') {
    await page.goto(`${base}/device?code=ABCD-EFGH`);
    const code = page.getByLabel('Pairing Code (XXXX-XXXX)'); await code.waitFor(); assert.equal(await code.inputValue(), 'ABCD-EFGH');
    await shot('01-device-code.png'); await page.getByRole('button', { name: /^Approve device$/i }).click();
    await page.getByText('Pairing code expired. Start again on your device for a new code.', { exact: true }).waitFor();
    await shot('02-device-expired.png'); await code.fill('WXYZ-2345');
    await page.getByRole('button', { name: /^Approve device$/i }).click();
    await page.getByText(/You can return to your Mac, Linux/).waitFor(); await shot('03-device-approved.png');
  } else throw new Error(`Unknown journey ${goal}`);
  assert.deepEqual(errors, []);
  await writeFile(join(output, 'browser.json'), JSON.stringify(owned.receipt, null, 2) + '\n');
  console.log(`Journey ${goal}: passed. ${output}`);
} finally {
  await context?.close(); await owned.close();
}
