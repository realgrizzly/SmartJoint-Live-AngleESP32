function handleLogin() {
    const usernameInput = document.getElementById('username').value.trim();
    const passwordInput = document.getElementById('password').value.trim();
    const errorMsg = document.getElementById('errorMessage');

    if (!usernameInput || !passwordInput) {
        alert('กรุณากรอกข้อมูลให้ครบถ้วน');
        return;
    }

    database.ref('users').once('value').then((snapshot) => {
        if (!snapshot.exists()) {
            errorMsg.style.display = 'block';
            return;
        }

        const usersData = snapshot.val();
        let userFound = null;

        // ค้นหา Admin ทุกบัญชีที่อยู่ระดับ users/admin, users/admin2 ฯลฯ
        for (const key of Object.keys(usersData)) {
            const record = usersData[key];
            if (!record || typeof record !== 'object') continue;

            if (record.username === usernameInput && record.role === 'admin') {
                userFound = record;
                break;
            }
        }

        // หากไม่พบ Admin จึงค้นหานักกายภาพบำบัดใน users/physio
        if (!userFound && usersData.physio) {
            for (const pushKey of Object.keys(usersData.physio)) {
                const record = usersData.physio[pushKey];
                if (record && record.username === usernameInput && record.role === 'physio') {
                    userFound = record;
                    break;
                }
            }
        }

        if (!userFound || !userFound.email) {
            errorMsg.style.display = 'block';
            return;
        }

        firebase.auth().signInWithEmailAndPassword(userFound.email, passwordInput)
            .then(async (userCredential) => {
                errorMsg.style.display = 'none';

                sessionStorage.setItem('isLoggedIn', 'true');
                sessionStorage.setItem('userRole', userFound.role);
                sessionStorage.setItem('userName', userFound.name || userFound.username);

                if (userFound.role === 'physio') {
                    await setPhysioOnlinePresence(userCredential.user.uid);

                    await firebase.database().ref('systemLogs').push({
                        type: 'physio_login',
                        kind: 'success',
                        message: `นักกายภาพบำบัด ${userFound.name || userFound.username} เข้าสู่ระบบ`,
                        name: userFound.name || userFound.username,
                        uid: userCredential.user.uid,
                        timestamp: firebase.database.ServerValue.TIMESTAMP
                    });

                    alert('ยินดีต้อนรับคุณ ' + (userFound.name || userFound.username));
                    window.location.href = 'physio_home.html';
                } else if (userFound.role === 'admin') {
                    alert('ยินดีต้อนรับคุณ ' + (userFound.name || userFound.username));
                    window.location.href = 'admin_home.html';
                } else {
                    await firebase.auth().signOut();
                    sessionStorage.clear();
                    errorMsg.style.display = 'block';
                }
            })
            .catch((error) => {
                console.error("Auth Error:", error);
                errorMsg.style.display = 'block';
            });
    }).catch((error) => {
        console.error("Database Error:", error);
        alert("เกิดข้อผิดพลาดในการเชื่อมต่อฐานข้อมูล");
    });
}

async function setPhysioOnlinePresence(uid) {
    const db = firebase.database();
    const connectionId = db.ref().child('onlineUsers').child(uid).push().key;
    sessionStorage.setItem('presenceConnectionId', connectionId);

    const connectionRef = db.ref(`onlineUsers/${uid}/${connectionId}`);
    await connectionRef.onDisconnect().remove();
    await connectionRef.set({
        status: 'online',
        name: sessionStorage.getItem('userName') || '',
        lastChanged: firebase.database.ServerValue.TIMESTAMP
    });
}

// รองรับการกด Enter
document.addEventListener("keydown", function(event) {
    if (event.key === "Enter") handleLogin();
});
