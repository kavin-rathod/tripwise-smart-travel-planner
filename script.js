const $ = id => document.getElementById(id);
const cats = ["Sightseeing", "Food", "Shopping", "Adventure", "Transport", "Hotel", "Other"];
const budgetCats = { Transport: "Transportation", Hotel: "Accommodation", Food: "Food", Sightseeing: "Activities", Adventure: "Activities", Shopping: "Shopping", Other: "Other" };
const money = ["INR", "USD", "EUR", "GBP", "JPY", "AUD", "CAD", "CHF", "CNY", "SGD", "THB", "NZD", "HKD", "KRW", "MYR", "IDR", "PHP", "ZAR", "BRL", "MXN", "SEK", "NOK", "DKK", "TRY", "ISK", "PLN", "CZK", "HUF", "RON", "ILS"];
const countryMoney = { IN: "INR", US: "USD", GB: "GBP", JP: "JPY", AU: "AUD", CA: "CAD", CH: "CHF", CN: "CNY", SG: "SGD", TH: "THB", NZ: "NZD", HK: "HKD", KR: "KRW", MY: "MYR", ID: "IDR", PH: "PHP", ZA: "ZAR", BR: "BRL", MX: "MXN", SE: "SEK", NO: "NOK", DK: "DKK", TR: "TRY", IS: "ISK", PL: "PLN", CZ: "CZK", HU: "HUF", RO: "RON", IL: "ILS" };
["FR", "DE", "IT", "ES", "NL", "BE", "AT", "PT", "IE", "FI", "GR", "HR", "BG", "SK", "SI", "EE", "LV", "LT", "LU", "CY", "MT"].forEach(c => countryMoney[c] = "EUR");

let state = { view: "dashboard", results: [], destination: null, weather: null, rate: null, trips: [], activeId: null, favourites: [], theme: "light", editTrip: null, editAct: null };
let timer, searchControl, toastTimer;
let loading = 0;

try {
  let saved = JSON.parse(localStorage.getItem("tripwise"));
  if (saved) {
    if (!Array.isArray(saved.trips) || !Array.isArray(saved.favourites) || !saved.trips.every(t => t && Array.isArray(t.activities) && Array.isArray(t.destinations))) throw new Error("bad data");
    state.trips = saved.trips;
    state.favourites = saved.favourites;
    state.activeId = saved.activeId;
    state.theme = saved.theme;
  }
} catch (e) {
  toast("Saved data was damaged, so the app started fresh.");
}

function save() {
  try {
    localStorage.setItem("tripwise", JSON.stringify({ trips: state.trips, favourites: state.favourites, activeId: state.activeId, theme: state.theme }));
  } catch (e) {
    toast("Could not save in this browser.");
  }
}

function esc(text) {
  return String(text ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
}

function toast(msg) {
  $("toast").textContent = msg;
  $("toast").hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $("toast").hidden = true, 3000);
}

async function getJson(url, signal) {
  loading++;
  $("loader").hidden = false;
  try {
    let res = await fetch(url, { signal });
    if (!res.ok) throw new Error("Request failed");
    return await res.json();
  } finally {
    loading--;
    $("loader").hidden = loading == 0;
  }
}

function findCities(name, signal) {
  return getJson("https://geocoding-api.open-meteo.com/v1/search?count=5&name=" + encodeURIComponent(name), signal);
}

function fetchWeather(city) {
  return getJson("https://api.open-meteo.com/v1/forecast?latitude=" + city.latitude + "&longitude=" + city.longitude +
    "&current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m,precipitation_probability" +
    "&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset&timezone=auto&forecast_days=7");
}

function fail(id, msg, retry) {
  $(id).innerHTML = `<p class="error">${msg}</p><button>Retry</button>`;
  $(id).querySelector("button").addEventListener("click", retry);
}

function showView(view) {
  state.view = view;
  let page = view == "search" ? "dashboard" : view;
  document.querySelectorAll(".view").forEach(s => s.hidden = s.id != page);
  document.querySelectorAll("nav button").forEach(b => b.classList.toggle("active", b.dataset.view == view));
  if (view == "search") $("cityInput").focus();
  render();
}

function stopSearch() {
  clearTimeout(timer);
  if (searchControl) searchControl.abort();
}

