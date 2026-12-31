# OpenList: 2-minute submission video and narration

The video is `docs/video/OpenList-submission-silent.mp4`: 1 minute 51 seconds, silent, with captions.
Play it and read the script over it, or record your screen and voice together (OBS or QuickTime).
Each line is timed to what's on screen. At a calm pace it's about 260 words.

| Time | On screen | You say |
| --- | --- | --- |
| 0:00 to 0:07 | Title card | "Hi, I'm Ram from Limerick. This is OpenList, built for the Open Agentic Web Challenge." |
| 0:07 to 0:17 | The four big figures | "Finding a GP is a real problem. In Ireland, three in four GPs weren't taking new medical card patients. 5.9 million Canadians have no family doctor, and 102 million Americans live in shortage areas." |
| 0:17 to 0:24 | Today vs with OpenList | "Today you phone practice after practice. When they all say no, you have no proof." |
| 0:24 to 0:31 | "What we built" card | "So each practice runs a small agent on its own website. OpenList asks those agents for you, with your OK, and keeps every answer as dated proof." |
| 0:31 to 0:39 | Search and consent | "I'm a medical card holder in Limerick. I search, and nothing is sent until I agree. My name is never sent." |
| 0:39 to 0:44 | Results | "Each practice's own agent answers from its own rules. One can take me. Three are full." |
| 0:44 to 0:54 | Real HSE list | "This list is real: the HSE's 2,876 medical card GPs. It doesn't say who's taking patients, so I phone and log each answer with one tap." |
| 0:54 to 0:59 | Record | "Every answer is dated and fingerprinted, so it can't be quietly changed." |
| 0:59 to 1:08 | Letter | "After three refusals, the HSE will assign me a GP. OpenList writes that letter from my record, and I send it myself." |
| 1:08 to 1:15 | How the agents work | "There's no central server. The agents run in my browser on my own AI key, and each practice's agent lives on its own site." |
| 1:15 to 1:27 | Real AI chat | "Here a real AI model, through Mozilla's Otari, reads my question, asks my OK for each practice, then talks to each practice's agent." |
| 1:27 to 1:37 | AI result | "It saves the answers and tells me my next step. Judges can use their own key, and the search works with no key at all." |
| 1:37 to 1:42 | A practice's page | "Any practice can join with one file and one command." |
| 1:42 to 1:51 | Closing card | "It's live, free and open source, in four countries. OpenList turns 'sorry, we're full' into a GP. Thank you." |

## Before you upload

- Keep the final cut under 2:00. This one is 1:51.
- Your voice must explain the project. Your face is optional, but a few seconds on camera at the start helps.
- No music unless it's free to use.
- Upload to YouTube as Public, then paste the link into Devpost.

## What's real in the video

- The live site, the HSE list (published by HSE PCRS, 30 Dec 2026) and the figures, which are sourced on the page.
- The AI chat was recorded on the live finder on 31 Dec 2026 with a real model (Otari EU, `alibaba/qwen3.8-flash`). The waiting parts of that clip are sped up.
- The seven practices are demo practices, and the page says so.

Remake the screen parts with `tools/record-demo.mjs` (clicks) and `tools/record-chat.mjs` (AI chat).
