# Signal — Phishing Awareness Platform

A local-first awareness MVP built with Node.js and browser-native HTML, CSS, and JavaScript. No third-party runtime dependencies are required.

## Run it

Requires Node.js 18 or newer.

```powershell
npm start
```

Open [http://127.0.0.1:3000](http://127.0.0.1:3000). Set `PORT` to choose another port. The server binds to `127.0.0.1` by default; set `HOST` explicitly if you intend to expose it on a network.

## Included

- Responsive dashboard with recent checks and saved learning scores.
- URL checker that parses and scores common warning signs without opening a link or making outbound requests.
- Email pattern checker for urgency, credential and payment requests, and other social-engineering cues.
- Five-question awareness quiz with explanations and a saved best score.
- Three guided lessons with short readings, scored checks, and locally saved progress.
- Searchable activity history with type filters and formula-safe CSV export.
- Fictional example library using reserved `.example` domains.
- A local JSON activity store in `data/db.json`, initialized from the validated `seed.json` on first run. Existing activity is not overwritten.

## Limitations and privacy

This is an educational prototype, not a real-time threat-intelligence service. Heuristic scores are not proof that a URL or message is safe or malicious. Do not enter real credentials or confidential messages. Analysis results, quiz scores, and lesson completion scores are saved in the local JSON database and are not sent to a third-party service. URL history stores only the origin (scheme and host), not its path, query, or fragment. Email bodies are analyzed in memory and not retained; the email subject and sender address are stored with the result. The bundled seed contains sample activity and quiz history. The default loopback binding keeps the server available only on the local machine.

The URL analyzer never visits submitted URLs. It only parses the provided string and applies local pattern checks.
