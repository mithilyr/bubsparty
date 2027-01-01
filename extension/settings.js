// Everything you can change, on one page. The background worker keeps the values.
const $ = (id) => document.getElementById(id);
const L = globalThis.BubsLook;

for (const name of L.names) {
  const pick = document.createElement('input');
  Object.assign(pick, { type: 'radio', name: 'face', value: name, ariaLabel: name, onchange: () => run('set', { key: 'face', value: name }) });
  const label = document.createElement('label');
  label.title = name[0].toUpperCase() + name.slice(1);
  label.append(pick, L.face(name));
  $('faces').append(label);
}
const pair = (list, title, text) => {
  const dt = document.createElement('dt'), dd = document.createElement('dd');
  dt.textContent = title; dd.textContent = text; list.append(dt, dd);
};
for (const [title, text] of L.GUIDE) pair($('tips'), title, text);
chrome.commands.getAll().then((all) => {
  for (const c of all) if (c.name !== '_execute_action') pair($('keyList'), c.description, c.shortcut || 'Not set');
});

const showCode = BubsInvite.wire($('invite'));
let shown = '';
function show(s) {
  if (document.activeElement !== $('name')) $('name').value = s.name;
  for (const k of ['times', 'dock', 'duck']) $(k).checked = s[k];
  showCode(s.code, s.share);
  if (shown !== s.face) { shown = s.face; $('mine').replaceChildren(L.face(s.face)); }
  for (const i of document.querySelectorAll('#faces input')) i.checked = i.value === s.face;
  $('gifKey').placeholder = s.gifs ? 'Saved' : 'Paste it here';
  $('gifRemove').hidden = !s.gifs;
  $('gifNote').textContent = s.gifs ? 'GIF search is on. Your partner gets this key through your encrypted link.'
    : 'Make a free key at partner.klipy.com. Only one of you needs it.';
}
async function run(cmd, data = {}) {
  $('error').hidden = true;
  const r = await chrome.runtime.sendMessage({ cmd, ...data });
  if (r.error) { $('error').textContent = r.error; $('error').hidden = false; $('error').scrollIntoView({ block: 'center' }); }
  show(r.status);
  return !r.error;
}
$('name').onchange = () => { if ($('name').value.trim()) run('name', { name: $('name').value }); else run('status'); };
for (const k of ['times', 'dock', 'duck']) $(k).onchange = () => run('set', { key: k, value: $(k).checked });
$('gifForm').onsubmit = async (e) => { e.preventDefault(); if ($('gifKey').value.trim() && await run('gifkey', { key: $('gifKey').value })) $('gifKey').value = ''; };
$('gifRemove').onclick = () => run('gifkey', { key: '' });
$('keyEdit').onclick = () => chrome.tabs.create({ url: 'chrome://extensions/shortcuts' });
chrome.runtime.onMessage.addListener((m) => { if (m.t === 'status') show(m.status); });
run('status');
