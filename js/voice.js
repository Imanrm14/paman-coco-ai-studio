// AI Voice Studio. Dimuat setelah app.js.
(() => {
  const project = $("voiceProject");
  const scriptPick = $("voiceSource");
  const linePick = $("voiceLine");
  const textBox = $("voiceScript");
  const player = $("voicePlayer");
  const download = $("voiceDownload");
  const list = $("voiceList");

  let scripts = [];
  let lines = [];
  let busy = false;

  const canEdit = () => ["owner", "admin", "editor"].includes(window.PC_USER?.role);
  const status = text => { $("voiceStatus").textContent = text; };
  const option = (value, label) =>
    `<option value="${escapeHtml(value)}">${escapeHtml(label)}</option>`;
  const keys = {
    "paman coco": "PAMAN_COCO", narasi: "PAMAN_COCO", narator: "PAMAN_COCO",
    rama: "RAMA", nica: "NICA", bapak: "BAPAK", ibu: "IBU"
  };

  // Mengambil baris berbentuk "Nama: ucapan" dari naskah.
  function parseLines(body) {
    return body.split("\n").map(line => {
      const match = line.replace(/\*/g, "").match(
        /^[\s\-•]*(paman coco|narasi|narator|rama|nica|bapak|ibu)\s*(?:\([^)]*\))?\s*:\s*(.+)$/i
      );
      if (!match) return null;
      const text = match[2].replace(/\([^)]*\)|\[[^\]]*\]/g, "")
        .trim().replace(/^["“]|["”]$/g, "");
      return text ? { key: keys[match[1].toLowerCase()], name: match[1], text } : null;
    }).filter(Boolean);
  }

  function setBusy(value) {
    busy = value;
    project.disabled = value;
    $("generateVoice").disabled = value || !canEdit() || !project.value;
    list.querySelectorAll("button").forEach(button => { button.disabled = value; });
  }

  function play(result) {
    const bytes = Uint8Array.from(atob(result.audio), c => c.charCodeAt(0));
    if (player.src) URL.revokeObjectURL(player.src);
    player.src = URL.createObjectURL(new Blob([bytes], { type: "audio/wav" }));
    player.hidden = download.hidden = false;
    download.href = player.src;
    download.download = result.file_name;
    player.play()?.catch(() => {});
  }

  function fillLines() {
    const script = scripts.find(s => s.script_id === scriptPick.value);
    lines = script ? parseLines(script.body) : [];
    linePick.innerHTML = option("", lines.length
      ? "Pilih baris..." : "Tidak ada baris dialog, ketik manual") +
      lines.map((l, i) => option(i, `${l.name}: ${l.text.slice(0, 60)}`)).join("");
  }

  async function run(message, task) {
    if (busy) return;
    setBusy(true);
    status(message);
    try {
      await task();
    } catch (error) {
      status("Gagal: " + error.message);
    } finally {
      setBusy(false);
    }
  }

  async function refreshList() {
    const result = await PCAPI.request("listVoiceAudio", { project_id: project.value });
    list.innerHTML = result.items.map(item => `
      <div class="notice"><span>${escapeHtml(item.file_name)}</span>
        <button class="btn btn-soft" type="button" data-play="${escapeHtml(item.asset_id)}">▶ Putar</button>
        ${canEdit() ? `<button class="btn btn-soft" type="button" data-remove="${escapeHtml(item.asset_id)}">🗑️ Hapus</button>` : ""}
      </div>`).join("") || '<p class="muted">Belum ada rekaman.</p>';
  }

  function loadProject() {
    scripts = [];
    fillLines();
    scriptPick.innerHTML = option("", "Memuat...");
    list.innerHTML = "";
    player.pause?.();
    player.hidden = download.hidden = true;

    if (!project.value) {
      scriptPick.innerHTML = option("", "Belum ada naskah");
      status("Buat proyek terlebih dahulu.");
      return setBusy(false);
    }

    run("Memuat data...", async () => {
      const result = await PCAPI.request("listScripts", { project_id: project.value });
      scripts = result.scripts || [];
      scriptPick.innerHTML = scripts.map(s =>
        option(s.script_id, `Versi ${s.version} · ${s.title}`)
      ).join("") || option("", "Belum ada naskah");
      fillLines();
      await refreshList();
      status("Siap. Pilih baris dialog atau ketik teks.");
    });
  }

  document.querySelector('.nav-item[data-view="voice"]').addEventListener("click", () => {
    if (busy) return;
    const current = project.value;
    project.innerHTML = projects.map(p => option(p.project_id, p.title)).join("")
      || option("", "Belum ada proyek");
    if (projects.some(p => p.project_id === current)) project.value = current;
    loadProject();
  });

  project.onchange = loadProject;
  scriptPick.onchange = fillLines;

  linePick.onchange = () => {
    const line = lines[linePick.value];
    if (!line) return;
    $("voiceCharacter").value = line.key;
    textBox.value = line.text;
  };

  $("generateVoice").onclick = () => {
    const text = textBox.value.trim();
    if (!text) return toast("Masukkan teks terlebih dahulu.");

    run("Membuat suara, mohon tunggu...", async () => {
      const result = await PCAPI.request("generateVoice", {
        data: {
          project_id: project.value,
          character: $("voiceCharacter").value,
          speed: $("voiceSpeed").value,
          text
        }
      });
      play(result);
      await refreshList();
      status("Rekaman tersimpan di Google Drive dan sheet VideoAssets.");
    });
  };

  list.onclick = event => {
    const { play: playId, remove } = event.target.dataset;

    if (playId) {
      run("Mengambil audio...", async () => {
        play(await PCAPI.request("getVoiceAudio", { asset_id: playId }));
        status("Audio siap diputar.");
      });
    }

    if (remove && confirm("Hapus rekaman ini? File dipindahkan ke Sampah Google Drive.")) {
      run("Menghapus...", async () => {
        await PCAPI.request("deleteVoice", { asset_id: remove });
        await refreshList();
        status("Rekaman dihapus.");
      });
    }
  };
})();
