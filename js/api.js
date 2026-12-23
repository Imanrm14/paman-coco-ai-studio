
const PCAPI = {
  async request(action, payload = {}) {
    const auth = window.PC_AUTH;
    const config = window.PC_CONFIG;

    if (!auth?.currentUser) {
      throw new Error("Silakan login terlebih dahulu.");
    }

    if (!config?.backendUrl) {
      throw new Error("Alamat Cloudflare Worker belum dikonfigurasi.");
    }

    const token = await auth.currentUser.getIdToken();

    const response = await fetch(
      `${config.backendUrl.replace(/\/$/, "")}/api/projects`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${token}`
        },
        body: JSON.stringify({
          action,
          ...payload
        })
      }
    );

    const result = await response.json();

    if (!response.ok || !result.ok) {
      throw new Error(result.error || "Permintaan ke server gagal.");
    }

    return result;
  },

  async listProjects() {
    const result = await this.request("listProjects");
    return result.projects || [];
  },

async createProject(data) {
  const result = await this.request("createProject", {
    data: data
  });

  return result.project || result;
},

  async updateProject(id, patch) {
    const result = await this.request("updateProject", {
      project_id: id,
      patch
    });

    return result.project || result;
  }
};

window.PCAPI = PCAPI;
