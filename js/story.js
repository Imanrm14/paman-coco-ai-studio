// AI Story Maker: buat, edit, dan simpan naskah. Dimuat setelah app.js.
(() => {
  const select = $("storyProject");
  const picker = $("storyVersion");
  const titleInput = $("scriptTitle");
  const bodyInput = $("scriptBody");
  const generateButton = $("generateStory");
  const saveButton = $("saveScript");

  let scripts = [];
  let dirty = false;
  let busy = false;
  let loading = false;
  let currentProject = "";
  let editingId = ""; // kosong = draf baru

  const canEdit = () =>
    ["owner", "admin", "editor"].includes(window.PC_USER?.role);

  const status = text => { $("storyStatus").textContent = text; };

  const confirmDiscard = () =>
    !dirty || confirm("Perubahan naskah belum disimpan. Lanjutkan dan buang perubahan?");

  function refresh() {
    const locked = busy || loading;
    select.disabled = locked;
    picker.disabled = locked || !scripts.length;
    generateButton.disabled = locked || !canEdit() || !currentProject;
    saveButton.disabled = locked || !canEdit() || !currentProject;
    titleInput.readOnly = bodyInput.readOnly = locked || !canEdit();
  }

  function show(script) {
    editingId = script?.script_id || "";
    titleInput.value = script?.title || "";
    bodyInput.value = script?.body || "";
    dirty = false;
  }

  function fillVersions() {
    picker.innerHTML = scripts.map(s =>
      `<option value="${escapeHtml(s.script_id)}">Versi ${escapeHtml(s.version)} · ${escapeHtml(s.title)}</option>`
    ).join("") || '<option value="">Belum ada naskah tersimpan</option>';
  }

  async function loadScripts(selectId) {
    scripts = [];
    fillVersions();
    show(null);

    if (!currentProject) {
      status("Buat proyek terlebih dahulu.");
      refresh();
      return;
    }

    loading = true;
    refresh();
    status("Memuat naskah...");

    try {
      const result = await PCAPI.request("listScripts", { project_id: currentProject });
      scripts = result.scripts || [];
      fillVersions();
      const selected = scripts.find(s => s.script_id === selectId) || scripts[0];
      if (selected) picker.value = selected.script_id;
      show(selected);
      status(scripts.length
        ? `${scripts.length} versi tersimpan.`
        : "Proyek ini belum punya naskah.");
    } catch (error) {
      status("Gagal memuat naskah: " + error.message);
    } finally {
      loading = false;
      refresh();
    }
  }

  function openStory() {
    if (busy || loading) return;

    const exists = projects.some(p => p.project_id === currentProject);

    select.innerHTML = projects.map(p =>
      `<option value="${escapeHtml(p.project_id)}">${escapeHtml(p.title)}</option>`
    ).join("") || '<option value="">Belum ada proyek</option>';

    if (exists) {
      select.value = currentProject;
      refresh();
      if (!dirty) loadScripts();
    } else {
      currentProject = select.value;
      loadScripts();
    }
  }

  document.querySelector('.nav-item[data-view="story"]')
    .addEventListener("click", openStory);

  select.onchange = () => {
    if (!confirmDiscard()) {
      select.value = currentProject;
      return;
    }
    currentProject = select.value;
    loadScripts();
  };

  let shownVersion = "";
  picker.onfocus = () => { shownVersion = picker.value; };
  picker.onchange = () => {
    if (!confirmDiscard()) {
      picker.value = shownVersion;
      return;
    }
    shownVersion = picker.value;
    show(scripts.find(s => s.script_id === picker.value));
  };

  titleInput.oninput = bodyInput.oninput = () => { dirty = true; };

  // Menggantikan fungsi brief lama di app.js.
  generateButton.onclick = async () => {
    const theme = $("storyTheme").value.trim();

    if (!theme) return toast("Masukkan tema cerita terlebih dahulu.");
    if (!confirmDiscard()) return;

    busy = true;
    refresh();
    status("AI sedang menulis cerita, mohon tunggu...");

    try {
      const result = await PCAPI.request("generateStory", {
        data: {
          project_id: currentProject,
          theme,
          genre: $("storyGenre").value,
          duration: $("storyDuration").value,
          notes: $("storyNotes").value
        }
      });

      show(result);
      dirty = true;
      status("Draf selesai dan BELUM disimpan. Periksa, edit, lalu klik Simpan.");
    } catch (error) {
      status("Gagal membuat cerita: " + error.message);
    } finally {
      busy = false;
      refresh();
    }
  };

  saveButton.onclick = async () => {
    if (!bodyInput.value.trim()) return toast("Naskah masih kosong.");

    busy = true;
    refresh();
    status("Menyimpan...");

    try {
      const result = await PCAPI.request("saveScript", {
        data: {
          project_id: currentProject,
          script_id: editingId,
          title: titleInput.value,
          body: bodyInput.value
        }
      });

      dirty = false;
      busy = false;
      await loadScripts(result.script_id);
      toast(`Naskah versi ${result.version} ${result.updated ? "diperbarui" : "tersimpan"} di Google Sheets.`);
    } catch (error) {
      status("Gagal menyimpan: " + error.message);
    } finally {
      busy = false;
      refresh();
    }
  };

  window.addEventListener("beforeunload", event => {
    if (dirty) event.preventDefault();
  });

  refresh();
})();
