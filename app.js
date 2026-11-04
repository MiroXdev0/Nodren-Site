(() => {
  "use strict";

  const OWNER = "MiroXdev0";
  const REPOSITORY = "Nodren-Release";
  const API_BASE = `https://api.github.com/repos/${OWNER}/${REPOSITORY}/releases`;
  const RELEASE_PAGE = `https://github.com/${OWNER}/${REPOSITORY}/releases`;
  const CACHE_TTL = 5 * 60 * 1000;
  const CACHE_PREFIX = "nodren-release-cache:";
  const PAGE_SIZE = 10;

  const elements = {
    heroVersion: document.querySelector("#hero-version"),
    stripVersion: document.querySelector("#strip-version"),
    stripDate: document.querySelector("#strip-date"),
    status: document.querySelector("#release-status"),
    latest: document.querySelector("#latest-release"),
    empty: document.querySelector("#empty-release"),
    emptyTitle: document.querySelector("#empty-release-title"),
    emptyMessage: document.querySelector("#empty-release-message"),
    latestTag: document.querySelector("#latest-tag"),
    latestDate: document.querySelector("#latest-date"),
    latestTitle: document.querySelector("#latest-title"),
    latestNotes: document.querySelector("#latest-notes"),
    latestNotesLink: document.querySelector("#latest-notes-link"),
    componentVersions: document.querySelector("#component-versions"),
    latestAssetCount: document.querySelector("#latest-asset-count"),
    downloadPicker: document.querySelector("#download-picker"),
    latestDownloadSelect: document.querySelector("#latest-download-select"),
    latestDownloadLink: document.querySelector("#latest-download-link"),
    latestReleaseLink: document.querySelector("#latest-release-link"),
    latestAssets: document.querySelector("#latest-assets"),
    latestBody: document.querySelector("#latest-body"),
    fullNotes: document.querySelector("#release-notes"),
    installContent: document.querySelector("#install-content"),
    history: document.querySelector("#history-list"),
    loadMore: document.querySelector("#load-more"),
    refresh: document.querySelector("#refresh-releases"),
  };

  const loadedPages = new Map();
  let page = 1;
  let hasMore = false;
  let loading = false;
  let latestRelease = null;

  function safeReadCache(key) {
    try {
      const stored = localStorage.getItem(CACHE_PREFIX + key);
      if (!stored) return null;
      const cached = JSON.parse(stored);
      if (!Array.isArray(cached.data)) return null;
      return cached;
    } catch {
      return null;
    }
  }

  function writeCache(key, data) {
    try {
      localStorage.setItem(CACHE_PREFIX + key, JSON.stringify({ savedAt: Date.now(), data }));
    } catch {
      // Storage may be disabled or full; the live response remains usable.
    }
  }

  async function fetchReleasePage(pageNumber, force = false) {
    const key = `page:${pageNumber}`;
    const cached = safeReadCache(key);
    if (!force && cached && Date.now() - cached.savedAt < CACHE_TTL) {
      return { data: cached.data, stale: false, cached: true };
    }

    const url = `${API_BASE}?per_page=${PAGE_SIZE}&page=${pageNumber}`;
    const response = await fetch(url, {
      headers: { Accept: "application/vnd.github+json" },
      cache: "no-store",
    });
    if (!response.ok) {
      const error = new Error(`GitHub returned HTTP ${response.status}.`);
      error.status = response.status;
      throw error;
    }
    const data = await response.json();
    if (!Array.isArray(data)) throw new Error("The public release feed returned an unexpected response.");
    writeCache(key, data);
    return { data, stale: false, cached: false };
  }

  function formatDate(value) {
    if (!value) return "Date unavailable";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "Date unavailable";
    return new Intl.DateTimeFormat(undefined, { year: "numeric", month: "short", day: "numeric" }).format(date);
  }

  function formatSize(bytes) {
    if (!Number.isFinite(bytes) || bytes < 0) return "";
    if (bytes < 1024) return `${bytes} B`;
    const units = ["KB", "MB", "GB", "TB"];
    let value = bytes / 1024;
    let unit = 0;
    while (value >= 1024 && unit < units.length - 1) {
      value /= 1024;
      unit += 1;
    }
    return `${value.toFixed(value < 10 ? 1 : 0)} ${units[unit]}`;
  }

  function sha256Digest(asset) {
    const digest = String(asset?.digest || "");
    return /^sha256:[a-f0-9]{64}$/i.test(digest) ? digest.slice("sha256:".length).toLowerCase() : "";
  }

  function tagVersion(release) {
    return release.tag_name || release.name || "Version not specified";
  }

  function downloadableAssets(release) {
    if (!Array.isArray(release.assets)) return [];
    return release.assets.filter((asset) => {
      if (!asset || typeof asset.browser_download_url !== "string") return false;
      try {
        return new URL(asset.browser_download_url).protocol === "https:";
      } catch {
        return false;
      }
    });
  }

  function classifyAsset(asset) {
    const name = String(asset.name || "");
    const lower = name.toLowerCase();
    const extension = lower.match(/\.(msi|exe|zip|7z|tar|gz|tgz|xz|deb|rpm|appimage|dmg|pkg|apk)$/)?.[1] || "";
    let platform = "Other release assets";

    if (/\b(windows|win32|win64|win-x64|win-arm64)\b/.test(lower) || /\.(msi|exe)$/.test(lower)) {
      platform = "Windows";
    } else if (/\b(linux|ubuntu|debian|fedora|centos)\b/.test(lower) || /\.(deb|rpm|appimage)$/.test(lower)) {
      platform = "Linux";
    } else if (/\b(mac|macos|osx|darwin)\b/.test(lower) || /\.(dmg|pkg)$/.test(lower)) {
      platform = "macOS";
    } else if (/\b(android)\b/.test(lower) || extension === "apk") {
      platform = "Android";
    }

    let architecture = "Architecture not specified";
    if (/\b(x86_64|x86-64|amd64|x64)\b/.test(lower)) architecture = "x64";
    else if (/\b(aarch64|arm64)\b/.test(lower)) architecture = "ARM64";
    else if (/\b(armv7|armhf)\b/.test(lower)) architecture = "ARMv7";
    else if (/\b(i386|i686|x86|win32)\b/.test(lower)) architecture = "x86";
    else if (/\b(universal|fat)\b/.test(lower)) architecture = "Universal";

    if (architecture === "Architecture not specified") {
      if (platform === "Windows") architecture = "Architecture not specified";
      else if (platform === "Linux" || platform === "macOS" || platform === "Android") {
        architecture = "Architecture not specified";
      }
    }

    return { platform, architecture };
  }

  function platformInitials(platform) {
    return ({ Windows: "W", Linux: "L", macOS: "M", Android: "A", "Other release assets": "↗" })[platform] || "↗";
  }

  function assetGroups(assets) {
    const groups = new Map();
    for (const asset of assets) {
      const { platform } = classifyAsset(asset);
      if (!groups.has(platform)) groups.set(platform, []);
      groups.get(platform).push(asset);
    }
    return groups;
  }

  function createAssetElement(asset, platform) {
    const { architecture } = classifyAsset(asset);
    const link = document.createElement("a");
    link.className = "asset-link";
    link.href = asset.browser_download_url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.setAttribute("aria-label", `Download ${asset.name}, ${platform}, ${architecture}${asset.size ? `, ${formatSize(asset.size)}` : ""}`);

    const name = document.createElement("span");
    name.className = "asset-name";
    name.textContent = asset.name || "Unnamed release asset";
    const size = document.createElement("span");
    size.className = "asset-size";
    const digest = sha256Digest(asset);
    if (digest) link.classList.add("asset-link-with-checksum");
    size.textContent = [formatSize(asset.size), digest ? "SHA-256" : architecture].filter(Boolean).join(" · ");
    if (digest) {
      const checksum = document.createElement("code");
      checksum.className = "asset-checksum";
      checksum.textContent = digest;
      checksum.title = `SHA-256: ${digest}`;
      link.append(name, size, checksum);
    } else {
      link.append(name, size);
    }
    return link;
  }

  function renderAssetGroups(container, assets, emptyMessage) {
    container.replaceChildren();
    if (!assets.length) {
      const empty = document.createElement("p");
      empty.className = "asset-empty";
      empty.textContent = emptyMessage;
      container.append(empty);
      return;
    }

    for (const [platform, platformAssets] of assetGroups(assets)) {
      const group = document.createElement("div");
      group.className = "asset-group";
      const heading = document.createElement("div");
      heading.className = "asset-group-header";
      const icon = document.createElement("span");
      icon.className = "platform-icon";
      icon.setAttribute("aria-hidden", "true");
      icon.textContent = platformInitials(platform);
      const label = document.createElement("span");
      label.textContent = platform;
      heading.append(icon, label);
      group.append(heading);
      for (const asset of platformAssets) group.append(createAssetElement(asset, platform));
      container.append(group);
    }
  }

  function setStatus(message, kind = "info", loading = false) {
    elements.status.replaceChildren();
    elements.status.dataset.kind = kind;
    if (loading) {
      const spinner = document.createElement("span");
      spinner.className = "loading-spinner";
      spinner.setAttribute("aria-hidden", "true");
      elements.status.append(spinner);
    }
    const text = document.createElement("span");
    text.textContent = message;
    elements.status.append(text);
  }

  function renderMarkdown(source) {
    const root = document.createElement("div");
    const lines = String(source || "").split(/\r?\n/);
    let list = null;
    let paragraph = [];
    let codeLines = null;

    const flushParagraph = () => {
      if (!paragraph.length) return;
      const p = document.createElement("p");
      p.textContent = paragraph.join(" ");
      root.append(p);
      paragraph = [];
    };
    const flushList = () => {
      if (list) root.append(list);
      list = null;
    };

    for (const line of lines) {
      if (/^```/.test(line)) {
        flushParagraph();
        flushList();
        if (codeLines) {
          const pre = document.createElement("pre");
          const code = document.createElement("code");
          code.textContent = codeLines.join("\n");
          pre.append(code);
          root.append(pre);
          codeLines = null;
        } else {
          codeLines = [];
        }
        continue;
      }
      if (codeLines) {
        codeLines.push(line);
        continue;
      }
      const headingMatch = line.match(/^(#{1,4})\s+(.+)$/);
      if (headingMatch) {
        flushParagraph();
        flushList();
        const heading = document.createElement(`h${Math.min(headingMatch[1].length + 2, 6)}`);
        heading.textContent = headingMatch[2].replace(/[`*_]/g, "");
        root.append(heading);
        continue;
      }
      const listMatch = line.match(/^\s*(?:[-*+]|\d+\.)\s+(.+)$/);
      if (listMatch) {
        flushParagraph();
        if (!list) list = document.createElement(/^\s*\d+\./.test(line) ? "ol" : "ul");
        const item = document.createElement("li");
        item.textContent = listMatch[1].replace(/[`*_]/g, "");
        list.append(item);
        continue;
      }
      flushList();
      if (!line.trim()) flushParagraph();
      else paragraph.push(line.trim());
    }
    flushParagraph();
    flushList();
    if (codeLines) {
      const pre = document.createElement("pre");
      const code = document.createElement("code");
      code.textContent = codeLines.join("\n");
      pre.append(code);
      root.append(pre);
    }
    return root;
  }

  function renderLatest(release) {
    latestRelease = release;
    const assets = downloadableAssets(release);
    const tag = tagVersion(release);
    const date = release.published_at || release.created_at;
    elements.heroVersion.textContent = `${release.prerelease ? "Latest pre-release" : "Latest release"}: ${tag}`;
    elements.stripVersion.textContent = tag;
    elements.stripDate.textContent = date ? formatDate(date) : "Release date unavailable";
    elements.latestTag.textContent = tag;
    elements.latestDate.dateTime = date || "";
    elements.latestDate.textContent = formatDate(date);
    elements.latestTitle.textContent = release.name || tag;
    elements.latestReleaseLink.href = release.html_url || RELEASE_PAGE;
    elements.latestReleaseLink.setAttribute("aria-label", `View ${tag} on the public Nodren release page`);
    elements.latestDownloadSelect.replaceChildren();
    for (const asset of assets) {
      const option = document.createElement("option");
      option.value = asset.browser_download_url;
      option.textContent = `${asset.name || "Unnamed release asset"}${asset.size ? ` · ${formatSize(asset.size)}` : ""}`;
      elements.latestDownloadSelect.append(option);
    }
    elements.downloadPicker.hidden = assets.length === 0;
    elements.latestDownloadLink.href = assets[0]?.browser_download_url || "#";
    elements.latestDownloadLink.setAttribute("aria-label", `Download ${assets[0]?.name || "selected release file"} from ${tag}`);
    elements.latestDownloadSelect.onchange = () => {
      const selected = assets[elements.latestDownloadSelect.selectedIndex];
      if (!selected) return;
      elements.latestDownloadLink.href = selected.browser_download_url;
      elements.latestDownloadLink.setAttribute("aria-label", `Download ${selected.name || "selected release file"} from ${tag}`);
    };

    const body = String(release.body || "").trim();
    elements.latestNotes.textContent = body ? body.split(/\r?\n/).filter(Boolean).slice(0, 3).join(" ").slice(0, 300) : "No release notes were provided for this version.";
    elements.latestBody.replaceChildren(renderMarkdown(body || "No release notes were provided for this version."));
    elements.fullNotes.hidden = !body;
    elements.latestNotesLink.hidden = !body;
    elements.latestAssetCount.textContent = `${assets.length} ${assets.length === 1 ? "file" : "files"}`;
    renderAssetGroups(elements.latestAssets, assets, "This release does not include downloadable assets.");
    renderComponentVersions(release, assets);
    elements.latest.hidden = false;
    elements.empty.hidden = true;
    renderInstallGuidance(assets);
    setStatus("", "empty");
  }

  async function renderComponentVersions(release, assets) {
    const manifestAsset = assets.find((asset) => asset.name === "build-info.json");
    elements.componentVersions.replaceChildren();
    elements.componentVersions.hidden = false;
    if (!manifestAsset?.browser_download_url) {
      elements.componentVersions.textContent = "This release does not include component-version metadata.";
      return;
    }

    const status = document.createElement("p");
    status.textContent = "Loading component-version metadata…";
    elements.componentVersions.append(status);
    try {
      const response = await fetch(manifestAsset.browser_download_url);
      if (!response.ok) {
        throw new Error(`metadata download returned HTTP ${response.status}`);
      }
      const contentLength = Number(response.headers.get("content-length") || 0);
      if (contentLength > 65536) {
        throw new Error("metadata exceeds the 64 KiB size limit");
      }
      const raw = await response.text();
      if (raw.length > 65536) {
        throw new Error("metadata exceeds the 64 KiB size limit");
      }
      const buildInfo = JSON.parse(raw);
      const components = buildInfo.componentVersions;
      const semver = /^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/;
      const rows = [
        ["Nodren", components?.nodren],
        ["Controller", components?.controller],
        ["Main Server", components?.mainServer],
        ["Worker", components?.worker],
        ["Native Core", components?.nativeCore],
      ];
      const protocol = components?.workerProtocol;
      if (
        buildInfo.schemaVersion !== 1 ||
        rows.some(([, version]) => typeof version !== "string" || !semver.test(version)) ||
        !Number.isInteger(protocol?.minimum) ||
        !Number.isInteger(protocol?.maximum) ||
        protocol.minimum < 1 ||
        protocol.minimum > protocol.maximum
      ) {
        throw new Error("component-version metadata is invalid");
      }
      if (latestRelease !== release) return;

      const heading = document.createElement("h4");
      heading.textContent = "Component versions";
      const list = document.createElement("ul");
      for (const [label, version] of rows) {
        const item = document.createElement("li");
        item.textContent = `${label}: ${version}`;
        list.append(item);
      }
      const protocolItem = document.createElement("li");
      protocolItem.textContent = `Worker protocol: ${protocol.minimum}–${protocol.maximum}`;
      list.append(protocolItem);
      elements.componentVersions.replaceChildren(heading, list);

      const workerNotes = assets.find((asset) => asset.name === "worker-release-notes.txt");
      if (workerNotes?.browser_download_url) {
        const link = document.createElement("a");
        link.href = workerNotes.browser_download_url;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.textContent = "Worker release notes";
        elements.componentVersions.append(link);
      }
    } catch (error) {
      if (latestRelease !== release) return;
      console.warn("Could not load component-version metadata:", error);
      status.textContent = "Component-version metadata could not be loaded. See the release assets for build-info.json.";
      elements.componentVersions.replaceChildren(status);
    }
  }

  function createInstallCard(platform, assets) {
    const card = document.createElement("article");
    card.className = "install-card";
    const heading = document.createElement("div");
    heading.className = "platform-heading";
    const icon = document.createElement("span");
    icon.className = "platform-icon";
    icon.setAttribute("aria-hidden", "true");
    icon.textContent = platformInitials(platform);
    const title = document.createElement("h3");
    title.textContent = `${platform} installation`;
    heading.append(icon, title);
    card.append(heading);

    const formats = new Set(assets.map((asset) => String(asset.name || "").toLowerCase().match(/\.([a-z0-9]+)$/)?.[1]).filter(Boolean));
    const list = document.createElement("ul");
    const addStep = (text) => {
      const item = document.createElement("li");
      item.textContent = text;
      list.append(item);
    };

    if (formats.has("msi")) {
      addStep("Download the .msi file above, open it, and follow the installer prompts.");
    }
    if (formats.has("exe")) {
      addStep("Download the .exe file above and open it. Follow the prompts if it is an installer; otherwise, run the application.");
    }
    if (formats.has("dmg")) {
      addStep("Open the downloaded .dmg file and follow the included installation instructions.");
    }
    if (formats.has("pkg")) {
      addStep("Open the downloaded .pkg file and follow the installer prompts.");
    }
    if (formats.has("deb")) {
      addStep("Install the downloaded .deb package with your distribution's package installer, or run sudo apt install ./<downloaded-file>.deb from its containing folder.");
    }
    if (formats.has("rpm")) {
      addStep("Install the downloaded .rpm package with your distribution's package installer, or run sudo dnf install ./<downloaded-file>.rpm from its containing folder.");
    }
    if (formats.has("appimage")) {
      addStep("Download the AppImage, then make it executable and launch it: chmod +x ./<downloaded-file>.AppImage && ./<downloaded-file>.AppImage");
    }
    if (formats.has("zip") || formats.has("7z") || formats.has("tar") || formats.has("gz") || formats.has("tgz") || formats.has("xz")) {
      addStep("Extract the downloaded archive and follow any included README or installation instructions. An archive does not imply a particular installer.");
    }
    if (formats.has("apk")) {
      addStep("Download the APK and install it using your device's package installer, subject to your Android security settings.");
    }
    if (!list.childElementCount) {
      addStep("Download the release file above and follow the platform-specific instructions provided with that file.");
    }
    card.append(list);
    return card;
  }

  function renderInstallGuidance(assets) {
    const groups = assetGroups(assets);
    const supported = [...groups.entries()].filter(([platform]) => platform !== "Other release assets");
    elements.installContent.replaceChildren();
    if (!supported.length) {
      const empty = document.createElement("div");
      empty.className = "install-empty";
      const icon = document.createElement("div");
      icon.className = "install-icon";
      icon.setAttribute("aria-hidden", "true");
      icon.textContent = "↓";
      const heading = document.createElement("h3");
      heading.textContent = "No platform-specific files detected";
      const message = document.createElement("p");
      message.textContent = "The release assets are listed above. Check the release notes or public release page for instructions specific to those files.";
      empty.append(icon, heading, message);
      elements.installContent.append(empty);
      return;
    }
    for (const [platform, platformAssets] of supported) {
      elements.installContent.append(createInstallCard(platform, platformAssets));
    }
  }

  function shortNotes(body) {
    const plain = String(body || "")
      .replace(/```[\s\S]*?```/g, " ")
      .replace(/!\[.*?\]\(.*?\)/g, " ")
      .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
      .replace(/[#>*_`~-]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    return plain ? `${plain.slice(0, 200)}${plain.length > 200 ? "…" : ""}` : "No release notes provided.";
  }

  function createHistoryItem(release) {
    const item = document.createElement("details");
    item.className = "history-item";
    const summary = document.createElement("summary");
    summary.className = "history-summary";

    const version = document.createElement("span");
    version.className = "history-version";
    version.textContent = tagVersion(release);
    const title = document.createElement("span");
    title.className = "history-title";
    title.textContent = release.name || tagVersion(release);
    const date = document.createElement("time");
    date.className = "history-date";
    date.dateTime = release.published_at || release.created_at || "";
    date.textContent = formatDate(release.published_at || release.created_at);
    const count = document.createElement("span");
    count.className = "history-asset-count";
    const assetsForRelease = downloadableAssets(release);
    const assetTotal = assetsForRelease.length;
    count.textContent = `${assetTotal} ${assetTotal === 1 ? "download" : "downloads"}`;
    const chevron = document.createElement("span");
    chevron.className = "history-chevron";
    chevron.setAttribute("aria-hidden", "true");
    chevron.textContent = "⌄";
    summary.append(version, title, date, count, chevron);

    const details = document.createElement("div");
    details.className = "history-details";
    const notes = document.createElement("div");
    notes.className = "history-notes";
    notes.textContent = shortNotes(release.body);
    const assets = document.createElement("div");
    assets.className = "history-assets";
    for (const asset of assetsForRelease) {
      const link = document.createElement("a");
      link.className = "history-asset-link";
      link.href = asset.browser_download_url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = `${asset.name || "Download"}${asset.size ? ` · ${formatSize(asset.size)}` : ""}`;
      const digest = sha256Digest(asset);
      if (digest) link.title = `SHA-256: ${digest}`;
      link.setAttribute("aria-label", `Download ${asset.name || "release asset"} from ${tagVersion(release)}`);
      assets.append(link);
    }
    if (!assets.childElementCount) {
      const releaseLink = document.createElement("a");
      releaseLink.className = "history-asset-link";
      releaseLink.href = release.html_url || RELEASE_PAGE;
      releaseLink.target = "_blank";
      releaseLink.rel = "noopener noreferrer";
      releaseLink.textContent = "View release page";
      assets.append(releaseLink);
    }
    details.append(notes, assets);
    item.append(summary, details);
    return item;
  }

  function renderHistory(releases, replace = false) {
    if (replace) elements.history.replaceChildren();
    if (!releases.length && replace) {
      const empty = document.createElement("p");
      empty.className = "history-empty";
      empty.textContent = "Published release history will appear here.";
      elements.history.append(empty);
      return;
    }
    const currentLatestTag = latestRelease ? latestRelease.tag_name : "";
    for (const release of releases) {
      if (release.tag_name === currentLatestTag) continue;
      elements.history.append(createHistoryItem(release));
    }
  }

  function updateLoadMore() {
    elements.loadMore.hidden = !hasMore;
  }

  function errorText(error) {
    if (error?.status === 403 || error?.status === 429) {
      return "Live release information is temporarily unavailable because the public GitHub API is rate-limited. Please try again shortly.";
    }
    return "Live release information is temporarily unavailable. Check your connection or visit the public release page; the rest of the site is still available.";
  }

  function showUnavailable(error) {
    const cached = safeReadCache("page:1");
    if (cached?.data?.length) {
      const stable = cached.data.find((release) => !release.prerelease) || cached.data[0];
      renderLatest(stable);
      renderHistory(cached.data, true);
      setStatus("Live release information is temporarily unavailable. Showing previously cached release data.", "error");
      return;
    }
    elements.latest.hidden = true;
    elements.empty.hidden = false;
    elements.emptyTitle.textContent = "Live release information is temporarily unavailable";
    elements.emptyMessage.textContent = "The latest version and downloads could not be checked right now. The rest of the site is available; try again shortly or visit the public release page.";
    elements.heroVersion.textContent = "Live release information temporarily unavailable";
    elements.stripVersion.textContent = "Unavailable";
    elements.stripDate.textContent = "Please try again later";
    setStatus(errorText(error), "error");
    elements.history.replaceChildren();
    const historyMessage = document.createElement("p");
    historyMessage.className = "history-error";
    historyMessage.textContent = "Release history could not be loaded. Please try again or view the public release page.";
    elements.history.append(historyMessage);
    renderInstallGuidance([]);
  }

  async function loadInitial(force = false) {
    if (loading) return;
    loading = true;
    elements.refresh.disabled = true;
    elements.loadMore.disabled = true;
    setStatus("Connecting to the public Nodren release feed…", "info", true);
    try {
      const result = await fetchReleasePage(1, force);
      const releases = result.data;
      loadedPages.set(1, releases);
      page = 1;
      hasMore = releases.length === PAGE_SIZE;
      updateLoadMore();

      if (!releases.length) {
        latestRelease = null;
        elements.latest.hidden = true;
        elements.empty.hidden = false;
        elements.emptyTitle.textContent = "No public releases yet";
        elements.emptyMessage.textContent = "When a Nodren release is published, its version, notes, and real downloads will appear here automatically.";
        elements.heroVersion.textContent = "No public release available yet";
        elements.stripVersion.textContent = "No releases yet";
        elements.stripDate.textContent = "Check back after the first release";
        renderInstallGuidance([]);
        renderHistory([], true);
        setStatus("", "empty");
        return;
      }

      const current = releases.find((release) => !release.prerelease) || releases[0];
      renderLatest(current);
      renderHistory(releases, true);
      if (releases.length > 1 && !releases.some((release) => release.tag_name === current.tag_name)) {
        renderHistory([releases[0]], false);
      }
      if (result.cached) {
        setStatus("Showing recently cached release information. It refreshes automatically every five minutes.", "info");
      } else {
        setStatus("Release information is up to date with the public GitHub release feed.", "info");
      }
    } catch (error) {
      showUnavailable(error);
    } finally {
      loading = false;
      elements.refresh.disabled = false;
      elements.loadMore.disabled = false;
    }
  }

  async function loadOlder() {
    if (loading || !hasMore) return;
    loading = true;
    elements.loadMore.disabled = true;
    elements.loadMore.textContent = "Loading…";
    try {
      const nextPage = page + 1;
      const result = await fetchReleasePage(nextPage);
      const releases = result.data;
      loadedPages.set(nextPage, releases);
      page = nextPage;
      hasMore = releases.length === PAGE_SIZE;
      if (page === 2 && elements.history.children.length === 0) {
        renderHistory(loadedPages.get(1) || [], true);
      }
      renderHistory(releases, false);
      updateLoadMore();
      if (!releases.length) {
        hasMore = false;
        updateLoadMore();
      }
    } catch {
      const error = document.createElement("p");
      error.className = "history-error";
      error.textContent = "Older releases could not be loaded. Please try again.";
      elements.history.append(error);
    } finally {
      loading = false;
      elements.loadMore.disabled = false;
      elements.loadMore.textContent = "Load older releases ↓";
    }
  }

  function canonicalizeCurrentPage() {
    const canonical = document.querySelector('link[rel="canonical"]');
    const current = new URL(window.location.href);
    current.search = "";
    current.hash = "";
    current.pathname = current.pathname.replace(/index\.html?$/i, "");
    if (!current.pathname.endsWith("/")) current.pathname += "/";
    canonical.href = current.href;
    document.querySelector('meta[property="og:url"]')?.setAttribute("content", current.href);
  }

  elements.refresh.addEventListener("click", () => loadInitial(true));
  elements.loadMore.addEventListener("click", loadOlder);
  canonicalizeCurrentPage();
  loadInitial();
})();
