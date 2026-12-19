THIS REPO IS OUTDATED AND THE LICENSE AND OTHER FILES ARE ALSO OUTDATED. THE REPO IS FREE TO USE AND YOU CAN USE IT AS MOCH AS YOU WANT!!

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
  come from GitHub's release API response. SHA-256 digests are shown when the
  API supplies a valid asset digest.
- Nodren and Nodren Worker have separate version identities in newly built
  packages. Worker installer filenames and `worker-release.json` carry the
  Worker version; the site shows only the version and assets actually published
  to the release feed. Historical releases may still use the old shared-version
  installer naming.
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
- The public release feed is for Community artifacts only. The site does not
  authenticate accounts, take payments, grant licenses, or authorize paid
  downloads. Never upload Team, Enterprise, or Enterprise Server packages to
  the public repository: hiding a link on this site cannot make a public asset
  private.
- The edition panel intentionally reports that paid account and download flows
  are unavailable until a server-side entitlement and private-storage service
  is deployed and configured. It does not offer a nonfunctional login or
  checkout button.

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

## Interface and product boundaries

The interface is dark-first, responsive, and implemented with plain HTML, CSS, and
JavaScript. Its architecture illustration is conceptual, not live cluster telemetry.
Component versions are loaded only from a validated `build-info.json` attached to
the selected release. Missing or invalid metadata is displayed as unavailable;
versions are not inferred from product tags.

The architecture and capability sections describe the current Main Server,
Controller, Worker, and Native Core division. Supported public workload operations
are `sum`, `xor`, and `dot_product`. The Worker reports CPU and memory telemetry;
GPU discovery is informational and does not imply GPU execution.

The static site includes an OIDC sign-in page and a protected Control Center at
`dashboard.html`. Browser sign-in requires the Main Server to be configured with
an external OIDC provider and routed through the same HTTPS origin as the static
site. Without that deployment configuration, sign-in reports that it is
unavailable; no mock account or operational data is shown. See
[`docs/main-server.md`](../docs/main-server.md) for identity-provider, session,
reverse-proxy, and security configuration.

The Control Center displays account-scoped jobs and cancellation requests,
account-owned Worker enrollment and inventory, current Worker telemetry,
supported scheduling/credential actions, a single-Controller compute-pool
summary, and bounded Worker audit events. The Main Server verifies Worker
ownership before exposing Controller inventory. Enrollment codes are short
lived, single use, and exchanged by `nodren-worker --enroll` through an
interactive hidden prompt; the Worker stores its operational credential in its
per-user data directory. See [`docs/main-server.md`](../docs/main-server.md)
for configuration and the security boundary.

Telemetry history, recent Worker error logs, graceful shutdown, restart,
upgrade, multi-cluster support, organization membership, profile editing,
entitlements, billing, email delivery, and private artifact authorization are
not implemented. Job information is limited to the Controller fields already
available through the owner-scoped Main Server APIs. The UI reports these
limitations rather than simulating them.

The Main Server supports loopback-only development authentication, bearer service
tokens, and configured OIDC browser sessions. A service token is not a browser
login and must never be embedded in this static site. Registration, password
management, recovery, and email verification are delegated to the configured
identity provider; no passwords are stored by Nodren.

To check the site locally, serve this directory using the command above. Verify that
the public release card loads, architecture and capability sections render, and the
layout remains usable at narrow viewport widths. The live release feed requires
network access; the site does not synthesize release information when unavailable.
