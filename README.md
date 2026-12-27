# Kharcha

A simple monthly expense tracker for one person. Type `swiggy 240` and it does the rest: totals for the week, the 1st to 15th and the month, with Apple Card kept apart in dollars.

- **The app** is the files in this folder, served by GitHub Pages. No build step.
- **The data** lives in a private Google Sheet. `google/Code.gs` is the script behind it.
- Nothing personal is stored in this repository. The link in `config.js` is useless without the passcode.

## Files

| File | What it does |
| --- | --- |
| `config.js` | The link to the Google script |
| `core.js` | Reads what you type, and does every sum |
| `store.js` | Saves on the phone and syncs with the Sheet |
| `app.js`, `style.css`, `art.js` | The screens |
| `sw.js` | Opens without internet, and shows notifications |

The letters are Anek Latin (SIL Open Font License). Screens are drawn with Preact and HTM.
