// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Pure generation of the ephemeral production configuration. Never edit the dev-safe base.
export function buildDeployWranglerConfig(baseConfig, env, sourceSha) {
  const config = structuredClone(baseConfig);
  config.account_id = env.accountId;

  if (Array.isArray(config.d1_databases) && config.d1_databases.length > 0) {
    const idx = config.d1_databases.findIndex((db) => db.binding === 'DB');
    const targetIdx = idx >= 0 ? idx : 0;
    config.d1_databases[targetIdx] = {
      ...config.d1_databases[targetIdx],
      database_id: env.databaseId,
      database_name: env.databaseName,
      migrations_dir:
        config.d1_databases[targetIdx].migrations_dir ?? '../../packages/db/migrations',
    };
  } else {
    config.d1_databases = [
      {
        binding: 'DB',
        database_name: env.databaseName,
        database_id: env.databaseId,
        migrations_dir: '../../packages/db/migrations',
      },
    ];
  }

  config.r2_buckets = (config.r2_buckets ?? []).filter(binding => binding.binding !== 'USER_BLOBS');
  if (env.r2BucketName === 'vaportown-public-plugin-registry') {
    throw new Error('The public plugin registry cannot be used for private device blobs');
  }
  if (env.r2BucketName) config.r2_buckets.push({ binding: 'USER_BLOBS', bucket_name: env.r2BucketName });

  if (typeof env.emailFrom !== 'string' || !env.emailFrom.trim()) {
    throw new Error('EMAIL_FROM is required for the production email binding');
  }
  // Cloudflare Email Service accepts the adapter's structured send() payload.
  // Restrict sender authority to the same address injected into runtime config:
  // https://developers.cloudflare.com/email-service/configuration/send-bindings/
  config.send_email = [
    ...(Array.isArray(config.send_email) ? config.send_email.filter((binding) => binding.name !== 'SEND_EMAIL') : []),
    { name: 'SEND_EMAIL', allowed_sender_addresses: [env.emailFrom] },
  ];

  config.vars = {
    ...(config.vars ?? {}),
    APP_ORIGIN: env.appOrigin,
    EMAIL_FROM: env.emailFrom,
    AUTH_MODE: 'live',
    PAIRED_NOTIFICATION_ANSWERS_ENABLED: env.appOrigin === 'https://vapor.town' ? 'true' : 'false',
    PAIRED_SESSION_INPUT_ENABLED: env.appOrigin === 'https://vapor.town' ? 'true' : 'false',
    PAIRED_SESSION_DECISIONS_ENABLED: env.appOrigin === 'https://vapor.town' ? 'true' : 'false',
    COMMIT_SHA: sourceSha,
    ...(env.posthogToken ? { POSTHOG_TOKEN: env.posthogToken } : {}),
    ...(env.stripePriceId ? { STRIPE_PRICE_ID: env.stripePriceId } : {}),
    // Retain the annual price ID to reconcile past purchases.
    ...(env.stripePriceIdAnnual ? { STRIPE_PRICE_ID_ANNUAL: env.stripePriceIdAnnual } : {}),
    ...(env.stripePortalConfigId ? { STRIPE_PORTAL_CONFIG_ID: env.stripePortalConfigId } : {}),
    ...(env.apnsKeyId ? { APNS_KEY_ID: env.apnsKeyId } : {}),
    ...(env.apnsTeamId ? { APNS_TEAM_ID: env.apnsTeamId } : {}),
    ...(env.apnsBundleId ? { APNS_BUNDLE_ID: env.apnsBundleId } : {}),
    ...(env.accountId ? { CF_ACCOUNT_ID: env.accountId } : {}),
    // Account-deletion PostHog cleanup also needs the POSTHOG_PERSONAL_API_KEY secret.
    ...(env.posthogProjectId ? { POSTHOG_PROJECT_ID: env.posthogProjectId } : {}),
    ...(env.telemetryEnabled ? { TELEMETRY_ENABLED: env.telemetryEnabled } : {}),
    // App Review sign-in stays off unless this and the APP_REVIEW_CODE_SHA256 secret are both set.
    ...(env.appReviewEmail ? { APP_REVIEW_EMAIL: env.appReviewEmail } : {}),
  };

  // Daily distribution counts and recovery (apps/web/src/server/telemetry-routes.ts).
  // Production only: the dev-safe base has no cron trigger.
  const crons = new Set([...(config.triggers?.crons ?? []), '17 4 * * *', '7,37 * * * *']);
  config.triggers = { ...(config.triggers ?? {}), crons: [...crons] };
  // Anonymous update-check counts, only when a dataset is configured.
  if (env.updateAnalyticsDataset) {
    config.analytics_engine_datasets = [
      ...(config.analytics_engine_datasets ?? []).filter((binding) => binding.binding !== 'UPDATE_CHECKS'),
      { binding: 'UPDATE_CHECKS', dataset: env.updateAnalyticsDataset },
    ];
  }

  // Keep the production passkey and native space counters separate from development.
  config.ratelimits = [
    ...(Array.isArray(config.ratelimits) ? config.ratelimits.filter((binding) =>
      binding.name !== 'PASSKEY_RATE_LIMITER' && binding.name !== 'SPACES_RATE_LIMITER') : []),
    { name: 'PASSKEY_RATE_LIMITER', namespace_id: '2001', simple: { limit: 30, period: 60 } },
    { name: 'SPACES_RATE_LIMITER', namespace_id: '2002', simple: { limit: 180, period: 60 } },
  ];

  if (!config.durable_objects) {
    config.durable_objects = {
      bindings: [{ name: 'USER_POOL_DO', class_name: 'UserPoolDO' }],
    };
  }
  if (!config.migrations) {
    config.migrations = [{ tag: 'v1', new_sqlite_classes: ['UserPoolDO'] }];
  }

  if (env.customDomain) {
    config.routes = [
      { pattern: env.customDomain, custom_domain: true },
      { pattern: `www.${env.customDomain}`, custom_domain: true },
    ];
    for (const mirror of env.mirrorDomains ?? []) {
      config.routes.push(
        { pattern: mirror, custom_domain: true },
        { pattern: `www.${mirror}`, custom_domain: true },
      );
    }
  }

  return config;
}
