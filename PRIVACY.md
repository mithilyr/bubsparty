# bubsparty privacy policy

Last changed: 31 December 2026

bubsparty keeps a video in sync between you and one partner, with chat and an optional camera and voice call. It has no account, no server of its own, no ads and no tracking. The developer receives none of your data.

## What stays in your browser

- Your name, picture and pairing code
- Your settings, and your KLIPY key if you add one
- The address, title and time of the last movie, so you can resume it

Press **Forget it** next to your code in the hearts menu to delete the code and the last movie. Removing the extension deletes everything.

## What goes to your partner

While you are in a party, bubsparty sends your partner:

- Your name and picture
- The address and title of the page with the movie, and play, pause, position and speed
- Chat messages, reactions, GIFs, ratings, and whether you are typing, away or have read a message
- Your KLIPY key, if you added one, so that GIFs work for both of you
- Your camera and microphone, only during a call that you start or join

All of this is encrypted. Anyone who has your pairing code or invite link can join your party, so send it only to your partner.

## Other services involved

| Service | Why | What it can see |
|---|---|---|
| EMQX and HiveMQ public relays | Pass on messages between the two browsers | Encrypted data and your IP address |
| Google and Cloudflare STUN servers | Help the two computers connect directly | Your IP address |
| KLIPY, only if you use GIFs | Finds and shows GIFs | Your searches, which include the movie title, and your IP address |
| WhatsApp, only if you press **WhatsApp** | Sends the invite you chose to send | The invite, with your code and the address of the page you are on |

Your partner's computer can also see your IP address, because the call connects directly.

## What bubsparty does not do

- It does not record, copy or stream the movie, or record calls.
- It does not read other tabs. It works in the tab where you start or join a party. It also notices when a bubsparty invite link is opened, to join your partner there. Opening the hearts menu looks up the address of the tab in front of you, to put it in the invite. It is sent nowhere unless you send the invite or start a party.
- It does not sell data, or use it for ads, credit checks or anything else than watching together.

The use of information received from Google APIs, and of all other user data, follows the [Chrome Web Store User Data Policy](https://developer.chrome.com/docs/webstore/program-policies/), including the Limited Use requirements.

## Questions

Open an issue at <https://github.com/mithilyr/bubsparty/issues>. Issues are public, so do not write your pairing code there.
