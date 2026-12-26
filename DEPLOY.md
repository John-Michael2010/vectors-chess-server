# Putting Vectors Chess online, step by step

You are going to put the chess server on the internet with a free GitHub account and a free Render
account. It takes about 20 minutes the first time. Nothing here costs money.

Read this bit first, because it decides how you feel about the result:

- The free Render server **goes to sleep after 15 minutes with nobody using it**. The next visit takes
  about 30-60 seconds to wake up. That is normal, not a bug.
- The free Render server has **no permanent disk**. The chess database is a file, and that file is wiped
  every time the server restarts or you deploy new code. Accounts and games disappear with it.
- Everything else works properly: accounts, games, the bot, ratings, tournaments.

If you want the database to survive restarts, section 6 shows the two ways to do it.

---

## 1. Make a GitHub account

1. Go to https://github.com and click **Sign up**.
2. Use your real email, pick a username, verify the email.
3. Skip the paid plans. Free is fine.

## 2. Make the repository and upload the folder

1. On GitHub, click the **+** in the top right, then **New repository**.
2. Name it `vectors-chess-server`. Keep it **Public**. Do **not** tick "Add a README".
3. Click **Create repository**.
4. On the empty repo page click **uploading an existing file**.
5. Unzip the file you were sent (`vectors-chess-server.tar.gz`) on your computer. You get a folder
   called `chess-server`.
6. Open that folder, select **everything inside it** (not the folder itself), and drag it into the
   GitHub upload box.
   - If the browser refuses to upload folders, upload them one at a time: the files in the root first
     (`server.js`, `games.js`, `bot.js`, `integrity.js`, `db.js`, `engine-worker.js`, `package.json`,
     `package-lock.json`, `README.md`, `DEPLOY.md`, `Dockerfile`, `render.yaml`, `.gitignore`), then the
     folders `public`, `vendor`, `test`.
   - `public` matters: it holds the app itself. If it is missing, the site will show "Cannot GET /".
   - Do **not** upload `node_modules` or `data`. They are not in the archive and they do not belong there.
7. Type a message like "first upload" and click **Commit changes**.
8. Check the repo page: you should see `server.js`, `package.json`, and the folders `public`, `vendor`, `test`.

## 3. Make a Render account

1. Go to https://render.com and click **Get Started**.
2. Sign up **with GitHub** (easiest, it also lets Render see your repos).
3. When it asks for a card, you can skip it — the free plan does not need one.

## 4. Deploy the server

1. In Render click **New +** → **Web Service**.
2. Choose **Build and deploy from a Git repository** → **Next**.
3. Pick the `vectors-chess-server` repo → **Connect**.
4. Fill the form exactly like this:
   - **Name**: `vectors-chess` (this becomes part of your URL)
   - **Region**: the one closest to you (Frankfurt is usually fastest from Egypt)
   - **Branch**: `main`
   - **Root Directory**: leave empty
   - **Runtime**: `Node`
   - **Build Command**: `npm install`
   - **Start Command**: `node server.js`
   - **Instance Type**: `Free`
5. Scroll to **Environment Variables** and add one:
   - Key: `MODS`  Value: your handle (the name you will sign up with inside the game, e.g. `john`)
   - This is what lets you open the moderator page for cheat reports. You can change it later.
