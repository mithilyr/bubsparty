// Inviting your partner. The link opens the project page. A browser that has bubsparty notices the
// code behind the # and offers to pair. Browsers never send that part to a website.
(() => {
  const PAGE = 'https://github.com/mithilyr/bubsparty';
  const link = (code) => `${PAGE}#pair=${code}`;
  const read = (url) => /^https:\/\/github\.com\/mithilyr\/bubsparty\/?#pair=([A-Za-z0-9-]{20,30})$/i.exec(url)?.[1].toUpperCase() ?? '';
  const text = (code) => `Let’s watch something together with bubsparty.\n\n${link(code)}\n\nFirst time? Install it from that page on your computer, then open the link again.`;

  // The code and its buttons, in the hearts menu and on the settings page.
  function wire(root) {
    const $ = (cls) => root.querySelector('.' + cls);
    let code = '';
    const copy = () => navigator.clipboard.writeText(text(code));
    $('copy').onclick = async () => {
      await copy();
      $('copy').textContent = 'Copied'; setTimeout(() => { $('copy').textContent = 'Copy invite'; }, 1500);
    };
    // Opens the WhatsApp app on this computer. The invite is copied as well, for WhatsApp in a browser.
    $('whatsapp').onclick = async () => {
      await copy().catch(() => {});
      chrome.tabs.create({ url: 'whatsapp://send?text=' + encodeURIComponent(text(code)) });
    };
    return (next) => { code = next; root.hidden = !code; $('ours').textContent = code; };
  }
  globalThis.BubsInvite = { link, read, text, wire };
})();
