# TripWise - Smart Travel Planner

## Project description
A single-page travel planner made with HTML, CSS and vanilla JavaScript.

## Problem statement
Planning a trip needs weather, exchange rates, a schedule and a budget, which are usually in different places. TripWise puts them on one page.

## Features
- Debounced destination search with request cancellation
- Destination details, local time, current weather and 7-day forecast
- Currency converter
- Itinerary: add, view, edit, delete, filter and sort activities, with daily totals
- Budget totals, remaining amount, daily average, percentage used and spending by category
- Saved trips: save, open, rename, edit, duplicate and delete
- Loading, error and empty states with retry
- Data saved in LocalStorage

## Advanced features
Comparison, debounced search, request cancellation, overlap warning, multiple destinations, export (JSON), print, dark mode, budget analytics, weather suggestions, drag to swap activity times, map, favourites, duplicate trip.

## APIs used
- Open-Meteo Geocoding API: https://open-meteo.com/en/docs/geocoding-api
- Open-Meteo Weather API: https://open-meteo.com/en/docs
- Frankfurter API (v1): https://www.frankfurter.dev/v1/
- OpenStreetMap embed for the map

## How to run
Open `index.html` in a browser with internet on. No install or API key is needed.

## DOM manipulation
`getElementById` and `querySelectorAll` select elements. `innerHTML` and `textContent` create and update cards. `classList.toggle` handles dark mode and the active tab. Data attributes identify cards, and one listener on each list handles its buttons (event delegation). User text is escaped before it goes into `innerHTML`.

## Asynchronous JavaScript
`fetch` with `async/await` and `try/catch`. `setTimeout` debounces search, `AbortController` cancels old searches, and `Promise.all` loads both compared cities together.

## LocalStorage
Trips, destinations, activities, budgets, favourites, theme and the current trip are stored under the key `tripwise` as JSON. Damaged data is caught and the app starts fresh.

## Validation and error handling
Search needs 2 characters. Amounts must be positive and currencies different. Activities need title, date, times and location, the end must be after the start, and cost cannot be negative. Trips need a name and valid dates. Failed requests show a message and a Retry button.

## Screenshots
<img width="1345" height="641" alt="Screenshot 2026-12-27 204907" src="https://github.com/user-attachments/assets/12282390-016a-4ab8-972f-5bc6b7d89f41" />


## Responsive behaviour
Below 700px the sidebar becomes a top menu, cards stack and the forecast scrolls sideways.

## Future improvements
Choose from multiple matches when comparing, import exported trips, more currencies.

## Known limitations
- Comparison uses the first city that matches each name.
- Activity costs and budgets are in INR.
- Countries missing from the currency list default to USD.
- Data stays only in the current browser.
- Drag and drop may not work on touch screens.
- Frankfurter v1 is deprecated, although it still works.
