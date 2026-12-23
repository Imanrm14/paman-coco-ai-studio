const $ = (id) => document.getElementById(id);
let projects = [];
const titles = {dashboard:"Dashboard",projects:"Video Projects",story:"AI Story Maker",voice:"AI Voice Studio",editor:"Auto Editor",assets:"Asset Library",settings:"Settings"};
function toast(msg){const el=$("toast");el.textContent=msg;el.classList.add("show");setTimeout(()=>el.classList.remove("show"),2600)}
function showView(name){document.querySelectorAll(".view").forEach(v=>v.classList.remove("active"));$("view-"+name).classList.add("active");document.querySelectorAll(".nav-item").forEach(b=>b.classList.toggle("active",b.dataset.view===name));$("pageTitle").textContent=titles[name];$("sidebar").classList.remove("open");if(name==="editor") fillEditorProjects();if(name==="projects") renderProjects()}
function projectCard(p){const emoji=p.format==="9:16"?"📱":"🎮";const statusClass=(p.status||"Draft").toLowerCase().replaceAll(" ","-");return `<article class="project-card"><div class="project-top"><span class="project-emoji">${emoji}</span><span class="badge ${statusClass}">${p.status||"Draft"}</span></div><h3>${escapeHtml(p.title)}</h3><p>${p.project_id} · ${p.format==="both"?"YouTube + Shorts":p.format}</p><div class="project-meta"><span>${new Date(p.created_at).toLocaleDateString("id-ID")}</span><button class="btn btn-soft" data-review="${p.project_id}">Kelola</button></div></article>`}
function escapeHtml(s){return String(s||"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function render(){
 $("statProjects").textContent=projects.length;
 $("statProcessing").textContent=projects.filter(p=>p.status==="Processing").length;
 $("statReview").textContent=projects.filter(p=>p.status==="Review").length;
 $("statApproved").textContent=projects.filter(p=>["Approved","Published"].includes(p.status)).length;
 $("recentProjects").innerHTML=projects.slice(0,3).map(projectCard).join("")||'<div class="project-card"><h3>Belum ada proyek</h3><p>Buat proyek pertama untuk memulai.</p></div>';
 renderProjects(); fillEditorProjects();
}
function renderProjects(){
 const q=($("projectSearch")?.value||"").toLowerCase(), f=$("statusFilter")?.value||"";
 const list=projects.filter(p=>p.title.toLowerCase().includes(q)&&(!f||p.status===f));
 $("allProjects").innerHTML=list.map(projectCard).join("")||'<div class="project-card"><h3>Proyek tidak ditemukan</h3><p>Coba kata kunci atau filter lain.</p></div>';
 document.querySelectorAll("[data-review]").forEach(b=>b.onclick=()=>openProject(b.dataset.review));
}
function openProject(id){
 const p=projects.find(x=>x.project_id===id);if(!p)return;
 const next=prompt("Proyek: "+p.title+"\nStatus saat ini: "+p.status+"\n\nMasukkan status baru:\nDraft / Script Ready / Waiting Footage / Processing / Review / Approved / Published",p.status);
 const allowed=["Draft","Script Ready","Waiting Footage","Processing","Review","Approved","Published"];
 if(allowed.includes(next)){PCAPI.updateProject(id,{status:next}).then(load);toast("Status proyek diperbarui.");}
}
async function load(){projects=await PCAPI.listProjects();render()}
function fillEditorProjects(){$("editorProject").innerHTML=projects.map(p=>`<option value="${p.project_id}">${escapeHtml(p.title)}</option>`).join("")||'<option value="">Belum ada proyek</option>'}
function openDialog(){$("projectDialog").showModal()}
document.querySelectorAll(".nav-item").forEach(b=>b.addEventListener("click",()=>showView(b.dataset.view)));
document.querySelectorAll("[data-goto]").forEach(b=>b.addEventListener("click",()=>showView(b.dataset.goto)));
$("menuBtn").onclick=()=>$("sidebar").classList.toggle("open");
$("newProjectBtn").onclick=$("welcomeNew").onclick=openDialog;
$("projectForm").addEventListener("submit",async e=>{
 if(e.submitter?.value==="cancel")return;
 e.preventDefault();
 const title=$("projectTitle").value.trim();if(!title){toast("Nama proyek wajib diisi.");return}
 const p=await PCAPI.createProject({title,footage_mode:$("footageMode").value,format:$("projectFormat").value,notes:$("projectNotes").value});
 $("projectDialog").close();$("projectForm").reset();await load();showView("projects");toast("Proyek "+p.project_id+" berhasil dibuat.");
});
$("projectSearch").addEventListener("input",renderProjects);$("statusFilter").addEventListener("change",renderProjects);
$("generateStory").onclick=()=>{
 const theme=$("storyTheme").value.trim();if(!theme){toast("Masukkan tema cerita terlebih dahulu.");return}
 const brief=`BRIEF CERITA PAMAN COCO\nTema: ${theme}\nGenre: ${$("storyGenre").value}\nDurasi: ${$("storyDuration").value}\nCatatan: ${$("storyNotes").value||"-"}\n\nArahan: Buat pembukaan yang menarik, konflik sederhana, dialog natural, dan penutup yang positif. Pastikan setiap adegan dapat direkam di dalam Avatar World.`;
 $("storyOutput").textContent=brief;$("storyOutput").classList.remove("hidden");toast("Brief cerita berhasil disiapkan.");
};
$("saveVoice").onclick=()=>{localStorage.setItem("pc_voice_profile",JSON.stringify({name:$("voiceName").value,style:$("voiceStyle").value,speed:$("voiceSpeed").value}));toast("Profil suara disimpan di perangkat ini.")};
$("voicePreview").onclick=()=>{
 const text=$("voiceScript").value.trim();if(!text){toast("Masukkan naskah terlebih dahulu.");return}
 if(!("speechSynthesis" in window)){toast("Browser tidak mendukung preview suara.");return}
 speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(text);u.lang="id-ID";u.rate=$("voiceSpeed").value==="Agak lambat"?.88:$("voiceSpeed").value==="Agak cepat"?1.12:1;speechSynthesis.speak(u);
};
$("queueEdit").onclick=()=>{if(!$("editorProject").value){toast("Buat proyek terlebih dahulu.");return}toast("Demo: antrean rendering akan diaktifkan setelah worker FFmpeg terhubung.")};
$("saveSettings").onclick=()=>{localStorage.setItem("pc_backend_url",$("backendUrl").value.trim());localStorage.setItem("pc_access_key",$("accessKey").value);toast("Konfigurasi disimpan pada browser ini.")};
$("testConnection").onclick=()=>{$("connectionStatus").textContent="Mode demo lokal aktif. Backend Apps Script belum dihubungkan pada starter ini.";toast("Konfigurasi diperiksa.")};
$("backendUrl").value=window.PC_CONFIG.backendUrl;$("accessKey").value=window.PC_CONFIG.accessKey;
load();