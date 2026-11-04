(() => {
  "use strict";

  const elements = {
    accountMenu: document.querySelector("#account-menu"),
    accountName: document.querySelector("#account-name"),
    accountEmail: document.querySelector("#account-email"),
    accountEdition: document.querySelector("#account-edition"),
    accountAvatar: document.querySelector("#account-avatar"),
    sidebarEdition: document.querySelector("#sidebar-edition"),
    headerEmail: document.querySelector("#header-email"),
    userAvatar: document.querySelector("#user-avatar"),
    sessionExpiry: document.querySelector("#session-expiry"),
    welcome: document.querySelector("#welcome-text"),
    connection: document.querySelector("#connection-state"),
    alert: document.querySelector("#dashboard-alert"),
    jobsBody: document.querySelector("#jobs-body"),
    jobsEmpty: document.querySelector("#jobs-empty"),
    jobsEmptyTitle: document.querySelector("#jobs-empty-title"),
    jobsEmptyMessage: document.querySelector("#jobs-empty-message"),
    jobsError: document.querySelector("#jobs-error"),
    jobFilter: document.querySelector("#job-filter"),
    jobUpdated: document.querySelector("#job-updated"),
    jobPageLabel: document.querySelector("#job-page-label"),
    jobPrev: document.querySelector("#job-prev"),
    jobNext: document.querySelector("#job-next"),
    jobDetailDialog: document.querySelector("#job-detail-dialog"),
    jobDetailTitle: document.querySelector("#job-detail-title"),
    jobDetailContent: document.querySelector("#job-detail-content"),
    jobDetailError: document.querySelector("#job-detail-error"),
    metricTotal: document.querySelector("#metric-total"),
    metricActive: document.querySelector("#metric-active"),
    metricCompleted: document.querySelector("#metric-completed"),
    metricFailed: document.querySelector("#metric-failed"),
    refresh: document.querySelector("#refresh-dashboard"),
    signOut: document.querySelector("#sign-out"),
    toastRegion: document.querySelector("#toast-region"),
    addWorker: document.querySelector("#add-worker"),
    emptyAddWorker: document.querySelector("#empty-add-worker"),
    workerTotal: document.querySelector("#worker-total"),
    workerOnline: document.querySelector("#worker-online"),
    workerBusyIdle: document.querySelector("#worker-busy-idle"),
    workerAttention: document.querySelector("#worker-attention"),
    workerSearch: document.querySelector("#worker-search"),
    workerStatus: document.querySelector("#worker-status"),
    workerSort: document.querySelector("#worker-sort"),
    workersBody: document.querySelector("#workers-body"),
    workersEmpty: document.querySelector("#workers-empty"),
    workersEmptyTitle: document.querySelector("#workers-empty-title"),
    workersEmptyMessage: document.querySelector("#workers-empty-message"),
    workersError: document.querySelector("#workers-error"),
    workerPageLabel: document.querySelector("#worker-page-label"),
    workerPrev: document.querySelector("#worker-prev"),
    workerNext: document.querySelector("#worker-next"),
    clusterHealth: document.querySelector("#cluster-health"),
    clusterWorkerCount: document.querySelector("#cluster-worker-count"),
    clusterOnlineCount: document.querySelector("#cluster-online-count"),
    clusterCpu: document.querySelector("#cluster-cpu"),
    clusterRam: document.querySelector("#cluster-ram"),
    clusterCapabilities: document.querySelector("#cluster-capabilities"),
    activityList: document.querySelector("#activity-list"),
    activityEmpty: document.querySelector("#activity-empty"),
    activityError: document.querySelector("#activity-error"),
    enrollmentDialog: document.querySelector("#worker-enroll-dialog"),
    enrollmentForm: document.querySelector("#enrollment-form"),
    enrollmentName: document.querySelector("#enrollment-name"),
    enrollmentResult: document.querySelector("#enrollment-result"),
    enrollmentWorkerID: document.querySelector("#enrollment-worker-id"),
    enrollmentToken: document.querySelector("#enrollment-token"),
    enrollmentExpiry: document.querySelector("#enrollment-expiry"),
    enrollmentError: document.querySelector("#enrollment-error"),
    enrollmentSubmit: document.querySelector("#create-enrollment"),
    copyEnrollmentToken: document.querySelector("#copy-enrollment-token"),
  };

  let csrfToken = "";
  let jobs = [];
  let jobPage = 0;
  const jobPageSize = 25;
  let requestController = null;
  let refreshInProgress = false;
  let workerOffset = 0;
  let workerTotal = 0;
  let workerPageSize = 50;

  class APIError extends Error {
    constructor(status, message) {
      super(message);
      this.status = status;
    }
  }

  async function api(path, options = {}) {
    const headers = new Headers(options.headers || {});
    headers.set("Accept", "application/json");
    if (options.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
    if (options.method && options.method !== "GET" && csrfToken) headers.set("X-Nodren-CSRF", csrfToken);
    const response = await fetch(path, {
      ...options,
      headers,
      credentials: "same-origin",
      cache: "no-store",
      redirect: "follow",
    });
    if (response.status === 401) {
      window.location.assign("./login.html");
      throw new APIError(401, "Your session has expired. Sign in again.");
    }
    if (!response.ok) {
      let message = `Main Server returned HTTP ${response.status}.`;
      try {
        const data = await response.json();
        message = data?.error?.message || message;
      } catch {
        // Keep the HTTP status when the server does not return JSON.
      }
      throw new APIError(response.status, message);
    }
    if (response.status === 204) return null;
    return response.json();
  }

  function showAlert(message, kind = "info") {
    elements.alert.textContent = message;
    elements.alert.dataset.kind = kind;
    elements.alert.hidden = !message;
  }

  function toast(message) {
    const item = document.createElement("div");
    item.className = "toast";
    item.textContent = message;
    elements.toastRegion.append(item);
    window.setTimeout(() => item.remove(), 4800);
  }

  function formatDate(value) {
    if (!value) return "—";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "—";
    return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(date);
  }

  function accountInitial(value) {
    return String(value || "N").trim().charAt(0).toUpperCase() || "N";
  }

  async function loadAccount() {
    const account = await api("/v1/account");
    csrfToken = account.csrf_token || "";
    const display = account.name || account.email || "Nodren account";
    const initial = accountInitial(display);
    elements.accountName.textContent = display;
    elements.accountEmail.textContent = account.email || "Identity provider did not return an email";
    elements.headerEmail.textContent = account.email || "Account";
    elements.accountAvatar.textContent = initial;
    elements.userAvatar.textContent = initial;
    elements.accountEdition.textContent = account.edition || "Unavailable";
    elements.sidebarEdition.textContent = account.edition || "Unavailable";
    elements.sessionExpiry.textContent = formatDate(account.expires_at);
    elements.welcome.textContent = `Signed in as ${account.email || display}. This view contains data scoped to your account.`;
    elements.connection.dataset.state = "connected";
    elements.connection.innerHTML = "<i></i>Connected";
    const canEnroll = account.worker_enrollment_available === true;
    elements.addWorker.disabled = !canEnroll;
    elements.emptyAddWorker.disabled = !canEnroll;
    elements.addWorker.title = canEnroll ? "" : "Worker enrollment is not configured for this deployment.";
    elements.emptyAddWorker.title = elements.addWorker.title;
  }

  function updateMetrics() {
    const active = jobs.filter((job) => ["QUEUED", "RUNNING", "PAUSED"].includes(job.status)).length;
    const completed = jobs.filter((job) => job.status === "COMPLETED").length;
    const failed = jobs.filter((job) => ["FAILED", "TIMED_OUT"].includes(job.status)).length;
    elements.metricTotal.textContent = String(jobs.length);
    elements.metricActive.textContent = String(active);
    elements.metricCompleted.textContent = String(completed);
    elements.metricFailed.textContent = String(failed);
  }

  function matchesFilter(job) {
    const filter = elements.jobFilter.value;
    if (filter === "all") return true;
    if (filter === "active") return ["QUEUED", "RUNNING", "PAUSED"].includes(job.status);
    return job.status === filter;
  }

  function makeCell(content, className = "") {
    const cell = document.createElement("td");
    if (className) cell.className = className;
    if (content instanceof Node) cell.append(content);
    else cell.textContent = content;
    return cell;
  }

  function renderJobs() {
    elements.jobsBody.replaceChildren();
    const visible = jobs.filter(matchesFilter);
    const pageCount = Math.max(1, Math.ceil(visible.length / jobPageSize));
    jobPage = Math.min(jobPage, pageCount - 1);
    const pageItems = visible.slice(jobPage * jobPageSize, (jobPage + 1) * jobPageSize);
    elements.jobsEmpty.hidden = visible.length > 0;
    elements.jobsError.hidden = true;
    if (!jobs.length) {
      elements.jobsEmptyTitle.textContent = "No jobs submitted by this account";
      elements.jobsEmptyMessage.textContent = "When this account submits a supported workload through the Main Server, its Controller-reported state will appear here. Jobs are not created from this dashboard.";
    } else if (!visible.length) {
      elements.jobsEmptyTitle.textContent = "No jobs match this filter";
      elements.jobsEmptyMessage.textContent = "Choose another status to see this account's jobs.";
    }

    for (const job of pageItems) {
      const row = document.createElement("tr");
      const command = document.createElement("div");
      command.className = "job-command";
      const title = document.createElement("strong");
      title.textContent = job.command || "Native workload";
      const id = document.createElement("code");
      id.textContent = job.id || "Unknown job ID";
      command.append(title, id);

      const state = document.createElement("span");
      state.className = "job-state";
      state.dataset.state = String(job.status || "UNKNOWN");
      state.textContent = String(job.status || "UNKNOWN").replaceAll("_", " ");

      row.append(
        makeCell(command),
        makeCell(state),
        makeCell(job.node_id || (Array.isArray(job.node_ids) && job.node_ids.length ? job.node_ids.join(", ") : "—")),
        makeCell(formatDate(job.created_at)),
      );
      const actionCell = document.createElement("td");
      if (["QUEUED", "RUNNING", "PAUSED"].includes(job.status) && job.id) {
        const cancel = document.createElement("button");
        cancel.className = "job-cancel";
        cancel.type = "button";
        cancel.textContent = "Cancel";
        cancel.setAttribute("aria-label", `Request cancellation for job ${job.id}`);
        cancel.addEventListener("click", () => cancelJob(job.id, cancel));
        actionCell.append(cancel);
      }
      if (job.id) {
        const details = document.createElement("button");
        details.className = "job-cancel";
        details.type = "button";
        details.textContent = "Details";
        details.setAttribute("aria-label", `View details for job ${job.id}`);
        details.addEventListener("click", () => showJobDetails(job.id, details));
        actionCell.append(details);
      }
      if (!actionCell.childElementCount) actionCell.textContent = "—";
      row.append(actionCell);
      elements.jobsBody.append(row);
    }
    const firstItem = visible.length ? jobPage * jobPageSize + 1 : 0;
    const lastItem = Math.min((jobPage + 1) * jobPageSize, visible.length);
    elements.jobPageLabel.textContent = `${firstItem}–${lastItem} of ${visible.length}`;
    elements.jobPrev.disabled = jobPage === 0;
    elements.jobNext.disabled = jobPage + 1 >= pageCount;
    updateMetrics();
    elements.jobUpdated.textContent = `Controller state refreshed ${new Intl.DateTimeFormat(undefined, { timeStyle: "short" }).format(new Date())}`;
  }

  function displayValue(value) {
    if (value == null || value === "") return "Unavailable";
    return typeof value === "object" ? JSON.stringify(value) : String(value);
  }

  function appendJobDetail(label, value) {
    const item = document.createElement("div");
    const term = document.createElement("dt");
    const detail = document.createElement("dd");
    term.textContent = label;
    detail.textContent = displayValue(value);
    item.append(term, detail);
    elements.jobDetailContent.append(item);
  }

  async function showJobDetails(jobID, button) {
    button.disabled = true;
    elements.jobDetailTitle.textContent = `Job ${jobID}`;
    elements.jobDetailError.hidden = true;
    elements.jobDetailContent.replaceChildren();
    appendJobDetail("Status", "Loading…");
    elements.jobDetailDialog.showModal();
    try {
      const job = await api(`/v1/jobs/${encodeURIComponent(jobID)}`);
      elements.jobDetailContent.replaceChildren();
      appendJobDetail("Job ID", job.id);
      appendJobDetail("Workload", job.command);
      appendJobDetail("Status", job.status);
      appendJobDetail("Submitted", formatDate(job.created_at));
      appendJobDetail("Started", formatDate(job.started_at));
      appendJobDetail("Completed", formatDate(job.completed_at));
      appendJobDetail("Elapsed", Number.isFinite(job.elapsed_ms) ? `${job.elapsed_ms} ms` : null);
      appendJobDetail("Assigned Worker", job.node_id || (Array.isArray(job.node_ids) ? job.node_ids.join(", ") : null));
      appendJobDetail("Input metadata", job.payload_base64 ? `${Math.floor(job.payload_base64.length * 3 / 4)} bytes (contents hidden)` : null);
      appendJobDetail("Result", job.result ?? job.execution_result);
      appendJobDetail("Error", job.error || job.result?.error || job.execution_result?.error);
      const artifacts = [
        ...(Array.isArray(job.task?.input_artifacts) ? job.task.input_artifacts : []),
        ...(Array.isArray(job.task?.output_artifacts) ? job.task.output_artifacts : []),
      ];
      appendJobDetail("Artifact metadata", artifacts.length
        ? artifacts.map((artifact) => `${artifact.name || artifact.id || "artifact"} (${artifact.size ?? "size unavailable"} bytes)`).join(", ")
        : "None reported");
    } catch (error) {
      elements.jobDetailContent.replaceChildren();
      showLoadError(elements.jobDetailError, "Could not load job details", error);
    } finally {
      button.disabled = false;
    }
  }

  async function loadJobs(signal) {
    const result = await api("/v1/jobs", { signal });
    if (!Array.isArray(result)) throw new APIError(502, "Main Server returned an invalid jobs response.");
    jobs = result;
    renderJobs();
  }

  function showLoadError(target, label, error) {
    target.hidden = false;
    target.textContent = `${label}: ${error.message || "request failed"}`;
  }

  async function loadWorkers(signal) {
    const query = new URLSearchParams({
      limit: String(workerPageSize),
      offset: String(workerOffset),
      sort: elements.workerSort.value,
      search: elements.workerSearch.value.trim(),
      status: elements.workerStatus.value,
    });
    const result = await api(`/v1/workers?${query}`, { signal });
    if (!Array.isArray(result.items) || !result.counts) {
      throw new APIError(502, "Main Server returned an invalid Worker inventory.");
    }
    workerTotal = Number(result.total) || 0;
    workerOffset = Number(result.offset) || 0;
    const counts = result.counts;
    elements.workerTotal.textContent = String(counts.total ?? "—");
    elements.workerOnline.textContent = String(counts.online ?? "—");
    elements.workerBusyIdle.textContent = `${counts.busy ?? "—"} / ${counts.idle ?? "—"}`;
    elements.workerAttention.textContent = String(counts.needs_attention ?? "—");
    elements.workersBody.replaceChildren();
    elements.workersError.hidden = true;
    elements.workersEmpty.hidden = result.items.length > 0;
    if (!counts.total) {
      elements.workersEmptyTitle.textContent = "No Workers enrolled";
      elements.workersEmptyMessage.textContent = "Generate a one-time enrollment code and run the installed Nodren Worker. Only Workers enrolled using this account's code will appear here.";
    } else if (!result.items.length) {
      elements.workersEmptyTitle.textContent = "No Workers match this search";
      elements.workersEmptyMessage.textContent = "Try another name, host, or status filter.";
    }
    for (const worker of result.items) {
      const row = document.createElement("tr");
      const identity = document.createElement("div");
      identity.className = "job-command";
      const link = document.createElement("a");
      link.href = `./worker.html?id=${encodeURIComponent(worker.id)}`;
      link.textContent = worker.name || worker.id;
      const id = document.createElement("code");
      id.textContent = worker.id;
      identity.append(link, id);
      const state = document.createElement("span");
      state.className = "job-state";
      state.dataset.state = String(worker.state || "UNKNOWN");
      state.textContent = String(worker.state || "UNKNOWN").replaceAll("_", " ");
      const platform = document.createElement("span");
      platform.className = "worker-platform";
      platform.textContent = worker.os ? `${worker.os} · ${worker.architecture || "architecture unavailable"}` : "Awaiting registration";
      row.append(
        makeCell(identity),
        makeCell(state),
        makeCell(platform),
        makeCell(worker.worker_version || "—"),
        makeCell(formatDate(worker.last_heartbeat)),
      );
      elements.workersBody.append(row);
    }
    elements.workerPageLabel.textContent = workerTotal
      ? `${workerOffset + 1}–${Math.min(workerOffset + result.items.length, workerTotal)} of ${workerTotal}`
      : "No registered Workers";
    elements.workerPrev.disabled = workerOffset <= 0;
    elements.workerNext.disabled = workerOffset + result.items.length >= workerTotal;
  }

  async function loadCluster(signal) {
    const cluster = await api("/v1/cluster", { signal });
    elements.clusterWorkerCount.textContent = String(cluster.workers?.total ?? "Unavailable");
    elements.clusterOnlineCount.textContent = String(cluster.workers?.online ?? "Unavailable");
    elements.clusterCpu.textContent = cluster.total_cpu_cores == null ? "Unavailable" : `${cluster.total_cpu_cores} cores`;
    elements.clusterRam.textContent = cluster.total_ram_gb == null ? "Unavailable" : `${cluster.total_ram_gb} GB`;
    elements.clusterCapabilities.textContent = Array.isArray(cluster.capabilities) && cluster.capabilities.length
      ? `Reported capabilities: ${cluster.capabilities.join(", ")}. This view represents one configured Controller; multi-cluster management is not supported.`
      : "No Worker capabilities have been reported. This view represents one configured Controller; multi-cluster management is not supported.";
    elements.clusterHealth.dataset.state = cluster.health || "unknown";
    const indicator = document.createElement("i");
    elements.clusterHealth.replaceChildren(indicator, document.createTextNode(String(cluster.health || "unknown").replaceAll("_", " ")));
  }

  const activityLabels = {
    "worker.enrollment_created": "Worker enrollment code created",
    "worker.enrollment_exchanged": "Worker enrollment credential exchanged",
    "worker.registered": "Worker registered",
    "worker.registration_failed": "Worker registration failed",
    "worker.renamed": "Worker renamed",
    "worker.drain": "Worker scheduling paused",
    "worker.resume": "Worker scheduling resumed",
    "worker.credential_revoked": "Worker credential revoked",
    "worker.removed": "Worker removed",
  };

  async function loadActivity(signal) {
    const response = await api("/v1/account/audit?limit=50&offset=0", { signal });
    if (!Array.isArray(response.items)) throw new APIError(502, "Main Server returned invalid activity data.");
    elements.activityList.replaceChildren();
    elements.activityError.hidden = true;
    elements.activityEmpty.hidden = response.items.length > 0;
    for (const item of response.items) {
      const row = document.createElement("li");
      row.className = "activity-item";
      const description = document.createElement("strong");
      description.textContent = activityLabels[item.action] || "Account activity";
      const resource = document.createElement("span");
      resource.textContent = item.resource_id ? `${item.resource} · ${item.resource_id} · ${item.outcome}` : `${item.resource} · ${item.outcome}`;
      const time = document.createElement("time");
      time.dateTime = item.occurred_at || "";
      time.textContent = formatDate(item.occurred_at);
      row.append(description, resource, time);
      elements.activityList.append(row);
    }
  }

  async function cancelJob(jobID, button) {
    if (!window.confirm(`Request cancellation of job ${jobID}? The Controller determines the final job state.`)) return;
    button.disabled = true;
    try {
      await api(`/v1/jobs/${encodeURIComponent(jobID)}/cancel`, {
        method: "POST",
        body: "{}",
      });
      toast("Cancellation request was accepted. The displayed job state updates from the Controller.");
      await refreshData();
    } catch (error) {
      toast(error.message || "The cancellation request failed.");
    } finally {
      button.disabled = false;
    }
  }

  async function refreshData() {
    if (refreshInProgress) return;
    refreshInProgress = true;
    elements.refresh.disabled = true;
    showAlert("");
    if (requestController) requestController.abort();
    requestController = new AbortController();
    try {
      const tasks = await Promise.allSettled([
        loadJobs(requestController.signal),
        loadWorkers(requestController.signal),
        loadCluster(requestController.signal),
        loadActivity(requestController.signal),
      ]);
      const failures = tasks.map((task, index) => ({ task, index })).filter(({ task }) => task.status === "rejected");
      const handlers = [
        [elements.jobsError, "Account-owned job data is unavailable"],
        [elements.workersError, "Account-owned Worker data is unavailable"],
        [elements.clusterHealth, "Cluster data is unavailable"],
        [elements.activityError, "Account activity is unavailable"],
      ];
      for (const { task, index } of failures) {
        const [target, label] = handlers[index];
        if (index === 2) {
          target.dataset.state = "error";
          target.innerHTML = "<i></i>Unavailable";
        } else {
          showLoadError(target, label, task.reason);
        }
      }
      if (failures.length === tasks.length) {
        throw failures[0].task.reason;
      }
      elements.connection.dataset.state = "connected";
      elements.connection.innerHTML = failures.length ? "<i></i>Partial" : "<i></i>Connected";
    } catch (error) {
      if (error.name === "AbortError") return;
      elements.connection.dataset.state = "error";
      elements.connection.innerHTML = "<i></i>Unavailable";
    } finally {
      refreshInProgress = false;
      elements.refresh.disabled = false;
    }
  }

  async function initialize() {
    try {
      await loadAccount();
    } catch (error) {
      if (error.status === 401) return;
      elements.connection.dataset.state = "error";
      elements.connection.innerHTML = "<i></i>Unavailable";
      elements.welcome.textContent = "Account identity could not be verified.";
      showAlert(`The Control Center requires a configured OIDC session and same-origin Main Server API. ${error.message}`, "error");
      elements.jobsEmpty.hidden = true;
      elements.jobsError.hidden = false;
      elements.jobsError.textContent = "No operational data was loaded because account authentication is unavailable.";
      return;
    }
    await refreshData();
  }

  elements.refresh.addEventListener("click", refreshData);
  elements.jobFilter.addEventListener("change", renderJobs);
  elements.jobPrev.addEventListener("click", () => {
    jobPage = Math.max(0, jobPage - 1);
    renderJobs();
  });
  elements.jobNext.addEventListener("click", () => {
    jobPage += 1;
    renderJobs();
  });
  elements.workerSearch.addEventListener("input", () => {
    workerOffset = 0;
    refreshData();
  });
  elements.workerSort.addEventListener("change", () => {
    workerOffset = 0;
    refreshData();
  });
  elements.workerStatus.addEventListener("change", () => {
    workerOffset = 0;
    refreshData();
  });
  elements.workerPrev.addEventListener("click", () => {
    workerOffset = Math.max(0, workerOffset - workerPageSize);
    refreshData();
  });
  elements.workerNext.addEventListener("click", () => {
    workerOffset += workerPageSize;
    refreshData();
  });
  const openEnrollmentDialog = () => {
    elements.enrollmentError.hidden = true;
    elements.enrollmentResult.hidden = true;
    elements.enrollmentForm.hidden = false;
    elements.enrollmentDialog.showModal();
  };
  elements.addWorker.addEventListener("click", openEnrollmentDialog);
  elements.emptyAddWorker.addEventListener("click", openEnrollmentDialog);
  elements.enrollmentForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    elements.enrollmentSubmit.disabled = true;
    elements.enrollmentError.hidden = true;
    try {
      const result = await api("/v1/workers/enrollments", {
        method: "POST",
        body: JSON.stringify({ name: elements.enrollmentName.value.trim() }),
      });
      elements.enrollmentWorkerID.textContent = result.worker_id;
      elements.enrollmentToken.textContent = result.enrollment_token;
      elements.enrollmentExpiry.textContent = `Expires ${formatDate(result.expires_at)}. This code cannot be recovered after closing the dialog.`;
      elements.enrollmentForm.hidden = true;
      elements.enrollmentResult.hidden = false;
      const commands = document.createElement("pre");
      commands.className = "enrollment-commands";
      commands.textContent = "Windows PowerShell\n$env:NODREN_MAIN_URL = 'https://your-main-server.example'\n.\\nodren-worker.exe --enroll\n.\\nodren-worker\n\nLinux\nexport NODREN_MAIN_URL='https://your-main-server.example'\n./nodren-worker --enroll\n./nodren-worker";
      elements.enrollmentResult.querySelector(".enrollment-commands")?.remove();
      elements.enrollmentResult.append(commands);
      toast("One-time enrollment code created. Copy it now; it is not shown again.");
    } catch (error) {
      showLoadError(elements.enrollmentError, "Could not create Worker enrollment", error);
    } finally {
      elements.enrollmentSubmit.disabled = false;
    }
  });
  elements.copyEnrollmentToken.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(elements.enrollmentToken.textContent);
      toast("One-time token copied to clipboard. Clear it after enrolling.");
    } catch {
      toast("Copy was unavailable. Select the one-time token and copy it manually.");
    }
  });
  elements.enrollmentDialog.addEventListener("close", () => {
    elements.enrollmentToken.textContent = "";
    elements.enrollmentWorkerID.textContent = "";
    elements.enrollmentResult.querySelector(".enrollment-commands")?.remove();
    elements.enrollmentForm.reset();
  });
  elements.accountMenu.addEventListener("click", () => document.querySelector("#account").scrollIntoView({ behavior: "smooth" }));
  elements.signOut.addEventListener("click", async () => {
    elements.signOut.disabled = true;
    try {
      await api("/auth/logout", { method: "POST", body: "{}" });
      window.location.assign("./login.html");
    } catch (error) {
      showAlert(`Sign out failed: ${error.message}`, "error");
      elements.signOut.disabled = false;
    }
  });

  document.querySelectorAll(".dashboard-nav-link").forEach((link) => {
    link.addEventListener("click", () => {
      document.querySelectorAll(".dashboard-nav-link").forEach((item) => {
        item.classList.remove("active");
        item.removeAttribute("aria-current");
      });
      link.classList.add("active");
      link.setAttribute("aria-current", "page");
    });
  });

  initialize();
  window.setInterval(() => {
    if (!document.hidden) refreshData();
  }, 20000);
})();
