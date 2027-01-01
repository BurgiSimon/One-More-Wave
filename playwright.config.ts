// Playwright runs tests/integration/: the finished page against dist-single/index.html,
// opened from disk (npm run test:e2e builds it first), the screens on a dev server.
import { defineConfig } from '@playwright/test';
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

// The browser every check uses is the one .claude/scripts/page-shot.sh finds:
// PAGE_SHOT_BROWSER, then Chrome, Edge or Chromium, then a headless shell.
// Without the script, PAGE_SHOT_BROWSER as it is; with neither, Playwright's
// own browser (npx playwright install chromium-headless-shell).
function checkBrowser(): string | undefined {
  const script = '.claude/scripts/page-shot.sh';
  if (!existsSync(script)) return process.env.PAGE_SHOT_BROWSER || undefined;
  const r = spawnSync(bash(), [script, '--which'], { encoding: 'utf8' });
  return r.status === 0 && r.stdout.trim() ? r.stdout.trim() : undefined;
}

// Git's bash on Windows: the first bash on the PATH there can be WSL's.
function bash(): string {
  if (process.platform !== 'win32') return 'bash';
  const found = [
    process.env.CLAUDE_CODE_GIT_BASH_PATH,
    join(process.env.ProgramFiles ?? 'C:\\Program Files', 'Git', 'bin', 'bash.exe'),
    join(process.env['ProgramFiles(x86)'] ?? 'C:\\Program Files (x86)', 'Git', 'bin', 'bash.exe'),
    join(process.env.LOCALAPPDATA ?? '', 'Programs', 'Git', 'bin', 'bash.exe'),
  ].find(p => p && existsSync(p));
  return found ?? 'bash';
}

export default defineConfig({
  testDir: 'tests/integration',
  // tests/integration/screens.spec.ts looks at the screens alone, on their own dev page. With GAME_URL
  // the game itself is opened there (boot.spec.ts); when nobody serves that address, dist/ is, under the
  // same path: GAME_URL=http://localhost:4173/One-More-Wave/ npx playwright test --grep @boot
  webServer: process.env.GAME_URL ? { command: `npx vite preview --base ${new URL(process.env.GAME_URL).pathname} --port 4173 --strictPort`, url: process.env.GAME_URL, reuseExistingServer: true, timeout: 60_000 } : { command: 'npx vite --port 5199 --strictPort', url: 'http://localhost:5199/dev/screens.html', reuseExistingServer: true, timeout: 60_000 },
  forbidOnly: !!process.env.CI,
  use: {
    viewport: { width: 1280, height: 720 },
    launchOptions: {
      executablePath: checkBrowser(),
      // WebGL in software (SwiftShader), the same flags page-shot.sh --software
      // passes, so a check draws the same with a GPU or none. For checks only.
      args: ['--use-gl=angle', '--use-angle=swiftshader-webgl', '--enable-unsafe-swiftshader'],
    },
  },
});
