# Kharcha

A monthly expense tracker for one person, drawn in chalk. Totals for the week, the 1st to 15th and the month, a calendar and a look back at every month, search, things that repeat every month, who owes you, and Apple Card kept apart in dollars.

- **The app** is the files in this folder, served by GitHub Pages. No build step.
- **The data** lives in a private Google Sheet. `google/Code.gs` is the script behind it.
- Nothing personal is stored in this repository. The link in `config.js` is useless without the passcode.

## Files

| File | What it does |
| --- | --- |
| `config.js` | The link to the Google script |
| `app/core.js` | Dates and every sum |
| `app/data.js` | Saves on the phone and syncs with the Sheet |
| `app/first.js`, `app/plate.jpg`, `app/silver.webp`, `app/spin.js` | Keeps the ₹ in place while the app opens |
| `app/chalk.js`, `app/pictures.js` | The chalk brush and the drawings |
| `app/app.js`, `app/style.css`, `app/art.js` | The screens and small icons |
| `view/`, `app/view.js` | A view-only version with its own code. It can't add, change or remove anything |
| `sw.js` | Opens without internet, and shows notifications. Raise its number with every new version |

The letters are Rubik (SIL Open Font License). Screens are drawn with Preact and HTM.
