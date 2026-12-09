/**
 * TubeNote — Serverless Free / Pro Monetization & Gumroad License Manager
 * - Free Tier:
 *     * Unlimited raw text copy & .txt download
 *     * 3 Clean Timestamped Markdown (.md) exports per day
 *     * 1 default AI Summary preset ("Key Summary")
 * - Pro Tier ($9 one-time via Gumroad):
 *     * Unlimited Clean Paragraph-Merged Markdown, .srt & .json exports
 *     * Automatic Chapter Table of Contents export
 *     * All AI Summary presets ("Study Notes", "Action Items") + Custom AI Prompt editor
 * - Verifies license keys strictly via POST https://api.gumroad.com/v2/licenses/verify
 * - Caches verified state in chrome.storage.local with refunded/disputed key revocation
 *   and 30-day offline grace period.
 * - Production build contains ZERO hardcoded test or bypass keys.
 */
(function (root) {
  'use strict';

  const ns = (root.TubeNote = root.TubeNote || {});

  const CONFIG = {
    GUMROAD_VERIFY_URL: 'https://api.gumroad.com/v2/licenses/verify',
    // Replace with your live Gumroad Product ID before publishing Pro purchases
    GUMROAD_PRODUCT_ID: 'tubenote-pro-exporter',
    GUMROAD_CHECKOUT_URL: 'https://gumroad.com/l/tubenote-pro',
    CHATTABLE_PROMO_URL: 'https://github.com/ZhannaBee/chattable-ai-exporter',
    PROMPTKIT_PROMO_URL: 'https://github.com/ZhannaBee/promptkit-ai-extension',
    FREE_DAILY_MD_LIMIT: 3,
    OFFLINE_GRACE_MS: 30 * 24 * 60 * 60 * 1000, // 30 days
    REVERIFY_INTERVAL_MS: 24 * 60 * 60 * 1000,  // 24 hours
    STORAGE_KEYS: {
      LICENSE: 'tubenote_license_v1',
      QUOTA: 'tubenote_daily_quota_v1',
      CUSTOM_PROMPT: 'tubenote_custom_prompt_v1',
      PREFS: 'tubenote_prefs_v1',
      THEME: 'tubenote_theme_v1'
    }
  };

  function getLocalDateKey(now) {
    const d = now instanceof Date ? now : new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return y + '-' + m + '-' + day;
  }

  function maskLicenseKey(key) {
    const clean = String(key || '').trim();
    if (clean.length <= 8) return '****';
    return clean.slice(0, 4) + '-****-' + clean.slice(-4);
  }

  function createDefaultStorageAdapter() {
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      return {
        get(keys) {
          return new Promise((resolve, reject) => {
            chrome.storage.local.get(keys, (res) => {
              if (chrome.runtime && chrome.runtime.lastError) {
                reject(new Error(chrome.runtime.lastError.message));
              } else {
                resolve(res || {});
              }
            });
          });
        },
        set(items) {
          return new Promise((resolve, reject) => {
            chrome.storage.local.set(items, () => {
              if (chrome.runtime && chrome.runtime.lastError) {
                reject(new Error(chrome.runtime.lastError.message));
              } else {
                resolve();
              }
            });
          });
        },
        remove(keys) {
          return new Promise((resolve, reject) => {
            chrome.storage.local.remove(keys, () => {
              if (chrome.runtime && chrome.runtime.lastError) {
                reject(new Error(chrome.runtime.lastError.message));
              } else {
                resolve();
              }
            });
          });
        }
      };
    }

    const mem = Object.create(null);
    return {
      async get(keys) {
        const keyList = Array.isArray(keys) ? keys : [keys];
        const out = {};
        for (const k of keyList) {
          if (k in mem) out[k] = mem[k];
        }
        return out;
      },
      async set(items) {
        Object.assign(mem, items);
      },
      async remove(keys) {
        const keyList = Array.isArray(keys) ? keys : [keys];
        for (const k of keyList) delete mem[k];
      }
    };
  }

  function createLicenseManager(deps) {
    const opts = deps || {};
    const storage = opts.storage || createDefaultStorageAdapter();
    const fetchFn = opts.fetchFn || (typeof fetch === 'function' ? fetch.bind(root) : null);
    const nowFn = opts.nowFn || (() => new Date());
    const productId = opts.productId || CONFIG.GUMROAD_PRODUCT_ID;

    async function getRawRecord() {
      const data = await storage.get([CONFIG.STORAGE_KEYS.LICENSE]);
      return data[CONFIG.STORAGE_KEYS.LICENSE] || null;
    }

    async function getLicenseState() {
      const cached = await getRawRecord();
      if (!cached || cached.tier !== 'pro' || !cached.licenseKey) {
        return {
          tier: 'free',
          active: false,
          mode: 'free',
          maskedKey: '',
          verifiedAt: null,
          lastOnlineVerifiedAt: null,
          offlineGrace: false,
          offlineGraceExpired: false,
          offlineDaysRemaining: 0,
          email: ''
        };
      }

      const nowMs = nowFn().getTime();
      const lastOnlineMs = new Date(cached.lastOnlineVerifiedAt || cached.verifiedAt || 0).getTime();
      const ageMs = nowMs - lastOnlineMs;
      const validTimestamp = Number.isFinite(lastOnlineMs) && lastOnlineMs > 0;
      const withinGrace = validTimestamp && ageMs >= 0 && ageMs <= CONFIG.OFFLINE_GRACE_MS;

      if (!withinGrace) {
        return {
          tier: 'free',
          active: false,
          mode: 'offline_expired',
          maskedKey: cached.maskedKey || maskLicenseKey(cached.licenseKey),
          licenseKey: cached.licenseKey,
          verifiedAt: cached.verifiedAt || null,
          lastOnlineVerifiedAt: cached.lastOnlineVerifiedAt || cached.verifiedAt || null,
          offlineGrace: false,
          offlineGraceExpired: true,
          offlineDaysRemaining: 0,
          email: cached.email || ''
        };
      }

      const daysRemaining = Math.max(0, Math.ceil((CONFIG.OFFLINE_GRACE_MS - ageMs) / (24 * 60 * 60 * 1000)));
      return {
        tier: 'pro',
        active: true,
        mode: cached.mode || 'gumroad',
        maskedKey: cached.maskedKey || maskLicenseKey(cached.licenseKey),
        licenseKey: cached.licenseKey,
        verifiedAt: cached.verifiedAt || null,
        lastOnlineVerifiedAt: cached.lastOnlineVerifiedAt || cached.verifiedAt || null,
        offlineGrace: Boolean(cached.offlineGrace),
        offlineGraceExpired: false,
        offlineDaysRemaining: daysRemaining,
        email: cached.email || ''
      };
    }

    async function getDailyQuota() {
      const today = getLocalDateKey(nowFn());
      const data = await storage.get([CONFIG.STORAGE_KEYS.QUOTA]);
      const rec = data[CONFIG.STORAGE_KEYS.QUOTA];
      const used = rec && rec.date === today ? Math.max(0, Number(rec.mdUsed || 0)) : 0;
      const limit = CONFIG.FREE_DAILY_MD_LIMIT;
      return {
        date: today,
        used,
        limit,
        remaining: Math.max(0, limit - used)
      };
    }

    async function recordDailyMarkdownExport() {
      const today = getLocalDateKey(nowFn());
      const current = await getDailyQuota();
      const nextUsed = current.used + 1;
      await storage.set({
        [CONFIG.STORAGE_KEYS.QUOTA]: {
          date: today,
          mdUsed: nextUsed
        }
      });
      return {
        date: today,
        used: nextUsed,
        limit: CONFIG.FREE_DAILY_MD_LIMIT,
        remaining: Math.max(0, CONFIG.FREE_DAILY_MD_LIMIT - nextUsed)
      };
    }

    async function deactivateLicense() {
      await storage.remove([CONFIG.STORAGE_KEYS.LICENSE]);
      return { ok: true, tier: 'free' };
    }

    async function handleNetworkFallback(attemptedKey, errorCode) {
      const cached = await getRawRecord();
      if (cached && cached.tier === 'pro' && cached.licenseKey) {
        const sameKey = !attemptedKey || cached.licenseKey === attemptedKey;
        const nowMs = nowFn().getTime();
        const lastOnlineMs = new Date(cached.lastOnlineVerifiedAt || cached.verifiedAt || 0).getTime();
        const ageMs = nowMs - lastOnlineMs;

        if (sameKey && Number.isFinite(lastOnlineMs) && ageMs >= 0 && ageMs <= CONFIG.OFFLINE_GRACE_MS) {
          const daysRemaining = Math.max(0, Math.ceil((CONFIG.OFFLINE_GRACE_MS - ageMs) / (24 * 60 * 60 * 1000)));
          const updated = Object.assign({}, cached, {
            offlineGrace: true,
            lastCheckedAt: nowFn().toISOString()
          });
          await storage.set({ [CONFIG.STORAGE_KEYS.LICENSE]: updated });
          return {
            ok: true,
            tier: 'pro',
            mode: 'gumroad',
            fallback: true,
            offlineGrace: true,
            offlineDaysRemaining: daysRemaining,
            reason: 'offline_cache_grace',
            license: updated,
            message: 'Offline mode: keeping your cached TubeNote Pro license active (' + daysRemaining + ' days grace remaining).'
          };
        }

        if (sameKey && Number.isFinite(lastOnlineMs) && ageMs > CONFIG.OFFLINE_GRACE_MS) {
          return {
            ok: false,
            tier: 'free',
            error: 'offline_grace_expired',
            fallback: false,
            message: 'Your 30-day offline grace period expired. Connect to the internet to re-verify your TubeNote Pro license.'
          };
        }
      }

      return {
        ok: false,
        tier: 'free',
        error: errorCode || 'network_error',
        fallback: false,
        message: 'Could not reach Gumroad to verify your license. Check your internet connection and try again.'
      };
    }

    async function verifyLicenseKey(rawKey, verifyOpts) {
      const options = verifyOpts || {};
      const licenseKey = String(rawKey || '').trim();
      if (!licenseKey) {
        return { ok: false, error: 'empty_key', message: 'Please enter your Gumroad license key.' };
      }

      if (!fetchFn) {
        return handleNetworkFallback(licenseKey, 'fetch_unavailable');
      }

      const body = new URLSearchParams({
        product_id: options.productId || productId,
        license_key: licenseKey,
        increment_uses_count: options.incrementUses === false ? 'false' : 'true'
      });

      let response;
      try {
        response = await fetchFn(CONFIG.GUMROAD_VERIFY_URL, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded'
          },
          body: body.toString()
        });
      } catch (_) {
        return handleNetworkFallback(licenseKey, 'network_error');
      }

      if (!response || response.status >= 500) {
        return handleNetworkFallback(licenseKey, 'server_error');
      }

      let payload;
      try {
        payload = await response.json();
      } catch (_) {
        return handleNetworkFallback(licenseKey, 'invalid_json');
      }

      if (!response.ok || !payload || payload.success !== true) {
        if (options.isReverify) {
          await deactivateLicense();
        }
        return {
          ok: false,
          tier: 'free',
          error: 'invalid_license',
          message: (payload && payload.message) || 'Invalid Gumroad license key. Please double-check and try again.'
        };
      }

      const purchase = payload.purchase || {};
      const isRevoked = Boolean(
        purchase.refunded ||
        purchase.chargebacked ||
        purchase.disputed ||
        purchase.subscription_cancelled_at ||
        purchase.subscription_ended_at
      );

      if (isRevoked) {
        await deactivateLicense();
        return {
          ok: false,
          tier: 'free',
          error: 'license_revoked',
          message: 'This license key was refunded or disputed and has been deactivated.'
        };
      }

      const nowIso = nowFn().toISOString();
      const existing = await getRawRecord();
      const record = {
        tier: 'pro',
        licenseKey,
        maskedKey: maskLicenseKey(licenseKey),
        mode: 'gumroad',
        verifiedAt: (existing && existing.licenseKey === licenseKey && existing.verifiedAt) || nowIso,
        lastOnlineVerifiedAt: nowIso,
        lastCheckedAt: nowIso,
        offlineGrace: false,
        email: purchase.email || '',
        uses: payload.uses || 1
      };
      await storage.set({ [CONFIG.STORAGE_KEYS.LICENSE]: record });

      return {
        ok: true,
        tier: 'pro',
        mode: 'gumroad',
        fallback: false,
        offlineGrace: false,
        license: record,
        message: 'TubeNote Pro activated! Unlimited Markdown, SRT, JSON, Chapter TOC & Custom AI prompts are unlocked.'
      };
    }

    async function reverifyCachedLicense(opts) {
      const options = opts || {};
      const cached = await getRawRecord();
      if (!cached || cached.tier !== 'pro' || !cached.licenseKey) {
        return { ok: false, tier: 'free', skipped: true, reason: 'no_cached_license' };
      }

      const nowMs = nowFn().getTime();
      const lastCheckMs = new Date(cached.lastCheckedAt || cached.lastOnlineVerifiedAt || cached.verifiedAt || 0).getTime();
      if (!options.force && Number.isFinite(lastCheckMs) && nowMs - lastCheckMs < CONFIG.REVERIFY_INTERVAL_MS) {
        const state = await getLicenseState();
        return { ok: state.active, tier: state.tier, skipped: true, license: state };
      }

      return verifyLicenseKey(cached.licenseKey, {
        incrementUses: false,
        isReverify: true,
        productId: options.productId
      });
    }

    /**
     * Check feature gate under Free vs Pro tier.
     * Features:
     * - 'raw_copy' | 'txt_export' | 'ai_preset_key_summary': always allowed
     * - 'markdown_export': Pro unlimited, Free 3/day
     * - 'srt_export' | 'json_export' | 'chapter_toc' | 'ai_preset_pro' | 'custom_prompt': Pro only
     */
    async function checkFeatureAccess(feature) {
      const [license, quota] = await Promise.all([getLicenseState(), getDailyQuota()]);

      if (feature === 'raw_copy' || feature === 'txt_export' || feature === 'ai_preset_key_summary') {
        return { allowed: true, tier: license.tier, unlimited: true, ...quota };
      }

      if (license.tier === 'pro') {
        return { allowed: true, tier: 'pro', unlimited: true, ...quota };
      }

      if (feature === 'markdown_export') {
        if (quota.used < quota.limit) {
          return {
            allowed: true,
            tier: 'free',
            unlimited: false,
            ...quota
          };
        }
        return {
          allowed: false,
          tier: 'free',
          reason: 'daily_limit_reached',
          message: 'You have used all ' + quota.limit + ' free Clean Markdown exports for today. Upgrade to TubeNote Pro ($9 one-time) for unlimited exports.',
          ...quota
        };
      }

      const proMessages = {
        srt_export: 'SubRip (.srt) subtitle export requires TubeNote Pro ($9 one-time).',
        json_export: 'Structured JSON transcript export requires TubeNote Pro ($9 one-time).',
        chapter_toc: 'Automatic Chapter Table of Contents export requires TubeNote Pro ($9 one-time).',
        ai_preset_pro: 'Study Notes & Action Items presets require TubeNote Pro ($9 one-time).',
        custom_prompt: 'Custom AI Summary prompt editing requires TubeNote Pro ($9 one-time).'
      };

      if (Object.prototype.hasOwnProperty.call(proMessages, feature)) {
        return {
          allowed: false,
          tier: 'free',
          reason: 'pro_required',
          message: proMessages[feature],
          ...quota
        };
      }

      return { allowed: false, tier: license.tier, reason: 'unknown_feature', ...quota };
    }

    async function getStatusSnapshot() {
      const [license, quota] = await Promise.all([getLicenseState(), getDailyQuota()]);
      return {
        tier: license.tier,
        isPro: license.tier === 'pro',
        license,
        quota,
        limits: {
          freeDailyMdLimit: CONFIG.FREE_DAILY_MD_LIMIT,
          offlineGraceDays: Math.round(CONFIG.OFFLINE_GRACE_MS / (24 * 60 * 60 * 1000))
        },
        checkoutUrl: CONFIG.GUMROAD_CHECKOUT_URL,
        promoUrls: {
          chattable: CONFIG.CHATTABLE_PROMO_URL,
          promptkit: CONFIG.PROMPTKIT_PROMO_URL
        }
      };
    }

    return {
      CONFIG,
      getLicenseState,
      getDailyQuota,
      recordDailyMarkdownExport,
      verifyLicenseKey,
      reverifyCachedLicense,
      deactivateLicense,
      checkFeatureAccess,
      getStatusSnapshot
    };
  }

  const defaultInstance = createLicenseManager();

  ns.LicenseManager = Object.assign(defaultInstance, {
    createLicenseManager,
    createDefaultStorageAdapter,
    getLocalDateKey,
    maskLicenseKey,
    CONFIG
  });
})(typeof globalThis !== 'undefined' ? globalThis : self);
