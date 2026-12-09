// Dialoge, Toasts, Escape-Helfer

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/**
 * Modaler Dialog. buttons: [{label, value, primary}] – der erste Button ist Standard (Enter).
 * Liefert {value, data} – data enthält alle benannten Formularfelder.
 */
export function dialog({ title, body = '', buttons = [{ label: 'OK', value: true, primary: true }], onOpen, wide = false }) {
  const dlg = document.getElementById('dlg');
  dlg.classList.toggle('wide', wide);
  dlg.innerHTML = `<form method="dialog" class="dlg">
      <h3>${esc(title)}</h3>
      <div class="dlg-body">${body}</div>
      <div class="dlg-actions">${buttons.map((b, i) => `<button value="${i}" class="btn ${b.primary ? 'primary' : ''}">${esc(b.label)}</button>`).join('')}</div>
    </form>`;
  dlg.returnValue = '';
  return new Promise(res => {
    dlg.onclose = () => {
      const form = dlg.querySelector('form');
      const data = {};
      form.querySelectorAll('[name]').forEach(el => {
        if (el.type === 'radio') { if (el.checked) data[el.name] = el.value; }
        else data[el.name] = el.type === 'checkbox' ? el.checked : el.value;
      });
      const b = dlg.returnValue === '' ? null : buttons[+dlg.returnValue];
      res({ value: b ? b.value : null, data });
    };
    dlg.showModal();
    const first = dlg.querySelector('input:not([type=checkbox]):not([type=radio]),select');
    if (first) { first.focus(); first.select?.(); }
    onOpen?.(dlg);
  });
}

export async function confirmDlg(title, text, ok = 'OK') {
  const r = await dialog({ title, body: `<p>${esc(text)}</p>`, buttons: [{ label: ok, value: true, primary: true }, { label: 'Abbrechen', value: false }] });
  return r.value === true;
}

let toastTimer;
export function toast(msg, kind = '') {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.className = 'toast show ' + kind;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.className = 'toast'), 2600);
}
