// Edit dan hapus proyek. Dimuat setelah app.js.
(() => {
  const dialog = $("editDialog");
  let currentId = "";
  let busy = false;

  function setBusy(value) {
    busy = value;
    ["updateProject", "deleteProject", "editClose"].forEach(id => {
      $(id).disabled = value;
    });
  }

  // Menggantikan openProject lama (prompt status) di app.js.
  openProject = function (id) {
    const project = projects.find(p => p.project_id === id);
    if (!project) return;

    const role = window.PC_USER?.role;
    currentId = id;
    $("editTitle").value = project.title;
    $("editStatus").value = project.status || "Draft";
    $("editFootage").value = project.footage_mode || "available";
    $("editFormat").value = project.format || "both";
    $("editNotes").value = project.notes || "";
    $("updateProject").hidden = !["owner", "admin", "editor"].includes(role);
    $("deleteProject").hidden = !["owner", "admin"].includes(role);
    dialog.showModal();
  };

  async function run(action, successMessage) {
    setBusy(true);

    try {
      await action();
      dialog.close();
      await load();
      toast(successMessage);
    } catch (error) {
      toast("Gagal: " + error.message);
    } finally {
      setBusy(false);
    }
  }

  $("editForm").addEventListener("submit", event => {
    event.preventDefault();
    if (busy || $("updateProject").hidden) return;

    const title = $("editTitle").value.trim();
    if (!title) return toast("Nama proyek wajib diisi.");

    run(() => PCAPI.updateProject(currentId, {
      title,
      status: $("editStatus").value,
      footage_mode: $("editFootage").value,
      format: $("editFormat").value,
      notes: $("editNotes").value
    }), "Perubahan proyek tersimpan ke Google Sheets.");
  });

  $("deleteProject").onclick = () => {
    const project = projects.find(p => p.project_id === currentId);

    if (!confirm(`Hapus proyek "${project.title}" beserta SEMUA naskahnya? Tindakan ini tidak bisa dibatalkan dari aplikasi.`)) return;

    run(
      () => PCAPI.request("deleteProject", { project_id: currentId }),
      "Proyek dan naskahnya sudah dihapus."
    );
  };

  $("editClose").onclick = () => dialog.close();
  dialog.addEventListener("cancel", event => { if (busy) event.preventDefault(); });
})();
