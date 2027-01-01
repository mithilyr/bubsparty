// Inviting your partner. The link is the page you are watching, with your code behind the #. A browser that
// has bubsparty takes the code off before the page loads and joins you there. Without a page to watch,
// the link opens the project page instead.
(() => {
  const PAGE = 'https://github.com/mithilyr/bubsparty';
  // Some sites keep their own address behind the #, so the code goes after that.
  const link = (code, page = '') => (page ? `${page}${page.includes('#') ? '&' : '#'}bubsparty=${code}` : `${PAGE}#pair=${code}`);
  function read(url) { // { code, page } or null
    const old = /^https:\/\/github\.com\/mithilyr\/bubsparty\/?#pair=([A-Za-z0-9-]{20,30})$/i.exec(url);
    if (old) return { code: old[1].toUpperCase(), page: '' };
    const m = /^(https?:\/\/[^#]+(?:#.*?)?)[#&]bubsparty=([A-Za-z0-9-]{20,30})$/i.exec(url);
    return m && { code: m[2].toUpperCase(), page: m[1] };
  }
  const site = (page) => { try { return new URL(page).hostname.replace(/^www\./, ''); } catch { return ''; } };
  const text = (code, page = '') => `Let’s watch something together with bubsparty. Open this on your computer:\n\n${link(code, page)}\n\n`
    + (page ? `First time? Install bubsparty from ${PAGE} first, then open the link above.` : 'First time? Install it from that page, then open the link again.');

  // The code and its buttons, in the hearts menu and on the settings page.
  function wire(root) {
    const $ = (cls) => root.querySelector('.' + cls);
    let code = '';
    // Sharing a page also starts the party there, so your partner finds you when they open the link.
    const make = async () => text(code, (await chrome.runtime.sendMessage({ cmd: 'share' }))?.share ?? '');
    $('copy').onclick = async () => {
      await navigator.clipboard.writeText(await make());
      $('copy').textContent = 'Copied'; setTimeout(() => { $('copy').textContent = 'Copy invite'; }, 1500);
    };
    // Opens the WhatsApp app on this computer. The invite is copied as well, for WhatsApp in a browser.
    $('whatsapp').onclick = async () => {
      const invite = await make();
      await navigator.clipboard.writeText(invite).catch(() => {});
      chrome.tabs.create({ url: 'whatsapp://send?text=' + encodeURIComponent(invite) });
    };
    return (next, page) => {
      code = next; root.hidden = !code; $('ours').textContent = code;
      $('lands').textContent = site(page) ? `Opens ${site(page).slice(0, 24)}. Only for your partner.` : 'Only send this to your partner.';
    };
  }
  globalThis.BubsInvite = { link, read, text, site, wire };
})();
