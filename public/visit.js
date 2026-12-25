// Counts opened pages for the owner's own dashboard (lib/dash.ts). In-site moves of the shop pages are counted too.
(function () {
  var last = "", first = true;
  function tell() {
    if (location.pathname === last) return;
    last = location.pathname;
    var b = JSON.stringify({ p: last, q: first ? location.search : "", r: first ? document.referrer : "" });
    first = false;
    try { if (!(navigator.sendBeacon && navigator.sendBeacon("/api/visit", b))) fetch("/api/visit", { method: "POST", body: b, keepalive: true }); } catch (e) { }
  }
  var push = history.pushState;
  history.pushState = function () { var r = push.apply(this, arguments); setTimeout(tell, 0); return r; };
  addEventListener("popstate", function () { setTimeout(tell, 0); });
  tell();
})();
