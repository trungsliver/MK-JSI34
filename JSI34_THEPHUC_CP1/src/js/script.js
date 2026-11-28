import { initializeApp } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js";
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";
import {
  getFirestore,
  doc,
  getDoc,
  setDoc,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";
import {
  getStorage,
  ref,
  uploadBytes,
  getDownloadURL
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-storage.js";
import { firebaseConfig } from "./firebase-config.js";

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const storage = getStorage(app);
const googleProvider = new GoogleAuthProvider();

// DOM elements
const btnGoogleLogin = document.getElementById("btn-google-login");
const btnLogout = document.getElementById("btn-logout");
const statusMsg = document.getElementById("status-msg");
const emailAuthSection = document.getElementById("email-auth-section");
const emailAuthForm = document.getElementById("email-auth-form");
const authEmailInput = document.getElementById("auth-email");
const authPasswordInput = document.getElementById("auth-password");
const btnCreateAccount = document.getElementById("btn-create-account");
const profileSection = document.getElementById("profile-section");

const avatarPreview = document.getElementById("avatar-preview");
const avatarInput = document.getElementById("avatar-input");
const btnUploadAvatar = document.getElementById("btn-upload-avatar");

const profileForm = document.getElementById("profile-form");
const fullNameInput = document.getElementById("full-name");
const roleTitleInput = document.getElementById("role-title");
const emailInput = document.getElementById("email");
const phoneInput = document.getElementById("phone");
const addressInput = document.getElementById("address");
const bioInput = document.getElementById("bio");
const btnSaveProfile = document.getElementById("btn-save-profile");

let currentUser = null;
let selectedFile = null;
let currentAvatarUrl = "";

function setStatus(text) {
  statusMsg.textContent = text;
}

// 2. Đăng nhập Google
btnGoogleLogin.addEventListener("click", async () => {
  try {
    setStatus("Đang mở cửa sổ đăng nhập Google...");
    await signInWithPopup(auth, googleProvider);
  } catch (err) {
    console.error(err);
    setStatus("Lỗi đăng nhập Google: " + err.message);
  }
});

emailAuthForm.addEventListener("submit", async (e) => {
  e.preventDefault();

  try {
    setStatus("Đang đăng nhập...");
    await signInWithEmailAndPassword(
      auth,
      authEmailInput.value.trim(),
      authPasswordInput.value
    );
  } catch (err) {
    console.error(err);
    setStatus("Lỗi đăng nhập email: " + err.message);
  }
});

btnCreateAccount.addEventListener("click", async () => {
  try {
    setStatus("Đang tạo tài khoản...");
    await createUserWithEmailAndPassword(
      auth,
      authEmailInput.value.trim(),
      authPasswordInput.value
    );
  } catch (err) {
    console.error(err);
    setStatus("Lỗi tạo tài khoản: " + err.message);
  }
});

// Đăng xuất
btnLogout.addEventListener("click", async () => {
  try {
    await signOut(auth);
    selectedFile = null;
    currentAvatarUrl = "";
    btnUploadAvatar.disabled = true;
    setStatus("Đã đăng xuất.");
  } catch (err) {
    console.error(err);
    setStatus("Lỗi đăng xuất: " + err.message);
  }
});

// 3. Theo dõi trạng thái đăng nhập & tải dữ liệu Firestore
onAuthStateChanged(auth, async (user) => {
  currentUser = user;

  if (!user) {
    btnGoogleLogin.classList.remove("hidden");
    btnLogout.classList.add("hidden");
    emailAuthSection.classList.remove("hidden");
    profileSection.classList.add("hidden");
    setStatus("Bạn chưa đăng nhập. Chọn Google hoặc đăng nhập bằng email và mật khẩu.");
    return;
  }

  btnGoogleLogin.classList.add("hidden");
  btnLogout.classList.remove("hidden");
  emailAuthSection.classList.add("hidden");
  profileSection.classList.remove("hidden");
  emailInput.value = user.email || "";

  await loadUserProfile(user);
});

async function loadUserProfile(user) {
  try {
    setStatus("Đang tải thông tin profile từ Firestore...");
    const userDocRef = doc(db, "users", user.uid);
    const snap = await getDoc(userDocRef);

    if (snap.exists()) {
      const data = snap.data();
      fullNameInput.value = data.fullName || user.displayName || "";
      roleTitleInput.value = data.roleTitle || "";
      phoneInput.value = data.phone || "";
      addressInput.value = data.address || "";
      bioInput.value = data.bio || "";
      currentAvatarUrl = data.avatarUrl || user.photoURL || "";
    } else {
      fullNameInput.value = user.displayName || "";
      roleTitleInput.value = "";
      phoneInput.value = "";
      addressInput.value = "";
      bioInput.value = "";
      currentAvatarUrl = user.photoURL || "";
    }

    if (currentAvatarUrl) {
      avatarPreview.src = currentAvatarUrl;
    }

    setStatus(`Đã đăng nhập: ${user.displayName || user.email}`);
  } catch (err) {
    console.error(err);
    setStatus("Không thể tải profile (kiểm tra Firestore Rules): " + err.message);
  }
}

// 4. Chọn ảnh & upload lên Firebase Storage
avatarInput.addEventListener("change", (e) => {
  const file = e.target.files[0];
  if (!file) return;

  if (!file.type.startsWith("image/")) {
    setStatus("Vui lòng chọn đúng file hình ảnh.");
    return;
  }

  selectedFile = file;
  avatarPreview.src = URL.createObjectURL(file); // Xem trước tạm thời
  btnUploadAvatar.disabled = false;
  setStatus(`Đã chọn ảnh: ${file.name}. Nhấn 'Tải ảnh lên Storage' để lưu.`);
});

btnUploadAvatar.addEventListener("click", async () => {
  if (!currentUser || !selectedFile) return;

  try {
    btnUploadAvatar.disabled = true;
    setStatus("Đang tải ảnh lên Firebase Storage...");

    const safeName = `${Date.now()}_${selectedFile.name.replace(/\s+/g, "_")}`;
    const storageRef = ref(storage, `avatars/${currentUser.uid}/${safeName}`);

    await uploadBytes(storageRef, selectedFile);
    const downloadUrl = await getDownloadURL(storageRef);

    currentAvatarUrl = downloadUrl;
    avatarPreview.src = downloadUrl;

    // Lưu luôn avatarUrl vào Firestore document của user
    await setDoc(
      doc(db, "users", currentUser.uid),
      {
        avatarUrl: downloadUrl,
        updatedAt: serverTimestamp()
      },
      { merge: true }
    );

    selectedFile = null;
    avatarInput.value = "";
    setStatus("Tải ảnh lên Storage và cập nhật avatar thành công!");
  } catch (err) {
    console.error(err);
    btnUploadAvatar.disabled = false;
    setStatus("Lỗi upload ảnh (kiểm tra Storage Rules): " + err.message);
  }
});

// 5. Lưu thông tin Profile vào Cloud Firestore
profileForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!currentUser) return;

  try {
    btnSaveProfile.disabled = true;
    setStatus("Đang lưu profile lên Firestore...");

    const profileData = {
      uid: currentUser.uid,
      email: currentUser.email,
      fullName: fullNameInput.value.trim(),
      roleTitle: roleTitleInput.value.trim(),
      phone: phoneInput.value.trim(),
      address: addressInput.value.trim(),
      bio: bioInput.value.trim(),
      avatarUrl: currentAvatarUrl || currentUser.photoURL || "",
      updatedAt: serverTimestamp()
    };

    await setDoc(doc(db, "users", currentUser.uid), profileData, { merge: true });
    setStatus("Đã lưu thông tin Profile vào Firestore thành công!");
  } catch (err) {
    console.error(err);
    setStatus("Lỗi lưu Firestore: " + err.message);
  } finally {
    btnSaveProfile.disabled = false;
  }
});