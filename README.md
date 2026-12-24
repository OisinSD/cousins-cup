# Cousins Cup

**A private, football-inspired tournament platform for the Cousins Cup family competition.**

[View the live application](https://cousinscup.web.app/)

Cousins Cup is a full-stack web application for creating tournaments, managing participants and teams, recording matches, running knockout brackets, and preserving the complete history of every season.

## Features

- **Tournament management** - Create seasons and move tournaments through registration, team selection, in-progress, and completed states.
- **Group stages** - Configure group counts and qualifiers, assign players, generate fixtures, and display qualification standings.
- **Knockout tournaments** - Generate seeded brackets, manage qualification playoffs and tied positions, and track the path to the final.
- **Live match updates** - Highlight matches currently in progress and allow administrators to update scores and match status.
- **Match scheduling** - Schedule fixtures, record results, reschedule postponed matches, and protect bracket consistency after advancement.
- **Player profiles** - Browse player directories, career statistics, personal tournament history, and profile details.
- **Tournament archives** - Preserve completed seasons, winners, runners-up, participants, groups, standings, and match results.
- **Records and leaderboards** - Rank players by titles, wins, goals, and win rate, with tournament goal charts.
- **Colour themes** - Switch between the default dark theme and light mode; your choice is saved on this device.
- **Responsive competition UI** - Premium midnight, emerald, gold, and live-red visual treatments designed for desktop and mobile.
- **Firebase authentication** - Email/password accounts, protected routes, player profiles, and trusted administrator custom claims.

## Technology

- React 19
- TypeScript
- Vite
- React Router
- Tailwind CSS
- Firebase Authentication
- Cloud Firestore
- Firebase Hosting
- Firebase Storage
- Lucide React

## Live deployment

The production application is hosted at:

**https://cousinscup.web.app/**

Firebase Hosting uses the `dist` directory and rewrites application routes to `index.html`.

## Getting started

### Prerequisites

- Node.js 20 or newer
- npm
- A Firebase project

### Installation

```bash
npm install
```

### Firebase configuration

1. Create a Firebase project and register a web application.
2. Enable **Email/Password** authentication.
3. Create a Cloud Firestore database.
4. Copy the environment template:

   ```bash
   cp .env.example .env.local
   ```

5. Add the Firebase web configuration values from **Project settings > Your apps**:

   ```env
   VITE_FIREBASE_API_KEY=
   VITE_FIREBASE_AUTH_DOMAIN=
   VITE_FIREBASE_PROJECT_ID=
   VITE_FIREBASE_STORAGE_BUCKET=
   VITE_FIREBASE_MESSAGING_SENDER_ID=
   VITE_FIREBASE_APP_ID=
   VITE_FIREBASE_MEASUREMENT_ID=
   ```

6. Restart Vite after changing environment variables.

Firebase web configuration is public by design. Never place service-account credentials or Firebase Admin private keys in `VITE_*` variables.

### Run locally

```bash
npm run dev
```

Vite will start the application on the local development URL shown in the terminal.

## Security and administration

The app uses a trusted Firebase custom claim for administrator access:

```text
admin: true
```

Administrator access must be granted through a trusted server-side process using the Firebase Admin SDK. The browser application does not provide a mechanism to grant administrator claims.

After an administrator claim is changed, affected users must sign out and sign back in to refresh their ID token.

Deploy Firestore rules before inviting users:

```bash
firebase deploy --only firestore:rules
```

The rules:

- Restrict profile changes to the signed-in profile owner.
- Reserve usernames transactionally.
- Require trusted administrator claims for tournament, team, match, standings, and announcement writes.
- Prevent modifications to completed tournaments.

## Optional profile images

Firebase Storage is optional until profile-image uploads are enabled.

1. Create a Storage bucket.
2. Deploy the included storage rules:

   ```bash
   firebase deploy --only storage
   ```

Uploads are restricted to authenticated users and the applicable owner account, with image-type and size limits.

## Quality checks

```bash
npm run typecheck
npm run lint
npm run build
```

Run the complete build before deploying:

```bash
npm run build
firebase deploy --only hosting
```

## Deployment

Deploy both hosting and Firestore rules when the corresponding files have changed:

```bash
npm run build
firebase deploy
```

To deploy only the web application:

```bash
firebase deploy --only hosting
```

## Tournament data model

The application uses:

- `players/{uid}` for player profiles
- `teams` for club and national team records
- `tournaments/{tournamentId}` for tournament documents
- Tournament subcollections for participants, groups, standings, and the current knockout bracket
- `matches` for group and knockout fixtures
- `announcements` for tournament messages

Completed match scores and tournament placements are the source for career statistics, records, and season archives. The interface does not invent missing results or standings.

## Tournament workflow

1. An administrator creates a tournament and its format.
2. Players join the tournament roster while registration is open.
3. Groups are configured and confirmed, or a knockout format is selected.
4. Fixtures are generated or scheduled.
5. Match results and live scores are saved.
6. Qualification and knockout progression are calculated from completed matches.
7. The final determines the champion and runner-up.
8. The tournament is completed and becomes part of the permanent archive.

## Source structure

```text
src/
  app/          Application layout
  auth/         Authentication context and protected routes
  components/   Shared layout, data, tournament, and UI components
  firebase/     Firebase initialization
  pages/        Route-level screens
  services/     Firebase reads and authenticated writes
  types/        Shared TypeScript domain types
  utils/        Formatting and competition calculations
```
