(function() {
    // อนุญาตทุกบัญชีที่ Login.js ยืนยันแล้วว่ามี role เป็น admin
    const isLoggedIn = sessionStorage.getItem('isLoggedIn');
    const userRole = sessionStorage.getItem('userRole');

    if (isLoggedIn !== 'true' || userRole !== 'admin') {
        alert('เฉพาะผู้ดูแลระบบเท่านั้นที่มีสิทธิ์เข้าถึงหน้านี้');
        window.location.href = '../../public/index.html';
    }
})();

document.addEventListener('DOMContentLoaded', () => {
      // ดึงชื่อผู้ใช้ที่เซฟไว้ตอนล็อกอินสำเร็จจาก sessionStorage (หรือ เปลี่ยนเป็น localStorage ตามที่โฟล์คใช้เก็บค่า)
    const userName = sessionStorage.getItem('userName') || localStorage.getItem('userName');
    
      // นำชื่อไปแปะใน HTML
    const userNameSpan = document.getElementById('user-name');
    if (userNameSpan) {
        if (userName) {
            userNameSpan.innerText = userName;
        } else {
            userNameSpan.innerText = 'ไม่ระบุชื่อ'; // กรณีไม่มีข้อมูลชื่อค้างอยู่
        }
    }
});