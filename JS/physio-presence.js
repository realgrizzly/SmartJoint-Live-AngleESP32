// Include this file on every authenticated physiotherapist page,
// after firebase-config.js. One presence entry is maintained per browser tab.
(function startPhysioPresence() {
    if (typeof firebase === "undefined" || !firebase.apps.length) return;
    if (sessionStorage.getItem("userRole") !== "physio") return;

    const auth = firebase.auth();
    const db = firebase.database();

    auth.onAuthStateChanged(async (user) => {
        if (!user || sessionStorage.getItem("userRole") !== "physio") return;

        let connectionId = sessionStorage.getItem("presenceConnectionId");
        if (!connectionId) {
            connectionId = db.ref(`onlineUsers/${user.uid}`).push().key;
            sessionStorage.setItem("presenceConnectionId", connectionId);
        }

        const connectionRef = db.ref(`onlineUsers/${user.uid}/${connectionId}`);
        const connectedRef = db.ref(".info/connected");

        connectedRef.on("value", async (snapshot) => {
            if (snapshot.val() !== true) return;

            try {
                await connectionRef.onDisconnect().remove();
                await connectionRef.set({
                    status: "online",
                    name: sessionStorage.getItem("userName") || "",
                    lastChanged: firebase.database.ServerValue.TIMESTAMP
                });
            } catch (error) {
                console.error("Presence update failed:", error);
            }
        });
    });
})();