async function search() {
  stopSearch();
  let name = $("cityInput").value.trim();
  $("results").innerHTML = "";
  if (name.length < 2) {
    $("searchMsg").textContent = "Type at least 2 characters.";
    return;
  }
  searchControl = new AbortController();
  $("searchMsg").textContent = "Searching destinations...";
  try {
    let data = await findCities(name, searchControl.signal);
    state.results = data.results || [];
    $("searchMsg").textContent = state.results.length ? "Choose a destination." : "No destinations found.";
    $("results").innerHTML = state.results.map((c, i) => `<p><button data-index="${i}">${esc(c.name)}, ${esc(c.admin1 || "")}, ${esc(c.country)}</button></p>`).join("");
  } catch (e) {
    if (e.name != "AbortError") fail("searchMsg", "No response from the destination service.", search);
  }
}

function choose(city) {
  stopSearch();
  state.destination = city;
  state.weather = null;
  state.rate = null;
  $("results").innerHTML = "";
  $("searchMsg").textContent = "";
  $("selectedName").textContent = city.name + ", " + city.country;
  $("to").value = countryMoney[city.country_code] || "USD";
  $("from").value = "INR";
  let trip = activeTrip();
  if (trip && trip.budget > 0) $("amount").value = trip.budget;
  $("currencyMsg").textContent = "Enter an amount to convert.";
  showView("dashboard");
  loadWeather();
  if ($("amount").value && $("to").value != "INR") convert();
}

function condition(code) {
  if (code == 0) return ["Clear sky", "sunny"];
  if (code <= 3) return ["Partly cloudy", "cloudy"];
  if (code <= 48) return ["Fog", "cloudy"];
  if (code <= 67) return ["Rain", "rainy"];
  if (code <= 77) return ["Snow", "cloudy"];
  if (code <= 82) return ["Rain showers", "rainy"];
  if (code <= 86) return ["Snow showers", "cloudy"];
  return ["Thunderstorm", "rainy"];
}

function localTime(zone) {
  return new Date().toLocaleString("en-IN", { timeZone: zone, dateStyle: "medium", timeStyle: "short" });
}

async function loadWeather() {
  let city = state.destination;
  if (!city) return;
  $("weatherBox").innerHTML = "";
  $("weatherMsg").innerHTML = `<p>Loading weather information...</p><div class="skeleton"></div>`;
  try {
    let data = await fetchWeather(city);
    if (city != state.destination) return;
    state.weather = data;
    $("weatherMsg").innerHTML = "";
    showWeather();
  } catch (e) {
    if (city == state.destination) fail("weatherMsg", "Weather information could not be loaded.", loadWeather);
  }
}

function showWeather() {
  let c = state.destination;
  if (!c || !state.weather) return;
  let now = state.weather.current;
  let d = state.weather.daily;
  let tip = d.precipitation_probability_max[0] > 50 ? "Carry an umbrella and plan something indoors." : now.temperature_2m > 32 ? "It is hot, so carry water." : now.temperature_2m < 10 ? "It is cold, so pack warm clothes." : "Good weather for sightseeing.";
  let days = d.time.map((date, i) => `<div class="box ${condition(d.weather_code[i])[1]}">
    <b>${new Date(date + "T12:00").toLocaleDateString("en-IN", { weekday: "long" })}</b>
    <p>${condition(d.weather_code[i])[0]}</p>
    <p>${d.temperature_2m_max[i]}° / ${d.temperature_2m_min[i]}°</p>
    <p>Rain: ${d.precipitation_probability_max[i] ?? "N/A"}%</p></div>`).join("");
  let map = `https://www.openstreetmap.org/export/embed.html?bbox=${c.longitude - 0.1},${c.latitude - 0.1},${c.longitude + 0.1},${c.latitude + 0.1}&marker=${c.latitude},${c.longitude}`;
  $("weatherBox").innerHTML = `
    <div class="box">
      <h2>${esc(c.name)}, ${esc(c.country)}</h2>
      <p>Region: ${esc(c.admin1 || "N/A")} | Population: ${c.population ? c.population.toLocaleString("en-IN") : "N/A"}</p>
      <p>Timezone: ${esc(c.timezone)} | Local time: <span id="clock">${localTime(c.timezone)}</span></p>
      <p>Latitude: ${c.latitude} | Longitude: ${c.longitude}</p>
      <button id="favBtn">Add to favourites</button>
      <button id="addDest">Add to current trip</button>
    </div>
    <div class="box ${condition(now.weather_code)[1]}">
      <h2>${now.temperature_2m}°C, ${condition(now.weather_code)[0]}</h2>
      <p>Wind: ${now.wind_speed_10m} km/h | Humidity: ${now.relative_humidity_2m}% | Rain chance: ${now.precipitation_probability ?? "N/A"}%</p>
      <p>Sunrise: ${d.sunrise[0].slice(11)} | Sunset: ${d.sunset[0].slice(11)}</p>
      <p>Suggestion: ${tip}</p>
    </div>
    <h3>Seven-day forecast</h3>
    <div class="forecast">${days}</div>
    <div class="box"><iframe title="Map" src="${map}"></iframe></div>`;
}

