// Turns an SVG drawing into a PNG with the browser that is already here.
import { chromium } from '../browser.mjs';
export async function snapSvg(body, w, h, file) {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: w, height: h } });
  await p.setContent(`<body style="margin:0"><svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" font-family="sans-serif">${body}</svg></body>`);
  await p.screenshot({ path: file }); await b.close(); console.log(file);
}
