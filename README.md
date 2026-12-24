# ./bulud Li.nk — URL shortener with private click analytics (PHP + vanilla JS)

[![tests](https://github.com/ziso96/bulud-link/actions/workflows/tests.yml/badge.svg)](https://github.com/ziso96/bulud-link/actions/workflows/tests.yml)

Short links with custom names, passwords, expiry dates, click limits and UTM tags, plus click statistics that **store no IP addresses**. Bulk shortening, CSV export, pause and resume.

This is the **Li.nk** module of [./bulud](https://bulud.site), taken out as a standalone app: same interface, API and redirector, with its own small PHP core and an SQLite database instead of the platform's shared services.

![Links](docs/screenshot.png)

| Click statistics | Password-protected link | Dark theme |
|---|---|---|
| ![Statistics](docs/stats.png) | ![Password page](docs/password.png) | ![Dark theme](docs/screenshot-dark.png) |

## Demo account

| | |
|---|---|
| Email | `demo@link.test` |
| Password | `demo-password` |
| Protected demo link | `/l/vue-guide`, link password `demo1234` |

The demo account is **off by default**, because its password is public. To try it, set `'demo' => true` in `config.php` (copy `config.example.php`) or the environment variable `APP_DEMO=1` before the first run. It is then created with a new database (six links and about a month of clicks) and shown on the sign-in page, with a one-click **"Sign in with the demo account"** button. Leave it off for a real installation.

The app has **its own accounts** (the `users` table in its SQLite database): it is not connected to bulud.site or any other sign-in.

## Features

- **Shorten** any http(s) address: an automatic 6-character code (no look-alike characters such as `0/O`, `1/l/I`) or a custom name, checked live while you type
- **Options per link:** password, expiry date, click limit, title, UTM builder (`utm_source`, `utm_medium`, …)
- **Bulk shortening:** paste a list, get a result for each line; copy or export the results as CSV
- **Manage:** search, filter (active, inactive, protected), edit, pause / resume, multi-select, delete
- **Statistics per link:** total and unique clicks, today, last 7 days, a daily chart (7 / 30 / 90 days), referring sites, device, operating system, browser and hour of day
- Light and dark theme, date picker, storage usage per user

## Privacy and safety

| Concern | How it is handled |
|---|---|
| Visitor privacy | No IP address is stored. Unique visitors are counted with a 16-character hash of a secret salt, IP, browser and **date**, so the same person cannot be followed across days |
| Referrer | Only the site name is kept (`instagram.com`), never the full address; the redirect sends `Referrer-Policy: no-referrer` |
| Robots | Link previews (messengers) and crawlers are redirected but not counted |
| Password links | `password_hash`; 5 wrong guesses → 60 s wait, counted on the server per salted IP hash, so clearing cookies does not help |
| Click limits | The counter is raised with one atomic `UPDATE … WHERE clicks < max_clicks`, so parallel clicks cannot pass the limit |
| Targets | Only `http://` and `https://` with a real domain; `javascript:`, `data:` and links back to the shortener itself are refused |
| Names | Unique regardless of case (`COLLATE NOCASE`), reserved words (`api`, `login`, …) are refused |
| App | Session cookies (`HttpOnly`, `SameSite=Lax`), CSRF token on every POST, ownership checked on every query, sign-in throttling |

## Under the hood

| Area | How |
|---|---|
| Backend | Plain PHP 8.2+ and PDO: JSON API [`api/links.php`](api/links.php), redirector [`go.php`](go.php), helpers [`includes/link.php`](includes/link.php) |
| Database | SQLite, created on the first request from [`schema.sql`](schema.sql); clicks are deleted with their link (`ON DELETE CASCADE`) |
| Statistics | Grouped SQL queries (per day, hour, device, OS, browser, referrer) |
| Frontend | Vanilla JavaScript (no framework, no build step), hash-based views, CSS custom properties for the themes |
| Tests | [`tests/run.php`](tests/run.php): integration tests over real HTTP against PHP's built-in server and a throw-away database; run on PHP 8.2–8.4 in GitHub Actions |

## Run it

Requirements: PHP 8.2 or newer with `pdo_sqlite` (enabled in most PHP builds).

```bash
git clone https://github.com/ziso96/bulud-link.git
cd bulud-link
php -S localhost:8000 router.php
```

Open http://localhost:8000 and create your account (or turn on the demo account, see above). Short links look like `http://localhost:8000/l/{code}`.

For fuller charts, add another month of random clicks to the demo links:

```bash
php bin/seed-demo.php
```

Under **Apache** the folder works as it is (also in a sub-folder): `.htaccess` maps `/l/{code}` to `go.php` and keeps `includes/`, `storage/` and the schema private. To change the app name, quota or time zone, copy `config.example.php` to `config.php`.

Run the tests:

```bash
php tests/run.php
```

## License

Source-available: you may read the code and run it locally for evaluation. See [LICENSE](LICENSE).
