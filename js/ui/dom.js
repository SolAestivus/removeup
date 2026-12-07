// Small DOM helpers shared by the UI modules.

/** h('div', { class: 'x', onclick: fn }, 'text', childEl) */
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (k === 'style' && typeof v === 'object') {
      for (const [prop, val] of Object.entries(v)) {
        if (prop.startsWith('--')) el.style.setProperty(prop, val); // custom properties need setProperty
        else el.style[prop] = val;
      }
    }
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'html') el.innerHTML = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c.nodeType ? c : document.createTextNode(String(c)));
  }
  return el;
}

export function clear(el) {
  while (el.firstChild) el.removeChild(el.firstChild);
  return el;
}

export class AbortedError extends Error {
  constructor() {
    super('aborted');
    this.name = 'AbortedError';
  }
}

/** Resolves after `ms`; rejects with AbortedError if `signal` aborts first. */
export function sleep(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(new AbortedError());
    const t = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    function onAbort() {
      clearTimeout(t);
      reject(new AbortedError());
    }
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

/**
 * Promise that resolves with whatever `register(resolve)` hooks up, and cleans up after itself.
 * `register` must return a cleanup function.
 */
export function waitFor(signal, register) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(new AbortedError());
    let cleanup = () => {};
    const onAbort = () => {
      cleanup();
      reject(new AbortedError());
    };
    cleanup = register((value) => {
      signal?.removeEventListener('abort', onAbort);
      cleanup();
      resolve(value);
    });
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

/** Modal confirm dialog. Resolves true/false. */
export function confirmDialog(host, { title, body, yes = 'OK', no = 'Cancel', danger = false }) {
  return new Promise((resolve) => {
    const done = (v) => {
      overlay.remove();
      resolve(v);
    };
    const overlay = h(
      'div',
      { class: 'modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
      h(
        'div',
        { class: 'modal-card' },
        h('h2', {}, title),
        body ? h('p', {}, body) : null,
        h(
          'div',
          { class: 'btn-row' },
          h('button', { class: 'btn ghost', onclick: () => done(false) }, no),
          h('button', { class: `btn ${danger ? 'danger' : 'primary'}`, onclick: () => done(true) }, yes),
        ),
      ),
    );
    host.append(overlay);
    overlay.querySelector('button.primary, button.danger')?.focus();
  });
}

export const prefersReducedMotion = () =>
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
