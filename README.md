# Arafat Raboudi: portfolio

Static portfolio for GitHub Pages. No build step.

## Files
- `index.html`: the main portfolio (HTML, CSS and a small script)
- `websites.html`: a separate showcase of website design and build projects
- `assets/img/`: portrait, banner, gallery photos, logos and shared background patterns
- `assets/data/linkedin-posts.json`: public posts displayed in the LinkedIn section
- `scripts/sync-linkedin-feed.mjs`: refreshes the static LinkedIn feed through the official API
- `.github/workflows/linkedin-feed.yml`: runs the feed sync every six hours or on demand
- `.nojekyll`: tells GitHub Pages to serve the files as they are

## Enable the LinkedIn feed
The feed shows public posts only. LinkedIn must approve the application for the restricted `r_member_social` permission, and the OAuth grant must support programmatic refresh tokens. After approval, add these values under the repository's **Settings > Secrets and variables > Actions > New repository secret**:

- `LINKEDIN_CLIENT_ID`
- `LINKEDIN_CLIENT_SECRET`
- `LINKEDIN_REFRESH_TOKEN`
- `LINKEDIN_AUTHOR_URN` (the member URN in the form `urn:li:person:...`)

Never put OAuth credentials in the website or commit them to the repository. Once the secrets are set, run **Actions > Sync LinkedIn posts > Run workflow** to populate the feed immediately; later runs happen every six hours. LinkedIn refresh tokens may expire, so reauthorize and update the secret if a sync reports an OAuth error. Update the `LINKEDIN_VERSION` value in the workflow when LinkedIn retires the configured API version.

Run the focused tests locally with `node --test tests/linkedin-feed.test.mjs`.

## Publish
1. Create a repository named `YOURUSERNAME.github.io` and upload everything in this folder to its root.
2. Settings > Pages > Build and deployment > Deploy from a branch > `main` / `(root)` > Save.
3. Open `https://YOURUSERNAME.github.io` after a few minutes.

## Edit
Open `index.html` in any editor. Replace a photo by uploading a new file with the same name in `assets/img/`.
