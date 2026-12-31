# Somen’s GitHub profile

Use Node.js 24 from the project root. No package installation, personal token or database is needed.

## Review locally

Run these PowerShell commands to test the offline fixtures and open a self-contained preview of the saved README.

```powershell
node --test
node scripts/preview.mjs
Start-Process .\.preview\index.html
```

To preview the latest public snapshot, run the following commands. Only the ignored preview file is updated. Reopen or reload the page after each run.

```powershell
node scripts/update-projects.mjs SomenKarmakar24 --dry-run
Start-Process .\.preview\index.html
```

The preview approximates GitHub typography and follows the browser's color scheme. GitHub controls the final spacing, sanitization, SVG animation and image caching. Check the live profile after publishing.

To refresh the local README and generated cards, run the following commands. None of the local scripts commits or pushes.

```powershell
node scripts/update-projects.mjs SomenKarmakar24
node scripts/preview.mjs
```

Edit the About text in both assets/about.svg and assets/about-mobile.svg. Keep the matching alt text in README.md in sync. Check both widths after changing the line breaks. Edit contacts and other sections directly in README.md. Keep exactly one ordered pair of PROJECTS comments. Everything between them and the numeric SVG files in assets/generated/ are rebuilt automatically. Keep personal assets elsewhere. Add an email badge only after approving the address for public display. GitHub displays the native contribution graph below the profile README.

## Publish only with Somen’s approval

1. Verify the account and the target **SomenKarmakar24/SomenKarmakar24**. If it is absent, create a separate public profile repository with that exact name. If it exists, review the existing default branch before merging files. Leave AdMorph and all project visibility settings alone.
2. Verify the destination with `git remote -v` in a local checkout. Review the changes with `git status --short` and `git diff --cached` after staging. Publish README.md at the root together with assets/, scripts/, tests/, .gitignore, .gitattributes and SETUP.md. Keep .preview/ local.
3. Adding .github/workflows/update-projects.yml to the default branch can activate scheduling. Include it only with approval for automation. The workflow is restricted to the named profile repository and its default branch.
4. For a manual refresh, open **Actions → Update public projects → Run workflow**, select the default branch and confirm **Run workflow**. Check the run log and the public profile. The built-in token is used for checkout and publishing only. Only the publishing job requests write access. If a rule blocks the push, review the failure and use the repository's normal review process. Never force-push.

The schedule runs at minutes 13 and 43 every hour in UTC. Runs can be delayed. After 60 days without repository activity, GitHub can disable scheduled workflows in public repositories. With authorization, open **Actions → Update public projects → Enable workflow**, then run it manually.

## What refreshes

The generator reads all pages of the public owner listing anonymously, filters out forks and the profile itself, and sorts by latest update, then name. It includes only matching, explicitly public repositories. A new public project appears after a successful refresh. Private, deleted and transferred projects disappear from the current gallery after the next successful refresh. Earlier public data can remain in Git history and caches.

Descriptions and primary languages come directly from GitHub. A separate Live link appears for an HTTP(S) homepage with a public-looking DNS name. Addresses with credentials, IP literals and local or reserved suffixes are omitted. The generator does not resolve or visit these sites, so availability and ownership are unverified.

Rate limits, network errors, incomplete pagination and malformed responses stop the update before writing. A failed refresh or blocked push can leave stale cards until the next successful run. Check **Actions** for errors. Unchanged runs create no commit.
