/* Android extras: offline cache, install button, back button, keep the screen on in lessons. */
(() => {
  // 1. Offline cache so the app opens instantly and works without signal (Firebase also keeps its own offline copy).
  if ("serviceWorker" in navigator && location.protocol === "https:") {
    addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => { }));
  }

  // 2. "Install app" button when Chrome says the app can be installed.
  let deferred = null;
  addEventListener("beforeinstallprompt", e => {
    e.preventDefault(); deferred = e;
    if (document.querySelector(".installbtn")) return;
    const b = document.createElement("button"); b.className = "installbtn"; b.textContent = "📲 Install the app";
    b.onclick = async () => { b.remove(); deferred.prompt(); try { await deferred.userChoice; } catch (x) { } deferred = null; };
    document.body.appendChild(b);
  });
  addEventListener("appinstalled", () => document.querySelector(".installbtn")?.remove());

  // 3. Android back button: close what is open, then go back to the Class page, then leave the app.
  const arm = () => { try { history.pushState({ noor: 1 }, "", location.href); } catch (e) { } };
  addEventListener("load", arm);
  addEventListener("popstate", () => {
    const $ = s => document.querySelector(s);
    const A = window.APP || {};
    if ($("#finale.show")) { $("#finx")?.click(); return arm(); }
    if ($("#ov.show")) { $("#ov").click(); return arm(); }
    if ($("#detail.show")) { $("#detail").classList.remove("show"); return arm(); }
    if ($("#sheet.show")) { $("#sheet").classList.remove("show"); return arm(); }
    if (document.body.classList.contains("fs")) { if (document.fullscreenElement) document.exitFullscreen().catch(() => { }); return arm(); }
    if (window.noorNavBack && window.noorNavBack()) { return arm(); }
    if (A.go && A.page && A.page !== "class" && !A.parent) { A.go("class"); return arm(); }
    // On the Class page: the next back press leaves the app.
  });

  // 4. Keep the screen awake while the Class page is showing (tablet on the desk during a lesson).
  let lock = null;
  async function wake() {
    const want = document.visibilityState === "visible" && document.body.classList.contains("cls");
    try {
      if (want && !lock && navigator.wakeLock) { lock = await navigator.wakeLock.request("screen"); lock.addEventListener("release", () => { lock = null; }); }
      else if (!want && lock) { await lock.release(); lock = null; }
    } catch (e) { lock = null; }
  }
  document.addEventListener("visibilitychange", wake);
  new MutationObserver(wake).observe(document.body, { attributes: true, attributeFilter: ["class"] });
})();
