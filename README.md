# FairCentral Staff

The fair-week app for people who work at a fair. It uses the same Fair Central
account and backend as the website (portal.faircentral.app) and the other apps.

- **Today**: the gate (admitted and turned away), ticket sales by window, check-in
  progress for each current show, the rings, and messages waiting in the office.
  Each section shows only for the parts of the fair the person can see.
- **Lookup**: type or scan a ticket or pass, an entry number or confirmation, an
  exhibitor (name, number, phone or email) or an animal (ear tag, tattoo or name).
  People with Entry or Show Day edit access can check in (with an optional
  weight) and scratch from the results.
- **Staff chat**: channels, direct messages and Announcements.
- **Inbox**: the fair office inbox (people with Messages access).
- **Announce to families**: by email and/or phone notification in the family
  apps, to a show or department (people with Messages edit access).

Staff alerts (staff chat and office messages) come to this app. The phone
registers with `app: 'staff'`, so family notifications don't come here.

## Backend

Fair Central functions: `staffApp` (myFairs, today, lookup), `staffChat`,
`fairMessages`, `fairBroadcast`, `checkInEntry`, `mobileApp` (registerDevice,
preferences) and `authHandoff` (Apple and Google sign-in through
my.faircentral.app/app-sign-in?app=staff, returning to `faircentralstaff://auth`).

## First-time setup

```sh
npm install
npx eas-cli@latest init        # creates the Expo project and its projectId
npx eas-cli@latest build -p ios --profile production --auto-submit
```

Bundle identifier: `com.faircentral.staff`. URL scheme: `faircentralstaff`.

## CI

Every push and pull request runs `npm install` (the lock file is committed back
when it changes), Expo's dependency check, TypeScript, lint and an export of
both platforms.
