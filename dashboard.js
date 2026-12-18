import { initializeApp, getApps, getApp } from
  "https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js";

import {
  getAuth,
  onAuthStateChanged,
  signOut,
  sendPasswordResetEmail
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";

import {
  getFirestore,
  collection,
  doc,
  addDoc,
  getDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  setDoc,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";

import {
  getStorage,
  ref,
  uploadBytes,
  getDownloadURL,
  deleteObject
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-storage.js";

// ==========================================
// 1. FIREBASE CONFIGURATION
// ==========================================

console.log("DASHBOARD MODULE STARTED");

const firebaseConfig = {
  apiKey: "AIzaSyAz11OV3cJv_PWBqKDVZuJ2hMd_at1kLV4",
  authDomain: "project-4567f.firebaseapp.com",
  projectId: "project-4567f",
  storageBucket: "project-4567f.firebasestorage.app",
  messagingSenderId: "836681219911",
  appId: "1:836681219911:web:d47e7882e64184a1c75662",
  measurementId: "G-QYCFMJQRWN"
};

const ADMIN_UID = "oDMgn0w1FPYIFRN9UUAv98rNpkg1";
const LOGIN_PAGE = "./Login.html";

const app = getApps().length
  ? getApp()
  : initializeApp(firebaseConfig);

const auth = getAuth(app);
const db = getFirestore(app);
const storage = getStorage(app);

// ==========================================
// 2. GLOBAL VARIABLES AND HELPERS
// ==========================================

const $ = (id) => document.getElementById(id);

let currentUser = null;
let listeners = [];
let dashboardStarted = false;

const records = {
  blogs: [],
  posts: [],
  projects: [],
  messages: []
};

function escapeHTML(value = "") {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
}

function showMessage(message) {
  alert(message);
}

function formatDate(value) {
  if (!value) return "—";

  const date = value?.toDate
    ? value.toDate()
    : new Date(value);

  return Number.isNaN(date.getTime())
    ? "—"
    : date.toLocaleDateString();
}

function getErrorMessage(error) {
  console.error("Firebase error:", error);

  const messages = {
    "permission-denied":
      "Permission denied. Check your Firestore Security Rules.",

    "storage/unauthorized":
      "You are not allowed to upload images. Check your Storage Rules.",

    "auth/unauthorized-domain":
      "Add this domain in Firebase Authentication > Settings > Authorized domains.",

    "auth/invalid-api-key":
      "The Firebase API key is invalid.",

    "auth/network-request-failed":
      "Network error. Check your internet connection and try again.",

    "unavailable":
      "Firebase is temporarily unavailable. Try again."
  };

  return messages[error.code] || error.message ||
    "Something went wrong. Check the browser console.";
}

function safeExternalURL(value) {
  try {
    const url = new URL(value);

    return ["https:", "http:"].includes(url.protocol)
      ? url.href
      : "";
  } catch {
    return "";
  }
}

function safePreviewURL(value) {
  try {
    const url = new URL(value);

    return ["https:", "http:", "blob:"].includes(url.protocol)
      ? url.href
      : "";
  } catch {
    return "";
  }
}

function setButtonLoading(button, loading, originalText = "Save") {
  if (!button) return;

  button.disabled = loading;

  button.innerHTML = loading
    ? '<i class="fa-solid fa-spinner fa-spin"></i> Saving...'
    : originalText;
}

// ==========================================
// 3. IMAGE STYLES
// ==========================================

const imageStyles = document.createElement("style");

imageStyles.textContent = `
  .item-with-image {
    display: flex;
    align-items: center;
    gap: 12px;
    min-width: 180px;
  }

  .image-preview {
    width: 70px;
    height: 55px;
    object-fit: cover;
    border-radius: 8px;
    border: 1px solid var(--border, #ddd);
    background: #f1f5f9;
    display: block;
    flex-shrink: 0;
  }

  .image-placeholder {
    width: 70px;
    height: 55px;
    border-radius: 8px;
    background: #f1f5f9;
    color: #64748b;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 11px;
    flex-shrink: 0;
  }

  .form-image-preview {
    display: block;
    width: 150px;
    height: 110px;
    object-fit: cover;
    border-radius: 10px;
    border: 1px solid var(--border, #ddd);
    margin-top: 10px;
  }

  .image-preview-wrap {
    margin-top: 10px;
  }

  .image-preview-label {
    display: block;
    font-size: 12px;
    margin-top: 5px;
    color: var(--muted, #64748b);
  }
`;

document.head.appendChild(imageStyles);

function renderImageHTML(imageURL, title = "Image") {
  const url = safeExternalURL(imageURL || "");

  if (!url) {
    return '<div class="image-placeholder">No image</div>';
  }

  return `
    <img
      src="${escapeHTML(url)}"
      alt="${escapeHTML(title)}"
      class="image-preview"
      loading="lazy"
      referrerpolicy="no-referrer"
    >
  `;
}

// ==========================================
// 4. FORM SETTINGS
// ==========================================

const formSettings = {
  blogs: {
    form: "blogForm",
    id: "blogId",
    title: "blogTitle",
    category: "blogCategory",
    content: "blogContent",
    image: "blogImage",
    button: "blogSubmit",
    folder: "blogs"
  },

  posts: {
    form: "postForm",
    id: "postId",
    title: "postTitle",
    category: "postCategory",
    content: "postContent",
    image: "postImage",
    button: "postSubmit",
    folder: "posts"
  },

  projects: {
    form: "projectForm",
    id: "projectId",
    title: "projectTitle",
    category: "projectCategory",
    content: "projectDescription",
    image: "projectImage",
    link: "projectLink",
    button: "projectSubmit",
    folder: "projects"
  }
};

function showFormImagePreview(type, imageURL = "") {
  const config = formSettings[type];

  if (!config) return;

  const input = $(config.image);

  if (!input) return;

  let wrap = $(`${type}ImagePreviewWrap`);

  if (!wrap) {
    wrap = document.createElement("div");
    wrap.id = `${type}ImagePreviewWrap`;
    wrap.className = "image-preview-wrap";

    input.insertAdjacentElement("afterend", wrap);
  }

  const url = safePreviewURL(imageURL);

  if (!url) {
    wrap.innerHTML = "";
    return;
  }

  wrap.innerHTML = `
    <img
      src="${escapeHTML(url)}"
      alt="Image preview"
      class="image-preview"
      loading="lazy"
    >
    <span class="image-preview-label">
      Selected or current image
    </span>
  `;

  const img = wrap.querySelector("img");

  if (img) {
    img.classList.remove("image-preview");
    img.classList.add("form-image-preview");

    img.addEventListener("error", () => {
      wrap.innerHTML =
        '<div class="image-placeholder">Image could not be loaded</div>';
    }, { once: true });
  }
}

// ==========================================
// 5. IMAGE UPLOAD AND DELETE
// ==========================================

async function uploadImage(file, folder, oldURL = "") {
  if (!file) return oldURL;

  if (!file.type.startsWith("image/")) {
    throw new Error("Choose an image file.");
  }

  if (file.size > 5 * 1024 * 1024) {
    throw new Error("The image must be 5 MB or smaller.");
  }

  const safeName = file.name.replace(
    /[^a-zA-Z0-9._-]/g,
    "_"
  );

  const path =
    `${folder}/${currentUser.uid}/${Date.now()}_${safeName}`;

  const imageRef = ref(storage, path);

  await uploadBytes(imageRef, file, {
    contentType: file.type
  });

  return await getDownloadURL(imageRef);
}

async function deleteOldImage(url) {
  if (!url) return;

  await deleteObject(ref(storage, url));
}

// ==========================================
// 7. NAVIGATION
// ==========================================

const pageTitles = {
  dashboard: "Dashboard",
  profile: "Profile",
  blogs: "Blogs",
  posts: "Posts",
  projects: "Projects",
  messages: "Contact Messages",
  settings: "Settings"
};

function showPage(pageId) {
  if (!$(pageId)) return;

  document.querySelectorAll(".page").forEach((page) => {
    page.classList.toggle(
      "active",
      page.id === pageId
    );
  });

  document.querySelectorAll(".nav-link[data-page]").forEach((button) => {
    button.classList.toggle(
      "active",
      button.dataset.page === pageId
    );
  });

  if ($("pageTitle")) {
    $("pageTitle").textContent =
      pageTitles[pageId] || "Dashboard";
  }

  $("sidebar")?.classList.remove("open");
}

document.querySelectorAll(".nav-link[data-page]").forEach((button) => {
  button.addEventListener("click", () => {
    showPage(button.dataset.page);
  });
});

document.querySelectorAll("[data-go]").forEach((button) => {
  button.addEventListener("click", () => {
    const page = button.dataset.go;

    showPage(page);

    if (["blogs", "posts", "projects"].includes(page)) {
      resetContentForm(page);

      $(formSettings[page].form)?.scrollIntoView({
        behavior: "smooth"
      });
    }
  });
});

$("menuToggle")?.addEventListener("click", () => {
  $("sidebar")?.classList.toggle("open");
});

// ==========================================
// 8. DARK MODE
// ==========================================

function applyTheme(dark) {
  document.body.classList.toggle("dark", dark);

  if ($("themeToggle")) {
    $("themeToggle").innerHTML = dark
      ? '<i class="fa-solid fa-sun"></i>'
      : '<i class="fa-solid fa-moon"></i>';
  }

  localStorage.setItem(
    "dashboardTheme",
    dark ? "dark" : "light"
  );
}

applyTheme(
  localStorage.getItem("dashboardTheme") === "dark"
);

$("themeToggle")?.addEventListener("click", () => {
  applyTheme(
    !document.body.classList.contains("dark")
  );
});

// ==========================================
// 9. AUTHENTICATION AND ADMIN SECURITY
// ==========================================

function stopListeners() {
  listeners.forEach((unsubscribe) => unsubscribe());
  listeners = [];
}

async function initializeDashboard(user) {
  currentUser = user;

  console.log(
    "Admin verified:",
    user.uid,
    user.email
  );

  if ($("profileEmail")) {
    $("profileEmail").value = user.email || "";
  }

  await loadProfile();

  if ($("adminName")) {
    $("adminName").textContent =
      $("profileName")?.value || user.displayName || "Administrator";
  }

  if ($("adminEmail")) {
    $("adminEmail").textContent = user.email || "";
  }

  if ($("adminAvatar")) {
    $("adminAvatar").textContent =
      ($("profileName")?.value || user.displayName || "S")
        .trim()
        .charAt(0)
        .toUpperCase();
  }

  if ($("profileDisplayName")) {
    $("profileDisplayName").textContent =
      $("profileName")?.value || user.displayName || "Sophie Uwera";
  }

  startCollectionListeners();
}

onAuthStateChanged(auth, async (user) => {
  console.log(
    "AUTH STATE:",
    user ? "SIGNED IN" : "SIGNED OUT"
  );

  if (!user) {
    currentUser = null;
    dashboardStarted = false;

    stopListeners();

    window.location.replace(LOGIN_PAGE);
    return;
  }

  if (user.uid !== ADMIN_UID) {
    console.error("Admin UID mismatch. Access denied.");

    currentUser = null;
    dashboardStarted = false;

    stopListeners();

    alert("This account is not authorized to access the admin dashboard.");

    try {
      await signOut(auth);
    } catch (error) {
      console.error("Sign out failed:", error);
    }

    window.location.replace(LOGIN_PAGE);
    return;
  }

  if (dashboardStarted) return;

  dashboardStarted = true;

  try {
    await initializeDashboard(user);
  } catch (error) {
    dashboardStarted = false;

    console.error(
      "Dashboard initialization failed:",
      error
    );

    showMessage(getErrorMessage(error));
  }
});

$("logoutBtn")?.addEventListener("click", async () => {
  if (!confirm("Are you sure you want to log out?")) {
    return;
  }

  try {
    stopListeners();
    dashboardStarted = false;

    await signOut(auth);

    window.location.replace(LOGIN_PAGE);
  } catch (error) {
    showMessage(getErrorMessage(error));
  }
});

$("resetPasswordBtn")?.addEventListener("click", async () => {
  const email = auth.currentUser?.email;

  if (!email) {
    showMessage("No email address is associated with this account.");
    return;
  }

  try {
    await sendPasswordResetEmail(auth, email);

    showMessage(
      "Password reset email sent to " + email
    );
  } catch (error) {
    showMessage(getErrorMessage(error));
  }
});

// ==========================================
// 10. FIRESTORE REAL-TIME LISTENERS
// ==========================================

function startCollectionListeners() {
  stopListeners();

  const collections = [
    { name: "blogs", key: "blogs" },
    { name: "posts", key: "posts" },
    { name: "projects", key: "projects" },
    { name: "portfolioMessages", key: "messages" }
  ];

  collections.forEach(({ name, key }) => {
    const unsubscribe = onSnapshot(
      collection(db, name),

      (snapshot) => {
        records[key] = snapshot.docs.map((item) => ({
          id: item.id,
          ...item.data()
        }));

        renderCollection(key);
        updateStatistics();
        renderRecentActivity();
      },

      (error) => {
        console.error(
          `Error loading ${name}:`,
          error
        );

        const table = $(`${key}Table`);

        if (table) {
          table.innerHTML = `
            <tr>
              <td colspan="6">
                ${escapeHTML(getErrorMessage(error))}
              </td>
            </tr>
          `;
        }
      }
    );

    listeners.push(unsubscribe);
  });
}

function updateStatistics() {
  if ($("totalBlogs")) {
    $("totalBlogs").textContent = records.blogs.length;
  }

  if ($("totalPosts")) {
    $("totalPosts").textContent = records.posts.length;
  }

  if ($("totalProjects")) {
    $("totalProjects").textContent = records.projects.length;
  }

  if ($("totalMessages")) {
    $("totalMessages").textContent = records.messages.length;
  }
}

// ==========================================
// 11. RENDER TABLES
// ==========================================

function renderCollection(type) {
  if (type === "blogs" || type === "posts") {
    renderContentTable(type);
  }

  if (type === "projects") {
    renderProjectsTable();
  }

  if (type === "messages") {
    renderMessagesTable();
  }
}

function attachImageFallbacks(container) {
  container.querySelectorAll("img.image-preview").forEach((img) => {
    img.addEventListener("error", () => {
      const placeholder = document.createElement("div");

      placeholder.className = "image-placeholder";
      placeholder.textContent = "Image could not be loaded";

      img.replaceWith(placeholder);
    }, { once: true });
  });
}

function renderContentTable(type) {
  const tbody = $(`${type}Table`);

  if (!tbody) return;

  const items = records[type];

  if (!items.length) {
    tbody.innerHTML = `
      <tr>
        <td colspan="4">No ${type} available.</td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = items.map((item) => `
    <tr>
      <td>
        <div class="item-with-image">
          ${renderImageHTML(item.image, item.title || "Image")}
          <span>${escapeHTML(item.title || "")}</span>
        </div>
      </td>

      <td>${escapeHTML(item.category || "General")}</td>

      <td>${escapeHTML(formatDate(item.createdAt))}</td>

      <td>
        <button class="btn"
          data-edit="${type}"
          data-id="${escapeHTML(item.id)}">
          <i class="fa-solid fa-pen"></i> Edit
        </button>

        <button class="btn btn-danger"
          data-delete="${type}"
          data-id="${escapeHTML(item.id)}">
          <i class="fa-solid fa-trash"></i> Delete
        </button>
      </td>
    </tr>
  `).join("");

  attachImageFallbacks(tbody);
}

function renderProjectsTable() {
  const tbody = $("projectsTable");

  if (!tbody) return;

  if (!records.projects.length) {
    tbody.innerHTML = `
      <tr>
        <td colspan="4">No projects available.</td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = records.projects.map((item) => {
    const url = safeExternalURL(item.link || "");

    return `
      <tr>
        <td>
          <div class="item-with-image">
            ${renderImageHTML(item.image, item.title || "Project")}
            <span>${escapeHTML(item.title || "")}</span>
          </div>
        </td>

        <td>${escapeHTML(item.category || "General")}</td>

        <td>
          ${
            url
              ? `<a href="${escapeHTML(url)}"
                   target="_blank"
                   rel="noopener noreferrer">
                   Open project
                 </a>`
              : "—"
          }
        </td>

        <td>
          <button class="btn"
            data-edit="projects"
            data-id="${escapeHTML(item.id)}">
            <i class="fa-solid fa-pen"></i> Edit
          </button>

          <button class="btn btn-danger"
            data-delete="projects"
            data-id="${escapeHTML(item.id)}">
            <i class="fa-solid fa-trash"></i> Delete
          </button>
        </td>
      </tr>
    `;
  }).join("");

  attachImageFallbacks(tbody);
}

function renderMessagesTable() {
  const tbody = $("messagesTable");

  if (!tbody) return;

  if (!records.messages.length) {
    tbody.innerHTML = `
      <tr>
        <td colspan="6">No contact messages available.</td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = records.messages.map((item) => `
    <tr>
      <td>${escapeHTML(item.name || "")}</td>

      <td>${escapeHTML(item.email || "")}</td>

      <td>${escapeHTML(item.phone || "—")}</td>

      <td>
        ${escapeHTML(item.message || item.content || "")}
      </td>

      <td>
        <span class="status">
          ${escapeHTML(item.status || "New")}
        </span>
      </td>

      <td>
        <button class="btn btn-success"
          data-message-status="${escapeHTML(item.id)}"
          data-status="${item.status === "Read" ? "New" : "Read"}">
          ${item.status === "Read" ? "Mark New" : "Mark Read"}
        </button>

        <button class="btn btn-danger"
          data-delete="messages"
          data-id="${escapeHTML(item.id)}">
          Delete
        </button>
      </td>
    </tr>
  `).join("");
}

// ==========================================
// 12. RECENT ACTIVITY
// ==========================================

function renderRecentActivity() {
  const container = $("recentActivity");

  if (!container) return;

  const activity = [
    ...records.blogs.map((item) => ({
      title: item.title,
      type: "Blog",
      date: item.createdAt
    })),

    ...records.posts.map((item) => ({
      title: item.title,
      type: "Post",
      date: item.createdAt
    })),

    ...records.projects.map((item) => ({
      title: item.title,
      type: "Project",
      date: item.createdAt
    }))
  ].sort((a, b) => {
    const timeA = a.date?.toMillis?.() || 0;
    const timeB = b.date?.toMillis?.() || 0;

    return timeB - timeA;
  }).slice(0, 5);

  if (!activity.length) {
    container.innerHTML = `
      <i class="fa-solid fa-chart-line"></i>
      <p>
        No recent activity. Add a blog, post, or project to get started.
      </p>
    `;
    return;
  }

  container.innerHTML = activity.map((item) => `
    <p style="padding:10px 0;border-bottom:1px solid var(--border)">
      <strong>${escapeHTML(item.type)}:</strong>

      ${escapeHTML(item.title || "")}

      <small style="color:var(--muted)">
        — ${escapeHTML(formatDate(item.date))}
      </small>
    </p>
  `).join("");
}

// ==========================================
// 13. IMAGE INPUT PREVIEWS
// ==========================================

const activePreviewURLs = new Map();

function revokeFormPreview(type) {
  const url = activePreviewURLs.get(type);

  if (!url) return;

  URL.revokeObjectURL(url);
  activePreviewURLs.delete(type);
}

Object.entries(formSettings).forEach(([type, config]) => {
  $(config.image)?.addEventListener("change", (event) => {
    const file = event.target.files?.[0];

    if (!file) {
      revokeFormPreview(type);

      const id = $(config.id)?.value;

      const item = records[type].find(
        (record) => record.id === id
      );

      showFormImagePreview(type, item?.image || "");
      return;
    }

    if (!file.type.startsWith("image/")) {
      showMessage("Choose an image file.");

      event.target.value = "";
      revokeFormPreview(type);

      showFormImagePreview(type, "");
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      showMessage("The image must be 5 MB or smaller.");

      event.target.value = "";
      revokeFormPreview(type);

      showFormImagePreview(type, "");
      return;
    }

    revokeFormPreview(type);

    const localURL = URL.createObjectURL(file);
    activePreviewURLs.set(type, localURL);

    showFormImagePreview(type, localURL);

    const preview = $(`${type}ImagePreviewWrap`)
      ?.querySelector("img");

    if (preview) {
      const releasePreview = () => {
        if (activePreviewURLs.get(type) === localURL) {
          revokeFormPreview(type);
        }
      };

      preview.addEventListener("load", releasePreview, { once: true });
      preview.addEventListener("error", releasePreview, { once: true });
    }
  });

  $(config.form)?.addEventListener("reset", () => {
    window.setTimeout(() => {
      revokeFormPreview(type);
      showFormImagePreview(type, "");

      if ($(config.id)) {
        $(config.id).value = "";
      }

      const label = {
        blogs: "Blog",
        posts: "Post",
        projects: "Project"
      }[type];

      if ($(config.button)) {
        $(config.button).innerHTML =
          `<i class="fa-solid fa-plus"></i> Save ${label}`;
      }
    }, 0);
  });
});

// ==========================================
// 14. RESET CONTENT FORMS
// ==========================================

function resetContentForm(type) {
  const config = formSettings[type];

  const form = $(config.form);

  if (!form) return;

  form.reset();

  if ($(config.id)) {
    $(config.id).value = "";
  }

  showFormImagePreview(type, "");

  const button = $(config.button);

  if (button) {
    const label = {
      blogs: "Blog",
      posts: "Post",
      projects: "Project"
    }[type];

    button.innerHTML =
      `<i class="fa-solid fa-plus"></i> Save ${label}`;
  }
}

// ==========================================
// 15. SAVE BLOGS, POSTS AND PROJECTS
// ==========================================

async function saveContent(type, event) {
  event.preventDefault();

  if (!currentUser || currentUser.uid !== ADMIN_UID) {
    showMessage("Sign in with the administrator account first.");
    return;
  }

  const config = formSettings[type];

  const button = $(config.button);

  if (!button || !$(config.form)) {
    showMessage(
      "The form or its submit button could not be found in the page."
    );
    return;
  }

  const originalHTML = button.innerHTML;

  const id = $(config.id).value.trim();
  const title = $(config.title).value.trim();
  const category = $(config.category).value.trim() || "General";
  const content = $(config.content).value.trim();
  const file = $(config.image).files?.[0];

  if (!title || !content) {
    showMessage("Enter both a title and content.");
    return;
  }

  setButtonLoading(button, true, originalHTML);

  try {
    let oldData = {};

    if (id) {
      const existing = records[type].find(
        (item) => item.id === id
      );

      if (!existing) {
        throw new Error(
          "This record is no longer available. Refresh the page."
        );
      }

      oldData = existing;
    }

    const imageURL = await uploadImage(
      file,
      config.folder,
      oldData.image || ""
    );

    const data = {
      title,
      category,
      [type === "projects" ? "description" : "content"]: content,
      image: imageURL,
      updatedAt: serverTimestamp()
    };

    if (type === "projects") {
      const link = $("projectLink")?.value.trim() || "";

      if (link && !safeExternalURL(link)) {
        throw new Error(
          "Project links must start with http:// or https://."
        );
      }

      data.link = link;
    }

    if (!id) {
      data.createdAt = serverTimestamp();
      data.createdBy = currentUser.uid;

      await addDoc(collection(db, type), data);

      showMessage(`${type.slice(0, -1)} added successfully.`);
    } else {
      await updateDoc(
        doc(db, type, id),
        data
      );

      let cleanupWarning = "";

      if (file && oldData.image) {
        try {
          await deleteOldImage(oldData.image);
        } catch (error) {
          console.error("Could not remove the replaced image:", error);
          cleanupWarning =
            "The record was updated, but its previous image could not be removed from Storage.";
        }
      }

      showMessage(
        cleanupWarning ||
        `${type.slice(0, -1)} updated successfully.`
      );
    }

    resetContentForm(type);

  } catch (error) {
    showMessage(getErrorMessage(error));

  } finally {
    button.disabled = false;

    if (!$(config.id)?.value) {
      const label = {
        blogs: "Blog",
        posts: "Post",
        projects: "Project"
      }[type];

      button.innerHTML =
        `<i class="fa-solid fa-plus"></i> Save ${label}`;
    }
  }
}

$("blogForm")?.addEventListener("submit", (event) => {
  saveContent("blogs", event);
});

$("postForm")?.addEventListener("submit", (event) => {
  saveContent("posts", event);
});

$("projectForm")?.addEventListener("submit", (event) => {
  saveContent("projects", event);
});

// ==========================================
// 16. EDIT CONTENT
// ==========================================

function editContent(type, id) {
  const item = records[type].find(
    (record) => record.id === id
  );

  if (!item) return;

  const config = formSettings[type];

  $(config.id).value = item.id;
  $(config.title).value = item.title || "";
  $(config.category).value = item.category || "";

  $(config.content).value =
    item[type === "projects" ? "description" : "content"] || "";

  if (type === "projects" && $("projectLink")) {
    $("projectLink").value = item.link || "";
  }

  if ($(config.image)) {
    $(config.image).value = "";
  }

  showFormImagePreview(type, item.image || "");

  const button = $(config.button);

  if (button) {
    const label = {
      blogs: "Blog",
      posts: "Post",
      projects: "Project"
    }[type];

    button.innerHTML =
      `<i class="fa-solid fa-floppy-disk"></i> Update ${label}`;
  }

  showPage(type);

  $(config.form)?.scrollIntoView({
    behavior: "smooth"
  });
}

// ==========================================
// 17. DELETE CONTENT AND MESSAGES
// ==========================================

async function deleteRecord(type, id) {
  if (!currentUser || currentUser.uid !== ADMIN_UID) {
    showMessage("You are not allowed to delete records.");
    return;
  }

  const collectionName =
    type === "messages"
      ? "portfolioMessages"
      : type;

  const item = records[type].find(
    (record) => record.id === id
  );

  if (!item) return;

  if (!confirm("Are you sure you want to delete this record?")) {
    return;
  }

  try {
    await deleteDoc(
      doc(db, collectionName, id)
    );

    if (type !== "messages" && item.image) {
      try {
        await deleteOldImage(item.image);
      } catch (error) {
        console.error("Record deleted, but image cleanup failed:", error);
        showMessage(
          "The record was deleted, but its image could not be removed from Storage: " +
          getErrorMessage(error)
        );
        return;
      }
    }

    showMessage("Record deleted successfully.");

  } catch (error) {
    showMessage(getErrorMessage(error));
  }
}

document.addEventListener("click", async (event) => {
  const editButton = event.target.closest("[data-edit]");

  if (editButton) {
    editContent(
      editButton.dataset.edit,
      editButton.dataset.id
    );

    return;
  }

  const deleteButton = event.target.closest("[data-delete]");

  if (deleteButton) {
    await deleteRecord(
      deleteButton.dataset.delete,
      deleteButton.dataset.id
    );

    return;
  }

  const statusButton = event.target.closest(
    "[data-message-status]"
  );

  if (statusButton) {
    if (!currentUser || currentUser.uid !== ADMIN_UID) {
      showMessage("You are not allowed to change message status.");
      return;
    }

    try {
      await updateDoc(
        doc(
          db,
          "portfolioMessages",
          statusButton.dataset.messageStatus
        ),
        {
          status: statusButton.dataset.status,
          updatedAt: serverTimestamp()
        }
      );

      showMessage("Message status updated.");

    } catch (error) {
      showMessage(getErrorMessage(error));
    }
  }
});

// ==========================================
// 18. PROFILE
// ==========================================

async function loadProfile() {
  if (!currentUser) return;

  try {
    const profileRef = doc(
      db,
      "dashboardProfile",
      currentUser.uid
    );

    const snapshot = await getDoc(profileRef);

    if (!snapshot.exists()) return;

    const profile = snapshot.data();

    if ($("profileName")) {
      $("profileName").value =
        profile.name || "Sophie Uwera";
    }

    if ($("profileEmail")) {
      $("profileEmail").value =
        profile.email || currentUser.email || "";
    }

    if ($("profilePhone")) {
      $("profilePhone").value = profile.phone || "";
    }

    if ($("profileTitle")) {
      $("profileTitle").value = profile.title || "";
    }

    if ($("profileBio")) {
      $("profileBio").value = profile.bio || "";
    }

  } catch (error) {
    console.error("Profile loading error:", error);
  }
}

$("profileForm")?.addEventListener("submit", async (event) => {
  event.preventDefault();

  if (!currentUser || currentUser.uid !== ADMIN_UID) {
    showMessage("Sign in with the administrator account first.");
    return;
  }

  const form = $("profileForm");

  const button = form.querySelector('[type="submit"]');

  const originalHTML =
    button?.innerHTML || "Save Profile";

  setButtonLoading(button, true, originalHTML);

  try {
    const data = {
      name: $("profileName")?.value.trim() || "",
      email: currentUser.email || "",
      phone: $("profilePhone")?.value.trim() || "",
      title: $("profileTitle")?.value.trim() || "",
      bio: $("profileBio")?.value.trim() || "",
      updatedAt: serverTimestamp()
    };

    await setDoc(
      doc(db, "dashboardProfile", currentUser.uid),
      data,
      { merge: true }
    );

    if ($("adminName")) {
      $("adminName").textContent = data.name || "Administrator";
    }

    if ($("adminAvatar")) {
      $("adminAvatar").textContent =
        (data.name || "S").trim().charAt(0).toUpperCase();
    }

    if ($("profileDisplayName")) {
      $("profileDisplayName").textContent = data.name || "Sophie Uwera";
    }

    showMessage("Profile saved successfully.");

  } catch (error) {
    showMessage(getErrorMessage(error));

  } finally {
    if (button) {
      button.disabled = false;
      button.innerHTML = originalHTML;
    }
  }
});

// ==========================================
// 19. STARTUP
// ==========================================

console.log("Dashboard JavaScript loaded.");
console.log("Waiting for Firebase Authentication...");