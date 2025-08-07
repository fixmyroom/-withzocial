import { auth, db, storage } from './app.js';
import { showAlert } from './utils.js';

// ===============================
// Initialize Leaflet Map
// ===============================
const map = L.map('map').setView([27.7, 85.3], 13);
L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
  attribution: '&copy; OpenStreetMap contributors'
}).addTo(map);

let markers = {};
let userMarker;

// Emoji by role
function getRoleEmoji(role, isPremium) {
  let emoji = "👤";
  if (role === "painter") emoji = "🎨";
  if (role === "plumber") emoji = "🔧";
  if (role === "electrician") emoji = "⚡";
  if (role === "store") emoji = "🏬";
  if (isPremium) emoji = "⭐ " + emoji;
  return emoji;
}

// ===============================
// Live Location Tracking (User)
// ===============================
if (navigator.geolocation) {
  navigator.geolocation.watchPosition(pos => {
    const lat = pos.coords.latitude;
    const lng = pos.coords.longitude;

    if (userMarker) {
      userMarker.setLatLng([lat, lng]);
    } else {
      userMarker = L.marker([lat, lng], {
        icon: L.divIcon({
          className: "customer-marker",
          html: "🧑",
          iconSize: [30, 30]
        })
      }).addTo(map).bindPopup("📍 You are here");
    }

    map.setView([lat, lng], 14);

    const user = auth.currentUser;
    if (user) {
      db.collection("users").doc(user.uid).set({
        location: { lat, lng, updated: Date.now() }
      }, { merge: true });
    }
  });
}

// ===============================
// Load Workers + Stores
// ===============================
db.collection("users")
  .orderBy("isPremium", "desc")
  .orderBy("createdAt", "desc")
  .onSnapshot(snapshot => {
    snapshot.docChanges().forEach(change => {
      const id = change.doc.id;
      const data = change.doc.data();

      if (!data.location) return;
      if (!data.phone?.trim()) {
        if (change.type !== "removed") {
          showAlert("warning", `⚠️ ${data.name || "User"} is hidden (no phone).`);
        }
        return;
      }

      if (change.type === "removed") {
        if (markers[id]) {
          map.removeLayer(markers[id]);
          delete markers[id];
        }
        return;
      }

      let priceRow = "";
      if (["painter", "plumber", "electrician"].includes(data.role)) {
        priceRow = `💰 Price: ${data.price || "Not set"}<br>`;
      }

      const popupContent = `
        <b>${getRoleEmoji(data.role, data.isPremium)} ${data.name || "Unnamed"}</b><br>
        👤 Role: ${data.role || "N/A"}<br>
        📞 ${data.phone}<br>
        ${priceRow}
        <a href="tel:${data.phone}">
          <button style="background:#28a745;color:#fff;border:none;padding:8px 12px;border-radius:5px;margin-right:5px;">
            📞 Call
          </button>
        </a>
        <button onclick="openRequest('${id}','${data.role || 'worker'}','${data.name || ''}')"
          style="background:#007bff;color:#fff;border:none;padding:8px 12px;border-radius:5px;">
          📩 Request
        </button>
      `;

      if (markers[id]) {
        markers[id]
          .setLatLng([data.location.lat, data.location.lng])
          .bindPopup(popupContent)
          .options.role = data.role;
      } else {
        markers[id] = L.marker([data.location.lat, data.location.lng], { role: data.role })
          .addTo(map)
          .bindPopup(popupContent);
      }
    });

    applyFilters();
  });

// ===============================
// Filter Logic
// ===============================
function applyFilters() {
  const searchVal = document.getElementById("searchInput")?.value.toLowerCase() || "";
  const roleVal = document.getElementById("roleFilter")?.value || "all";

  const visibleMarkers = [];

  for (const id in markers) {
    const marker = markers[id];
    const popup = marker.getPopup().getContent().toLowerCase();
    const markerRole = marker.options.role || "";

    const matchSearch = popup.includes(searchVal);
    const matchRole = (roleVal === "all" || roleVal === markerRole);

    if (matchSearch && matchRole) {
      marker.addTo(map);
      visibleMarkers.push(marker.getLatLng());
    } else {
      map.removeLayer(marker);
    }
  }

  if (userMarker) visibleMarkers.push(userMarker.getLatLng());

  if (visibleMarkers.length > 0) {
    const bounds = L.latLngBounds(visibleMarkers);
    map.fitBounds(bounds, { padding: [50, 50] });
  } else if (userMarker) {
    map.setView(userMarker.getLatLng(), 15);
  } else {
    map.setView([27.7, 85.3], 13);
  }
}

document.getElementById("searchInput")?.addEventListener("input", applyFilters);
document.getElementById("roleFilter")?.addEventListener("change", applyFilters);

// ===============================
// Request Modal
// ===============================
const requestModal = document.getElementById("requestModal");
const closeRequest = document.getElementById("closeRequest");
const requestForm = document.getElementById("requestForm");
const reqPhotoInput = document.getElementById("reqPhoto");

window.openRequest = function (targetId, targetType, targetName) {
  document.getElementById("targetId").value = targetId;
  document.getElementById("targetType").value = targetType;
  requestModal.style.display = "flex";
};

closeRequest?.addEventListener("click", () => requestModal.style.display = "none");
window.addEventListener("click", e => {
  if (e.target === requestModal) requestModal.style.display = "none";
});

requestForm?.addEventListener("submit", async (e) => {
  e.preventDefault();

  const name = document.getElementById("reqName").value;
  const phone = document.getElementById("reqPhone").value;
  const details = document.getElementById("reqDetails").value;
  const targetId = document.getElementById("targetId").value;
  const targetType = document.getElementById("targetType").value;
  const file = reqPhotoInput.files[0];

  if (!name || !phone || !details) {
    showAlert("warning", "⚠️ Please fill all fields!");
    return;
  }

  let photoURL = "";
  if (file) {
    const storageRef = storage.ref("requests/" + Date.now() + "_" + file.name);
    await storageRef.put(file);
    photoURL = await storageRef.getDownloadURL();
  }

  db.collection("requests").add({
    name, phone, details, targetId, targetType, photoURL,
    createdAt: Date.now()
  }).then(() => {
    showAlert("success", "✅ Request sent!");
    requestModal.style.display = "none";
    requestForm.reset();
  }).catch(err => {
    showAlert("error", "❌ " + err.message);
  });
});

// ===============================
// Painter Tool
// ===============================
const canvas = document.getElementById("colorCanvas");
if (canvas) {
  const ctx = canvas.getContext("2d");
  let img = new Image();

  window.previewRoomImage = function (e) {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = ev => {
      img.onload = () => {
        canvas.width = img.width;
        canvas.height = img.height;
        ctx.drawImage(img, 0, 0);
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  };

  window.applyColor = function () {
    if (!img.src) return;
    ctx.drawImage(img, 0, 0);
    const color = document.getElementById("colorPicker").value;
    ctx.fillStyle = color + "99";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  };
}

// ===============================
// Plumber Camera Tool
// ===============================
window.startMeasuring = function () {
  const video = document.getElementById("camera");
  if (!video) return;
  navigator.mediaDevices.getUserMedia({ video: true }).then(stream => {
    video.srcObject = stream;
  }).catch(err => {
    showAlert("error", "❌ Camera access failed: " + err.message);
  });
};
