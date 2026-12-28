// Builds the page from text nodes only. There is no innerHTML in this project, so a deck cannot inject markup.

/** h('button.primary', { onclick }, 'Next') */
export function h(spec, props, ...children) {
  if (props === null || typeof props !== 'object' || props instanceof Node || Array.isArray(props)) { children.unshift(props); props = {}; }
  const [tag, ...classes] = spec.split('.');
  const el = document.createElement(tag || 'div');
  if (classes.length) el.className = classes.join(' ');
  for (const [name, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    if (name in el && !name.startsWith('aria')) el[name] = value; else el.setAttribute(name, value === true ? '' : value);
  }
  el.append(...children.flat(Infinity).filter(c => c !== null && c !== undefined && c !== false));
  return el;
}

export function bar(share, label) {
  const percent = Math.round(share * 100);
  const fill = h('i');
  fill.style.width = percent + '%';
  return h('div.bar', { role: 'progressbar', 'aria-label': label, 'aria-valuenow': String(percent), 'aria-valuemin': '0', 'aria-valuemax': '100' }, fill);
}

/** Shows a native modal dialog and resolves with the chosen value, or null when it is dismissed. */
export function choose(title, message, buttons) {
  return new Promise(resolve => {
    const pick = value => { dialog.close(); resolve(value); };
    const dialog = h('dialog', { 'aria-label': title },
      h('h2', title), h('p', message),
      h('div.stack', buttons.map(([label, value], i) => h(i ? 'button' : 'button.primary', { onclick: () => pick(value) }, label))));
    dialog.addEventListener('cancel', () => resolve(null));
    const leave = () => dialog.close(); // a question about a page must not outlive the page
    window.addEventListener('hashchange', leave);
    dialog.addEventListener('close', () => { window.removeEventListener('hashchange', leave); dialog.remove(); resolve(null); });
    document.body.append(dialog);
    dialog.showModal();
  });
}

export const clock = seconds => {
  const s = Math.abs(Math.round(seconds));
  return `${seconds < -0.5 ? '-' : ''}${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};
export const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
