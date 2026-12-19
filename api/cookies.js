import middleware from './_common/middleware.js';
import { httpGet } from './_common/http.js';
import { launchBrowser, openPage, closeBrowser } from './_common/browser.js';
import { upstreamError } from './_common/upstream.js';

const getPuppeteerCookies = async (url) => {
  const browser = await launchBrowser();

  try {
    const page = await openPage(browser);
    // Give the page a few seconds, then keep whatever cookies it has set by then
    await page.goto(url, { waitUntil: 'networkidle2', timeout: 3000 }).catch(() => {});
    return await browser.cookies();
  } finally {
    await closeBrowser(browser);
  }
};

const cookieHandler = async (url) => {
  let headerCookies = null;
  let clientCookies = null;

  try {
    const response = await httpGet(url);
    headerCookies = response.headers['set-cookie'];
  } catch (error) {
    return upstreamError(error, 'Cookies fetch');
  }

  try {
    clientCookies = await getPuppeteerCookies(url);
  } catch (_) {
    clientCookies = null;
  }

  return {
    headerCookies: headerCookies || [],
    clientCookies: clientCookies || [],
  };
};

export const handler = middleware(cookieHandler);
export default handler;
