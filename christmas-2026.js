/* Use Grapevine's date so the visit guide expires for every visitor at the same time. */
(() => {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Chicago", year: "numeric", month: "2-digit", day: "2-digit"
  }).formatToParts(new Date()).map(({ type, value }) => [type, value]));
  const day = parts.year + parts.month + parts.day;
  if (day < "20261201" || day > "20270105") return;
  document.documentElement.classList.add("tolbert-christmas");
  document.querySelectorAll("[data-christmas-2026]").forEach((element) => {
    const until = element.getAttribute("data-christmas-2026");
    if (!until || day <= until) element.hidden = false;
  });
})();
