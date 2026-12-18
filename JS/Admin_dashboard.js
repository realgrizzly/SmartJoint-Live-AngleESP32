// Smart Joint Admin Dashboard: live physio count, device status and persistent system logs.
const dashboardDB = (typeof database !== "undefined") ? database : firebase.database();

const onlineUsersRef = dashboardDB.ref("onlineUsers");
const systemLogsRef = dashboardDB.ref("systemLogs");
const deviceStateRef = dashboardDB.ref("systemState/deviceOnline");

const physioCountEl = document.getElementById("activePhysiocount");
const deviceCountEl = document.getElementById("activeDevicecount");
const deviceStatusEl = document.getElementById("activeDeviceStatus");
const logListEl = document.getElementById("logList");

const LIVE_PATH = "patient/TEST/liveMeasurement";
const DEVICE_OFFLINE_MS = 5000;
let lastDeviceDataAt = 0;
let liveDeviceValid = false;
let previousDeviceOnline = null;
let logs = [];

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, c =>
        ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
}

function formatLogTime(timestamp) {
    if (!timestamp) return "กำลังบันทึกเวลา...";
    return new Date(timestamp).toLocaleString("th-TH", {
        day: "2-digit", month: "2-digit", year: "numeric",
        hour: "2-digit", minute: "2-digit", second: "2-digit"
    });
}

function renderLogs() {
    if (!logListEl) return;
    if (!logs.length) {
        logListEl.textContent = "ยังไม่มีบันทึกเหตุการณ์ในระบบ";
        return;
    }

    logListEl.innerHTML = logs.map(item => {
        const kind = item.kind || (
            item.type === "device_online" || item.type === "physio_login" ? "success" :
            item.type === "device_offline" || item.type === "physio_logout" ? "warning" : "info"
        );
        const color = kind === "success" ? "#16a34a" :
            kind === "warning" ? "#d97706" : "#475569";
        return `<div style="padding:7px 4px;border-bottom:1px solid #e5e7eb;">
            <span style="color:#64748b;">[${formatLogTime(item.timestamp)}]</span>
            <span style="color:${color};">${escapeHTML(item.message || "เหตุการณ์ในระบบ")}</span>
        </div>`;
    }).join("");
}

// Read persistent events from Firebase. Newest events are shown first.
systemLogsRef.limitToLast(50).on("value", snapshot => {
    logs = [];
    snapshot.forEach(child => {
        logs.push(child.val() || {});
    });
    logs.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
    renderLogs();
}, error => {
    console.error("System logs read failed:", error);
    if (logListEl) logListEl.textContent = "ไม่สามารถโหลด System Logs ได้: " + error.message;
});

// Count each physiotherapist UID once, even with multiple tabs/devices.
onlineUsersRef.on("value", snapshot => {
    let count = 0;
    if (snapshot.exists()) {
        snapshot.forEach(userSnapshot => {
            const connections = userSnapshot.val() || {};
            const isOnline = Object.values(connections).some(
                connection => connection && connection.status === "online"
            );
            if (isOnline) count++;
        });
    }
    if (physioCountEl) physioCountEl.textContent = `${count} คน`;
}, error => {
    console.error("Online users read failed:", error);
    if (physioCountEl) physioCountEl.textContent = "โหลดไม่ได้";
});

// Only write a device event when its online/offline state changes.
// A transaction prevents duplicate events when multiple admins open the dashboard.
async function recordDeviceStateChange(online) {
    try {
        const result = await deviceStateRef.transaction(current => {
            if (current && current.online === online) return; // no state change
            return {
                online,
                changedAt: firebase.database.ServerValue.TIMESTAMP
            };
        });

        if (result.committed) {
            const message = online
                ? "ตรวจพบอุปกรณ์ ESP32 — Sensor 1 และ Sensor 2 ออนไลน์"
                : "ไม่พบสัญญาณอุปกรณ์ ESP32 — Sensor 1 และ Sensor 2 ออฟไลน์";

            await systemLogsRef.push({
                type: online ? "device_online" : "device_offline",
                kind: online ? "success" : "warning",
                message,
                timestamp: firebase.database.ServerValue.TIMESTAMP
            });
        }
    } catch (error) {
        console.error("Device state log failed:", error);
    }
}

function updateDeviceCard() {
    const online = liveDeviceValid && lastDeviceDataAt > 0 &&
        Date.now() - lastDeviceDataAt <= DEVICE_OFFLINE_MS;

    if (deviceCountEl) deviceCountEl.textContent = online ? "2 ตัว" : "0 ตัว";
    if (deviceStatusEl) {
        deviceStatusEl.textContent = online ? "ออนไลน์ (Sensor 1 และ Sensor 2)" : "ออฟไลน์";
        deviceStatusEl.style.color = online ? "#16a34a" : "#64748b";
    }

    if (previousDeviceOnline === null || previousDeviceOnline !== online) {
        previousDeviceOnline = online;
        recordDeviceStateChange(online);
    }
}

const liveRef = dashboardDB.ref(LIVE_PATH);
liveRef.on("value", snapshot => {
    const data = snapshot.val();
    const s1 = data ? Number(data.sensor1) : NaN;
    const s2 = data ? Number(data.sensor2) : NaN;

    liveDeviceValid = !!data && Number.isFinite(s1) && Number.isFinite(s2);
    lastDeviceDataAt = liveDeviceValid ? Date.now() : 0;
    updateDeviceCard();
}, error => {
    console.error("Live device read failed:", error);
    liveDeviceValid = false;
    lastDeviceDataAt = 0;
    updateDeviceCard();
});

const freshnessTimer = setInterval(updateDeviceCard, 1000);

window.addEventListener("beforeunload", () => {
    onlineUsersRef.off();
    systemLogsRef.off();
    liveRef.off();
    clearInterval(freshnessTimer);
});
