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
  let stopped = false;
  const cache = new Map(); // audio yang sudah jadi selama halaman terbuka

  const canEdit = () => ["owner", "admin", "editor"].includes(window.PC_USER?.role);
  const status = text => { $("voiceStatus").textContent = text; };
  const option = (value, label) =>
    `<option value="${escapeHtml(value)}">${escapeHtml(label)}</option>`;
  const keys = {
    "paman coco": "PAMAN_COCO", narasi: "PAMAN_COCO", narator: "PAMAN_COCO",
    rama: "RAMA", nica: "NICA", bapak: "BAPAK", ibu: "IBU"
  };

  // Membaca "Nama: ucapan", atau nama di satu baris dan ucapan di baris berikutnya.
  function parseLines(body) {
    const pattern = /^[\s\-•\d.)]*(?:dialog\s*[-–:]?\s*)?(paman coco|narasi|narator|rama|nica|bapak|ibu)\s*(?:\([^)]*\))?\s*(?::\s*(.*))?$/i;
    const rows = body.replace(/[*_#]/g, "").split("\n").map(row => row.trim()).filter(Boolean);
    const found = [];

    rows.forEach((row, i) => {
      const match = row.match(pattern);
      if (!match) return;
      let speech = match[2] || "";
      const next = rows[i + 1] || "";

      // Ucapan di baris berikutnya hanya diambil jika diapit tanda kutip.
      if (!speech && /^["“]/.test(next)) speech = next;

      const text = speech.replace(/\([^)]*\)|\[[^\]]*\]/g, "")
        .trim().replace(/^["“]|["”]$/g, "");
      if (text) found.push({ key: keys[match[1].toLowerCase()], name: match[1], text });
    });

    return found;
  }

  window.PCVoice = { parseLines, pcmFrom };

  function setBusy(value) {
    busy = value;
    project.disabled = value;
    $("generateVoice").disabled = value || !canEdit() || !project.value;
    $("generateAll").disabled = value;
    scriptPick.disabled = value;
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
    $("generateAll").disabled = busy;
  }

  // Gabungkan baris berurutan dari karakter yang sama agar hemat kuota.
  function groupLines() {
    return lines.reduce((groups, line) => {
      const last = groups[groups.length - 1];
      const joined = last && `${last.text} <short pause> ${line.text}`;
      if (last && last.key === line.key && joined.length <= 1500) last.text = joined;
      else groups.push({ key: line.key, text: line.text.slice(0, 1500) });
      return groups;
    }, []);
  }

  // Mengambil data suara (PCM) dari file WAV.
  function pcmFrom(base64) {
    const bytes = Uint8Array.from(atob(base64), c => c.charCodeAt(0));
    const view = new DataView(bytes.buffer);
    let at = 12;
    while (at + 8 <= bytes.length) {
      const id = String.fromCharCode(...bytes.subarray(at, at + 4));
      const size = view.getUint32(at + 4, true);
      if (id === "data") return bytes.subarray(at + 8, at + 8 + size);
      at += 8 + size + (size % 2);
    }
    throw new Error("Format audio tidak dikenal.");
  }

  // Menyatukan potongan menjadi satu WAV 24 kHz mono 16-bit, jeda 0,4 detik.
  function mergeWav(parts) {
    const gap = new Uint8Array(19200);
    const chunks = parts.flatMap((part, i) => i ? [gap, part] : [part]);
    const length = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
    const out = new Uint8Array(44 + length);
    const view = new DataView(out.buffer);
    const text = (at, value) => [...value].forEach((c, i) => { out[at + i] = c.charCodeAt(0); });

    text(0, "RIFF"); view.setUint32(4, 36 + length, true); text(8, "WAVEfmt ");
    view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
    view.setUint32(24, 24000, true); view.setUint32(28, 48000, true);
    view.setUint16(32, 2, true); view.setUint16(34, 16, true);
    text(36, "data"); view.setUint32(40, length, true);

    let at = 44;
    chunks.forEach(chunk => { out.set(chunk, at); at += chunk.length; });
    return new Blob([out], { type: "audio/wav" });
  }

  const wait = async seconds => {
    for (let i = 0; i < seconds && !stopped; i++) {
      await new Promise(resolve => setTimeout(resolve, 1000));
    }
  };

  // Buat satu potongan; jika kena batas per menit, tunggu lalu coba lagi.
  async function makePart(projectId, part, speed, label) {
    const id = JSON.stringify([projectId, part.key, speed, part.text]);
    if (cache.has(id)) return cache.get(id);

    for (let attempt = 1; ; attempt++) {
      status(`Membuat ${label}... Biarkan halaman tetap terbuka.`);
      try {
        const result = await PCAPI.request("generateVoice", {
          data: { project_id: projectId, character: part.key, speed, text: part.text }
        });
        const pcm = pcmFrom(result.audio);
        cache.set(id, pcm);
        return pcm;
      } catch (error) {
        if (!/kuota/i.test(error.message) || attempt >= 3 || stopped) throw error;
        status(`Batas kecepatan tercapai, menunggu 60 detik sebelum ${label}...`);
        await wait(60);
        if (stopped) throw error;
      }
    }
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

  $("stopAll").onclick = () => {
    stopped = true;
    status("Berhenti setelah potongan ini selesai...");
  };

  $("generateAll").onclick = () => {
    const groups = groupLines();
    const speed = $("voiceSpeed").value;
    const projectId = project.value;
    const explain = message => { status(message); toast(message); };

    if (!canEdit()) return explain("Role Anda tidak bisa membuat suara.");
    if (!groups.length) {
      return explain("Tidak ada dialog yang terbaca. Pilih naskah dengan format Nama: ucapan.");
    }

    stopped = false;
    $("stopAll").hidden = false;

    run("Menyiapkan...", async () => {
      const parts = [];
      try {
        for (const [i, group] of groups.entries()) {
          if (stopped) break;
          parts.push(await makePart(projectId, group, speed, `potongan ${i + 1} dari ${groups.length}`));
        }
      } catch (error) {
        throw new Error(`${error.message} Selesai ${parts.length} dari ${groups.length}. Klik lagi untuk melanjutkan (jangan muat ulang halaman).`);
      } finally {
        $("stopAll").hidden = true;
        await refreshList().catch(() => {});
      }

      if (parts.length < groups.length) {
        status(`Dihentikan: ${parts.length} dari ${groups.length} selesai. Klik lagi untuk melanjutkan.`);
        return;
      }

      if (player.src) URL.revokeObjectURL(player.src);
      player.src = URL.createObjectURL(mergeWav(parts));
      player.hidden = download.hidden = false;
      download.href = player.src;
      download.download = "suara-lengkap.wav";
      status("Selesai! Putar lalu unduh file gabungan.");
    });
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
