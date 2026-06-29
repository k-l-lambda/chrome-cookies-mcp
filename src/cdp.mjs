// Minimal Chrome DevTools Protocol client over the browser-level WebSocket.
// Uses Network.getAllCookies / Storage.getCookies which return DECRYPTED cookies
// from whatever profile the debugged Chrome instance has loaded.

/**
 * Discover the browser-level CDP WebSocket debugger URL.
 * @param {string} host
 * @param {number} port
 * @returns {Promise<string>} webSocketDebuggerUrl
 */
export async function getBrowserWsUrl(host, port) {
  const url = `http://${host}:${port}/json/version`;
  let res;
  try {
    res = await fetch(url);
  } catch (err) {
    throw new Error(
      `Cannot reach Chrome DevTools endpoint at ${url}. ` +
        `Is Chrome running with --remote-debugging-port=${port}? Original: ${err.message}`,
    );
  }
  if (!res.ok) {
    throw new Error(`DevTools endpoint ${url} returned HTTP ${res.status}`);
  }
  const data = await res.json();
  if (!data.webSocketDebuggerUrl) {
    throw new Error(`No webSocketDebuggerUrl in response from ${url}`);
  }
  return data.webSocketDebuggerUrl;
}

/**
 * One-shot CDP call over a fresh WebSocket. Opens, sends a single method,
 * resolves with the result, then closes. Keeps the implementation dependency-free.
 * @param {string} wsUrl
 * @param {string} method
 * @param {object} [params]
 * @param {number} [timeoutMs]
 * @returns {Promise<any>}
 */
export function cdpCall(wsUrl, method, params = {}, timeoutMs = 15000) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl);
    const id = 1;
    let settled = false;

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      try {
        ws.close();
      } catch {}
      reject(new Error(`CDP call ${method} timed out after ${timeoutMs}ms`));
    }, timeoutMs);

    const done = (fn, arg) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      // Defer close to the next tick so we are not closing the socket from
      // inside its own 'message' event handler (avoids a libuv teardown
      // assertion on some platforms).
      setImmediate(() => {
        try {
          if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
            ws.close();
          }
        } catch {}
      });
      fn(arg);
    };

    ws.addEventListener('open', () => {
      ws.send(JSON.stringify({ id, method, params }));
    });

    ws.addEventListener('message', (event) => {
      let msg;
      try {
        msg = JSON.parse(event.data);
      } catch {
        return;
      }
      if (msg.id !== id) return;
      if (msg.error) {
        done(reject, new Error(`CDP ${method} error: ${JSON.stringify(msg.error)}`));
      } else {
        done(resolve, msg.result);
      }
    });

    ws.addEventListener('error', (event) => {
      done(reject, new Error(`CDP WebSocket error: ${event.message || 'unknown'}`));
    });

    ws.addEventListener('close', () => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        reject(new Error(`CDP WebSocket closed before ${method} responded`));
      }
    });
  });
}

/**
 * Fetch every cookie in the browser's cookie store (the profile's default
 * store), already decrypted by Chrome.
 *
 * Uses Storage.getCookies at the browser-level target. (Network.getAllCookies
 * is a page-domain method and is not available on the browser endpoint in
 * recent Chrome.)
 * @param {string} host
 * @param {number} port
 * @returns {Promise<Array<object>>} array of CDP Cookie objects
 */
export async function getAllCookies(host, port) {
  const wsUrl = await getBrowserWsUrl(host, port);
  const result = await cdpCall(wsUrl, 'Storage.getCookies');
  return result.cookies || [];
}
