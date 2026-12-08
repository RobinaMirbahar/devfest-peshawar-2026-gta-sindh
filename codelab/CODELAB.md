summary: DevFest Peshawar 2026 — Build & Launch GTA: Sindh (Vice Bay Online) in Google AI Studio & Cloud Run
id: devfest-peshawar-2026-gta-sindh
categories: AI, Google AI Studio, Firebase, Cloud Run, Games
environments: Web
status: Published
feedback link: https://github.com/RobinaMirbahar/devfest-peshawar-2026-gta-sindh/issues
authors: Robina Mirbahar

# DevFest Peshawar 2026: Build & Launch GTA: Sindh in Google AI Studio

## 1. Before you begin
Duration: 0:02:00

Welcome to the **Geminimaxxing — DevFest Peshawar 2026** hands-on codelab!

In this lab, you will go from **Level 1 (Basic AI Chat)** to **Level 99 (Geminimaxxing)** by building a **3D multiplayer open-world GTA game ("GTA: Sindh — Vice Bay Online")** inside **Google AI Studio** and deploying it live to **Google Cloud Run**.

- **Play the Live Multiplayer Game Now:** https://ais-pre-jfqib3xrm73zrbxdc2utb3-746197059651.asia-southeast1.run.app/
- **Interactive Browser Codelab:** https://robinamirbahar.github.io/devfest-peshawar-2026-gta-sindh/codelab/#0

## 2. Open Google AI Studio Build Mode
Duration: 0:02:00

1. Open [aistudio.google.com](https://aistudio.google.com/?utm_campaign=deveco_gdemembers&utm_source=deveco) and sign in with your Google account.
2. Click **Build** in the left navigation bar to create a new app.
3. Keep the **Preview** panel open on the right — zero local setup required!

## 3. Paste the GTA: Sindh Prompt
Duration: 0:04:00

Paste this exact prompt into **Google AI Studio Build Mode**:

```text
Build "Vice Bay: Sindh Edition" — a next-gen 3D open-world multiplayer GTA-style web game set in real Karachi, Sindh, Pakistan, optimized for desktop and mobile phones at DevFest Peshawar 2026:

1. Real Karachi Geography (Google Maps / Google Earth Data):
   - Use real Karachi coordinates, road layouts, and Photorealistic 3D Tiles / map data (Google Maps / Google Earth) so players can explore accurate Karachi districts or select specific zones (Saddar & Empress Market, Mazar-e-Quaid, Shahrah-e-Faisal, Clifton Seaview, DHA, Karachi Port, or full Karachi city).

2. Smooth Next-Gen 3D Visuals & Authentic Karachi NPCs:
   - Render smooth, high-craft 3D characters, buildings, and vehicles with PBR materials, rounded/beveled geometry, dynamic sunset lighting, shadows, and fluid animations (no blocky voxels).
   - Populate sidewalks and plazas with realistic local NPCs: Sindhi people wearing traditional Ajrak & Sindhi Topi, locals in Shalwar Kameez, chai dhaba patrons, and street vendors.

3. Authentic Karachi Vehicles & Public Transport:
   - Research and model iconic Karachi vehicles: decorated W-11 minibuses, Red Peoples Bus Service / Green Line BRT buses, Pakistani Truck-Art Bedford Jingle Trucks, Chingchi (Qingqi) rickshaws, Suzuki Mehran & Alto, Honda CD-70 / CG-125 motorcycles, Indus GT supercars, and Sindh Police Vigo mobiles.
   - Include smooth driving physics, hijack/exit (F/E), drift/jump (SPACE), and authentic Karachi audio (W-11 pressure horns, Desi musical truck horn on G, CD-70 exhaust, rickshaw hum, street ambiance, and FM 101 Sindh Beats radio).

4. Logical Karachi Missions & Street Chases:
   - Design logical, story-driven Karachi missions: high-speed vigilante/police chases to stop street mobile & bike snatchers on motorcycles and return stolen items, Shahrah-e-Faisal rush-hour courier runs, and neighborhood rescue missions, plus responsive Sindh Police AI with a 5-star Wanted Level.

5. Live WebSocket Multiplayer, Firebase Leaderboard & Mobile Controls:
   - Build a real-time WebSocket multiplayer server with 3 rooms ("Karachi Central", "Clifton Seaview Drift Club", "Indus Highway Free Roam") supporting 15-25 players per room, live city chat, and rate-limited/validated messages.
   - Provision Firebase Firestore + Google Sign-In for non-PII player profiles (callsign, accent color, PKR cash, missions, takedowns) with strict owner-only security rules and a shared leaderboard.
   - Auto-enable an ergonomic mobile multi-touch gamepad (steering, drive/exit, gun, jump, run, fire, Desi horn) + GTA HUD (Shahrah-e-Faisal GPS minimap, PKR cash, HP/Armor, 5-star Wanted Level).
```

## 4. Watch the 6-Step Build
Duration: 0:04:00

Watch Google AI Studio automatically complete all 6 milestones:
1. Provision Firebase and multiplayer backend
2. Configure security rules and leaderboard
3. Build 3D Sindh & Karachi open-world city
4. Build Pakistani vehicles, combat, and police AI
5. Add live multiplayer sync and audio
6. Build GTA HUD, lobby, and polish

## 5. Remix & Add Your Own Local Touch
Duration: 0:03:00

Try follow-up prompts inside AI Studio:
- `Add a Peshawar Qissa Khwani Bazaar district with Chapli Kabab stalls and a glowing DevFest Peshawar 2026 main stage billboard.`
- `Add a Pakistani truck-art musical horn when pressing H, and neon Ajrak underglow on the sports coupe when Nitro is active.`

## 6. 1-Click Publish to Google Cloud Run
Duration: 0:03:00

1. Click **Publish** in the top-right corner of Google AI Studio.
2. Connect your Google Cloud Project (redeem your DevFest Peshawar Cloud Credits!).
3. Click **Deploy to Cloud Run** — get a live, auto-scaling HTTPS URL in 60 seconds (`$0` when idle).

## 7. Play Live With the Auditorium & Share!
Duration: 0:02:00

- Join the live multiplayer map: https://ais-pre-jfqib3xrm73zrbxdc2utb3-746197059651.asia-southeast1.run.app/
- Share your live Cloud Run URL on LinkedIn/X with **#DevFestPeshawar #Geminimaxxing**!
