// Auto Editor: satu rekaman per adegan, dirender di browser. Dimuat setelah voice.js.
(() => {
  const project = $("editorProject"), picker = $("editorScript"), canvas = $("editorCanvas");
  const button = $("queueEdit");
  let scripts = [], scenes = [];
  const status = text => { $("editStatusText").textContent = text; };
  const option = (value, label) => `<option value="${escapeHtml(value)}">${escapeHtml(label)}</option>`;

  // Suara disimpan di browser agar render ulang tidak memakai kuota lagi.
  const db = new Promise((resolve, reject) => {
    if (!window.indexedDB) return reject(new Error("Browser tidak mendukung penyimpanan."));
    const open = indexedDB.open("pc-voice", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("audio");
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => reject(open.error);
  });
  db.catch(() => {});
  async function store(mode, action) {
    const request = action((await db).transaction("audio", mode).objectStore("audio"));
    return new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  async function voice(line) {
    const id = JSON.stringify([line.key, line.text]);
    const saved = await store("readonly", s => s.get(id)).catch(() => null);
    if (saved) return saved;
    for (let attempt = 1; ; attempt++) {
      try {
        const result = await PCAPI.request("generateVoice", {
          data: { project_id: project.value, character: line.key, speed: "normal", text: line.text.slice(0, 1500) }
        });
        const pcm = PCVoice.pcmFrom(result.audio).slice();
        await store("readwrite", s => s.put(pcm, id)).catch(() => {});
        return pcm;
      } catch (error) {
        if (!/kuota/i.test(error.message) || attempt >= 3) throw error;
        status("Batas kecepatan suara tercapai, menunggu 60 detik...");
        await new Promise(r => setTimeout(r, 60000));
      }
    }
  }

  function showScenes() {
    const body = scripts.find(s => s.script_id === picker.value)?.body || "";
    scenes = body.split(/^(?=[\s#*]*adegan\s*\d+)/im)
      .map(part => PCVoice.parseLines(part)).filter(lines => lines.length);
    $("editorScenes").innerHTML = scenes.map((lines, i) =>
      `<label>Adegan ${i + 1}: ${escapeHtml(lines[0].name)}, “${escapeHtml(lines[0].text.slice(0, 50))}” (${lines.length} baris)<input type="file" accept="video/*" data-scene="${i}"></label>`
    ).join("");
    status(scenes.length ? `${scenes.length} adegan. Pilih rekaman untuk tiap adegan.` : "Tidak ada dialog yang terbaca di naskah ini.");
  }

  async function loadScripts() {
    scripts = []; picker.innerHTML = ""; showScenes();
    if (!project.value) return;
    try {
      scripts = (await PCAPI.request("listScripts", { project_id: project.value })).scripts || [];
      picker.innerHTML = scripts.map(s => option(s.script_id, `Versi ${s.version} · ${s.title}`)).join("");
      showScenes();
    } catch (error) { status("Gagal memuat naskah: " + error.message); }
  }

  const loadVideo = file => new Promise((resolve, reject) => {
    const video = document.createElement("video");
    video.preload = "auto";
    video.onloadeddata = () => resolve(video);
    video.onerror = () => reject(new Error("Video tidak bisa dibaca: " + file.name));
    video.src = URL.createObjectURL(file);
  });

  function draw(video) {
    const scale = Math.max(canvas.width / video.videoWidth, canvas.height / video.videoHeight);
    const w = video.videoWidth * scale, h = video.videoHeight * scale;
    canvas.getContext("2d").drawImage(video, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
  }

  async function render(segments, audio) {
    const vertical = $("editorRatio").value === "9:16";
    canvas.width = vertical ? 720 : 1280;
    canvas.height = vertical ? 1280 : 720;
    canvas.hidden = false;
    const output = audio.createMediaStreamDestination();
    const stream = canvas.captureStream(30);
    output.stream.getAudioTracks().forEach(track => stream.addTrack(track));
    const type = ["video/mp4;codecs=avc1.42E01F,mp4a.40.2", "video/webm"].find(t => MediaRecorder.isTypeSupported(t));
    const recorder = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 5e6 });
    const chunks = [];
    recorder.ondataavailable = e => chunks.push(e.data);
    recorder.start(1000);
    recorder.pause();

    for (const [i, segment] of segments.entries()) {
      status(`Merender bagian ${i + 1} dari ${segments.length}. Jangan pindah tab.`);
      const video = segment.video;
      let source;
      if (segment.buffer) {
        video.muted = true; // suara rekaman asli dimatikan pada adegan
        source = audio.createBufferSource();
        source.buffer = segment.buffer;
      } else {
        source = audio.createMediaElementSource(video); // intro/outro pakai suara asli
      }
      source.connect(output);
      await video.play();
      recorder.resume();
      source.start?.();
      const start = audio.currentTime;
      await new Promise((resolve, reject) => {
        const frame = () => {
          if (document.hidden) return reject(new Error("Render batal karena pindah tab."));
          draw(video); // video yang lebih pendek menahan gambar terakhir
          const done = segment.buffer ? audio.currentTime - start >= segment.duration : video.ended;
          done ? resolve() : requestAnimationFrame(frame);
        };
        frame();
      });
      recorder.pause();
      video.pause();
    }

    await new Promise(resolve => { recorder.onstop = resolve; recorder.stop(); });
    return new Blob(chunks, { type: type.split(";")[0] });
  }

  button.onclick = async () => {
    const files = [...document.querySelectorAll("[data-scene]")].map(input => input.files[0]);
    if (!["owner", "admin", "editor"].includes(window.PC_USER?.role)) return toast("Role Anda tidak bisa membuat video.");
    if (!scenes.length || files.some(f => !f)) return toast("Lengkapi rekaman untuk semua adegan.");

    const audio = new AudioContext(); // dibuat saat klik agar boleh bersuara
    const locked = [button, project, picker, $("editorRatio")];
    locked.forEach(el => { el.disabled = true; });
    try {
      const segments = [];
      for (const [i, lines] of scenes.entries()) {
        const parts = [];
        for (const [j, line] of lines.entries()) {
          status(`Suara adegan ${i + 1}, baris ${j + 1}/${lines.length}...`);
          parts.push(await voice(line));
        }
        // PCM 16-bit 24 kHz, jeda 0,4 detik antarbaris.
        const gap = 9600;
        const length = parts.reduce((n, p) => n + p.length / 2 + gap, 0);
        const buffer = audio.createBuffer(1, length, 24000);
        let at = 0;
        for (const part of parts) {
          const view = new DataView(part.buffer, part.byteOffset, part.byteLength);
          for (let k = 0; k < part.length / 2; k++) buffer.getChannelData(0)[at + k] = view.getInt16(k * 2, true) / 32768;
          at += part.length / 2 + gap;
        }
        segments.push({ video: await loadVideo(files[i]), buffer, duration: buffer.duration });
      }
      for (const [id, place] of [["editorIntro", "unshift"], ["editorOutro", "push"]]) {
        const file = $(id).files[0];
        if (!file) continue;
        const video = await loadVideo(file);
        segments[place]({ video, duration: video.duration });
      }

      const total = Math.round(segments.reduce((n, s) => n + s.duration, 0));
      if ($("editorRatio").value === "9:16" && total > 30) {
        throw new Error(`Durasi ${total} detik, melebihi batas Shorts 30 detik.`);
      }
      if ($("editorRatio").value === "16:9" && (total < 300 || total > 480) &&
          !confirm(`Durasi ${total} detik, di luar target 5–8 menit. Tetap buat?`)) {
        return status("Dibatalkan.");
      }

      await audio.resume();
      const blob = await render(segments, audio);
      const url = URL.createObjectURL(blob);
      $("editorPreview").src = url;
      $("editorDownload").href = url;
      $("editorDownload").download = "paman-coco." + (blob.type.includes("mp4") ? "mp4" : "webm");
      $("editorPreview").hidden = $("editorDownload").hidden = false;
      status(`Selesai (${total} detik). Periksa preview, lalu unduh.`);
    } catch (error) {
      status("Gagal: " + error.message);
    } finally {
      canvas.hidden = true;
      locked.forEach(el => { el.disabled = false; });
      audio.close();
    }
  };

  document.querySelector('.nav-item[data-view="editor"]').addEventListener("click", () => {
    if (!button.disabled) loadScripts();
  });
  project.onchange = loadScripts;
  picker.onchange = showScenes;
})();
