// ========================================
// JOINT MOTION SYSTEM - ADMIN AUTH GUARD
// Uses the existing Realtime Database account structure: users/admin
// This matches the login flow in JS/Login.js.
// ========================================

(function () {
  const loginPage = "Login.html";

  function redirectToLogin() {
    sessionStorage.clear();
    window.location.replace(loginPage);
  }

  auth.onAuthStateChanged(async function (user) {
    if (!user) {
      redirectToLogin();
      return;
    }

    try {
      // Existing Login.js authenticates users using the email stored at users/admin.
      const snapshot = await database.ref("users/admin").once("value");
      const admin = snapshot.val();

      const sameAccount = admin && admin.email && user.email &&
        admin.email.toLowerCase() === user.email.toLowerCase();
      const isAdmin = admin && String(admin.role || "").toLowerCase() === "admin";

      if (!sameAccount || !isAdmin) {
        console.error("Admin verification failed: authenticated account does not match users/admin.", {
          authEmail: user.email || null,
          adminRecordFound: !!admin,
          adminEmailFound: !!(admin && admin.email),
          role: admin ? admin.role : null
        });
        await auth.signOut();
        redirectToLogin();
        return;
      }

      sessionStorage.setItem("isLoggedIn", "true");
      sessionStorage.setItem("userRole", "admin");
      sessionStorage.setItem("userName", admin.name || admin.username || "Admin");
      sessionStorage.setItem("userUid", user.uid);

      const subtitle = document.querySelector(".subtitle");
      if (subtitle) {
        subtitle.textContent = "ยินดีต้อนรับคุณ " +
          (admin.name || admin.username || "Admin") +
          " — จัดการข้อมูลและติดตามสถานะของระบบ";
      }

      document.body.style.visibility = "visible";
      console.log("Admin authentication successful (Realtime Database)");

    } catch (error) {
      console.error("Admin verification error:", error);
      alert("ไม่สามารถตรวจสอบสิทธิ์ Admin ได้ กรุณาตรวจสอบสิทธิ์อ่านข้อมูล users/admin ใน Realtime Database และลองเข้าสู่ระบบใหม่");
      await auth.signOut();
      redirectToLogin();
    }
  });
})();

// ========================================
// LOGOUT
// ========================================
async function logoutAdmin() {
  try {
    await auth.signOut();
    sessionStorage.clear();
    window.location.replace("Login.html");
  } catch (error) {
    console.error("Logout Error:", error);
    alert("ออกจากระบบไม่สำเร็จ");
  }
}
