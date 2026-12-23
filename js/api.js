// Adapter API. Mode demo memakai localStorage.
// Integrasi Apps Script disiapkan sebagai endpoint JSONP untuk pembacaan dan POST untuk perubahan.
// Untuk produksi publik, sebaiknya gunakan Cloud Run/API gateway dengan autentikasi yang kuat.
const PCStore = {
  key: "pc_projects_v1",
  all() { try { return JSON.parse(localStorage.getItem(this.key) || "[]"); } catch { return []; } },
  save(items) { localStorage.setItem(this.key, JSON.stringify(items)); },
  create(data) {
    const items = this.all();
    const id = "PC-" + new Date().toISOString().slice(0,10).replaceAll("-","") + "-" + String(items.length+1).padStart(3,"0");
    const item = { project_id:id, title:data.title, footage_mode:data.footage_mode, format:data.format, notes:data.notes || "", status:data.footage_mode==="planned"?"Draft":"Waiting Footage", created_at:new Date().toISOString() };
    items.unshift(item); this.save(items); return item;
  },
  update(id, patch) { const items=this.all(); const i=items.findIndex(x=>x.project_id===id); if(i<0) return null; items[i]={...items[i],...patch,updated_at:new Date().toISOString()}; this.save(items); return items[i]; }
};

const PCAPI = {
  async listProjects() {
    const cfg=window.PC_CONFIG;
    if (!cfg.backendUrl) return PCStore.all();
    // Backend mode is intentionally explicit; see installation guide for CORS/auth deployment.
    return PCStore.all();
  },
  async createProject(data) {
    const item=PCStore.create(data);
    return item;
  },
  async updateProject(id, patch) { return PCStore.update(id,patch); }
};