// The browser every tool uses: the one on this machine when there is one, else Playwright's own.
import { createRequire } from 'node:module';
let pw;
try { pw = createRequire('/opt/pw-browsers/')('playwright'); } catch { pw = createRequire(import.meta.url)('@playwright/test'); }
export const chromium = pw.chromium;
/** WebGL without a graphics card. */
export const SOFTWARE_GL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
/** Keeps a page from reloading while it is photographed: the dev server's messages do not reach it. */
export const quiet = (page) => page.routeWebSocket(/.*/, () => {});
