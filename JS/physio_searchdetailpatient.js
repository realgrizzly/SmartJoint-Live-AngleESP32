/* JOINT MOTION SYSTEM - ESP32 live measurement
 * Reads actual MPU6050 values sent by ESP32 to:
 * patient/TEST/liveMeasurement
 * Fields: sensor1, sensor2, jointAngle
 * The Start/Stop button controls browser-side session capture.
 * ESP32 currently streams continuously; this page does not command the device.
 */

const params = new URLSearchParams(window.location.search);
const patientKey = params.get("id");
const HISTORY_CHILD = "treatmentHistory";
const DEVICE_LIVE_PATH = "patient/TEST/liveMeasurement"; // ESP32 test path
const OFFLINE_AFTER_MS = 5000;

let patientData = {};
let isMeasuring = false;
let chartInstance = null;
let startedAt = null;
let elapsedSeconds = 0;
let currentAngle = 0;
let sensor1Angle = 0;
let sensor2Angle = 0;
let minAngle = null;
let maxAngle = null;
let angleSamples = [];
let lastDataReceivedAt = 0;
let lastSampleAt = 0;
let statusTimer = null;
let liveRef = null;

const $ = (id) => document.getElementById(id);
const db = () => (typeof database !== "undefined" ? database : firebase.database());

function setText(id, value) {
  const element = $(id);
  if (element) element.textContent = value;
}

function setOneSensorStatus(id, online) {
  const element = $(id);
  if (!element) return;
  element.textContent = online ? "ออนไลน์" : "ออฟไลน์";
  element.classList.toggle("status-offline", !online);
  element.classList.toggle("status-online", online);
}

function setSensorStatus(online) {
  // The current ESP32 payload contains no per-sensor health flags.
  // Both are shown online while fresh paired sensor data is arriving.
  setOneSensorStatus("status-s1", online);
  setOneSensorStatus("status-s2", online);
}

function updateAngleDisplay() {
  setText("current-angle", `${Number(currentAngle).toFixed(2)}°`);
  setText("max-angle", maxAngle === null ? "0°" : `${maxAngle.toFixed(2)}°`);
  setText("min-angle", minAngle === null ? "0°" : `${minAngle.toFixed(2)}°`);
}

