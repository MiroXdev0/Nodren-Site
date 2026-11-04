(() => {
  "use strict";

  const params = new URLSearchParams(window.location.search);
  const workerID = params.get("id") || "";
  const byID = (id) => document.getElementById(id);
  const elements = {
    title: byID("worker-title"),
    id: byID("worker-id"),
    state: byID("worker-state"),
    connection: byID("worker-connection"),
    alert: byID("worker-alert"),
    error: byID("worker-error"),
    actionError: byID("worker-action-error"),
    renameForm: byID("rename-form"),
    name: byID("worker-name"),
    audit: byID("worker-audit"),
    auditEmpty: byID("worker-audit-empty"),
    signOut: byID("worker-sign-out"),
    pause: byID("worker-pause"),
    resume: byID("worker-resume"),
    revoke: byID("worker-revoke"),
    remove: byID("worker-remove"),
    toastRegion: byID("toast-region"),
  };
  let csrfToken = "";
  let worker = null;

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
      throw new APIError(401, "Session expired. Sign in again.");
    }
    if (!response.ok) {
      let message = `Main Server returned HTTP ${response.status}.`;
      try {
        const body = await response.json();
        message = body?.error?.message || message;
      } catch {
        // Preserve the status if the server response is not JSON.
      }
      throw new APIError(response.status, message);
    }
    if (response.status === 204) return null;
    return response.json();
  }

  function formatDate(value) {
    if (!value) return "Unavailable";
    const date = new Date(value);
    return Number.isNaN(date.getTime())
      ? "Unavailable"
      : new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(date);
  }

  function showToast(message) {
    const toast = document.createElement("div");
    toast.className = "toast";
    toast.textContent = message;
    elements.toastRegion.append(toast);
    window.setTimeout(() => toast.remove(), 4800);
  }

  function assign(id, value) {
    byID(id).textContent = value == null || value === "" ? "Unavailable" : String(value);
  }

  function percent(value, known = true) {
    return known && Number.isFinite(value) && value >= 0 ? `${value.toFixed(1)}%` : "Unavailable";
  }

  function renderWorker(value) {
    worker = value;
    elements.title.textContent = value.name || value.id;
    elements.id.textContent = value.id;
    elements.name.value = value.name || "";
    elements.state.dataset.state = value.state || "UNKNOWN";
    const stateDot = document.createElement("i");
    elements.state.replaceChildren(stateDot, document.createTextNode(String(value.state || "UNKNOWN").replaceAll("_", " ")));
    elements.connection.dataset.state = value.online ? "connected" : "error";
    elements.connection.innerHTML = value.online ? "<i></i>Online" : "<i></i>Offline";
    assign("worker-os", value.os);
    assign("worker-arch", value.architecture);
    assign("worker-version", value.worker_version);
    assign("worker-core-version", value.core_version);
    assign("worker-version-status", value.version_status || value.expected_worker_version);
    assign("worker-heartbeat", formatDate(value.last_heartbeat));
    assign("worker-connected", formatDate(value.connected_at));
    assign("worker-cpu", value.cpu_model
      ? `${value.cpu_model} · ${value.cpu_cores} cores (${value.logical_cpu_cores || "?"} logical)`
      : value.cpu_cores ? `${value.cpu_cores} cores` : null);
    assign("worker-memory", value.ram_gb ? `${value.ram_gb} GB total · ${value.available_ram_gb ?? "?"} GB available` : null);
    const gpu = value.gpu && (value.gpu.vendor || value.gpu.model)
      ? [value.gpu.vendor, value.gpu.model, value.gpu.count ? `×${value.gpu.count}` : "", value.gpu.vram_gb ? `${value.gpu.vram_gb} GB` : "", value.gpu.runtime || ""].filter(Boolean).join(" · ")
      : "No GPU reported";
    assign("worker-gpu", gpu);
    assign("worker-runtimes", Array.isArray(value.runtimes) && value.runtimes.length ? value.runtimes.join(", ") : null);
    assign("worker-execution-types", Array.isArray(value.execution_types) && value.execution_types.length ? value.execution_types.join(", ") : null);
    assign("worker-capabilities", Array.isArray(value.capabilities) && value.capabilities.length ? value.capabilities.join(", ") : null);

    const telemetry = value.telemetry;
    assign("worker-cpu-use", telemetry ? percent(telemetry.cpu_utilization_percent) : null);
    assign("worker-memory-use", telemetry ? percent(telemetry.memory_utilization_percent) : null);
    assign("worker-active-tasks", telemetry ? telemetry.active_tasks : null);
    assign("worker-completed-tasks", telemetry ? telemetry.completed_tasks : null);
    assign("worker-failed-tasks", telemetry ? telemetry.failed_tasks : null);
    assign("worker-current-jobs", Array.isArray(value.current_jobs) && value.current_jobs.length ? value.current_jobs.join(", ") : "None reported");

    const revoked = value.state === "REVOKED";
    elements.pause.disabled = !value.online || revoked || value.state === "PAUSED";
    elements.resume.disabled = !value.online || revoked || value.state !== "PAUSED";
    elements.revoke.disabled = revoked;
    elements.remove.disabled = false;
  }

  const actionLabels = {
    "worker.enrollment_created": "Enrollment credential created",
    "worker.enrollment_exchanged": "Worker exchanged its enrollment credential",
    "worker.registered": "Worker registered",
    "worker.registration_failed": "Worker registration failed",
    "worker.renamed": "Worker renamed",
    "worker.drain": "Scheduling paused",
    "worker.resume": "Scheduling resumed",
    "worker.credential_revoked": "Worker credential revoked",
    "worker.removed": "Worker removed",
  };

  async function loadAudit() {
    const response = await api(`/v1/workers/${encodeURIComponent(workerID)}/audit?limit=50&offset=0`);
    if (!Array.isArray(response.items)) throw new APIError(502, "Invalid Worker activity response.");
    elements.audit.replaceChildren();
    elements.auditEmpty.hidden = response.items.length > 0;
    for (const entry of response.items) {
      const item = document.createElement("li");
      item.className = "activity-item";
      const label = document.createElement("strong");
      label.textContent = actionLabels[entry.action] || "Worker operation";
      const result = document.createElement("span");
      result.textContent = entry.outcome || "Recorded";
      const timestamp = document.createElement("time");
      timestamp.dateTime = entry.occurred_at || "";
      timestamp.textContent = formatDate(entry.occurred_at);
      item.append(label, result, timestamp);
      elements.audit.append(item);
    }
  }

  async function loadWorker() {
    if (!workerID) throw new APIError(400, "A Worker ID is required.");
    const [account, details] = await Promise.all([
      api("/v1/account"),
      api(`/v1/workers/${encodeURIComponent(workerID)}`),
    ]);
    csrfToken = account.csrf_token || "";
    renderWorker(details);
    await loadAudit();
    elements.error.hidden = true;
  }

  async function runAction(action, confirmation) {
    if (!worker || !window.confirm(confirmation)) return;
    elements.actionError.hidden = true;
    for (const button of [elements.pause, elements.resume, elements.revoke, elements.remove]) button.disabled = true;
    try {
      if (action === "remove") {
        await api(`/v1/workers/${encodeURIComponent(workerID)}`, { method: "DELETE" });
        showToast("Worker removal completed and its Controller credential was revoked.");
        window.setTimeout(() => window.location.assign("./dashboard.html#workers"), 700);
        return;
      }
      const result = await api(`/v1/workers/${encodeURIComponent(workerID)}/${action}`, {
        method: "POST",
        body: "{}",
      });
      if (result?.status !== "COMPLETED") throw new APIError(502, "Controller did not confirm operation completion.");
      showToast(`${action === "revoke" ? "Credential revocation" : `Worker ${action}`} completed.`);
      await loadWorker();
    } catch (error) {
      elements.actionError.hidden = false;
      elements.actionError.textContent = `Operation failed: ${error.message}`;
      if (worker) renderWorker(worker);
    } finally {
      for (const button of [elements.pause, elements.resume, elements.revoke, elements.remove]) {
        if (button.isConnected) button.disabled = false;
      }
      if (worker) renderWorker(worker);
    }
  }

  elements.renameForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const name = elements.name.value.trim();
    if (!name || name.length > 80) return;
    const submit = elements.renameForm.querySelector('button[type="submit"]');
    submit.disabled = true;
    try {
      const result = await api(`/v1/workers/${encodeURIComponent(workerID)}`, {
        method: "PATCH",
        body: JSON.stringify({ name }),
      });
      if (result?.status !== "COMPLETED") throw new APIError(502, "Main Server did not confirm the name update.");
      showToast("Worker display name saved.");
      await loadWorker();
    } catch (error) {
      elements.actionError.hidden = false;
      elements.actionError.textContent = `Name update failed: ${error.message}`;
    } finally {
      submit.disabled = false;
    }
  });

  elements.pause.addEventListener("click", () => runAction("drain", "Pause new scheduling for this Worker? Running tasks may continue."));
  elements.resume.addEventListener("click", () => runAction("resume", "Resume scheduling on this Worker?"));
  elements.revoke.addEventListener("click", () => runAction("revoke", "Revoke this Worker credential? It will not be able to reconnect."));
  elements.remove.addEventListener("click", () => runAction("remove", "Permanently remove this Worker from your account and revoke its credential?"));
  elements.signOut.addEventListener("click", async () => {
    elements.signOut.disabled = true;
    try {
      await api("/auth/logout", { method: "POST", body: "{}" });
      window.location.assign("./login.html");
    } catch (error) {
      elements.error.hidden = false;
      elements.error.textContent = `Sign out failed: ${error.message}`;
      elements.signOut.disabled = false;
    }
  });

  loadWorker().catch((error) => {
    if (error.status === 401) return;
    elements.connection.dataset.state = "error";
    elements.connection.innerHTML = "<i></i>Unavailable";
    elements.error.hidden = false;
    elements.error.textContent = `Worker details are unavailable: ${error.message}`;
  });
})();
