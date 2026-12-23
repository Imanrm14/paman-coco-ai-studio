
const $ = id => document.getElementById(id);

let projects = [];
let isLoading = false;

const titles = {
  dashboard: "Dashboard",
  projects: "Video Projects",
  story: "AI Story Maker",
  voice: "AI Voice Studio",
  editor: "Auto Editor",
  assets: "Asset Library",
  settings: "Settings"
};

function toast(message) {
  const el = $("toast");
  el.textContent = message;
  el.classList.add("show");
  setTimeout(() => el.classList.remove("show"), 3000);
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[c]));
}

function showView(name) {
  document.querySelectorAll(".view").forEach(view =>
    view.classList.remove("active")
  );

  $("view-" + name)?.classList.add("active");

  document.querySelectorAll(".nav-item").forEach(button =>
    button.classList.toggle("active", button.dataset.view === name)
  );

  $("pageTitle").textContent = titles[name] || name;
  $("sidebar").classList.remove("open");

  if (name === "projects") renderProjects();
  if (name === "editor") fillEditorProjects();
}

function projectCard(p) {
  const emoji = p.format === "9:16" ? "📱" : "🎮";
  const status = p.status || "Draft";
  const statusClass = status.toLowerCase().replace(/[^a-z0-9-]/g, "-");
  const date = p.created_at
    ? new Date(p.created_at).toLocaleDateString("id-ID")
    : "-";

  return `
    <article class="project-card">
      <div class="project-top">
        <span class="project-emoji">${emoji}</span>
        <span class="badge ${statusClass}">${escapeHtml(status)}</span>
      </div>
      <h3>${escapeHtml(p.title)}</h3>
      <p>${escapeHtml(p.project_id)} · ${
        p.format === "both" ? "YouTube + Shorts" : escapeHtml(p.format)
      }</p>
      <div class="project-meta">
        <span>${date}</span>
        <button class="btn btn-soft" data-review="${escapeHtml(p.project_id)}">
          Kelola
        </button>
      </div>
    </article>
  `;
}

function render() {
  $("statProjects").textContent = projects.length;

  $("statProcessing").textContent =
    projects.filter(p => p.status === "Processing").length;

  $("statReview").textContent =
    projects.filter(p => p.status === "Review").length;

  $("statApproved").textContent =
    projects.filter(p => ["Approved", "Published"].includes(p.status)).length;

  $("recentProjects").innerHTML =
    projects.slice(0, 3).map(projectCard).join("") ||
    `<div class="project-card">
      <h3>Belum ada proyek</h3>
      <p>Buat proyek pertama untuk memulai.</p>
    </div>`;

  renderProjects();
  fillEditorProjects();
}

function renderProjects() {
  const query = ($("projectSearch").value || "").toLowerCase();
  const filter = $("statusFilter").value;

  const list = projects.filter(p =>
    String(p.title || "").toLowerCase().includes(query) &&
    (!filter || p.status === filter)
  );

  $("allProjects").innerHTML =
    list.map(projectCard).join("") ||
    `<div class="project-card">
      <h3>Proyek tidak ditemukan</h3>
      <p>Coba kata kunci atau filter lain.</p>
    </div>`;

  document.querySelectorAll("[data-review]").forEach(button => {
    button.onclick = () => openProject(button.dataset.review);
  });
}

async function load() {
  if (isLoading) return;

  isLoading = true;

  try {
    projects = await PCAPI.listProjects();
    render();
  } catch (error) {
    console.error("Load projects:", error);
    toast("Gagal mengambil proyek: " + error.message);
  } finally {
    isLoading = false;
  }
}

async function openProject(id) {
  const project = projects.find(p => p.project_id === id);
  if (!project) return;

  const allowed = [
    "Draft",
    "Script Ready",
    "Waiting Footage",
    "Processing",
    "Review",
    "Approved",
    "Published"
  ];

  const next = prompt(
    "Proyek: " + project.title +
    "\nStatus saat ini: " + project.status +
    "\n\nMasukkan status baru:\n" + allowed.join(" / "),
    project.status
  );

  if (next === null || !allowed.includes(next)) return;

  try {
    await PCAPI.updateProject(id, { status: next });
    await load();
    toast("Status proyek berhasil disimpan ke Google Sheets.");
  } catch (error) {
    toast("Gagal memperbarui status: " + error.message);
  }
}

