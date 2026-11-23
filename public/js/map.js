window.onload = async () => {
  const mapDiv = document.getElementById("map");

  const location = `${mapDiv.dataset.location}, ${mapDiv.dataset.district}, ${mapDiv.dataset.country}`;
  const title = mapDiv.dataset.title;

  console.log("Location:", location);

  try {
    const response = await fetch(
      `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(location)}`,
    );

    const data = await response.json();

    console.log("Data:", data);

    if (data.length > 0) {
      const lat = parseFloat(data[0].lat);
      const lon = parseFloat(data[0].lon);

      const map = L.map("map").setView([lat, lon], 13);

      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "&copy; OpenStreetMap contributors",
      }).addTo(map);

      // Marker with popup
      L.marker([lat, lon])
        .addTo(map)
        .bindPopup("<b>📍 Location will be provided for NomadStay</b>");
    }
  } catch (err) {
    console.log("Map Error:", err);
  }
};
