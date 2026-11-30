# Stranger Chat

A lightweight 18+ stranger chat experience deployed with GitHub Pages.

## Features

- Adult consent gate
- Firebase real-person matching
- Clearly labeled AI fallback personas
- Crisis-language response
- Visible report control
- Privacy notice
- Responsive mobile interface
- Client-side protection against HTML injection in chat messages

## Live site

https://chaton2026.github.io/strangergirlchat/

## Privacy

The `privacy.html` page explains temporary identifiers, Firebase chat delivery, AI message processing, reporting, and safety expectations.

## Configuration

The Firebase Realtime Database URL is in `script.js`. The AI service URL is also configured in `script.js`.

Keep database rules restricted to only the operations required by the app. Do not place private credentials in this static repository.

## Local preview

```powershell
python -m http.server 8000
```

Then open `http://localhost:8000/`.

## Safety

- This service is restricted to users aged 18 and older.
- Never share passwords, financial details, addresses, or other private information.
- Use **Report** for harassment, sexual content, underage users, spam, or other concerns.