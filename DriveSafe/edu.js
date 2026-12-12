"use strict";
// Logika layar edukasi DriveSafe: navigasi langkah, dua percobaan, dan kontrol game.
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const nf = (n, d = 0) => n.toFixed(d).replace(".", ",");

  const overlay = $("#edu-overlay");
  const isOpen = () => !overlay.classList.contains("hidden");
  let step = 1;
  let hasStartedOnce = false;

  /* =========================================================
     Navigasi langkah
     ========================================================= */
  function showStep(n) {
    stopBlind();
    stopLane(false);
    step = n;
    $$(".step").forEach((el) => el.classList.toggle("active", Number(el.dataset.step) === n));
    $$(".steps button").forEach((b) => b.classList.toggle("active", Number(b.dataset.go) === n));
    $("#btn-prev").disabled = n === 1;
    $("#btn-next").disabled = n === 3;
    if (n === 1) resetBlind();
    if (n === 2) resetLane();
  }
  $$(".steps button").forEach((b) => b.addEventListener("click", () => showStep(Number(b.dataset.go))));
  $("#btn-prev").addEventListener("click", () => showStep(step - 1));
  $("#btn-next").addEventListener("click", () => showStep(step + 1));

  /* =========================================================
     Percobaan 1: jarak buta
     ========================================================= */
  const TRACK_M = 120;
  const B = { kmh: 60, held: false, t0: 0, obstacle: 80, finished: false, raf: 0 };
  const bFill = $("#blind-fill");
  const bObs = $("#blind-obstacle");
  const bRead = $("#blind-readout");
  const bVerdict = $("#blind-verdict");
  const bHold = $("#blind-hold");

  function updateRefs() {
    for (const s of [3, 5, 7]) $("#ref-" + s).textContent = nf((B.kmh / 3.6) * s) + " m";
  }

  function resetBlind() {
    B.held = false;
    B.finished = false;
    B.obstacle = 55 + Math.random() * 50;
    bFill.style.width = "0%";
    bFill.classList.remove("crash");
    bObs.style.left = (B.obstacle / TRACK_M) * 100 + "%";
    bObs.classList.remove("unseen");
    bObs.textContent = "!";
    bHold.classList.remove("on");
    bRead.textContent = `Mobil mogok ada ${nf(B.obstacle)} m di depan. Tahan tombol untuk menatap HP.`;
    bVerdict.textContent = "";
    bVerdict.className = "verdict";
    updateRefs();
  }

  function stopBlind() {
    cancelAnimationFrame(B.raf);
    B.held = false;
    bHold.classList.remove("on");
  }

  function blindDist(now) {
    return (B.kmh / 3.6) * ((now - B.t0) / 1000);
  }

  function blindDown() {
    if (step !== 1 || !isOpen() || B.held) return;
    if (B.finished) resetBlind();
    B.held = true;
    B.t0 = performance.now();
    bHold.classList.add("on");
    bObs.classList.add("unseen");
    bObs.textContent = "?";
    bVerdict.textContent = "";
    bVerdict.className = "verdict";
    const loop = (now) => {
      if (!B.held) return;
      const d = blindDist(now);
      bFill.style.width = clamp((d / TRACK_M) * 100, 0, 100) + "%";
      bRead.textContent = `Kamu sudah melaju ${nf(d)} m tanpa melihat jalan (${nf((now - B.t0) / 1000, 1)} dtk).`;
      if (d >= B.obstacle) return blindEnd(true, d);
      B.raf = requestAnimationFrame(loop);
    };
    B.raf = requestAnimationFrame(loop);
  }

  function blindUp() {
    if (!B.held) return;
    const d = blindDist(performance.now());
    blindEnd(d >= B.obstacle, d);
  }

  function blindEnd(crash, d) {
    cancelAnimationFrame(B.raf);
    B.held = false;
    B.finished = true;
    bHold.classList.remove("on");
    bObs.classList.remove("unseen");
    bObs.textContent = "!";
    bFill.style.width = clamp((Math.min(d, B.obstacle + (crash ? 0 : 0)) / TRACK_M) * 100, 0, 100) + "%";
    bFill.classList.toggle("crash", crash);
    if (crash) {
      bRead.textContent = `Kamu menabrak di meter ke-${nf(B.obstacle)}.`;
      bVerdict.textContent =
        "Tabrakan. Mobil di depan tidak menunggu kamu selesai membaca. Tahan lagi untuk mencoba ulang.";
      bVerdict.className = "verdict bad";
    } else {
      const sisa = B.obstacle - d;
      bRead.textContent = `Kamu melaju ${nf(d)} m tanpa melihat. Sisa jarak ke mobil mogok: ${nf(sisa)} m.`;
      bVerdict.textContent =
        sisa < 15
          ? "Lolos, tapi nyaris. Dan tadi kamu tahu persis ada rintangan. Di jalan nyata kamu tidak tahu."
          : "Lolos, karena kamu sudah tahu posisi rintangannya sebelum menahan tombol. Di jalan nyata kamu tidak tahu.";
      bVerdict.className = "verdict ok";
    }
  }

  $$("#speed-seg button").forEach((b) =>
    b.addEventListener("click", () => {
      B.kmh = Number(b.dataset.kmh);
      $$("#speed-seg button").forEach((x) => x.classList.toggle("on", x === b));
      stopBlind();
      resetBlind();
    })
  );
  bHold.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    bHold.setPointerCapture(e.pointerId);
    blindDown();
  });
  ["pointerup", "pointercancel"].forEach((ev) => bHold.addEventListener(ev, blindUp));

  /* =========================================================
     Percobaan 2: dua tugas (jaga lajur + kombo)
     ========================================================= */
  const LIMIT = 20;
  const ZONE = 0.35;
  const ARROW = { U: "↑", D: "↓", L: "←", R: "→" };
  const CODE_DIR = { ArrowUp: "U", ArrowDown: "D", ArrowLeft: "L", ArrowRight: "R" };
  const L = {
    running: false, t: 0, x: 0, vx: 0, phone: 0, last: 0, raf: 0,
    kPhone: false, pPhone: false, kL: false, kR: false, bL: false, bR: false,
    seq: [], idx: 0, done: 0, out: 0, phoneT: 0,
  };
  const lLane = $("#lane");
  const lDot = $("#lane-dot");
  const lTiles = $("#lane-tiles");
  const lStatus = $("#lane-status");
  const lTimer = $("#lane-timer");
  const lResult = $("#lane-result");
  const lStart = $("#lane-start");
  const lPhoneBtn = $("#lane-phone");

  function makeSeq(len) {
    const all = ["U", "D", "L", "R"], out = [];
    while (out.length < len) {
      const pool = all.filter((d) => d !== out[out.length - 1]);
      out.push(pool[Math.floor(Math.random() * pool.length)]);
    }
    return out;
  }

  function renderTiles() {
    lTiles.innerHTML = L.seq
      .map((d, i) => `<div class="tile${i < L.idx ? " done" : i === L.idx ? " next" : ""}">${ARROW[d]}</div>`)
      .join("");
  }

  function resetLane() {
    Object.assign(L, {
      running: false, t: 0, x: 0, vx: 0, phone: 0, idx: 0, done: 0, out: 0, phoneT: 0,
      kPhone: false, pPhone: false, kL: false, kR: false, bL: false, bR: false,
    });
    L.seq = makeSeq(5);
    renderTiles();
    lDot.style.left = "50%";
    lLane.style.setProperty("--blur", "0px");
    lLane.classList.remove("out");
    lPhoneBtn.classList.remove("on");
    lTimer.textContent = nf(LIMIT, 1);
    lStatus.textContent = 'Tekan "Mulai" untuk menjalankan 20 detik.';
    lResult.textContent = "";
    lResult.className = "verdict";
    lStart.textContent = "Mulai 20 detik";
  }

  function startLane() {
    resetLane();
    L.running = true;
    L.last = performance.now();
    lStart.textContent = "Berjalan…";
    lStart.disabled = true;
    L.raf = requestAnimationFrame(laneLoop);
  }

  function stopLane(finalize) {
    cancelAnimationFrame(L.raf);
    const was = L.running;
    L.running = false;
    lStart.disabled = false;
    if (finalize && was) endLaneReport();
  }

  function laneLoop(now) {
    if (!L.running) return;
    const dt = Math.min(0.05, (now - L.last) / 1000);
    L.last = now;
    L.t += dt;

    const held = L.kPhone || L.pPhone;
    L.phone = clamp(L.phone + (held ? 1 : -1) * dt * 5, 0, 1);
    const steer = (L.kR || L.bR ? 1 : 0) - (L.kL || L.bL ? 1 : 0);

    // Rumus yang sama dengan game: HP terbuka = setir lambat + melenceng pelan-pelan
    const hard = L.phone;
    const auth = 1 - 0.45 * hard;
    const resp = 14 - 11 * hard;
    const wander = Math.sin(L.t * 1.3) * 0.6 + Math.sin(L.t * 2.9 + 1.7) * 0.4;
    const target = steer * 1.6 * auth + wander * 0.6 * hard;
    L.vx += (target - L.vx) * Math.min(1, resp * dt);
    L.x += L.vx * dt;
    if (Math.abs(L.x) > 1) { L.x = Math.sign(L.x); L.vx = 0; }

    const outside = Math.abs(L.x) > ZONE;
    if (outside) L.out += dt;
    if (L.phone > 0.5) L.phoneT += dt;

    lDot.style.left = 50 + L.x * 50 + "%";
    lLane.style.setProperty("--blur", (L.phone * 3).toFixed(1) + "px");
    lLane.classList.toggle("out", outside);
    lPhoneBtn.classList.toggle("on", held);
    lTimer.textContent = nf(Math.max(0, LIMIT - L.t), 1);
    lStatus.textContent = outside
      ? "Kamu keluar lajur!"
      : L.phone > 0.85
      ? "HP terbuka: ketik kombo, tapi perhatikan titikmu."
      : "HP tertutup: kamu bisa fokus ke lajur.";

    if (L.t >= LIMIT) return stopLane(true);
    L.raf = requestAnimationFrame(laneLoop);
  }

  function endLaneReport() {
    L.phone = 0;
    lPhoneBtn.classList.remove("on");
    lLane.style.setProperty("--blur", "0px");
    lStart.textContent = "Coba lagi";
    lTimer.textContent = nf(0, 1);
    const pct = Math.round((L.out / LIMIT) * 100);
    lStatus.textContent = "Selesai.";
    lResult.textContent =
      `Kombo selesai: ${L.done}. Di luar lajur: ${nf(L.out, 1)} dtk (${pct}%). HP terbuka: ${nf(L.phoneT, 1)} dtk. ` +
      (pct >= 20
        ? "Ini di jalur kosong tanpa mobil lain. Di jalan sungguhan, selisih itu bisa jadi tabrakan."
        : "Kamu cukup terkendali di sini. Coba bayangkan ada mobil di depan yang tiba-tiba mengerem.");
    lResult.className = "verdict " + (pct >= 20 ? "bad" : "ok");
  }

  function lanePress(d) {
    if (!L.running) return;
    if (L.phone <= 0.85) {
      lStatus.textContent = "Tahan tombol HP (SPASI) dulu, baru panah bisa dipakai.";
      return;
    }
    if (L.seq[L.idx] === d) {
      L.idx++;
      if (L.idx >= L.seq.length) { L.done++; L.seq = makeSeq(5); L.idx = 0; }
    } else {
      L.idx = 0;
      lTiles.classList.remove("shake");
      void lTiles.offsetWidth;
      lTiles.classList.add("shake");
    }
    renderTiles();
  }

  lStart.addEventListener("click", () => { lStart.blur(); startLane(); });
  const holdBtn = (el, key) => {
    el.addEventListener("pointerdown", (e) => { e.preventDefault(); el.setPointerCapture(e.pointerId); L[key] = true; });
    ["pointerup", "pointercancel"].forEach((ev) => el.addEventListener(ev, () => { L[key] = false; }));
  };
  holdBtn($("#lane-left"), "bL");
  holdBtn($("#lane-right"), "bR");
  holdBtn(lPhoneBtn, "pPhone");
  $$("#lane-pad button").forEach((b) =>
    b.addEventListener("pointerdown", (e) => { e.preventDefault(); lanePress(b.dataset.d); })
  );

  /* =========================================================
     Keyboard (saat overlay terbuka)
     ========================================================= */
  const interactive = () => step === 1 || step === 2;

  window.addEventListener("keydown", (e) => {
    if (!isOpen()) return;
    if (e.code === "Escape" && hasStartedOnce) { closeAndResume(); return; }

    if (interactive() && ["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.code)) {
      e.preventDefault();
      if (document.activeElement && document.activeElement.tagName === "BUTTON") document.activeElement.blur();
    }
    $$("kbd[data-k]").forEach((k) => {
      if (k.dataset.k === e.code) { k.classList.add("lit"); setTimeout(() => k.classList.remove("lit"), 180); }
    });

    if (step === 1 && e.code === "Space" && !e.repeat) blindDown();
    if (step === 2) {
      if (e.code === "Space") L.kPhone = true;
      if (e.code === "KeyA") L.kL = true;
      if (e.code === "KeyD") L.kR = true;
      if (!e.repeat && CODE_DIR[e.code]) lanePress(CODE_DIR[e.code]);
    }
  });

  window.addEventListener("keyup", (e) => {
    if (!isOpen()) return;
    if (interactive() && e.code === "Space") e.preventDefault();
    if (step === 1 && e.code === "Space") blindUp();
    if (e.code === "Space") L.kPhone = false;
    if (e.code === "KeyA") L.kL = false;
    if (e.code === "KeyD") L.kR = false;
  });
  window.addEventListener("blur", () => {
    L.kPhone = L.kL = L.kR = false;
    blindUp();
  });

  /* =========================================================
     Kontrol game: mulai, jeda, ulang, buka panduan
     ========================================================= */
  const startBtn = $("#start-sim-btn");
  const cdScreen = $("#countdown-screen");
  const cdNum = $("#cd-num");

  function closeOverlay() {
    stopBlind();
    stopLane(false);
    overlay.classList.add("hidden");
  }
  function closeAndResume() {
    closeOverlay();
    if (typeof window.driveSafePause === "function") window.driveSafePause(false);
  }

  startBtn.addEventListener("click", () => {
    startBtn.blur();
    closeOverlay();
    if (!hasStartedOnce) {
      hasStartedOnce = true;
      cdScreen.classList.add("show");
      let count = 3;
      cdNum.textContent = count;
      const iv = setInterval(() => {
        count--;
        if (count > 0) cdNum.textContent = count;
        else {
          clearInterval(iv);
          cdScreen.classList.remove("show");
          if (typeof window.driveSafeStart === "function") window.driveSafeStart();
        }
      }, 600);
    } else if (typeof window.driveSafePause === "function") {
      window.driveSafePause(false);
    }
  });

  $("#btn-open-edu").addEventListener("click", (e) => {
    e.currentTarget.blur();
    if (typeof window.driveSafePause === "function") window.driveSafePause(true);
    startBtn.textContent = hasStartedOnce ? "Kembali ke simulasi" : "Mulai simulasi";
    overlay.classList.remove("hidden");
    showStep(step);
  });

  $("#btn-pause").addEventListener("click", (e) => {
    e.currentTarget.blur();
    if (typeof window.driveSafePause === "function") window.driveSafePause();
  });

  $("#btn-restart").addEventListener("click", (e) => {
    e.currentTarget.blur();
    hasStartedOnce = true;
    closeOverlay();
    if (typeof window.driveSafeStart === "function") window.driveSafeStart();
  });

  showStep(1);
})();