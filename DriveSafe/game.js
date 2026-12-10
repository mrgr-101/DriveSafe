"use strict";
(() => {
    "use strict";
    const W = 960, H = 540, HORIZON = 200, F = 520, CAM_H = 1.25, ROAD = 4.5;
    const MAX_V = 30;
    const GOAL = 2500;
    const TIME = 130;
    const CRASH_DELAY = 0.9;
    const LANES = [-0.667, 0, 0.667];
    const CAR_COLORS = ["#d93b3b", "#f0c419", "#3b82d9", "#e8e8ee", "#2fa66a", "#e2742b"];
    const TEMPLATES = [
        { sender: "Tim Kantor", text: "Mohon segera kirim laporan mingguan.", len: 6, ttl: 22 },
        { sender: "Bos", text: "Balas pesan klien sebelum jam 10.", len: 6, ttl: 20 },
        { sender: "Absensi", text: "Isi daftar hadir hari ini.", len: 4, ttl: 16 },
        { sender: "Grup Kerja", text: "Konfirmasi kehadiran rapat.", len: 5, ttl: 18 },
        { sender: "Finance", text: "Setujui pengajuan anggaran.", len: 7, ttl: 24 },
        { sender: "Klien", text: "Cek revisi desain terbaru.", len: 5, ttl: 18 },
    ];
    const ARROW = { U: "\u2191", D: "\u2193", L: "\u2190", R: "\u2192" };
    const KEY_DIR = { ArrowUp: "U", ArrowDown: "D", ArrowLeft: "L", ArrowRight: "R" };
    const PAD_ORDER = ["L", "D", "U", "R"];
    const PAD_BTN = { x: 294, y: 392, w: 84, h: 58, gap: 12 };
    const padRect = (i) => ({ x: PAD_BTN.x + i * (PAD_BTN.w + PAD_BTN.gap), y: PAD_BTN.y, w: PAD_BTN.w, h: PAD_BTN.h });
    const canvas = document.getElementById("game");
    const ctx = canvas.getContext("2d");
    canvas.width = W;
    canvas.height = H;
    const off = document.createElement("canvas");
    off.width = W;
    off.height = H;
    const octx = off.getContext("2d");
    const BTN = {
        left: { x: 70, y: 480, r: 44 }, right: { x: 170, y: 480, r: 44 },
        brake: { x: 800, y: 480, r: 44 }, gas: { x: 893, y: 480, r: 44 },
    };
    const PAUSE = { x: 917, y: 42, r: 26 };
    const PHONE = { x: 200, y: 40, w: 560, h: 460 };
    let mode = "menu";
    let g = newGame();
    const keys = new Set();
    const ptrs = new Map();
    const btns = new Map();
    function newGame() {
        return {
            x: 0, vx: 0, v: 0, dist: 0, time: TIME, perf: 100,
            cars: [], tasks: [], spawnCar: 1, spawnTask: 5,
            shake: 0, flash: 0, phone: 0, clock: 0, crashT: 0, crashMsg: "",
            blindDist: 0, blindTime: 0, done: 0, missed: 0,
            pressT: { U: 0, D: 0, L: 0, R: 0 },
            toast: "", toastT: 0, toastColor: "#2563eb",
            win: false, title: "", msg: "",
        };
    }
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    const ease = (t) => 1 - Math.pow(1 - t, 3);
    const hash = (n) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };
    const fmt = (s) => {
        const t = Math.max(0, Math.ceil(s));
        return String(Math.floor(t / 60)).padStart(2, "0") + ":" + String(t % 60).padStart(2, "0");
    };
    function rr(c, x, y, w, h, r) {
        c.beginPath();
        c.roundRect(x, y, w, h, r);
    }
    function makeSeq(len) {
        const all = ["U", "D", "L", "R"], out = [];
        while (out.length < len) {
            const pool = all.filter((d) => d !== out[out.length - 1]);
            out.push(pool[Math.floor(Math.random() * pool.length)]);
        }
        return out;
    }
    function say(text, color) { g.toast = text; g.toastT = 2.2; g.toastColor = color; }
    const held = (kind) => { for (const k of btns.values())
        if (k === kind)
            return true; return false; };
    let spaceLock = false;
    const phoneHeld = () => (keys.has("Space") && !spaceLock) || ptrs.size > 0;
    const inCircle = (p, b) => (p.x - b.x) ** 2 + (p.y - b.y) ** 2 <= b.r * b.r;
    function start() {
        g = newGame();
        ptrs.clear();
        btns.clear();
        mode = "play";
        say("Tahan W untuk mulai melaju", "#2563eb");
    }
    function finish(win, title, msg) {
        g.win = win;
        g.title = title;
        g.msg = msg;
        mode = "end";
        ptrs.clear();
        btns.clear();
    }
    const phoneOpen = () => g.crashT <= 0 && g.phone > 0.85 && phoneHeld();
    function press(d) {
        g.pressT[d] = 0.15;
        const t = g.tasks[0];
        if (!t)
            return;
        if (t.seq[t.idx] === d) {
            t.idx++;
            t.ok = 0.12;
        }
        else {
            t.idx = 0;
            t.wrong = 0.4;
        }
    }
    function padHit(p) {
        let hit = -1;
        if (phoneOpen() && g.tasks.length > 0) {
            for (let i = 0; i < 4; i++) {
                const r = padRect(i);
                if (p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h)
                    hit = i;
            }
        }
        if (hit !== p.pad) {
            p.pad = hit;
            if (hit >= 0)
                press(PAD_ORDER[hit]);
        }
    }
    window.addEventListener("keydown", (e) => {
        if (["KeyW", "KeyA", "KeyS", "KeyD", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code))
            e.preventDefault();
        keys.add(e.code);
        if (mode === "play" && !e.repeat && KEY_DIR[e.code] && phoneOpen())
            press(KEY_DIR[e.code]);
        if (e.code === "Enter" || e.code === "Space") {
            if (mode === "menu" || mode === "end") {
                start();
                if (e.code === "Space")
                    spaceLock = true;
            }
        }
        if (e.code === "KeyP" || e.code === "Escape") {
            if (mode === "play") {
                mode = "pause";
                ptrs.clear();
                btns.clear();
            }
            else if (mode === "pause")
                mode = "play";
        }
    });
    window.addEventListener("keyup", (e) => { keys.delete(e.code); if (e.code === "Space")
        spaceLock = false; });
    window.addEventListener("blur", () => { keys.clear(); ptrs.clear(); btns.clear(); });
    function pos(e) {
        const r = canvas.getBoundingClientRect();
        return { x: ((e.clientX - r.left) * W) / r.width, y: ((e.clientY - r.top) * H) / r.height };
    }
    canvas.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        canvas.setPointerCapture(e.pointerId);
        const p = pos(e);
        if (mode === "menu" || mode === "end") {
            start();
            return;
        }
        if (mode === "pause") {
            mode = "play";
            return;
        }
        if (inCircle(p, PAUSE)) {
            mode = "pause";
            ptrs.clear();
            btns.clear();
            return;
        }
        let kind = "";
        for (const k of Object.keys(BTN))
            if (inCircle(p, BTN[k]))
                kind = k;
        if (kind) {
            btns.set(e.pointerId, kind);
            return;
        }
        if (e.pointerType === "mouse")
            return;
        const q = { x: p.x, y: p.y, pad: -1 };
        ptrs.set(e.pointerId, q);
        padHit(q);
    });
    canvas.addEventListener("pointermove", (e) => {
        const q = ptrs.get(e.pointerId);
        if (q) {
            const p = pos(e);
            q.x = p.x;
            q.y = p.y;
            padHit(q);
        }
    });
    const release = (e) => { ptrs.delete(e.pointerId); btns.delete(e.pointerId); };
    canvas.addEventListener("pointerup", release);
    canvas.addEventListener("pointercancel", release);
    canvas.addEventListener("contextmenu", (e) => e.preventDefault());
    function update(dt) {
        g.clock += dt;
        if (g.crashT > 0) {
            g.crashT -= dt;
            g.shake = Math.max(0, g.shake - dt * 1.1);
            g.flash = Math.max(0, g.flash - dt * 1.1);
            g.phone = clamp(g.phone - dt * 5, 0, 1);
            g.toastT = Math.max(0, g.toastT - dt);
            if (g.crashT <= 0)
                finish(false, "Kecelakaan!", g.crashMsg);
            return;
        }
        const hold = phoneHeld();
        const arrows = !hold && g.phone < 0.2;
        const gas = keys.has("KeyW") || (arrows && keys.has("ArrowUp")) || held("gas");
        const brake = keys.has("KeyS") || (arrows && keys.has("ArrowDown")) || held("brake");
        const left = keys.has("KeyA") || (arrows && keys.has("ArrowLeft")) || held("left");
        const right = keys.has("KeyD") || (arrows && keys.has("ArrowRight")) || held("right");
        for (const d of ["U", "D", "L", "R"])
            g.pressT[d] = Math.max(0, g.pressT[d] - dt);
        const offroad = Math.abs(g.x) > 1.0;
        const maxV = offroad ? 9 : MAX_V;
        if (gas)
            g.v += 9 * dt;
        else
            g.v -= 2.5 * dt;
        if (brake)
            g.v -= 28 * dt;
        if (g.v > maxV)
            g.v = Math.max(maxV, g.v - 20 * dt);
        g.v = Math.max(0, g.v);
        const steer = (right ? 1 : 0) - (left ? 1 : 0);
        const hard = g.phone * (0.35 + 0.65 * clamp(g.v / MAX_V, 0, 1));
        const grip = Math.min(1, g.v / 8);
        const auth = 1 - 0.45 * hard;
        const resp = 14 - 11 * hard;
        const wander = Math.sin(g.clock * 1.3) * 0.6 + Math.sin(g.clock * 2.9 + 1.7) * 0.4;
        const target = (steer * 1.6 * auth + wander * 0.6 * hard) * grip;
        g.vx += (target - g.vx) * Math.min(1, resp * dt);
        g.x += g.vx * dt;
        if (g.x < -1.35 || g.x > 1.35) {
            g.x = clamp(g.x, -1.35, 1.35);
            g.vx = 0;
        }
        if (offroad)
            g.shake = Math.max(g.shake, 0.25);
        g.dist += g.v * dt;
        g.time -= dt;
        g.shake = Math.max(0, g.shake - dt * 1.5);
        g.flash = Math.max(0, g.flash - dt * 1.8);
        g.toastT = Math.max(0, g.toastT - dt);
        g.phone = clamp(g.phone + (hold ? 1 : -1) * dt * 5, 0, 1);
        if (g.phone > 0.5) {
            g.blindDist += g.v * dt;
            g.blindTime += dt;
        }
        g.spawnTask -= dt;
        if (g.spawnTask <= 0 && g.tasks.length < 3) {
            const free = TEMPLATES.filter((t) => !g.tasks.some((k) => k.sender === t.sender));
            const t = free[Math.floor(Math.random() * free.length)];
            g.tasks.push({ sender: t.sender, text: t.text, ttl: t.ttl, left: t.ttl, seq: makeSeq(t.len), idx: 0, wrong: 0, ok: 0 });
            g.spawnTask = 7 + Math.random() * 6;
        }
        for (const t of [...g.tasks]) {
            t.left -= dt;
            t.wrong = Math.max(0, t.wrong - dt);
            t.ok = Math.max(0, t.ok - dt);
            if (t.idx >= t.seq.length) {
                g.tasks.splice(g.tasks.indexOf(t), 1);
                g.done++;
                g.perf = Math.min(100, g.perf + 8);
                say("Tugas selesai! Kinerja +8", "#16a34a");
            }
            else if (t.left <= 0) {
                g.tasks.splice(g.tasks.indexOf(t), 1);
                g.missed++;
                g.perf -= 25;
                say("Pesan terlewat! Kinerja -25", "#dc2626");
            }
        }
        g.spawnCar -= dt;
        if (g.spawnCar <= 0) {
            const lx = LANES[Math.floor(Math.random() * 3)] + (Math.random() - 0.5) * 0.12;
            if (!g.cars.some((c) => Math.abs(c.tx - lx) < 0.4 && c.z > 120)) {
                const lane = LANES.reduce((b, l, i) => (Math.abs(l - lx) < Math.abs(LANES[b] - lx) ? i : b), 0);
                g.cars.push({
                    x: lx, z: 170, v: 7 + Math.random() * 9, color: CAR_COLORS[Math.floor(Math.random() * CAR_COLORS.length)],
                    lane, tx: lx, jit: lx - LANES[lane], think: 1.5 + Math.random() * 3.5, sig: 0, wait: 0, pending: -1,
                });
            }
            g.spawnCar = 0.9 + Math.random() * 1.3;
        }
        for (const c of [...g.cars]) {
            const lead = g.cars.find((o) => o !== c && Math.abs(o.x - c.x) < 0.4 && o.z > c.z && o.z - c.z < 9);
            c.z += ((lead ? Math.min(c.v, lead.v) : c.v) - g.v) * dt;
            if (c.z < -8) {
                g.cars.splice(g.cars.indexOf(c), 1);
                continue;
            }
            if (c.pending >= 0) {
                c.wait -= dt;
                if (c.wait <= 0) {
                    c.lane = c.pending;
                    c.tx = LANES[c.lane] + c.jit;
                    c.pending = -1;
                    c.sig = 0;
                    c.think = 3 + Math.random() * 4;
                }
            }
            else {
                c.think -= dt;
                if (c.think <= 0) {
                    c.think = 2 + Math.random() * 3;
                    if (c.z > 25 && Math.random() < 0.75) {
                        const opts = [c.lane - 1, c.lane + 1].filter((l) => l >= 0 && l < LANES.length &&
                            !g.cars.some((o) => o !== c && Math.abs(LANES[o.pending >= 0 ? o.pending : o.lane] - LANES[l]) < 0.3 && Math.abs(o.z - c.z) < 14));
                        if (opts.length) {
                            c.pending = opts[Math.floor(Math.random() * opts.length)];
                            c.sig = c.pending > c.lane ? 1 : -1;
                            c.wait = Math.random() < 0.6 ? 0.55 : 0;
                            if (c.wait === 0)
                                c.sig = 0;
                        }
                    }
                }
            }
            const step = 0.55 * dt;
            c.x += clamp(c.tx - c.x, -step, step);
            if (c.z < 3 && c.z > -1 && Math.abs(c.x - g.x) < 0.3) {
                g.cars.splice(g.cars.indexOf(c), 1);
                g.v = 0;
                g.vx = 0;
                g.crashT = CRASH_DELAY;
                g.shake = 1;
                g.flash = 1;
                g.crashMsg = g.phone > 0.5
                    ? "Kamu menabrak saat pandanganmu ada di HP."
                    : "Kamu menabrak kendaraan lain.";
                say("Tabrakan!", "#dc2626");
                return;
            }
        }
        if (g.perf <= 0)
            finish(false, "Kinerja habis", "Terlalu banyak pesan terlewat. Tidak apa asal tidak mengorbankan keselamatan.");
        else if (g.time <= 0)
            finish(false, "Waktu habis", "Kamu tidak sampai tujuan tepat waktu.");
        else if (g.dist >= GOAL)
            finish(true, "Sampai tujuan!", "Kamu tiba dengan selamat.");
    }
    function drawCar(c, car) {
        const s = F / car.z;
        const sx = W / 2 + (car.x - g.x) * ROAD * s, by = HORIZON + CAM_H * s;
        const w = 1.8 * s, h = 1.35 * s;
        c.fillStyle = "rgba(0,0,0,0.3)";
        c.beginPath();
        c.ellipse(sx, by, w * 0.6, h * 0.1, 0, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = "#1c1c26";
        c.fillRect(sx - w * 0.48, by - h * 0.18, w * 0.2, h * 0.18);
        c.fillRect(sx + w * 0.28, by - h * 0.18, w * 0.2, h * 0.18);
        c.fillStyle = car.color;
        rr(c, sx - w / 2, by - h * 0.7, w, h * 0.55, w * 0.06);
        c.fill();
        c.fillStyle = "rgba(0,0,0,0.22)";
        rr(c, sx - w * 0.38, by - h, w * 0.76, h * 0.42, w * 0.08);
        c.fill();
        c.fillStyle = car.color;
        rr(c, sx - w * 0.38, by - h, w * 0.76, h * 0.42, w * 0.08);
        c.globalAlpha = 0.9;
        c.fill();
        c.globalAlpha = 1;
        c.fillStyle = "#a9d4f5";
        rr(c, sx - w * 0.31, by - h * 0.94, w * 0.62, h * 0.28, w * 0.05);
        c.fill();
        const blink = car.sig !== 0 && Math.floor(g.clock * 6) % 2 === 0;
        c.fillStyle = blink && car.sig < 0 ? "#ffb020" : "#ff3b3b";
        c.fillRect(sx - w * 0.46, by - h * 0.55, w * 0.18, h * 0.12);
        c.fillStyle = blink && car.sig > 0 ? "#ffb020" : "#ff3b3b";
        c.fillRect(sx + w * 0.28, by - h * 0.55, w * 0.18, h * 0.12);
        c.fillStyle = "#f5f5f5";
        c.fillRect(sx - w * 0.14, by - h * 0.36, w * 0.28, h * 0.1);
    }
    function drawScene(c) {
        c.save();
        if (g.shake > 0)
            c.translate((Math.random() - 0.5) * 14 * g.shake, (Math.random() - 0.5) * 14 * g.shake);
        const sky = c.createLinearGradient(0, 0, 0, HORIZON);
        sky.addColorStop(0, "#7fb6f2");
        sky.addColorStop(1, "#d3e8fb");
        c.fillStyle = sky;
        c.fillRect(-20, -20, W + 40, HORIZON + 20);
        c.fillStyle = "#9db7d6";
        c.beginPath();
        c.moveTo(-20, HORIZON);
        for (let x = -20; x <= W + 20; x += 20)
            c.lineTo(x, HORIZON - 30 - Math.sin(x * 0.011) * 18 - Math.sin(x * 0.031) * 8);
        c.lineTo(W + 20, HORIZON);
        c.fill();
        for (let y = HORIZON + 2; y < H + 4; y += 3) {
            const s = (y - HORIZON) / CAM_H, z = F / s, wz = z + g.dist;
            const band = Math.floor(wz / 10) % 2 === 0;
            c.fillStyle = band ? "#5c9e4a" : "#549443";
            c.fillRect(-20, y, W + 40, 3);
            const cx = W / 2 - g.x * ROAD * s, hw = ROAD * s;
            c.fillStyle = band ? "#4b4f5c" : "#474b58";
            c.fillRect(cx - hw, y, hw * 2, 3);
            const ew = 0.18 * s;
            c.fillStyle = "#f4f4f4";
            c.fillRect(cx - hw, y, ew, 3);
            c.fillRect(cx + hw - ew, y, ew, 3);
            if (Math.floor(wz / 5) % 2 === 0) {
                const dw = 0.12 * s;
                for (const lx of [-0.333, 0.333])
                    c.fillRect(cx + lx * hw - dw / 2, y, dw, 3);
            }
        }
        const palette = ["#b9c4d6", "#c98a8a", "#8aa6c9", "#d3c28a"];
        for (const side of [-1, 1]) {
            const first = Math.floor((g.dist + 240) / 24);
            for (let i = first;; i--) {
                const wz = i * 24 + (side > 0 ? 12 : 0) - g.dist;
                if (wz < 2)
                    break;
                if (wz > 240)
                    continue;
                const h1 = hash(i * 2 + (side > 0 ? 1 : 0));
                const s = F / wz, by = HORIZON + CAM_H * s;
                if (h1 > 0.78) {
                    const bw = 6 + h1 * 4, bh = 8 + hash(i + 9) * 12;
                    const xm = side * (ROAD + 3 + bw / 2 + 1);
                    const sx = W / 2 + (xm - g.x * ROAD) * s;
                    c.fillStyle = palette[i & 3];
                    c.fillRect(sx - (bw * s) / 2, by - bh * s, bw * s, bh * s);
                    c.fillStyle = "rgba(0,0,0,0.15)";
                    c.fillRect(sx - (bw * s) / 2, by - bh * s, bw * s, 0.8 * s);
                }
                else {
                    const xm = side * (ROAD + 4 + h1 * 8);
                    const sx = W / 2 + (xm - g.x * ROAD) * s;
                    c.fillStyle = "#6b4a2f";
                    c.fillRect(sx - 0.25 * s, by - 2.2 * s, 0.5 * s, 2.2 * s);
                    c.fillStyle = "#3f8a3c";
                    c.beginPath();
                    c.arc(sx, by - 3.6 * s, (1.6 + h1 * 0.8) * s, 0, Math.PI * 2);
                    c.fill();
                    c.fillStyle = "#4ea04a";
                    c.beginPath();
                    c.arc(sx - 0.4 * s, by - 4 * s, 1.1 * s, 0, Math.PI * 2);
                    c.fill();
                }
            }
        }
        const zf = GOAL - g.dist;
        if (zf > 2 && zf < 240) {
            const s = F / zf, by = HORIZON + CAM_H * s;
            const lx = W / 2 + (-1.1 * ROAD - g.x * ROAD) * s, rx = W / 2 + (1.1 * ROAD - g.x * ROAD) * s;
            c.fillStyle = "#2a2f45";
            c.fillRect(lx - 0.25 * s, by - 6 * s, 0.5 * s, 6 * s);
            c.fillRect(rx - 0.25 * s, by - 6 * s, 0.5 * s, 6 * s);
            c.fillStyle = "#2a2f45";
            c.fillRect(lx, by - 6 * s, rx - lx, 1.8 * s);
            c.fillStyle = "#fff";
            c.textAlign = "center";
            c.textBaseline = "middle";
            c.font = `bold ${Math.min(1.3 * s, 140)}px system-ui, sans-serif`;
            c.fillText("FINISH", (lx + rx) / 2, by - 5.1 * s);
        }
        for (const car of [...g.cars].sort((a, b) => b.z - a.z))
            if (car.z > 1.5)
                drawCar(c, car);
        drawCockpit(c);
        c.restore();
    }
    function drawCockpit(c) {
        c.fillStyle = "#26263a";
        c.beginPath();
        c.moveTo(0, 470);
        c.lineTo(250, 430);
        c.lineTo(400, 470);
        c.lineTo(400, 540);
        c.lineTo(0, 540);
        c.fill();
        c.beginPath();
        c.moveTo(W, 470);
        c.lineTo(710, 430);
        c.lineTo(560, 470);
        c.lineTo(560, 540);
        c.lineTo(W, 540);
        c.fill();
        c.strokeStyle = "#26263a";
        c.lineWidth = 14;
        c.beginPath();
        c.moveTo(110, 400);
        c.lineTo(250, 440);
        c.stroke();
        c.beginPath();
        c.moveTo(850, 400);
        c.lineTo(710, 440);
        c.stroke();
        c.fillStyle = "#f2f4fa";
        c.strokeStyle = "#cbd2e3";
        c.lineWidth = 3;
        c.beginPath();
        c.ellipse(80, 345, 62, 46, -0.35, 0, Math.PI * 2);
        c.fill();
        c.stroke();
        c.beginPath();
        c.ellipse(880, 345, 62, 46, 0.35, 0, Math.PI * 2);
        c.fill();
        c.stroke();
        c.fillStyle = "#6e5d80";
        c.beginPath();
        c.moveTo(330, 540);
        c.lineTo(400, 462);
        c.lineTo(560, 462);
        c.lineTo(630, 540);
        c.fill();
        c.fillStyle = "#3a3050";
        c.beginPath();
        c.arc(480, 515, 52, 0, Math.PI * 2);
        c.fill();
        c.strokeStyle = "#cbbfe0";
        c.lineWidth = 2;
        for (let i = 0; i <= 6; i++) {
            const a = Math.PI * (1.05 + 0.9 * (i / 6));
            c.beginPath();
            c.moveTo(480 + Math.cos(a) * 42, 515 + Math.sin(a) * 42);
            c.lineTo(480 + Math.cos(a) * 49, 515 + Math.sin(a) * 49);
            c.stroke();
        }
        const a = Math.PI * (1.05 + 0.9 * clamp(g.v / MAX_V, 0, 1));
        c.strokeStyle = "#ff5a5a";
        c.lineWidth = 3;
        c.beginPath();
        c.moveTo(480, 515);
        c.lineTo(480 + Math.cos(a) * 40, 515 + Math.sin(a) * 40);
        c.stroke();
        c.fillStyle = "#fff";
        c.textAlign = "center";
        c.textBaseline = "middle";
        c.font = "bold 16px system-ui, sans-serif";
        c.fillText(String(Math.round(g.v * 3.6)), 480, 530);
    }
    function chip(x, y, w, h) {
        ctx.fillStyle = "rgba(38,50,76,0.88)";
        rr(ctx, x, y, w, h, 14);
        ctx.fill();
    }
    function drawHUD() {
        ctx.textBaseline = "middle";
        chip(24, 18, 150, 48);
        ctx.strokeStyle = "#fff";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(52, 42, 12, 0, Math.PI * 2);
        ctx.moveTo(52, 34);
        ctx.lineTo(52, 42);
        ctx.lineTo(58, 45);
        ctx.stroke();
        ctx.fillStyle = g.time < 15 ? "#ff6b6b" : "#fff";
        ctx.textAlign = "left";
        ctx.font = "bold 28px system-ui, sans-serif";
        ctx.fillText(fmt(g.time), 78, 43);
        const rem = Math.max(0, GOAL - g.dist);
        chip(720, 18, 160, 48);
        ctx.fillStyle = "#f5c518";
        ctx.fillRect(738, 30, 3, 24);
        ctx.beginPath();
        ctx.moveTo(741, 30);
        ctx.lineTo(758, 36);
        ctx.lineTo(741, 43);
        ctx.fill();
        ctx.fillStyle = "#fff";
        ctx.font = "bold 24px system-ui, sans-serif";
        ctx.fillText((rem / 1000).toFixed(2) + " km", 768, 43);
        ctx.fillStyle = "rgba(38,50,76,0.88)";
        ctx.beginPath();
        ctx.arc(PAUSE.x, PAUSE.y, PAUSE.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#fff";
        ctx.fillRect(PAUSE.x - 8, PAUSE.y - 10, 6, 20);
        ctx.fillRect(PAUSE.x + 2, PAUSE.y - 10, 6, 20);
        ctx.textAlign = "left";
        ctx.font = "13px system-ui, sans-serif";
        ctx.fillStyle = "#26324c";
        ctx.fillText("Kinerja", 200, 28);
        ctx.fillStyle = "rgba(38,50,76,0.5)";
        rr(ctx, 200, 36, 220, 12, 6);
        ctx.fill();
        ctx.fillStyle = g.perf > 40 ? "#22c55e" : "#f59e0b";
        rr(ctx, 200, 36, Math.max(8, 220 * g.perf / 100), 12, 6);
        ctx.fill();
        const ar = !phoneHeld() && g.phone < 0.2;
        const kd = (k) => (k === "left" ? keys.has("KeyA") || (ar && keys.has("ArrowLeft")) : k === "right" ? keys.has("KeyD") || (ar && keys.has("ArrowRight")) : k === "gas" ? keys.has("KeyW") || (ar && keys.has("ArrowUp")) : keys.has("KeyS") || (ar && keys.has("ArrowDown"))) || held(k);
        for (const k of Object.keys(BTN)) {
            const b = BTN[k], on = kd(k);
            ctx.fillStyle = on ? "rgba(255,255,255,0.45)" : "rgba(40,48,66,0.55)";
            ctx.beginPath();
            ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = k === "gas" ? "#22c55e" : "rgba(255,255,255,0.6)";
            ctx.lineWidth = 4;
            ctx.stroke();
            ctx.fillStyle = "#fff";
            ctx.textAlign = "center";
            ctx.font = k === "left" || k === "right" ? "bold 38px system-ui, sans-serif" : "bold 20px system-ui, sans-serif";
            ctx.fillText(k === "left" ? "\u2190" : k === "right" ? "\u2192" : k === "gas" ? "GAS" : "BRAKE", b.x, b.y + 2);
        }
        if (g.tasks.length > 0 && g.phone < 1) {
            const t = g.tasks[0], a = 1 - ease(g.phone), bump = Math.sin(g.clock * 6) * 2;
            ctx.globalAlpha = a;
            ctx.fillStyle = "#f1f5fb";
            rr(ctx, 640 + bump, 84, 296, 92, 16);
            ctx.fill();
            ctx.fillStyle = "#2563eb";
            rr(ctx, 640 + bump, 84, 296, 40, 16);
            ctx.fill();
            ctx.fillRect(640 + bump, 106, 296, 18);
            ctx.fillStyle = "#fff";
            ctx.textAlign = "left";
            ctx.font = "bold 18px system-ui, sans-serif";
            ctx.fillText(t.sender, 656 + bump, 104);
            ctx.textAlign = "right";
            ctx.fillText(g.tasks.length + " baru", 920 + bump, 104);
            ctx.textAlign = "left";
            ctx.fillStyle = "#1e293b";
            ctx.font = "15px system-ui, sans-serif";
            ctx.fillText(t.text.length > 34 ? t.text.slice(0, 33) + "\u2026" : t.text, 656 + bump, 140);
            ctx.fillStyle = "#2563eb";
            ctx.font = "bold 14px system-ui, sans-serif";
            ctx.fillText("Tahan SPASI untuk membuka HP", 656 + bump, 162);
            ctx.globalAlpha = 1;
        }
    }
    function drawPhone() {
        const e = ease(g.phone), sc = 0.7 + 0.3 * e;
        ctx.save();
        ctx.globalAlpha = e;
        ctx.translate(W / 2, H / 2);
        ctx.scale(sc, sc);
        ctx.translate(-W / 2, -H / 2);
        const P = PHONE, sx = P.x + 12, sy = P.y + 12, sw = P.w - 24;
        ctx.fillStyle = "#111a2e";
        rr(ctx, P.x, P.y, P.w, P.h, 36);
        ctx.fill();
        ctx.strokeStyle = "#3a4668";
        ctx.lineWidth = 4;
        ctx.stroke();
        ctx.fillStyle = "#f1f5fb";
        rr(ctx, sx, sy, sw, P.h - 24, 26);
        ctx.fill();
        ctx.fillStyle = "#1d5fd8";
        rr(ctx, sx, sy, sw, 76, 26);
        ctx.fill();
        ctx.fillRect(sx, sy + 40, sw, 36);
        ctx.fillStyle = "#3b82f6";
        ctx.fillRect(sx, sy + 36, sw, 64);
        ctx.fillStyle = "#111a2e";
        rr(ctx, W / 2 - 50, sy, 100, 18, 9);
        ctx.fill();
        ctx.fillStyle = "#fff";
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        ctx.font = "16px system-ui, sans-serif";
        ctx.fillText("9:41", sx + 24, sy + 14);
        ctx.fillRect(sx + sw - 74, sy + 8, 28, 12);
        ctx.globalAlpha = e * 0.5;
        ctx.fillRect(sx + sw - 40, sy + 8, 4, 12);
        ctx.fillRect(sx + sw - 34, sy + 4, 4, 16);
        ctx.globalAlpha = e;
        ctx.fillStyle = "#fff";
        rr(ctx, sx + 24, sy + 52, 46, 32, 4);
        ctx.fill();
        ctx.strokeStyle = "#3b82f6";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(sx + 26, sy + 56);
        ctx.lineTo(sx + 47, sy + 72);
        ctx.lineTo(sx + 68, sy + 56);
        ctx.stroke();
        ctx.fillStyle = "#fff";
        ctx.font = "bold 28px system-ui, sans-serif";
        ctx.fillText("Kotak Masuk", sx + 86, sy + 62);
        ctx.font = "16px system-ui, sans-serif";
        ctx.fillText(g.tasks.length + " tugas menunggu", sx + 86, sy + 88);
        if (g.tasks.length === 0) {
            ctx.fillStyle = "#64748b";
            ctx.textAlign = "center";
            ctx.font = "20px system-ui, sans-serif";
            ctx.fillText("Tidak ada pesan. Lihat jalan!", W / 2, 300);
        }
        const t0 = g.tasks[0];
        if (t0) {
            const r = { x: P.x + 24, y: 164, w: P.w - 48, h: 124 };
            const shakeX = t0.wrong > 0 ? Math.sin(t0.wrong * 70) * 6 * (t0.wrong / 0.4) : 0;
            ctx.save();
            ctx.translate(shakeX, 0);
            ctx.fillStyle = "#fff";
            rr(ctx, r.x, r.y, r.w, r.h, 14);
            ctx.fill();
            ctx.strokeStyle = t0.wrong > 0 ? "#dc2626" : "#2563eb";
            ctx.lineWidth = 3;
            ctx.stroke();
            ctx.fillStyle = "#bcd3f7";
            ctx.beginPath();
            ctx.arc(r.x + 38, r.y + 34, 22, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = "#2563eb";
            ctx.font = "bold 22px system-ui, sans-serif";
            ctx.textAlign = "center";
            ctx.fillText(t0.sender[0], r.x + 38, r.y + 35);
            ctx.textAlign = "left";
            ctx.fillStyle = "#0f172a";
            ctx.font = "bold 19px system-ui, sans-serif";
            ctx.fillText(t0.sender, r.x + 74, r.y + 22);
            ctx.fillStyle = "#334155";
            ctx.font = "16px system-ui, sans-serif";
            ctx.fillText(t0.text, r.x + 74, r.y + 46);
            ctx.textAlign = "right";
            ctx.fillStyle = t0.left < 5 ? "#dc2626" : "#64748b";
            ctx.font = "bold 15px system-ui, sans-serif";
            ctx.fillText(Math.ceil(t0.left) + " dtk", r.x + r.w - 14, r.y + 22);
            const bs = 42, gap = 8, rowW = t0.seq.length * bs + (t0.seq.length - 1) * gap, rx = r.x + (r.w - rowW) / 2, ry = r.y + 68;
            t0.seq.forEach((d, i) => {
                const x = rx + i * (bs + gap), done = i < t0.idx, next = i === t0.idx;
                ctx.fillStyle = t0.wrong > 0 ? "#fecaca" : done ? "#16a34a" : "#e8eef9";
                rr(ctx, x, ry, bs, bs, 9);
                ctx.fill();
                if (next && t0.wrong <= 0) {
                    ctx.strokeStyle = "#2563eb";
                    ctx.lineWidth = 3 + Math.sin(g.clock * 8);
                    ctx.stroke();
                }
                ctx.fillStyle = t0.wrong > 0 ? "#dc2626" : done ? "#fff" : next ? "#1d4ed8" : "#64748b";
                ctx.textAlign = "center";
                ctx.font = "bold 26px system-ui, sans-serif";
                ctx.fillText(ARROW[d], x + bs / 2, ry + bs / 2 + 1);
            });
            ctx.restore();
        }
        g.tasks.slice(1).forEach((t, k) => {
            const x = P.x + 24, y = 300 + k * 44, w = P.w - 48;
            ctx.fillStyle = "#fff";
            rr(ctx, x, y, w, 38, 10);
            ctx.fill();
            ctx.strokeStyle = "#d5dded";
            ctx.lineWidth = 2;
            ctx.stroke();
            ctx.fillStyle = "#bcd3f7";
            ctx.beginPath();
            ctx.arc(x + 24, y + 19, 13, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = "#2563eb";
            ctx.font = "bold 14px system-ui, sans-serif";
            ctx.textAlign = "center";
            ctx.fillText(t.sender[0], x + 24, y + 20);
            ctx.textAlign = "left";
            ctx.fillStyle = "#0f172a";
            ctx.font = "bold 15px system-ui, sans-serif";
            ctx.fillText(t.sender, x + 48, y + 13);
            ctx.fillStyle = "#64748b";
            ctx.font = "13px system-ui, sans-serif";
            ctx.fillText(t.text.length > 40 ? t.text.slice(0, 39) + "\u2026" : t.text, x + 48, y + 29);
            ctx.textAlign = "right";
            ctx.fillStyle = t.left < 5 ? "#dc2626" : "#64748b";
            ctx.font = "bold 14px system-ui, sans-serif";
            ctx.fillText(Math.ceil(t.left) + " dtk", x + w - 12, y + 19);
        });
        if (t0) {
            PAD_ORDER.forEach((d, i) => {
                const r = padRect(i), on = g.pressT[d] > 0;
                ctx.fillStyle = on ? "#2563eb" : "#dbe4f3";
                rr(ctx, r.x, r.y, r.w, r.h, 12);
                ctx.fill();
                ctx.fillStyle = on ? "#fff" : "#1e3a8a";
                ctx.textAlign = "center";
                ctx.font = "bold 32px system-ui, sans-serif";
                ctx.fillText(ARROW[d], r.x + r.w / 2, r.y + r.h / 2 + 1);
            });
        }
        ctx.fillStyle = "#64748b";
        ctx.textAlign = "center";
        ctx.font = "14px system-ui, sans-serif";
        ctx.fillText("Salah tekan = ulang dari awal  \u2022  Lepas SPASI untuk kembali melihat jalan", W / 2, P.y + P.h - 26);
        ctx.restore();
    }
    function drawToast() {
        if (g.toastT <= 0 || mode === "menu")
            return;
        ctx.globalAlpha = Math.min(1, g.toastT * 2);
        ctx.font = "bold 20px system-ui, sans-serif";
        const w = ctx.measureText(g.toast).width + 40;
        ctx.fillStyle = g.toastColor;
        rr(ctx, W / 2 - w / 2, 96, w, 40, 20);
        ctx.fill();
        ctx.fillStyle = "#fff";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(g.toast, W / 2, 117);
        ctx.globalAlpha = 1;
    }
    function overlay(a) { ctx.fillStyle = `rgba(10,16,34,${a})`; ctx.fillRect(0, 0, W, H); }
    function button(label, y) {
        ctx.fillStyle = "#f5c518";
        rr(ctx, W / 2 - 110, y, 220, 56, 28);
        ctx.fill();
        ctx.fillStyle = "#1b2238";
        ctx.font = "bold 26px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(label, W / 2, y + 29);
    }
    function render() {
        if (g.phone > 0) {
            drawScene(octx);
            ctx.save();
            ctx.filter = `blur(${(7 * ease(g.phone)).toFixed(1)}px)`;
            ctx.drawImage(off, 0, 0);
            ctx.restore();
            overlay(0.35 * ease(g.phone));
        }
        else
            drawScene(ctx);
        if (g.flash > 0) {
            ctx.fillStyle = `rgba(220,38,38,${0.4 * g.flash})`;
            ctx.fillRect(0, 0, W, H);
        }
        if (mode !== "menu")
            drawHUD();
        if (g.phone > 0)
            drawPhone();
        drawToast();
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        if (mode === "menu") {
            overlay(0.6);
            ctx.fillStyle = "#fff";
            ctx.font = "italic 900 92px system-ui, sans-serif";
            ctx.fillText("DRIVE", W / 2, 150);
            ctx.fillStyle = "#f5c518";
            ctx.fillText("SAFE", W / 2, 235);
            ctx.fillStyle = "#dbe4f3";
            ctx.font = "22px system-ui, sans-serif";
            ctx.fillText("Fokus ke jalan, atau ke HP?", W / 2, 292);
            button("Mulai", 330);
            ctx.fillStyle = "#b8c4de";
            ctx.font = "16px system-ui, sans-serif";
            ctx.fillText("W gas   S rem   A kiri   D kanan   |   P: jeda", W / 2, 424);
            ctx.fillText("Tahan SPASI (atau sentuh layar): buka HP, lalu tekan kombo panah (\u2191 \u2193 \u2190 \u2192) sesuai urutan", W / 2, 452);
            ctx.fillStyle = "#f5c518";
        }
        else if (mode === "pause") {
            overlay(0.55);
            ctx.fillStyle = "#fff";
            ctx.font = "bold 56px system-ui, sans-serif";
            ctx.fillText("Jeda", W / 2, 240);
            ctx.font = "20px system-ui, sans-serif";
            ctx.fillText("Klik atau tekan P untuk lanjut", W / 2, 290);
        }
        else if (mode === "end") {
            overlay(0.72);
            ctx.fillStyle = g.win ? "#4ade80" : "#f87171";
            ctx.font = "bold 58px system-ui, sans-serif";
            ctx.fillText(g.title, W / 2, 100);
            ctx.fillStyle = "#e5ecfa";
            ctx.font = "20px system-ui, sans-serif";
            ctx.fillText(g.msg, W / 2, 150);
            const rows = [
                `Tugas selesai: ${g.done}      Pesan terlewat: ${g.missed}`,
                `Jarak ditempuh tanpa melihat jalan: ${Math.round(g.blindDist)} m (${g.blindTime.toFixed(1)} detik)`,
                `Jarak tempuh: ${Math.min(GOAL, Math.round(g.dist))} m dari ${GOAL} m`,
            ];
            ctx.font = "19px system-ui, sans-serif";
            rows.forEach((r, i) => ctx.fillText(r, W / 2, 218 + i * 36));
            ctx.fillStyle = "#f5c518";
            ctx.font = "italic 20px system-ui, sans-serif";
            ctx.fillText(g.win ? "Setiap detik menatap HP adalah detik tanpa kendali." : "Tidak ada pesan yang lebih penting daripada keselamatanmu.", W / 2, 350);
            button("Main Lagi", 396);
        }
    }
    let last = performance.now();
    function frame(now) {
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        if (mode === "play")
            update(dt);
        else if (mode === "menu")
            g.clock += dt;
        render();
        requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
})();