function fillEditorProjects() {
  $("editorProject").innerHTML =
    projects.map(p =>
      `<option value="${escapeHtml(p.project_id)}">${escapeHtml(p.title)}</option>`
    ).join("") ||
    '<option value="">Belum ada proyek</option>';
}

function openDialog() {
  $("projectDialog").showModal();
}

// NAVIGASI
document.querySelectorAll(".nav-item").forEach(button => {
  button.addEventListener("click", () => showView(button.dataset.view));
});

document.querySelectorAll("[data-goto]").forEach(button => {
  button.addEventListener("click", () => showView(button.dataset.goto));
});

$("menuBtn").onclick = () =>
  $("sidebar").classList.toggle("open");

$("newProjectBtn").onclick = openDialog;
$("welcomeNew").onclick = openDialog;

// MEMBUAT PROYEK
$("projectForm").addEventListener("submit", async event => {
  if (event.submitter?.value === "cancel") return;

  event.preventDefault();

  const title = $("projectTitle").value.trim();

  if (!title) {
    toast("Nama proyek wajib diisi.");
    return;
  }

  const submitButton = $("createProject");
  submitButton.disabled = true;

  try {
    const project = await PCAPI.createProject({
      title,
      footage_mode: $("footageMode").value,
      format: $("projectFormat").value,
      notes: $("projectNotes").value
    });

    $("projectDialog").close();
    $("projectForm").reset();

    await load();
    showView("projects");

    toast("Proyek berhasil disimpan: " + project.project_id);
  } catch (error) {
    console.error("Create project:", error);
    toast("Gagal menyimpan proyek: " + error.message);
  } finally {
    submitButton.disabled = false;
  }
});

// PENCARIAN DAN FILTER
$("projectSearch").addEventListener("input", renderProjects);
$("statusFilter").addEventListener("change", renderProjects);

// BRIEF CERITA
$("generateStory").onclick = () => {
  const theme = $("storyTheme").value.trim();

  if (!theme) {
    toast("Masukkan tema cerita terlebih dahulu.");
    return;
  }

  const brief =
`BRIEF CERITA PAMAN COCO

Tema: ${theme}
Genre: ${$("storyGenre").value}
Durasi: ${$("storyDuration").value}
Catatan: ${$("storyNotes").value || "-"}

Arahan:
Buat pembukaan menarik, konflik sederhana, dialog natural,
dan penutup positif. Pastikan adegan dapat direkam di Avatar World.`;

  $("storyOutput").textContent = brief;
  $("storyOutput").classList.remove("hidden");

  toast("Brief cerita berhasil disiapkan.");
};

// PROFIL SUARA
$("saveVoice").onclick = () => {
  toast("Penyimpanan profil suara ke Google Sheets akan diaktifkan pada integrasi berikutnya.");
};

// PREVIEW SUARA BROWSER
$("voicePreview").onclick = () => {
  const text = $("voiceScript").value.trim();

  if (!text) {
    toast("Masukkan naskah terlebih dahulu.");
    return;
  }

  if (!("speechSynthesis" in window)) {
    toast("Browser tidak mendukung preview suara.");
    return;
  }

  speechSynthesis.cancel();

  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = "id-ID";

  utterance.rate =
    $("voiceSpeed").value === "Agak lambat" ? 0.88 :
    $("voiceSpeed").value === "Agak cepat" ? 1.12 : 1;

  speechSynthesis.speak(utterance);
};

// ANTREAN EDITING
$("queueEdit").onclick = () => {
  if (!$("editorProject").value) {
    toast("Buat proyek terlebih dahulu.");
    return;
  }

  toast("Antrean rendering memerlukan integrasi penyimpanan file dan FFmpeg backend.");
};

// PENGATURAN
$("saveSettings").onclick = () => {
  toast("Alamat backend dikelola melalui konfigurasi aplikasi. Jangan menyimpan secret di browser.");
};

$("testConnection").onclick = async () => {
  $("connectionStatus").textContent = "Memeriksa koneksi...";

  try {
    await PCAPI.listProjects();
    $("connectionStatus").textContent =
      "Terhubung. Google Sheets berhasil diakses.";
    toast("Koneksi database berhasil.");
  } catch (error) {
    $("connectionStatus").textContent =
      "Koneksi gagal: " + error.message;
    toast("Pemeriksaan koneksi gagal.");
  }
};

// Dipanggil oleh auth.js setelah login dan verifikasi role berhasil.
window.PC_onLogin = async function () {
  await load();
};