async function convert() {
  let amount = Number($("amount").value);
  let from = $("from").value;
  let to = $("to").value;
  let msg = "";
  if ($("amount").value.trim() == "") msg = "Amount is required.";
  else if (isNaN(amount) || amount <= 0) msg = "Enter a number greater than zero.";
  else if (!from || !to) msg = "Select both currencies.";
  else if (from == to) msg = "Choose two different currencies.";
  if (msg) {
    $("currencyMsg").innerHTML = `<p class="error">${msg}</p>`;
    return;
  }
  $("convertBtn").disabled = true;
  $("currencyMsg").textContent = "Calculating exchange rate...";
  try {
    let data = await getJson(`https://api.frankfurter.dev/v1/latest?base=${from}&symbols=${to}`);
    let rate = data.rates[to];
    $("currencyMsg").innerHTML = `<h3>${amount} ${from} = ${(amount * rate).toFixed(2)} ${to}</h3><p>1 ${from} = ${rate} ${to}. Rate date: ${data.date}</p>`;
  } catch (e) {
    fail("currencyMsg", "Currency conversion failed.", convert);
  } finally {
    $("convertBtn").disabled = false;
  }
}

function activeTrip() {
  return state.trips.find(t => t.id == state.activeId);
}

function totals(trip) {
  let spent = trip.activities.reduce((sum, a) => sum + a.cost, 0);
  let days = (new Date(trip.end) - new Date(trip.start)) / 86400000 + 1;
  return { spent, left: trip.budget - spent, daily: spent / days, percent: trip.budget ? spent / trip.budget * 100 : 0 };
}

