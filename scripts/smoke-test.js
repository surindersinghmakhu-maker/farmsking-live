/**
 * Read-only backend smoke test for FarmsKing API.
 * Checks critical public/validation endpoints WITHOUT modifying any database data.
 *
 * Usage:
 *   node scripts/smoke-test.js
 *   node scripts/smoke-test.js https://api.farmsking.in
 */

const baseUrl = (process.argv[2] || process.env.API_BASE_URL || 'https://api.farmsking.in').replace(/\/+$/, '');

async function check(name, url, options, validate) {
  const start = Date.now();
  try {
    const res = await fetch(url, {
      ...options,
      signal: AbortSignal.timeout(10000),
    });
    const elapsed = Date.now() - start;
    const text = await res.text().catch(() => '');
    const ok = validate(res.status, text);
    console.log(`${ok ? 'PASS' : 'FAIL'} | ${name} | HTTP ${res.status} | ${elapsed}ms`);
    return ok;
  } catch (err) {
    console.log(`FAIL | ${name} | ERROR: ${err.message}`);
    return false;
  }
}

async function main() {
  console.log(`\nRunning FarmsKing API Smoke Tests against: ${baseUrl}\n`);

  const results = await Promise.all([
    // 1. Server health / reachability (any HTTP response < 500 confirms server is up)
    check(
      'API Health / Reachability',
      `${baseUrl}/api/v1/health`,
      { method: 'GET' },
      (status) => status < 500,
    ),
    // 2. Auth OTP bypass safeguard: bogus OTP reset must NEVER return 200/201
    check(
      'Auth OTP Rejects Invalid Bypass',
      `${baseUrl}/api/v1/auth/forgot-password/verify`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mobile: '9999999999', otp: '123456' }),
      },
      (status) => status === 400 || status === 401 || status === 403 || status === 404 || status === 429,
    ),
    // 3. Public mandi rates endpoint responds cleanly without 5xx
    check(
      'Public Mandi Rates Endpoint',
      `${baseUrl}/api/v1/market-rates/public`,
      { method: 'GET' },
      (status) => status < 500,
    ),
    // 4. Weather endpoint responds cleanly without 5xx
    check(
      'Weather Endpoint Reachability',
      `${baseUrl}/api/v1/weather/current?lat=30.901&lng=75.8573`,
      { method: 'GET' },
      (status) => status < 500,
    ),
  ]);

  const passed = results.filter(Boolean).length;
  console.log(`\nResult: ${passed}/${results.length} smoke checks passed.\n`);
  process.exit(passed === results.length ? 0 : 1);
}

main();
