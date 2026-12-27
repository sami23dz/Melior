hosts all services for melio brand

- `announcements.json`: news shown in the apps.
- `sources/`: MelioReader's manga sources. `sources.txt` is the signed copy the app downloads at launch.

## Fixing a source
Edit it in `sources/plugins/` (if the site moved, change the address there and in `index.json`, and add the old one to `retired`), then push to `main`. The "Publish sources" workflow tests and signs them. It needs the `SOURCES_SIGNING_KEY` repository secret.
