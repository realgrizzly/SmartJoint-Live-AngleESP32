async function Logout() {
    const user = firebase.auth().currentUser;
    const uid = user ? user.uid : null;
    const role = sessionStorage.getItem("userRole");
    const name = sessionStorage.getItem("userName") || "ไม่ทราบชื่อ";
    const connectionId = sessionStorage.getItem("presenceConnectionId");

    try {
        // Record physio logout before clearing the session.
        if (role === "physio") {
            await firebase.database().ref("systemLogs").push({
                type: "physio_logout",
                kind: "warning",
                message: `นักกายภาพบำบัด ${name} ออกจากระบบ`,
                name,
                uid: uid || "",
                timestamp: firebase.database.ServerValue.TIMESTAMP
            });
        }

        // Remove only this browser session's presence record.
        if (uid && connectionId) {
            await firebase.database()
                .ref(`onlineUsers/${uid}/${connectionId}`)
                .remove();
        }

        await firebase.auth().signOut();
        sessionStorage.clear();
        localStorage.clear();

        alert("ออกจากระบบเรียบร้อย");
        window.location.href = "../../public/index.html";
    } catch (error) {
        console.error("Logout error:", error);
        alert("เกิดข้อผิดพลาดขณะออกจากระบบ: " + error.message);
    }
}
