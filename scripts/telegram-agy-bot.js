/**
 * Private Telegram Bot Bridge for FarmsKing (Windows PC <-> Mobile Telegram).
 *
 * Security:
 *  - Strictly locked to ONE Telegram User ID (`TELEGRAM_ALLOWED_USER_ID`).
 *  - All tokens are read from environment variables only (never hardcoded).
 *  - Uses Node 22 native fetch (zero external npm dependencies).
 *
 * Setup:
 *  1. Create a bot via @BotFather in Telegram and copy the bot token.
 *  2. Get your personal numeric Telegram User ID via @userinfobot.
 *  3. Set env vars and run:
 *       $env:TELEGRAM_BOT_TOKEN="<your-token>"
 *       $env:TELEGRAM_ALLOWED_USER_ID="<your-numeric-id>"
 *       node scripts/telegram-agy-bot.js
 */

const fs = require('fs');
const { spawn } = require('child_process');
const path = require('path');

const AGY_BIN = (() => {
  const winPath = path.join(process.env.LOCALAPPDATA || '', 'agy', 'bin', 'agy.exe');
  return fs.existsSync(winPath) ? winPath : 'agy';
})();

const TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const ALLOWED_USER_ID = String(process.env.TELEGRAM_ALLOWED_USER_ID || '').trim();
const WORKSPACE = path.resolve(__dirname, '..');
const API_BASE = TOKEN ? `https://api.telegram.org/bot${TOKEN}` : '';

if (!TOKEN || !ALLOWED_USER_ID) {
  console.error('Missing TELEGRAM_BOT_TOKEN or TELEGRAM_ALLOWED_USER_ID environment variable.');
  process.exit(1);
}

let offset = 0;
let isBusy = false;

async function tg(method, body) {
  const res = await fetch(`${API_BASE}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return res.json();
}

async function sendLongMessage(chatId, text) {
  const clean = String(text || '(No output)').trim();
  const chunks = [];
  for (let i = 0; i < clean.length; i += 3800) {
    chunks.push(clean.slice(i, i + 3800));
  }
  for (const chunk of chunks) {
    await tg('sendMessage', { chat_id: chatId, text: chunk });
  }
}

function runCmd(cmd, args, cwd = WORKSPACE, timeoutMs = 10 * 60 * 1000) {
  return new Promise((resolve) => {
    let stdout = '';
    let stderr = '';
    let settled = false;

    const child = spawn(cmd, args, {
      cwd,
      windowsHide: true,
      // Close stdin explicitly so agy --print never waits for interactive input on Windows
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      try { child.kill(); } catch {}
      resolve(`TIMEOUT after ${Math.round(timeoutMs / 1000)}s.\n${stdout || stderr}`.trim());
    }, timeoutMs);

    child.stdout.on('data', (chunk) => {
      stdout += chunk.toString();
    });
    child.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
    });

    child.on('error', (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(`ERROR: ${err.message}`);
    });

    child.on('close', (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      const out = `${stdout}\n${stderr}`.trim();
      if (code !== 0) {
        resolve(`ERROR (exit ${code}):\n${out}`.slice(0, 12000));
      } else {
        resolve(out || '(Done, no text output.)');
      }
    });
  });
}

async function handleMessage(msg) {
  const userId = String(msg?.from?.id || '');
  const chatId = msg?.chat?.id;
  const text = String(msg?.text || '').trim();

  // Strict single-user whitelist
  if (!chatId || userId !== ALLOWED_USER_ID) return;
  if (!text) return;

  if (text === '/start' || text === '/help') {
    await sendLongMessage(
      chatId,
      [
        'FarmsKing Private Bot ready.',
        'Commands:',
        '/status - Check git status',
        '/typecheck - Run tsc on frontend & admin',
        '/deploy - Run npm run deploy',
        'Or send any text prompt to run via Antigravity CLI (agy).',
      ].join('\n'),
    );
    return;
  }

  if (isBusy) {
    await sendLongMessage(chatId, 'Another command is still running on PC. Please wait.');
    return;
  }

  isBusy = true;
  try {
    if (text === '/status') {
      await sendLongMessage(chatId, 'Checking git status...');
      const out = await runCmd('git', ['status', '-s']);
      await sendLongMessage(chatId, out || 'Working tree clean.');
    } else if (text === '/typecheck') {
      await sendLongMessage(chatId, 'Running frontend & admin typechecks...');
      const fe = await runCmd('npx.cmd', ['tsc', '--noEmit'], path.join(WORKSPACE, 'frontend'));
      const ad = await runCmd('npx.cmd', ['tsc', '--noEmit'], path.join(WORKSPACE, 'admin'));
      await sendLongMessage(chatId, `FRONTEND:\n${fe}\n\nADMIN:\n${ad}`);
    } else if (text === '/deploy') {
      await sendLongMessage(chatId, 'Starting npm run deploy on PC...');
      const out = await runCmd('npm.cmd', ['run', 'deploy'], WORKSPACE);
      await sendLongMessage(chatId, out.slice(-3800));
    } else {
      const prompt = text.startsWith('/ask ') ? text.slice(5).trim() : text;
      await sendLongMessage(chatId, 'Running on Antigravity...');
      const out = await runCmd(
        AGY_BIN,
        ['--print', prompt, '--output-format', 'text', '--dangerously-skip-permissions', '--print-timeout', '240s'],
        WORKSPACE,
        5 * 60 * 1000,
      );
      await sendLongMessage(chatId, out);
    }
  } finally {
    isBusy = false;
  }
}

async function poll() {
  console.log(`Private Telegram bot listening for User ID ${ALLOWED_USER_ID}...`);
  while (true) {
    try {
      const data = await tg('getUpdates', { offset, timeout: 25 });
      if (data?.ok && Array.isArray(data.result)) {
        for (const update of data.result) {
          offset = update.update_id + 1;
          if (update.message) {
            await handleMessage(update.message);
          }
        }
      }
    } catch (err) {
      console.error('Poll error:', err.message);
      await new Promise((r) => setTimeout(r, 3000));
    }
  }
}

poll();