function render() {
  let trip = activeTrip();
  $("favList").innerHTML = state.favourites.map((f, i) => `<p><button data-open="${i}">${esc(f.name)}, ${esc(f.country)}</button> <button data-remove="${i}">Remove</button></p>`).join("") || "No favourites yet.";
  $("tripList").innerHTML = state.trips.map(t => `<div class="box" data-id="${t.id}">
    <h3>${esc(t.name)} ${t.id == state.activeId ? "(current)" : ""}</h3>
    <p>${t.start} to ${t.end} | Budget: ₹${t.budget} | Activities: ${t.activities.length} | Created: ${t.created}</p>
    <p>${esc(t.notes)}</p>
    <p>${t.destinations.map((d, i) => `<button data-dest="${i}">${esc(d.name)}</button> <button data-drop="${i}">x</button>`).join(" ") || "No destinations yet."}</p>
    <button data-do="open">Open</button> <button data-do="edit">Rename / edit</button> <button data-do="copy">Duplicate</button> <button data-do="delete">Delete</button>
  </div>`).join("") || `<div class="box">You have not created any trips yet.</div>`;

  if (!trip) {
    $("summary").innerHTML = $("budget").innerHTML = "Create or open a trip in Saved Trips to plan activities.";
    $("activities").innerHTML = "";
    return;
  }
  let t = totals(trip);
  let byCat = [...new Set(Object.values(budgetCats))].map(name => {
    let sum = trip.activities.filter(a => budgetCats[a.cat] == name).reduce((s, a) => s + a.cost, 0);
    return `<li>${name}: ₹${sum} <progress max="${t.spent || 1}" value="${sum}"></progress></li>`;
  }).join("");
  $("budget").innerHTML = `<h2>${esc(trip.name)}</h2>
    <p>Total: ₹${trip.budget} | Spent: ₹${t.spent} | Remaining: ₹${t.left} | Daily average: ₹${t.daily.toFixed(0)} | Used: ${t.percent.toFixed(0)}%</p>
    <progress max="100" value="${Math.min(t.percent, 100)}"></progress>
    ${t.left < 0 ? '<p class="error">You are over budget.</p>' : ""}
    <ul>${byCat}</ul>`;
  let next = [...trip.activities].sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start)).slice(0, 3);
  $("summary").innerHTML = `<h3>${esc(trip.name)}: upcoming itinerary</h3>` + (next.map(a => `<p>${a.date} ${a.start} ${esc(a.title)}</p>`).join("") || "<p>No activities yet.</p>") + `<p>Spent ₹${t.spent} of ₹${trip.budget}</p>`;

  let list = trip.activities
    .filter(a => (!$("filterDate").value || a.date == $("filterDate").value) && (!$("filterCat").value || a.cat == $("filterCat").value))
    .sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
  let dates = [...new Set(list.map(a => a.date))];
  $("activities").innerHTML = `<p>${list.length} activities shown. Drag one onto another to swap their times.</p>` + (dates.map(date => {
    let day = list.filter(a => a.date == date);
    return `<h3>${date} (day total ₹${day.reduce((s, a) => s + a.cost, 0)})</h3>` + day.map(a => `<div class="box" draggable="true" data-id="${a.id}">
      <b>${a.start} - ${a.end} ${esc(a.title)}</b>
      <details><summary>View details</summary><p>${esc(a.place)} | ${a.cat} | ₹${a.cost}</p><p>${esc(a.notes)}</p></details>
      <button data-do="edit">Edit</button> <button data-do="delete">Delete</button></div>`).join("");
  }).join("") || `<div class="box">No activities have been added for this date.</div>`);
}

function openModal(act) {
  let trip = activeTrip();
  if (!trip) {
    toast("Create a trip first.");
    showView("trips");
    return;
  }
  state.editAct = act ? act.id : null;
  $("actForm").reset();
  $("actError").textContent = "";
  if (act) {
    ["Title", "Date", "Start", "End", "Place", "Cat", "Cost", "Notes"].forEach(k => $("a" + k).value = act[k.toLowerCase()]);
  } else {
    $("aDate").value = trip.start;
  }
  $("modal").showModal();
}

function saveActivity(e) {
  e.preventDefault();
  let trip = activeTrip();
  let act = { id: state.editAct || Date.now() };
  ["Title", "Date", "Start", "End", "Place", "Cat", "Cost", "Notes"].forEach(k => act[k.toLowerCase()] = $("a" + k).value.trim());
  let msg = "";
  if (!act.title || !act.date || !act.start || !act.end || !act.place) msg = "Fill title, date, start, end and location.";
  else if (act.end <= act.start) msg = "End time must be after start time.";
  else if (Number(act.cost) < 0) msg = "Cost cannot be negative.";
  else if (act.date < trip.start || act.date > trip.end) msg = "Date must be inside the trip dates.";
  if (msg) {
    $("actError").textContent = msg;
    return;
  }
  act.cost = Number(act.cost);
  let clash = trip.activities.find(a => a.id != act.id && a.date == act.date && act.start < a.end && act.end > a.start);
  if (clash && !confirm("This overlaps with " + clash.title + ". Save anyway?")) return;
  trip.activities = trip.activities.filter(a => a.id != act.id);
  trip.activities.push(act);
  save();
  render();
  $("modal").close();
  toast("Activity saved.");
}

function clearTripForm() {
  state.editTrip = null;
  $("tripForm").reset();
  $("tripTitle").textContent = "New trip";
  $("tripError").textContent = "";
}