function initChart() {
  const canvas = $("treatmentChart");
  if (!canvas || typeof Chart === "undefined") return;

  chartInstance = new Chart(canvas.getContext("2d"), {
    type: "line",
    data: {
      labels: [],
      datasets: [{
        label: "มุมข้อจาก MPU6050 (ESP32)",
        data: [],
        borderColor: "#2563eb",
        backgroundColor: "rgba(37, 99, 235, 0.10)",
        borderWidth: 2.5,
        pointRadius: 0,
        pointHoverRadius: 4,
        fill: true,
        tension: 0.2
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      scales: {
        x: { title: { display: true, text: "เวลาที่วัด (วินาที)" } },
        y: { min: 0, max: 180, title: { display: true, text: "องศา (°)" } }
      },
      plugins: {
        tooltip: { callbacks: { label: (context) => ` ${Number(context.parsed.y).toFixed(2)}°` } }
      }
    }
  });
}

function updateChart() {
  if (!chartInstance) return;
  chartInstance.data.labels = angleSamples.map((point) => point.elapsedSeconds.toFixed(1));
  chartInstance.data.datasets[0].data = angleSamples.map((point) => point.angle);
  chartInstance.update("none");
}

function clearSessionValues() {
  elapsedSeconds = 0;
  currentAngle = 0;
  sensor1Angle = 0;
  sensor2Angle = 0;
  minAngle = null;
  maxAngle = null;
  angleSamples = [];
  lastSampleAt = 0;
  updateAngleDisplay();
  updateChart();
}

function setMeasureButton(active) {
  const button = $("btn-toggle-measure");
  if (!button) return;
  button.classList.toggle("btn-measure-active", active);
  button.classList.toggle("btn-measure-idle", !active);
  button.textContent = active ? "หยุดวัด" : "เริ่มวัด";
}

function getMeasurementType() {
  return patientData.measurementType || "ไม่ระบุ";
}

function getLocalDateTime() {
  const now = new Date();
  const pad = (number) => String(number).padStart(2, "0");
  return {
    date: `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`,
    time: `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`,
    timestamp: now.getTime()
  };
}

function recordLiveSample() {
  if (!isMeasuring) return;
  const now = Date.now();
  if (now - lastSampleAt < 150) return;
  lastSampleAt = now;

  elapsedSeconds = (now - startedAt) / 1000;
  minAngle = minAngle === null ? currentAngle : Math.min(minAngle, currentAngle);
  maxAngle = maxAngle === null ? currentAngle : Math.max(maxAngle, currentAngle);
  angleSamples.push({
    elapsedSeconds: Number(elapsedSeconds.toFixed(2)),
    angle: Number(currentAngle.toFixed(2)),
    sensor1: Number(sensor1Angle.toFixed(2)),
    sensor2: Number(sensor2Angle.toFixed(2)),
    timestamp: now
  });
  if (angleSamples.length > 1800) angleSamples.shift();
  updateAngleDisplay();
  updateChart();
}

function handleLiveData(snapshot) {
  const data = snapshot.val();
  if (!data || !Number.isFinite(Number(data.jointAngle))) {
    lastDataReceivedAt = 0;
    setSensorStatus(false);
    return;
  }

  sensor1Angle = Number(data.sensor1 ?? 0);
  sensor2Angle = Number(data.sensor2 ?? 0);
  currentAngle = Number(data.jointAngle);
  lastDataReceivedAt = Date.now();
  setSensorStatus(true);

  // Keep receiving data for device-online status, but do not update
  // the measurement display or chart until the user presses Start.
  if (isMeasuring) {
    setText("current-angle", `${currentAngle.toFixed(2)}°`);
    recordLiveSample();
  }
}

function subscribeToDevice() {
  if (liveRef) liveRef.off();
  liveRef = db().ref(DEVICE_LIVE_PATH);
  liveRef.on("value", handleLiveData, (error) => {
    console.error("อ่านข้อมูล ESP32 ไม่สำเร็จ:", error);
    setSensorStatus(false);
  });

  statusTimer = window.setInterval(() => {
    const online = lastDataReceivedAt > 0 && (Date.now() - lastDataReceivedAt) <= OFFLINE_AFTER_MS;
    setSensorStatus(online);
  }, 1000);
}

function startMeasurement() {
  if (isMeasuring) return;
  const online = lastDataReceivedAt > 0 && (Date.now() - lastDataReceivedAt) <= OFFLINE_AFTER_MS;
  if (!online) {
    alert("ยังไม่ได้รับข้อมูลจาก ESP32 กรุณาตรวจสอบว่า ESP32 เปิดอยู่และส่งข้อมูลเข้า Firebase");
    return;
  }
  if (angleSamples.length === 0) clearSessionValues();
  isMeasuring = true;
  startedAt = Date.now();
  lastSampleAt = 0;
  setMeasureButton(true);
  recordLiveSample();
}

function stopMeasurement() {
  if (!isMeasuring) return;
  isMeasuring = false;
  setMeasureButton(false);
  // Do not mark sensors offline: the ESP32 may still be streaming.
  const online = lastDataReceivedAt > 0 && (Date.now() - lastDataReceivedAt) <= OFFLINE_AFTER_MS;
  setSensorStatus(online);
}

async function saveTreatment() {
  if (isMeasuring) {
    alert("กรุณาหยุดวัดก่อนบันทึกข้อมูล");
    return;
  }
  if (angleSamples.length < 2 || maxAngle === null || minAngle === null) {
    alert("ยังไม่มีข้อมูลการวัด กรุณากดเริ่มวัดและรอรับข้อมูลจาก ESP32 ก่อน");
    return;
  }
  if (!patientKey) {
    alert("ไม่พบรหัสผู้ป่วยใน URL จึงไม่สามารถบันทึกประวัติได้");
    return;
  }

  const { date, time, timestamp } = getLocalDateTime();
  const averageAngle = angleSamples.reduce((sum, point) => sum + point.angle, 0) / angleSamples.length;
  const record = {
    date, time, timestamp,
    measurementType: getMeasurementType(),
    bodySide: patientData.bodySide || "ไม่ระบุ",
    posture: patientData.posture || "ไม่ระบุ",
    currentAngle: Number(currentAngle.toFixed(2)),
    maxAngle: Number(maxAngle.toFixed(2)),
    minAngle: Number(minAngle.toFixed(2)),
    averageAngle: Number(averageAngle.toFixed(2)),
    durationSeconds: Number(elapsedSeconds.toFixed(2)),
    angleSeries: angleSamples,
    sensorSource: "ESP32 / MPU6050",
    source: "hardware"
  };

  const button = $("btn-save-data");
  if (button) button.disabled = true;
  try {
    const newRecord = db().ref(`patient/${patientKey}/${HISTORY_CHILD}`).push();
    await newRecord.set(record);
    alert("บันทึกผลการวัดจาก ESP32 ลงประวัติการรักษาเรียบร้อยแล้ว");
  } catch (error) {
    console.error("บันทึกประวัติการรักษาไม่สำเร็จ:", error);
    alert(`บันทึกไม่สำเร็จ: ${error.message || "กรุณาตรวจสอบ Firebase Rules และการเชื่อมต่อ"}`);
  } finally {
    if (button) button.disabled = false;
  }
}

function resetMeasurement() {
  if (isMeasuring) {
    isMeasuring = false;
    setMeasureButton(false);
  }
  startedAt = null;
  clearSessionValues();
  alert("รีเซ็ตข้อมูลการวัดรอบปัจจุบันแล้ว (ไม่ลบประวัติที่บันทึกไว้)");
}

async function loadPatient() {
  if (!patientKey) {
    alert("ไม่พบรหัสผู้ป่วยใน URL");
    return;
  }
  try {
    const snapshot = await db().ref(`patient/${patientKey}`).once("value");
    if (!snapshot.exists()) {
      alert("ไม่พบข้อมูลผู้ป่วยในระบบ");
      return;
    }
    patientData = snapshot.val() || {};
    setText("lbl-name", patientData.name || "-");
    setText("lbl-patientId", patientData.patientId || "-");
    setText("lbl-gender", patientData.gender || "-");
    setText("lbl-measurementType", patientData.measurementType || "-");
    setText("lbl-bodySide", patientData.bodySide || "-");
    setText("lbl-DateStart", patientData.DateStart || "-");
    setText("lbl-posture", patientData.posture || "-");
    setText("lbl-phone", patientData.phone || "-");
    setText("lbl-physioName", patientData.physioName || "-");
    setText("lbl-History", patientData.History || "-");

    if (patientData.birthDate) {
      const birth = new Date(patientData.birthDate);
      const today = new Date();
      let age = today.getFullYear() - birth.getFullYear();
      if (today.getMonth() < birth.getMonth() ||
          (today.getMonth() === birth.getMonth() && today.getDate() < birth.getDate())) age--;
      setText("lbl-age", String(age));
    } else {
      setText("lbl-age", "-");
    }
    document.title = `${patientData.name || "รายละเอียดผู้ป่วย"} | JOINT MOTION SYSTEM`;
  } catch (error) {
    console.error("โหลดข้อมูลผู้ป่วยไม่สำเร็จ:", error);
    alert(`โหลดข้อมูลผู้ป่วยไม่สำเร็จ: ${error.message || "เกิดข้อผิดพลาด"}`);
  }
}

function bindControls() {
  $("btn-toggle-measure")?.addEventListener("click", () => {
    if (isMeasuring) stopMeasurement();
    else startMeasurement();
  });
  $("btn-reset")?.addEventListener("click", resetMeasurement);
  $("btn-save-data")?.addEventListener("click", saveTreatment);
  $("btn-history")?.addEventListener("click", () => {
    if (patientKey) window.location.href = `physio_treatmenthistory.html?id=${encodeURIComponent(patientKey)}`;
  });
}

document.addEventListener("DOMContentLoaded", async () => {
  if (typeof firebase === "undefined" || !firebase.database) {
    alert("ไม่พบ Firebase Realtime Database กรุณาตรวจสอบการโหลด firebase-config.js");
    return;
  }
  initChart();
  setMeasureButton(false);
  setSensorStatus(false);
  bindControls();
  await loadPatient();
  subscribeToDevice();
});

window.addEventListener("beforeunload", () => {
  if (liveRef) liveRef.off();
  if (statusTimer) window.clearInterval(statusTimer);
});
