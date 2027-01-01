const $ = (id) => document.getElementById(id);
const showCode = BubsInvite.wire($('invite'));
// Opened from an invite link: the code is already filled in, and only waits for your click.
const params = new URLSearchParams(location.hash.slice(1));
let invited = (params.get('pair') ?? '').toUpperCase();
const page = params.get('page') ?? '';
if (invited) {
  $('code').value = invited; $('create').hidden = $('or').hidden = $('codeLabel').hidden = $('code').hidden = true;
  $('title').textContent = 'You are invited'; $('pair').style.marginTop = '12px';
  $('use').className = 'main'; $('use').style.justifyContent = 'center'; $('use').textContent = 'Join';
  $('how').textContent = `Your partner invited you${page ? ` to watch on ${BubsInvite.site(page)}` : ''}.`;
}
const same = (a, b) => a.replace(/\W/g, '') === b.replace(/\W/g, '');
async function checkInvite(code) {
  if (!invited || !code) return;
  const other = !same(code, invited);
  if (!other) invited = '';
  else if (confirm('This invite has a different code from yours. Use the new one? Your old code stops working on this computer.')) await run('unpair');
  else invited = '';
}

function show(s) {
  const paired = !!s.code;
  $('setup').hidden = paired;
  $('idle').hidden = !paired || s.inParty;
  $('party').hidden = !s.inParty;
  showCode(s.code, s.share);
  $('resume').hidden = !s.last;
  if (s.last) $('resume').firstElementChild.textContent = `Resume at ${s.last.time} · ${s.last.title}`;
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

$('create').onclick = async () => { if (await saveName()) await run('create'); };
$('pair').onsubmit = async (e) => { e.preventDefault(); if (!await saveName() || !await run('pair', { code: $('code').value }) || !invited) return; invited = ''; await run('join', { page }); };
$('name').onkeydown = (e) => { if (e.key === 'Enter' && invited) { e.preventDefault(); $('pair').requestSubmit(); } };
$('start').onclick = () => run('start');
$('join').onclick = () => run('join');
$('resume').onclick = () => run('resume');
$('help').onclick = () => { run('settings', { at: 'guide' }); window.close(); };
$('settings').onclick = () => { run('settings'); window.close(); };
$('call').onclick = () => run('call');
$('rate').onclick = () => { run('rate'); window.close(); };
$('leave').onclick = () => run('leave');
$('unpair').onclick = async () => {
  if (confirm('Forget this code? You both need to pair again afterwards.')) await run('unpair');
};
chrome.runtime.onMessage.addListener((m) => { if (m.t === 'status') show(m.status); });
run('status').then(async () => checkInvite((await chrome.runtime.sendMessage({ cmd: 'status' })).status.code));
