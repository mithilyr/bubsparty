# bubsparty

A private browser extension that lets two people watch together. Play, pause, jumps and speed stay in sync on websites with a normal web video. It adds chat, reactions, a 3-2-1 countdown, and a small floating camera and voice call.

**Want an AI assistant to set it up for you?** Paste this into it:

> Read the README at https://github.com/mithilyr/bubsparty and follow the section "Instructions for AI assistants" to install bubsparty on my computer. Do the parts you can, and guide me through the clicks one at a time.

**Doing it yourself?** Go to [Install by hand](#install-by-hand).

## Facts

| | |
|---|---|
| Version | 1.3.0 (see `extension/manifest.json`) |
| Works in | Desktop Chrome, Edge, Opera, Brave and other Chromium browsers, version 116 or newer |
| Does not work in | Firefox, Safari, phones, tablets, smart TV apps |
| Tested in | Chromium on Windows, with simulated viewers and cameras. Not yet tested on real paid streaming sites. |
| Folder to load | `extension` (the one that contains `manifest.json`) |
| Build step | None. No Node, npm, Python, server, account or API key is needed. |
| Both people need | The same version of bubsparty, and their own login for paid sites |

## Instructions for AI assistants

You are helping someone who may not be technical install this extension. Their partner has probably installed it already and will send them a pairing code.

### Rules

1. Give the person one step at a time, and wait for them to confirm it before the next.
2. Never ask for the pairing code, passwords or streaming logins in chat. The person pastes the code into the extension themselves. Anyone with the code can join their party.
3. Do not press **Make our code** if the partner already has a code. Two different codes will never connect.
4. Do not turn off antivirus, browser protection or company policies to make this work. If something blocks it, say so and stop.
5. Do not press **Remove** on the bubsparty card, or move its folder. Either one loses the saved code.
6. Do not say it is installed until every check in step 4 passes.

### Who does what

| You can do | The person must do |
|---|---|
| Download and unpack the files | Turn on Developer mode |
| Check the files are in the right place | Press **Load unpacked** and choose the folder |
| Explain each click and fix problems | Type their name and paste the code |
| | Allow the camera and microphone |

Browsers normally keep `chrome://` pages closed to automation, and recent Chrome versions ignore the `--load-extension` startup option. Do not spend time on workarounds. If you cannot run commands on their computer, guide them through [Install by hand](#install-by-hand).

### Step 1. Check the computer

Ask which desktop browser they watch in. It must be a Chromium browser, version 116 or newer. If they use Firefox or Safari, they need to install one that is supported.

### Step 2. Download the files

These commands put the extension in a `bubsparty` folder in the person's home folder. They are safe to run again for an update. Do not use a temporary folder, because the browser runs the extension from wherever it is stored.

Windows (PowerShell):

```powershell
$ErrorActionPreference = 'Stop'
$tmp = Join-Path ([IO.Path]::GetTempPath()) ("bubsparty-" + [guid]::NewGuid())
New-Item -ItemType Directory $tmp | Out-Null
[Net.ServicePointManager]::SecurityProtocol = 'Tls12'
Invoke-WebRequest -UseBasicParsing "https://github.com/mithilyr/bubsparty/archive/refs/heads/main.zip" -OutFile "$tmp\b.zip"
Expand-Archive "$tmp\b.zip" $tmp
New-Item -ItemType Directory -Force "$HOME\bubsparty" | Out-Null
Copy-Item "$tmp\bubsparty-main\*" "$HOME\bubsparty" -Recurse -Force
Remove-Item $tmp -Recurse -Force
```

macOS or Linux:

```bash
set -e
tmp="$(mktemp -d)"
curl -fsSL "https://github.com/mithilyr/bubsparty/archive/refs/heads/main.zip" -o "$tmp/b.zip"
unzip -q "$tmp/b.zip" -d "$tmp"
mkdir -p "$HOME/bubsparty"
cp -R "$tmp/bubsparty-main/." "$HOME/bubsparty/"
rm -rf "$tmp"
```

A 404 error means the repository is private and this computer has no access. The person can ask their partner for access or for the zip file. If they have access and the GitHub CLI is signed in, use `gh repo clone mithilyr/bubsparty` from their home folder instead.

Check the result. Both commands must print `1.3.0` or newer:

```powershell
(Get-Content "$HOME\bubsparty\extension\manifest.json" -Raw | ConvertFrom-Json).version
```

```bash
grep '"version"' "$HOME/bubsparty/extension/manifest.json"
```

### Step 3. Guide them through the browser

Give these one at a time:

1. Type the address for your browser into the address bar and press Enter:
   - Chrome: `chrome://extensions`
   - Edge: `edge://extensions`
   - Opera: `opera://extensions`
   - Brave: `brave://extensions`
2. Turn on **Developer mode**. Its place on the page differs by browser.
3. Press **Load unpacked**.
4. Choose the `extension` folder inside `bubsparty` in your home folder. On Windows, you can paste `%USERPROFILE%\bubsparty\extension` into the folder box.
5. Click the puzzle piece in the toolbar and pin bubsparty (the hearts icon).

### Step 4. Check it worked

- [ ] The extensions page shows a card named **bubsparty** with version 1.3.0 or newer, switched on.
- [ ] The card has no **Errors** button.
- [ ] Clicking the hearts icon shows a box labelled **Your name**.

### Step 5. Pair with their partner (once)

1. Ask their partner to click their hearts icon, open **Our code** and press **Copy code**, then send it privately.
2. Click the hearts icon and type your name.
3. Paste the code under **Paste the code** and press **Use this code**.
4. The box now shows **Start on this tab** and **Join my partner**. Pairing is done.

If neither person has a code yet, one of them types a name, presses **Make our code** and sends it to the other.

### Step 6. Try it together

1. The partner opens a video and presses **Start on this tab**.
2. The person clicks the hearts icon and presses **Join my partner**. The same page opens.
3. The chat panel shows two hearts touching and **With** followed by the partner's name.
4. One of them pauses. The other video pauses too.
5. For a call, both press the camera in the chat panel, then **Start call**, and allow the camera and microphone.

## Install by hand

1. On the GitHub page, press the green **Code** button, then **Download ZIP**.
2. Unzip it and move the folder somewhere permanent, such as your home folder. Do not delete or move it later.
3. Open `chrome://extensions` (or `edge://`, `opera://`, `brave://`).
4. Turn on **Developer mode**, press **Load unpacked** and choose the `extension` folder inside it.
5. Pin the hearts icon, then follow [Step 5](#step-5-pair-with-their-partner-once).

## Everyday use

1. Open the movie, click the hearts icon and press **Start on this tab**. The other person presses **Join my partner**.
2. Press **321** in the chat panel to start together after a countdown.
3. The chat sits beside the movie. In full screen it becomes a small bubble on top. Use the panel button in the chat header to switch between docked and floating. If a site cannot make room, the chat floats.
4. Press the camera in the chat panel to see and hear each other. Use headphones so the movie does not echo.

What to expect:

- If one side is loading or gets an ad, the other side waits. Press play to skip the wait.
- When one of you moves to the next episode, the other follows on the same site. It starts once both have it loaded, or after 20 seconds.
- The movie gets quieter while your partner talks in a call. You can turn this off in the hearts menu.

## Troubleshooting

| What you see | Cause and fix |
|---|---|
| "Manifest file is missing or unreadable" | The wrong folder was chosen. Pick `extension`, the folder with `manifest.json` directly inside. |
| **Load unpacked** is missing | Developer mode is off. |
| Developer mode is greyed out, or extensions are blocked | The computer is managed by a workplace or school. Use a personal computer. |
| "That code is not complete" | Part of the code was not copied. Ask for it again and paste all of it. |
| Stays on "Waiting for your partner" | The partner has not started, the codes differ, or one of you has an older version. Compare codes with each other privately, and check both version numbers. |
| Stays on "Connecting…" | The network blocks the message relays. Turn off a VPN, or try other Wi-Fi or a phone hotspot. |
| "Open the show or movie in this tab first" | Start was pressed on a new tab or a browser page. Open the video first. |
| The partner's video does not start | The browser blocked autoplay. Click once on the video. |
| The chat panel does not appear | Reload the movie tab. |
| "Your microphone is blocked" or "Your camera is blocked" | Click the icon at the left of the call window's address bar and allow it. Also check the system's camera and microphone privacy settings. |
| "Your two networks refuse a direct connection" | Try other Wi-Fi or a phone hotspot. A TURN server can be added at `ICE` in `extension/rtc.js`. |
| Play, pause or jump fails on one site only | That site's player needs its own fix. Note the site and the action, and tell whoever maintains this repository. |

## Update

Both people must update, because different versions may not connect.

1. Run the commands in [Step 2](#step-2-download-the-files) again, or replace the files in the same folder by hand.
2. On the extensions page, press the round arrow on the bubsparty card.
3. Reload the movie tab. The code is kept as long as the folder stays in the same place.

## Uninstall

Press **Remove** on the bubsparty card, then delete the `bubsparty` folder.

## Permissions and privacy

The browser warns that bubsparty can read and change data on all websites. It asks for this so it can work on any streaming site you choose. Its code runs only in the tab where you start or join a party.

- Sync, chat and call set-up messages pass through two free public relays (EMQX and HiveMQ), encrypted with a key made from your code. The relays see scrambled data and your IP addresses.
- Once you are both in, sync and chat also use a direct encrypted link between your computers. Camera and voice always go directly. Your partner's computer can see your IP address.
- Google and Cloudflare STUN servers help the two computers find each other.
- There is no bubsparty account, server or tracking. Your name and code are stored in your browser.
- bubsparty controls the player. It never streams, records or copies the movie.

## For developers

| File in `extension/` | Job |
|---|---|
| `core.js` | Sync rules, with no browser dependencies |
| `link.js` | Pairing codes, encryption and the relay connection |
| `background.js` | Party state, partner tracking and tabs |
| `content.js` | Finds the video, reports actions and follows the partner |
| `site.js` | Netflix and Disney+ player controls |
| `ui.js` | Chat panel, reactions and countdown |
| `rtc.js`, `direct.*` | Direct link between the two computers |
| `call.*` | Camera and voice window |
| `popup.*` | The hearts menu |

Run the tests with Node 22 or newer. They need internet, because they use the real relays:

```bash
node --test test/core.test.js
```

## Credits

How to reach the Disney+, Netflix and Apple TV+ players was learned from [KoalaSync](https://github.com/Shik3i/KoalaSync) (MIT). The typeface is [Plus Jakarta Sans](https://github.com/tokotype/PlusJakartaSans) (SIL Open Font License, see `extension/fonts/OFL.txt`).
