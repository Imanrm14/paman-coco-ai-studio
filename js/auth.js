import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";

const cfg = window.PC_CONFIG?.firebase;
const gate = document.getElementById("authGate");
const signInButton = document.getElementById("googleSignIn");
const signOutButton = document.getElementById("googleSignOut");
const message = document.getElementById("authMessage");
const userBox = document.getElementById("authUser");

function showMessage(text, kind = "") {
  message.textContent = text;
  message.className = `auth-message ${kind}`.trim();
}

if (!cfg?.apiKey || !cfg?.authDomain || !cfg?.projectId) {
  signInButton.disabled = true;
  showMessage("Konfigurasi Firebase belum lengkap. Periksa js/config.js.", "error");
} else {
  const app = initializeApp(cfg);
  const auth = getAuth(app);
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });

  signInButton.addEventListener("click", async () => {
    signInButton.disabled = true;
    showMessage("Menghubungkan ke Google...");
    try {
      const result = await signInWithPopup(auth, provider);
      const user = result.user;
      userBox.style.display = "block";
      userBox.innerHTML = `<strong>${escapeText(user.displayName || "Pengguna Google")}</strong>${escapeText(user.email || "Email tidak tersedia")}<br><small>Identitas Google terverifikasi oleh Firebase.</small>`;
      signOutButton.style.display = "flex";

      // Login proves identity only. Workspace access must be authorized by the server.
      const token = await user.getIdToken();
      if (!window.PC_CONFIG.backendUrl) {
        showMessage("Login Google berhasil. Namun backend pemeriksa role belum dipasang, jadi workspace tetap terkunci. Langkah berikutnya adalah menghubungkan backend aman ke tab Users.", "success");
      } else {
const response = await fetch(
  `${window.PC_CONFIG.backendUrl.replace(/\/$/, "")}/api/me`,
  {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${token}`
    },
    body: JSON.stringify({})
  }
);

if (!response.ok) {
  throw new Error(
    "Backend belum menerima sesi login (HTTP " + response.status + ")."
  );
}

const data = await response.json();

if (!data.ok || !data.user || !data.user.role) {
  throw new Error(
    data.error || "Akun belum terdaftar aktif atau role tidak diizinkan."
  );
}

const role = String(data.user.role).toLowerCase();

if (!["owner", "admin", "editor", "viewer"].includes(role)) {
  throw new Error("Role akun tidak dikenali.");
}

showMessage(
  `Identitas dan role ${role} berhasil diverifikasi. Integrasi API proyek berikutnya masih diperlukan sebelum workspace dibuka.`,
  "success"
);
      }
    } catch (error) {
      console.error("Firebase sign-in:", error);
      showMessage(friendlyError(error), "error");
    } finally {
      signInButton.disabled = false;
    }
  });

  signOutButton.addEventListener("click", async () => {
    try { await signOut(auth); } catch (error) { showMessage(friendlyError(error), "error"); }
  });

  onAuthStateChanged(auth, user => {
    if (!user) {
      userBox.style.display = "none";
      signOutButton.style.display = "none";
      showMessage("Silakan masuk menggunakan akun Google.");
    }
  });
}

function escapeText(value) {
  return String(value).replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]));
}

function friendlyError(error) {
  const code = error?.code || "";
  const messages = {
    "auth/unauthorized-domain": "Domain website belum masuk Authorized domains di Firebase Authentication.",
    "auth/popup-blocked": "Popup login diblokir browser. Izinkan popup untuk website ini lalu coba lagi.",
    "auth/popup-closed-by-user": "Jendela login ditutup sebelum proses selesai.",
    "auth/operation-not-allowed": "Google Sign-in belum diaktifkan di Firebase Authentication.",
    "auth/network-request-failed": "Koneksi internet bermasalah. Periksa koneksi lalu coba lagi."
  };
  return messages[code] || error?.message || "Login gagal. Periksa pengaturan Firebase dan coba kembali.";
}
