# Cousins Cup

A React and Vite application foundation for managing the family's annual EA SPORTS FC tournament.

## Development

```sh
npm install
npm run dev
```

Quality checks:

```sh
npm run typecheck
npm run lint
npm run build
```

## Current application

The application provides a responsive, dark-themed shell with Firebase Authentication and Firestore-backed dashboards, player profiles, tournament setup, match history, tournament archives, and all-time player records. The Records page ranks players by recorded titles, match wins, goals, and win rate, and charts completed goals by tournament year. Views use saved records only; missing results or placements are not invented. Profile-image uploads require Firebase Storage and can be configured separately.

The Overview features the highest-priority active or upcoming tournament, falling back to the latest completed tournament when none is active. Its progress, roster, groups, standings, match activity, and winner are read from saved Firestore records; fixture progress is omitted until fixtures exist. Career statistics are shown separately, and administrators can start the next season from the completed-tournament state.

The project uses TypeScript, React Router, Tailwind CSS, Lucide icons, and the Firebase JavaScript SDK.

## Firebase setup

1. Create a Firebase project and register a web app.
2. Enable **Email/Password** in Firebase Authentication.
3. Create a Cloud Firestore database.
4. Copy `.env.example` to `.env.local` and fill in the web app configuration from Firebase Project settings.
5. Deploy the included Firestore rules with the Firebase CLI: `firebase deploy --only firestore:rules`.
6. Restart Vite after changing environment variables.

Firebase Storage is optional until profile-picture uploads are needed. Create a Storage bucket and deploy `storage.rules` separately when enabling that feature.

The Analytics measurement ID is optional. When provided, Firebase Analytics initializes only in browsers where the SDK reports support.

Vite client variables are public configuration, not server secrets. Never put service-account credentials or Admin SDK private keys in `VITE_*` variables or the browser app. Grant the first admin role using a trusted server-side Firebase Admin SDK process by setting the `admin: true` custom claim; the client deliberately has no way to grant roles. Existing users must refresh their ID token (sign out and back in) after an administrator claim is changed.

The private workspace redirects to `/setup` until all Firebase web-app configuration variables are present. Authentication is not simulated in an unconfigured environment.

## Tournament setup

Users with the trusted `admin: true` Firebase custom claim can create tournaments, move them through upcoming, registration, team-selection, and in-progress statuses, and manage rosters from existing player accounts. The roster can be changed while registration is open and before group setup is confirmed; group confirmation locks roster changes. Completed tournament records remain immutable.

Before a group-stage tournament starts, admins can configure the group count, qualifier count, and balanced or unbalanced sizes, then randomly draw or manually assign participants. They can review and adjust the allocation before confirming it. Round-robin tournaments use one group; knockout tournaments skip group setup. Confirmed groups and assignments are locked.

After group confirmation, admins can preview and generate every once-per-pair group fixture, with one bye per round for odd-sized groups. The schedule is saved only after review, cannot be generated twice, and can remain unscheduled; optional dates and times can be added during review. Group standings are calculated from completed group matches: wins earn 3 points, draws 1, and losses 0, with goal difference and goals scored as tie-breakers. Players still tied share a position. Tables show each player’s team and full match record, highlight configured qualifying places, and let users view a group’s fixtures by round. Correcting a result recalculates the table from the current match records. Knockout fixtures can still be scheduled manually.

Tournament pages use a compact competition header and format-specific navigation. Group tables appear together with expandable group fixtures; match listings use scoreboards, and generated knockout brackets are arranged by round. Participant, team-allocation, group-setup, and tournament-status controls remain available to administrators under Management.

For group-stage tournaments, admins can start automatic qualification after every expected group fixture is completed. Two-player ties across a qualifying cutoff create a qualification playoff; ties involving three or more players pause for an exact admin selection. Qualifiers are seeded by group position and then points, goal difference, and goals scored. Non-power-of-two fields give byes to the highest seeds, and first-round pairings avoid same-group rematches where possible. The bracket algorithm supports up to 1,024 entrants, subject to Firestore’s 500-write transaction limit; oversized progression operations fail before writing. Winners advance automatically, and the final records the champion and runner-up and completes the tournament. Group results are locked once qualification begins so later edits cannot silently invalidate the bracket. Round-robin and pure knockout tournaments do not use automatic group qualification; pure knockout fixtures remain manually scheduled.

Fixtures are organized by group and round or by knockout stage, with filters for group/stage and status. Match cards open an accessible details panel; everyone can view the players, teams, score, status, and schedule, while admins can change status, reschedule scheduled or postponed matches, update live scores without completing a match, and save or correct results. A tied knockout result must include a decisive penalty-shootout score; the higher penalty score advances. In a generated bracket, a score correction that would change the advancing player is blocked once the next fixture exists, preserving bracket consistency. Pure knockout tournaments can be completed only after every fixture has a score; a decisive final determines champion and runner-up, including its penalty result when regulation time is tied. Completion records the placements and locks the tournament.

Records and charts are derived from completed matches with saved scores and participant placements. The win-rate leaderboard includes all players with at least one completed match; match counts are shown alongside each rate.

## Security rules

`firestore.rules` restricts profile creation and edits to the signed-in owner, reserves usernames transactionally, and requires trusted admin claims for tournament, team, match, standings, and announcement writes. Completed tournaments cannot be modified. Deploy these Firestore rules before inviting users. When profile-image uploads are enabled, `storage.rules` allows authenticated reads and restricts uploads/deletes to the owning user with an image-type and 5 MiB limit.

## Source structure

- `src/app` — application layout and route configuration
- `src/components/layout` — navigation and shared application chrome
- `src/components/ui` — reusable presentation components
- `src/auth` — authentication context and protected routes
- `src/firebase` — Firebase app and product initialization
- `src/services` — authentication, profiles, competition reads, and tournament/match management writes
- `src/pages` — route-level screens
- `src/types` — shared domain types

## Firestore data used by the app

The read views use `players/{uid}`, `tournaments/{id}` and its `participants`, `groups`, `standings`, and `knockoutBrackets/current` records, plus the top-level `matches`, `teams`, and `announcements` collections. Signed-in users need read access to these records. Tournament writes and trusted admin role assignment remain controlled by the published Firestore rules.
