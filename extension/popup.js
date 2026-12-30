const $ = (id) => document.getElementById(id);

function show(s) {
  const paired = !!s.code;
  $('setup').hidden = paired;
  $('idle').hidden = !paired || s.inParty;
  $('party').hidden = !s.inParty;
  $('ours').textContent = s.code;
  $('duck').checked = s.duck;
  if (document.activeElement !== $('name')) $('name').value = s.name;
  $('pairMark').classList.toggle('on', !!s.partner);
  $('state').textContent = !s.online ? 'Connecting…'
    : s.partner ? `You and ${s.partner.name} are together`
    : 'Waiting for your partner';
  $('watching').textContent = s.joining ? 'Their page opens here as soon as they start.' : s.page?.title || '';
}

async function run(cmd, data = {}) {
  $('error').hidden = true;
  const r = await chrome.runtime.sendMessage({ cmd, ...data });
  if (r.error) { $('error').textContent = r.error; $('error').hidden = false; }
  show(r.status);
  return !r.error;
}

async function saveName() {
  const name = $('name').value.trim();
  if (!name) {
    $('error').textContent = 'Type your name first.'; $('error').hidden = false; $('name').focus();
    return false;
  }
  return run('name', { name });
}

$('create').onclick = async () => { if (await saveName() && await run('create')) $('share').open = true; };
$('pair').onsubmit = async (e) => { e.preventDefault(); if (await saveName()) await run('pair', { code: $('code').value }); };
$('start').onclick = () => run('start');
$('join').onclick = () => run('join');
$('call').onclick = () => run('call');
$('duck').onchange = () => run('duck', { on: $('duck').checked });
$('leave').onclick = () => run('leave');
$('copy').onclick = async () => {
  await navigator.clipboard.writeText($('ours').textContent);
  $('copy').textContent = 'Copied'; setTimeout(() => { $('copy').textContent = 'Copy code'; }, 1500);
};
$('unpair').onclick = async () => {
  if (confirm('Forget this code? You both need to pair again afterwards.')) { await run('unpair'); $('share').open = false; }
};
chrome.runtime.onMessage.addListener((m) => { if (m.t === 'status') show(m.status); });
run('status');
