
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";

const cfg = window.PC_CONFIG?.firebase;

const gate = document.getElementById("authGate");
const appShell = document.getElementById("appShell");
const signInButton = document.getElementById("googleSignIn");
const signOutButton = document.getElementById("googleSignOut");
const message = document.getElementById("authMessage");
const userBox = document.getElementById("authUser");

function showMessage(text, kind = "") {
  message.textContent = text;
  message.className = `auth-message ${kind}`.trim();
}

function showLogin() {
  gate.style.display = "flex";
  appShell.style.display = "none";
}

function showWorkspace(user, role) {
  gate.style.display = "none";
  appShell.style.display = "";

  const profile = document.querySelector(".mini-profile");
  if (profile) {
    profile.querySelector("b").textContent =
      user.displayName || user.email || "Pengguna";
    profile.querySelector("small").textContent =
      `Role: ${role}`;
  }

  const avatar = document.querySelector(".top-actions .avatar");
  if (avatar) {
    avatar.textContent = (user.displayName || user.email || "PC")
      .trim().charAt(0).toUpperCase();
  }

  if (typeof window.PC_onLogin === "function") {
    window.PC_onLogin();
  }
}

function escapeText(value) {
  return String(value || "").replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[c]));
}

if (!cfg?.apiKey || !cfg?.authDomain || !cfg?.projectId) {
  showLogin();
  signInButton.disabled = true;
  showMessage("Konfigurasi Firebase belum lengkap.", "error");
} else {
  const app = initializeApp(cfg);
  const auth = getAuth(app);
  const provider = new GoogleAuthProvider();

  // Dibutuhkan oleh api.js untuk memperoleh Firebase ID Token.
  window.PC_AUTH = auth;

  provider.setCustomParameters({
    prompt: "select_account"
  });

  async function verifySession(user) {
    showLogin();
    signInButton.disabled = true;
    showMessage("Memeriksa akun dan hak akses...");

    try {
      const token = await user.getIdToken();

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

      const data = await response.json();

      if (!response.ok || !data.ok || !data.user) {
        throw new Error(data.error || "Akun belum memiliki akses workspace.");
      }

      const role = String(data.user.role || "").toLowerCase();
      const allowedRoles = ["owner", "admin", "editor", "viewer"];

      if (!allowedRoles.includes(role)) {
        throw new Error("Role akun tidak diizinkan.");
      }

      window.PC_USER = {
        uid: user.uid,
        email: user.email,
        displayName: user.displayName,
        role
      };

      userBox.innerHTML =
        `<strong>${escapeText(user.displayName || "Pengguna Google")}</strong>` +
        `${escapeText(user.email || "")}`;

      showWorkspace(user, role);
      signOutButton.style.display = "flex";

    } catch (error) {
      console.error("Pemeriksaan akses:", error);
      showLogin();
      showMessage(
        error.message || "Gagal memverifikasi akun. Silakan coba lagi.",
        "error"
      );
    } finally {
      signInButton.disabled = false;
    }
  }

  signInButton.addEventListener("click", async () => {
    signInButton.disabled = true;
    showMessage("Menghubungkan ke Google...");

    try {
      await signInWithPopup(auth, provider);
      // onAuthStateChanged akan memeriksa role dan membuka workspace.
    } catch (error) {
      console.error("Google sign-in:", error);
      showMessage(
        error.message || "Login Google gagal. Silakan coba lagi.",
        "error"
      );
      signInButton.disabled = false;
    }
  });

  signOutButton.addEventListener("click", async () => {
    signOutButton.disabled = true;

    try {
      await signOut(auth);
    } catch (error) {
      showMessage("Gagal keluar dari akun Google.", "error");
    } finally {
      signOutButton.disabled = false;
    }
  });

  onAuthStateChanged(auth, user => {
    if (user) {
      verifySession(user);
    } else {
      window.PC_USER = null;
      showLogin();
      userBox.style.display = "none";
      signOutButton.style.display = "none";
      showMessage("Silakan masuk menggunakan akun Google.");
      signInButton.disabled = false;
    }
  });
}
