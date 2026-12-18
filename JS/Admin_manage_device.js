// JOINT MOTION SYSTEM - Admin device management
// Device registry: devices/
// ESP32 live stream: patient/TEST/liveMeasurement
// The ESP32 currently sends sensor1, sensor2 and jointAngle continuously.

const tableBody = document.getElementById("table-device");
const deviceRef = firebase.database().ref("devices");
const liveRef = firebase.database().ref("patient/TEST/liveMeasurement");

const OFFLINE_AFTER_MS = 5000;
let lastLiveReceivedAt = 0;
let latestLiveData = null;
let statusTimer = null;
let deviceRows = [];

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, (char) => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[char]);
}

function getSensorNumber(deviceData) {
    // The current registered devices are named "Sensor IMU #1" and "MPU6050 #2".
    // Optional sensorNumber can be used for future devices without relying on names.
    if (Number(deviceData.sensorNumber) === 1 || Number(deviceData.sensorNumber) === 2) {
        return Number(deviceData.sensorNumber);
    }

    const name = String(deviceData.deviceName || "");
    if (/#\s*1\b|sensor\s*1\b/i.test(name)) return 1;
    if (/#\s*2\b|sensor\s*2\b/i.test(name)) return 2;
    return null;
}

function isLiveDataFresh() {
    return lastLiveReceivedAt > 0 &&
        (Date.now() - lastLiveReceivedAt) <= OFFLINE_AFTER_MS;
}

function getDeviceStatus(deviceData) {
    const sensorNumber = getSensorNumber(deviceData);

    // When the device row represents one of the two MPU6050 sensors,
    // use the actual ESP32 stream as the source of truth.
    if (sensorNumber && isLiveDataFresh() && latestLiveData) {
        const field = sensorNumber === 1 ? "sensor1" : "sensor2";
        const value = Number(latestLiveData[field]);
        if (Number.isFinite(value)) {
            return { text: "● ออนไลน์ (พร้อมใช้งาน)", color: "#2ecc71" };
        }
        return { text: "○ ออฟไลน์", color: "#95a5a6" };
    }

    // Keep existing manually managed statuses for devices not mapped to the ESP32 stream.
    if (deviceData.status === "maintenance") {
        return { text: "🔧 ซ่อมบำรุง", color: "#e67e22" };
    }
    if (deviceData.status === "online") {
        return { text: "● ออนไลน์ (พร้อมใช้งาน)", color: "#2ecc71" };
    }
    return { text: "○ ออฟไลน์", color: "#95a5a6" };
}

function formatLastConnected(deviceData) {
    const sensorNumber = getSensorNumber(deviceData);
    if (sensorNumber && lastLiveReceivedAt > 0) {
        return new Date(lastLiveReceivedAt).toLocaleString("th-TH");
    }
    return deviceData.lastConnected || "-";
}

function renderDevices(snapshot) {
    if (!tableBody) return;

    deviceRows = [];
    tableBody.innerHTML = "";

    if (!snapshot.exists()) {
        tableBody.innerHTML =
            '<tr><td colspan="6" style="text-align:center;">ไม่พบข้อมูลอุปกรณ์ในระบบ</td></tr>';
        return;
    }

    let count = 1;
    snapshot.forEach((childSnapshot) => {
        const deviceData = childSnapshot.val() || {};
        const deviceKey = childSnapshot.key;
        const displayId = String(count).padStart(2, "0");
        const status = getDeviceStatus(deviceData);

        const row = document.createElement("tr");
        row.dataset.deviceKey = deviceKey;
        row.innerHTML = `
            <td>${displayId}</td>
            <td>${escapeHTML(deviceData.deviceName || "-")}</td>
            <td class="device-status" style="color:${status.color};font-weight:bold;">${status.text}</td>
            <td style="${Number(deviceData.battery) <= 20 && deviceData.battery !== undefined
                ? "color:#e74c3c;font-weight:bold;" : "color:black;"}">${escapeHTML(
                    deviceData.battery !== undefined ? deviceData.battery : "-"
                )}</td>
            <td class="device-last-connected">${escapeHTML(formatLastConnected(deviceData))}</td>
            <td>
                <div style="display:flex;flex-direction:column;gap:5px;padding:5px;align-items:center;">
                    <button onclick="viewDevice('${escapeHTML(deviceKey)}')" style="background-color:#3498db;color:white;border:solid 2px black;padding:2px 10px;cursor:pointer;width:100px;">ดูรายละเอียด</button>
                    <button onclick="editDevice('${escapeHTML(deviceKey)}')" style="background-color:#f39c12;color:white;border:solid 2px black;padding:2px 10px;cursor:pointer;width:100px;">แก้ไข</button>
                    <button onclick="deleteDevice('${escapeHTML(deviceKey)}', '${escapeHTML(deviceData.deviceName || "")}')" style="background-color:#e74c3c;color:white;border:solid 2px black;padding:2px 10px;cursor:pointer;width:100px;">ลบ</button>
                </div>
            </td>
        `;
        tableBody.appendChild(row);
        deviceRows.push({ row, deviceData });
        count++;
    });
}

function refreshDeviceStatuses() {
    deviceRows.forEach(({ row, deviceData }) => {
        const statusCell = row.querySelector(".device-status");
        const lastConnectedCell = row.querySelector(".device-last-connected");
        const status = getDeviceStatus(deviceData);

        if (statusCell) {
            statusCell.textContent = status.text;
            statusCell.style.color = status.color;
        }
        if (lastConnectedCell) {
            lastConnectedCell.textContent = formatLastConnected(deviceData);
        }
    });
}

// Load the registered device list in real time.
deviceRef.on("value", renderDevices, (error) => {
    console.error("Firebase Device Error:", error);
    if (tableBody) {
        tableBody.innerHTML =
            '<tr><td colspan="6" style="text-align:center;color:#e74c3c;">โหลดข้อมูลอุปกรณ์ไม่สำเร็จ</td></tr>';
    }
});

// Listen to the same live data path used by the physiotherapist measurement page.
// Every new ESP32 update refreshes the local last-seen time.
liveRef.on("value", (snapshot) => {
    const data = snapshot.val();

    if (!data ||
        !Number.isFinite(Number(data.sensor1)) ||
        !Number.isFinite(Number(data.sensor2))) {
        latestLiveData = null;
        lastLiveReceivedAt = 0;
        refreshDeviceStatuses();
        return;
    }

    latestLiveData = data;
    lastLiveReceivedAt = Date.now();
    refreshDeviceStatuses();
}, (error) => {
    console.error("Firebase live device status error:", error);
    latestLiveData = null;
    lastLiveReceivedAt = 0;
    refreshDeviceStatuses();
});

// If ESP32 stops sending (e.g. power/USB/Wi-Fi disconnected),
// mark the two sensor rows Offline after five seconds.
statusTimer = window.setInterval(refreshDeviceStatuses, 1000);

window.addEventListener("beforeunload", () => {
    deviceRef.off();
    liveRef.off();
    if (statusTimer) window.clearInterval(statusTimer);
});

// Delete device
function deleteDevice(id, name) {
    if (confirm(`คุณต้องการลบอุปกรณ์ ${name} ออกจากระบบใช่หรือไม่?`)) {
        firebase.database().ref("devices/" + id).remove()
            .then(() => alert("ลบอุปกรณ์สำเร็จ!"))
            .catch((err) => alert("ลบไม่สำเร็จ: " + err.message));
    }
}

// Navigate to add device page
function addDevice() {
    location.href = "../AdminMenu2/Admin_menu2_adddevice.html";
}

// Edit device
function editDevice(id) {
    window.location.href = `admin_editdevice.html?id=${encodeURIComponent(id)}`;
}

// View device details
function viewDevice(id) {
    window.location.href = `admin_viewdevice.html?id=${encodeURIComponent(id)}`;
}
