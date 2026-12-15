// Where story requests go.
//
//   server edition (default): the Node server at /api (which holds the AI key)
//   static edition (REACT_APP_EDITION=static): the in-browser storyteller in engine/localEngine.js;
//     no server, no key, no network requests, so it can be hosted on any static site at any subpath.
//
// The server edition also falls back to the in-browser storyteller when the server cannot be
// reached at all (a network error, or no /api on this host), instead of stranding the reader on an
// error. Real server errors (rate limits, bad input, provider failures) are passed through untouched,
// so the reader still sees exactly what went wrong.
import axios from 'axios';
import { createLocalEngine } from './engine/localEngine';

export const STATIC_EDITION = process.env.REACT_APP_EDITION === 'static';

// "Unreachable" means there is no story server here at all: the connection failed outright, or
// something other than our server answered (a static host's 404, a dev proxy's error page), which
// is why only bodies without our JSON `error` field count. A timeout or a cancelled request is
// not unreachable: the server exists but was slow, so the reader sees that error and can retry.
const NO_SERVER_STATUSES = new Set([404, 500, 502, 503, 504]);
export const unreachable = (error) => {
  if (!error || ['ECONNABORTED', 'ETIMEDOUT', 'ERR_CANCELED'].includes(error.code)) return false;
  if (!error.response) return true;
  const { status, data } = error.response;
  return NO_SERVER_STATUSES.has(status) && !(data && typeof data === 'object' && data.error);
};

export const createApi = ({ http = axios, local = createLocalEngine(), staticEdition = STATIC_EDITION } = {}) => {
  let offline = staticEdition;
  const listeners = new Set();
  const goOffline = () => {
    if (offline) return;
    offline = true;
    listeners.forEach(listener => listener(true));
  };

  const call = async (method, path, body, config) => {
    if (offline) return local[method](path, body);
    try {
      const extra = config === undefined ? [] : [config];
      return await (method === 'get' ? http.get(path, ...extra) : http.post(path, body, ...extra));
    } catch (error) {
      if (!unreachable(error)) throw error;
      goOffline();
      return local[method](path, body);
    }
  };

  return {
    get: (path, config) => call('get', path, undefined, config),
    post: (path, body, config) => call('post', path, body, config),
    isOffline: () => offline,
    isStatic: () => staticEdition,
    onOffline: (listener) => { listeners.add(listener); return () => listeners.delete(listener); }
  };
};

const api = createApi();
export default api;