function saveTrip(e) {
  e.preventDefault();
  let name = $("tName").value.trim();
  let start = $("tStart").value;
  let end = $("tEnd").value;
  let budget = Number($("tBudget").value);
  let old = state.trips.find(t => t.id == state.editTrip);
  let msg = "";
  if (!name || !start || !end) msg = "Name, start date and end date are required.";
  else if (end < start) msg = "End date cannot be before start date.";
  else if (budget < 0) msg = "Budget cannot be negative.";
  else if (old && old.activities.some(a => a.date < start || a.date > end)) msg = "Some activities fall outside these dates. Change them first.";
  if (msg) {
    $("tripError").textContent = msg;
    return;
  }
  let info = { name, start, end, budget, notes: $("tNotes").value.trim() };
  if (old) {
    Object.assign(old, info);
  } else {
    let trip = { id: Date.now(), created: new Date().toLocaleDateString("en-IN"), activities: [], destinations: state.destination ? [state.destination] : [], ...info };
    state.trips.push(trip);
    state.activeId = trip.id;
  }
  save();
  clearTripForm();
  render();
  toast("Trip saved.");
}

async function compareCity(name, colId) {
  let box = $(colId);
  if (name.length < 2) {
    box.innerHTML = `<p class="error">Type at least 2 characters.</p>`;
    return;
  }
  box.innerHTML = "Loading...";
  try {
    let city = ((await findCities(name)).results || [])[0];
    if (!city) {
      box.textContent = "No destinations found.";
      return;
    }
    let w = await fetchWeather(city);
    let code = countryMoney[city.country_code] || "USD";
    let rate = "Same currency";
    if (code != "INR") {
      try {
        rate = "1000 INR = " + (1000 * (await getJson("https://api.frankfurter.dev/v1/latest?base=INR&symbols=" + code)).rates[code]).toFixed(2) + " " + code;
      } catch (e) {
        rate = "Rate not available";
      }
    }
    let d = w.daily;
    box.innerHTML = `<h3>${esc(city.name)}, ${esc(city.country)}</h3>
      <p>Temperature: ${w.current.temperature_2m}°C</p>
      <p>Condition: ${condition(w.current.weather_code)[0]}</p>
      <p>Rain chance: ${w.current.precipitation_probability ?? "N/A"}%</p>
      <p>Timezone: ${esc(city.timezone)}</p>
      <p>Local time: ${localTime(city.timezone)}</p>
      <p>Latitude: ${city.latitude}, Longitude: ${city.longitude}</p>
      <p>Currency: ${code}. ${rate}</p>
      <p>7 days: lowest ${Math.min(...d.temperature_2m_min)}°C, highest ${Math.max(...d.temperature_2m_max)}°C</p>`;
  } catch (e) {
    fail(colId, "Could not load this city.", () => compareCity(name, colId));
  }
}

function toggleTheme() {
  state.theme = state.theme == "dark" ? "light" : "dark";
  document.body.classList.toggle("dark", state.theme == "dark");
  save();
}

money.forEach(m => {
  $("from").add(new Option(m));
  $("to").add(new Option(m));
});
$("to").value = "EUR";
$("filterCat").add(new Option("All", ""));
cats.forEach(c => {
  $("filterCat").add(new Option(c));
  $("aCat").add(new Option(c));
});

