# Worship Stand

Shared chord charts, PDFs and setlists for the worship team. Next.js on Vercel, Neon for the database, sign-in (Managed Better Auth) and PDF storage.

## What's in it
- **Library**: chord charts typed as `[G]Amazing [C]grace` or pasted from SongSelect ChordPro; PDF uploads.
- **Convert PDF to chart**: chord-chart and lead-sheet PDFs with real text are turned into typed charts (chords lined up over syllables, split lead-sheet syllables rejoined, stacked verses get the same chords). The original PDF stays attached.
- **Stage view** (dark, gold chords, green section labels, two columns), full screen, and Print / Save as PDF.
- **Transpose and capo** for charts and PDFs. PDFs that contain real text (SongSelect, PraiseCharts, exported docs) get their chords repainted in the new key; scanned PDFs show as-is.
- **Nashville numbers**, lyrics-only view, text size, two columns, auto-scroll, Bluetooth page-turner support (arrow / Page Up/Down keys).
- **Team and personal libraries**: the team library is shared; *Mine* is private to each person. "Make my copy" creates a personal version of a team song (your own PDF, capo chart or notes). When that song comes up in a set you see your version, with a button to switch to the team's. Personal songs can be shared with the team, which sends them to New songs.
- **New songs**: anyone can request a song (chart, PDF or just a link). Leaders add it to the library or decline it.
- **Import**: drop in one big PDF (or many PDFs / SongSelect ChordPro files). Songs are split out, converted, and listed for review; duplicates are unchecked; each song keeps its original PDF pages.
- **Sermon themes**: each song carries theme tags (Redemption, Forgiveness, God's Love, The Cross, Easter, Christmas, Hope, Faithfulness…). Filter the library by theme, tap a tag on any song, and pick a theme when building a setlist. New and imported songs get themes suggested from their lyrics; leaders can change them.
- **Listen**: Spotify, Apple Music and YouTube buttons on every song (search by title, or an exact saved link). With a saved link the song plays on its page.
- **Add to a setlist from the song list** (the + button) with a warning when the song was used within 3 weeks of that set; list badges show "used 2 wks ago" / "planned Dec 28".
- **Move between libraries**: Copy to my library (anyone), Move to my library and Delete from team (leaders; delete warns when the song is in setlists).
- **SongSelect**: every song links to a SongSelect search; songs with no chart explain how to download the ChordPro file and drop it into Import. (CCLI no longer accepts new API partners, so there is no direct login connection.)
- **Setlists** with a key and capo for each song, drafts, and "Post to team".
- **Lead / Follow** (off by default, turn on in Settings): a leader drives the set and everyone's screen follows.
- **CCLI**: song number and copyright on each chart, license number in Settings, usage report with CSV download.
- **Slack**: posts new song requests and posted setlists to a channel through an incoming webhook.
- **Offline**: installs to the home screen; "Save offline" on a setlist stores every chart and PDF on the device. Editing needs a connection.
- **Logins**: email and password. Only emails an admin adds under **Team** can sign up. The first person to sign up becomes the admin.

## Roles
- **Admin**: everything, plus Team and Settings.
- **Leader**: edit songs and setlists, approve requests, lead, CCLI report.
- **Musician**: view, follow, request songs, save offline.

## Run locally
```
cp .env.example .env.local   # fill in values
npm install
npm run dev
```

## Deploy (Vercel)
1. Import this repo in Vercel.
2. Add every variable from `.env.example` under Settings → Environment Variables.
3. Deploy, then add the site address (e.g. `https://worship-stand.vercel.app`) as a trusted domain in Neon: Console → worship-stand → Auth → Domains.
