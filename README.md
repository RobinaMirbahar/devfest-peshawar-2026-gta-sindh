# DevFest Peshawar 2026 — GTA: Sindh (Vice Bay Online)

![DevFest Peshawar 2026 — GTA: Sindh Cover](assets/cover.jpg)

> **Play Live Multiplayer Game (Cloud Run):** https://ais-pre-jfqib3xrm73zrbxdc2utb3-746197059651.asia-southeast1.run.app/  
> **Live Interactive Google Codelab (`#0`–`#6`):** https://robinamirbahar.github.io/devfest-peshawar-2026-gta-sindh/codelab/#0  
> **Author & Architect:** [Robina Mirbahar](https://github.com/RobinaMirbahar) ([Google Developer Expert in Cloud & AI](https://developers.google.com/profile/u/106918534005910641104?utm_campaign=deveco_gdemembers&utm_source=deveco) · Google Cloud Champion Innovator · Women Techmakers Sindh)  
> **Talk Track:** **Geminimaxxing: How Far Can You Push Google AI & Cloud?** — DevFest Peshawar 2026  
> **Core Stack:** [Google AI Studio](https://aistudio.google.com/?utm_campaign=deveco_gdemembers&utm_source=deveco) Build Mode, React + Vite + TypeScript + 3D Open-World Engine, [Firebase](https://firebase.google.com/?utm_campaign=deveco_gdemembers&utm_source=deveco) (Firestore Multiplayer + Security Rules + Leaderboard), and [Google Cloud Run](https://cloud.google.com/run/docs?utm_campaign=deveco_gdemembers&utm_source=deveco).

---

## 1. What is "Geminimaxxing"? (Level 1 → Level 99)

![VICE BAY: SINDH EDITION — Live Multiplayer Lobby](assets/vice_bay_sindh_lobby.jpg)

![VICE BAY: SINDH EDITION — 3D Karachi Gameplay with Jingle Truck & Mobile Controls](assets/vice_bay_sindh_gameplay.jpg)

![Sindh & Pakistan Live Firebase Leaderboard](assets/vice_bay_leaderboard.jpg)

Most developers stop at **Level 1** — pasting single text prompts into a chat box and manually copying code. **Geminimaxxing (Level 99)** turns **Google AI Studio Build Mode** into a full-stack game studio:

1. **Build a 3D Sindh & Karachi Open-World City** directly from a plain-English prompt in Google AI Studio.
2. **Provision Firebase Multiplayer, Security Rules & Live Leaderboard** automatically (`firestore.rules`, `firebase-blueprint.json`, `security_spec.md`).
3. **1-Click Publish to Google Cloud Run** — go from prompt to a live, auto-scaling HTTPS multiplayer game (`$0` when idle, zero Kubernetes) in 60 seconds!

---

## 2. Architecture

```mermaid
flowchart LR
    P["1. DevFest Attendees<br/>3D Browser Client (Vite + TypeScript)"] <--> F["2. Firebase Firestore<br/>Real-Time Multiplayer Sync & Leaderboard"]
    P <--> S["3. Cloud Run App Server<br/>server.ts (Auto-Scaling HTTPS)"]
    A["Google AI Studio Build Mode"] -->|1-Click Publish| S
```

```text
devfest-peshawar-2026-gta-sindh/
├── assets/
│   └── cover.svg                 # DevFest Peshawar 2026 cover banner
├── codelab/
│   ├── CODELAB.md                # Official Google Codelab guide (#0 to #6)
│   └── index.html                # Interactive Google Codelabs browser viewer
├── src/                          # 3D Sindh & Karachi game, Pakistani vehicles, combat, police AI & GTA HUD
├── public/                       # Static web assets
├── server.ts                     # Production server for Cloud Run
├── firestore.rules               # Hardened Firestore security rules
├── firestore.rules.test.ts       # Automated Firestore security rules tests
├── firebase-blueprint.json       # Firebase data model & multiplayer schema
├── security_spec.md              # Security architecture specification
└── package.json                  # Dependencies & scripts
```

---

## 3. Build It Yourself (2 Easy Ways!)

### Option A: Follow the Interactive Google Codelab (Zero Local Setup — Recommended for Students)
Open the step-by-step Codelab and copy-paste the exact prompt into **Google AI Studio Build Mode**:
- **Interactive Codelab:** https://robinamirbahar.github.io/devfest-peshawar-2026-gta-sindh/codelab/#0
- **Play the Live Auditorium Game:** https://ais-pre-jfqib3xrm73zrbxdc2utb3-746197059651.asia-southeast1.run.app/

### Option B: Run Locally
```bash
git clone https://github.com/RobinaMirbahar/devfest-peshawar-2026-gta-sindh.git
cd devfest-peshawar-2026-gta-sindh
npm install
npm run dev
```

---

### Official Google Developer Resources
- [Google AI Studio](https://aistudio.google.com/?utm_campaign=deveco_gdemembers&utm_source=deveco)
- [Firebase Documentation](https://firebase.google.com/docs?utm_campaign=deveco_gdemembers&utm_source=deveco)
- [Google Cloud Run Documentation](https://cloud.google.com/run/docs?utm_campaign=deveco_gdemembers&utm_source=deveco)