document.querySelectorAll("[data-view]").forEach(b => b.addEventListener("click", () => showView(b.dataset.view)));
$("searchForm").addEventListener("submit", e => { e.preventDefault(); showView("dashboard"); search(); });
$("cityInput").addEventListener("input", () => {
  stopSearch();
  if (state.view != "dashboard") showView("dashboard");
  timer = setTimeout(search, 500);
});
$("results").addEventListener("click", e => {
  let b = e.target.closest("[data-index]");
  if (b) choose(state.results[b.dataset.index]);
});
$("weatherBox").addEventListener("click", e => {
  if (e.target.id == "favBtn") {
    if (!state.favourites.some(f => f.id == state.destination.id)) state.favourites.push(state.destination);
    toast("Added to favourites.");
  } else if (e.target.id == "addDest") {
    let trip = activeTrip();
    if (!trip) return toast("Create a trip first.");
    if (!trip.destinations.some(d => d.id == state.destination.id)) trip.destinations.push(state.destination);
    toast("Added to " + trip.name);
  } else return;
  save();
  render();
});
$("favList").addEventListener("click", e => {
  if (e.target.dataset.open) choose(state.favourites[e.target.dataset.open]);
  if (e.target.dataset.remove) {
    state.favourites.splice(e.target.dataset.remove, 1);
    save();
    render();
  }
});
$("tripList").addEventListener("click", e => {
  let btn = e.target.closest("button");
  if (!btn) return;
  let trip = state.trips.find(t => t.id == btn.closest("[data-id]").dataset.id);
  let action = btn.dataset.do;
  if (btn.dataset.dest) return choose(trip.destinations[btn.dataset.dest]);
  if (btn.dataset.drop) trip.destinations.splice(btn.dataset.drop, 1);
  if (action == "open") {
    state.activeId = trip.id;
    $("filterDate").value = "";
    $("filterCat").value = "";
    save();
    if (trip.destinations[0]) choose(trip.destinations[0]);
    return showView("itinerary");
  }
  if (action == "edit") {
    state.editTrip = trip.id;
    $("tripTitle").textContent = "Edit trip";
    ["Name", "Start", "End", "Budget", "Notes"].forEach(k => $("t" + k).value = trip[k.toLowerCase()]);
    $("tripForm").scrollIntoView();
  }
  if (action == "copy") {
    let copy = JSON.parse(JSON.stringify(trip));
    copy.id = Date.now();
    copy.name += " (copy)";
    state.trips.push(copy);
  }
  if (action == "delete") {
    if (!confirm("Delete this trip?")) return;
    state.trips = state.trips.filter(t => t.id != trip.id);
    clearTripForm();
  }
  save();
  render();
});
$("activities").addEventListener("click", e => {
  let action = e.target.dataset.do;
  if (!action) return;
  let trip = activeTrip();
  let act = trip.activities.find(a => a.id == e.target.closest("[data-id]").dataset.id);
  if (action == "edit") openModal(act);
  if (action == "delete" && confirm("Delete this activity?")) {
    trip.activities = trip.activities.filter(a => a != act);
    save();
    render();
  }
});
$("activities").addEventListener("dragstart", e => {
  let card = e.target.closest("[data-id]");
  if (card) e.dataTransfer.setData("text", card.dataset.id);
});
$("activities").addEventListener("dragover", e => e.preventDefault());
$("activities").addEventListener("drop", e => {
  e.preventDefault();
  let card = e.target.closest("[data-id]");
  if (!card) return;
  let list = activeTrip().activities;
  let a = list.find(x => x.id == e.dataTransfer.getData("text"));
  let b = list.find(x => x.id == card.dataset.id);
  if (!a || !b || a == b) return;
  let slot = { date: a.date, start: a.start, end: a.end };
  Object.assign(a, { date: b.date, start: b.start, end: b.end });
  Object.assign(b, slot);
  save();
  render();
});
$("currencyForm").addEventListener("submit", e => { e.preventDefault(); convert(); });
$("tripForm").addEventListener("submit", saveTrip);
$("cancelTrip").addEventListener("click", clearTripForm);
$("actForm").addEventListener("submit", saveActivity);
$("addBtn").addEventListener("click", () => openModal());
$("closeBtn").addEventListener("click", () => $("modal").close());
$("filterDate").addEventListener("change", render);
$("filterCat").addEventListener("change", render);
$("compareForm").addEventListener("submit", e => {
  e.preventDefault();
  Promise.all([compareCity($("cityA").value.trim(), "colA"), compareCity($("cityB").value.trim(), "colB")]);
});
$("refreshBtn").addEventListener("click", () => {
  if (!state.destination) return toast("Select a destination first.");
  loadWeather();
  if ($("amount").value) convert();
});
$("themeBtn").addEventListener("click", toggleTheme);
$("themeBtn2").addEventListener("click", toggleTheme);
$("printBtn").addEventListener("click", () => window.print());
$("exportBtn").addEventListener("click", () => {
  let trip = activeTrip();
  if (!trip) return toast("Create a trip first.");
  let link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([JSON.stringify(trip, null, 2)], { type: "application/json" }));
  link.download = "trip.json";
  link.click();
});

document.body.classList.toggle("dark", state.theme == "dark");
render();
if (activeTrip() && activeTrip().destinations[0]) choose(activeTrip().destinations[0]);
setInterval(() => {
  if ($("clock")) $("clock").textContent = localTime(state.destination.timezone);
}, 60000);