6. Click **Create Web Service**.
7. Watch the log. You want to see `vectors-chess-server listening on http://0.0.0.0:10000`
   (the port number is Render's business, not yours). The first build takes 2-5 minutes.
8. When it says **Live**, click the URL at the top (`https://vectors-chess.onrender.com` or similar).
   The chess app should load. Create an account inside the game and play the bot.

## 5. First things to check once it is live

1. The app opens and the **Online** tab says **online**.
2. Sign up with a handle and a password of 8+ characters. You should see your account card with rating 1200.
3. Click **Play the bot**, make a move, and check that the bot answers.
4. Open the same URL on your phone and sign up with a different handle. Put the phone and the computer
   side by side, press **Find a game** on both, and you should be matched and able to play each other.
5. Sign in with your `MODS` handle, then open `https://your-app.onrender.com/api/mod/integrity`.
   If you see `{"reports":[]}` the moderator access works.

## 6. The database problem, and the two fixes

The free server has no permanent disk. The database file `data/chess.db` lives inside the container and
is deleted on every restart or deploy. Your accounts and games reset. Two ways out:

**Option A — accept it.** Good for testing with friends. Nothing to do.

**Option B — pay for a disk (about $1-2 a month).**
1. In Render open your service → **Disks** → **Add Disk**.
2. Name: `data`, Mount Path: `/var/data`, Size: `1 GB`.
3. Go to **Environment** and add `DB_FILE` = `/var/data/chess.db`.
4. Save, and Render redeploys. Now the database survives restarts.
   (Render only offers disks on paid instance types, so this is the one step that costs money.)

**Option C — free Postgres later.** Render, Neon and Supabase all give a free Postgres. Moving means
rewriting `db.js` (the only file that talks to the database) and swapping the SQL. Do this when you have
real players, not now.

## 7. When it is asleep

- The first visit after 15 quiet minutes shows a loading screen for 30-60 seconds. Wait, then reload.
- If you want it awake during a tournament, open the page yourself 5 minutes before you start.
- A free service also has limited CPU: it is fine for a handful of players, not for a big event.

## 8. Updating the code later

1. On GitHub open the file you want to change, click the pencil, edit, **Commit changes**.
2. Render notices the commit and redeploys automatically (1-3 minutes).
3. If a deploy breaks, Render keeps the previous version live until the new one builds — check the log
   before panicking.
4. If you ever need to wipe the database on a paid disk: Render → your disk → delete the file, or open a
   Shell and `rm /var/data/chess.db`.

## 9. If something goes wrong

- **Build fails with "Cannot find module"**: `package.json` and `package-lock.json` did not upload. Add them.
- **Site shows "Cannot GET /"**: the `public` folder did not upload, or `index.html` is not inside it.
- **Sign in does nothing**: you are probably looking at the old file on your phone, not the server copy.
  The Online tab must say **online**.
- **`/api/mod/integrity` says 503**: `MODS` is not set in Render's environment variables.
- **It says 403**: your signed-in handle is not the one in `MODS`.
- **Games feel laggy**: free instance CPU. Fewer players, or a paid instance.

## Sign-in options (added in round 2)

Email + password and one-tap guest accounts work with no setup at all.

Google sign-in is built and switches itself on when these three values exist in
the environment (Render → Environment):

```
GOOGLE_CLIENT_ID=...
GOOGLE_CLIENT_SECRET=...
GOOGLE_REDIRECT_URI=https://YOUR-LIVE-URL/api/auth/oauth/google/callback
```

Until they are set, the Google button shows "not set up on this server yet" and
nothing breaks. Facebook has the same flow behind `FACEBOOK_CLIENT_ID`,
`FACEBOOK_CLIENT_SECRET` and `FACEBOOK_REDIRECT_URI`, and stays switched off with
a plain reason until a Meta developer app exists.

Optional tuning: `FREE_ANALYSES_PER_DAY` (default 3) and `FREE_PUZZLES_PER_DAY`
(default 20).

## Admin, and why registration can never make one

Signing up always creates a player. No email address, display name or leftover
environment value can produce an admin: that hole was closed on purpose.

To make one account admin, set:

```
ADMIN_EMAIL=you@example.com      # optional, pins it to that exact address
ADMIN_SECRET=a long random string
```

then sign in with that account in the app, tap "admin" on the account card and
paste the secret once. The server compares it in constant time, and when
ADMIN_EMAIL is set it also requires that exact address on the account. From then
on that account can open the admin panel and give other accounts roles.

With ADMIN_SECRET unset there is no admin at all, and every admin route answers
403. Nothing is granted by a name in an environment variable any more.

## Does the data survive a redeploy?

No. On the free instance the disk is ephemeral: the SQLite file lives inside the
container, so a redeploy, a restart, or the instance sleeping and waking with a
new container starts from an empty database. Accounts, ratings, games, lesson
progress and tournaments all reset. It is the host's limit, not the code's.

To keep data you need one of:
- a Render disk (paid) mounted at /var/data with DB_FILE=/var/data/chess.db, or
- a managed Postgres and a small swap of the db.js layer.

Until then, the sequence after each deploy is: sign up again with the same email
and display name, then tap "admin" and paste ADMIN_SECRET.

## Rebuilding the client

The app is one self-contained file, `public/index.html`, built from `../chessapp`:

```
cd chessapp && node build.js     # writes dist/index.html
cp dist/index.html ../chess-server/public/index.html
```

The lesson curriculum is generated, not hand-written: `node chess-server/tools/build-curriculum.mjs`
checks every position and expected move against chess.js and Stockfish and only
then writes `chessapp/src/45-curriculum.js`.
