# KODA: Your Coding friend 

KODA is an AI chat web app focused on coding help. It replies in English or Roman Nepali and runs fully in the browser using the Google Gemini API.

## Features

- Dark purple and teal theme, mobile friendly
- Chat history saved in your browser
- Markdown and code blocks with syntax colors and a Copy button
- Copy and regenerate replies
- Model selector (Gemini 3.5 Flash-Lite and Gemini 3.8 Flash)
- No build step and no external libraries

## Project structure

```
koda/
├── index.html
├── README.md
├── LICENSE
├── .gitignore
├── css/
│   ├── base.css
│   ├── layout.css
│   ├── chat.css
│   ├── components.css
│   └── responsive.css
└── js/
    ├── config.js
    ├── storage.js
    ├── highlight.js
    ├── markdown.js
    ├── api.js
    ├── ui.js
    └── app.js
```

## Run locally

1. Download or clone this repository.
2. Open `index.html` in your browser.
3. Open **Settings** and paste your Gemini API key.

## Deploy with GitHub Pages

1. Push all files to the `main` branch.
2. Go to **Settings → Pages** in your repository.
3. Under **Build and deployment**, choose **Deploy from a branch**.
4. Select `main` and `/ (root)`, then click **Save**.
5. After a few minutes, your site will be live at `https://YOUR-USERNAME.github.io/koda/`.

## Get an API key

Create a key at [Google AI Studio](https://aistudio.google.com/apikey).

## Security

- Never write your API key in the code or commit it to GitHub.
- KODA stores your key only in your browser's localStorage.
- Do not save your key on a shared computer.

## License

MIT