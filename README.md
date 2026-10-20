# Nodren download site

A static, responsive download and installation site for Nodren. Release data is read
from the public [Nodren-Release GitHub repository](https://github.com/MiroXdev0/Nodren-Release/releases)
using GitHub's public REST API. This site does not require access to the private Nodren
source repository. `Nodren_Logo.png` is the site's shared brand image and favicon.
The source application's product version is maintained in
`Backend/Controller-Go/version.go`, but this site deliberately does not
hard-code the source version: it displays only releases that have actually
been published in the public release repository.

## Run locally

Serve this directory with any static HTTP server, then open its local URL. For example,
from this directory:

```sh
python -m http.server 8000
```

The release feed uses the public endpoint
`https://api.github.com/repos/MiroXdev0/Nodren-Release/releases`. No build step,
framework, server-side API key, or repository token is required.

## Release behavior

- The latest published stable release is featured, falling back to the most recent
  published pre-release if there is no stable release.
- Version, tag, title, dates, notes, asset names, sizes, and direct download URLs all
  come from GitHub's release API response.
- Platform labels are inferred only from release asset filenames and file extensions.
  Unrecognized assets remain visible as "Other release assets"; no platform is
  advertised when no matching asset exists.
- Previous releases load in pages of ten. Release responses are cached in the browser
  for five minutes and refreshed on subsequent visits or with "Check for updates".
  If the API is unavailable, cached release data is shown when available; otherwise,
  an explicit temporary-unavailable state is displayed.
- GitHub may rate-limit unauthenticated API requests. The site does not require a
  secret token and provides an explanatory fallback if the public endpoint is
  temporarily unavailable.

## Publishing

The directory can be deployed to any static host that serves HTML, CSS, JavaScript,
`robots.txt`, and `sitemap.xml` over HTTPS. The canonical URL and Open Graph URL are
resolved from the current deployment origin at runtime, since this project contains
no configured production domain. The checked-in sitemap is intentionally empty until
the public deployment origin is known: sitemap entries and the `Sitemap` directive in
`robots.txt` must use the site's actual absolute URL. Generate both files once during
deployment, after setting the deployment URL:

```sh
node generate-sitemap.mjs https://your-deployed-site.example
```

Alternatively, set `SITE_URL` in the deployment environment and run
`node generate-sitemap.mjs`. The script rejects missing or invalid URLs rather than
publishing a fabricated canonical domain.

The site does not bundle, proxy, or fabricate release files. Every download button
links to the corresponding `browser_download_url` provided by the public GitHub API.