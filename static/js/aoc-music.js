/* A soft bell arrangement of the Jingle Bells chorus. Durations are in beats. */
(() => {
    const button = document.getElementById("aoc-music");
    if (!button || !window.AudioContext || !window.OfflineAudioContext) return;

    const bars = [
        "E1 E1 E2", "E1 E1 E2", "E1 G1 C1.5 D0.5", "E4",
        "F1 F1 F1.5 F0.5", "F1 E1 E1 E0.5 E0.5", "E1 D1 D1 E1", "D2 G2",
        "E1 E1 E2", "E1 E1 E2", "E1 G1 C1.5 D0.5", "E4",
        "F1 F1 F1.5 F0.5", "F1 E1 E1 E0.5 E0.5", "G1 G1 F1 D1", "C4"
    ];
    const pitches = { C: 523.25, D: 587.33, E: 659.25, F: 698.46, G: 783.99 };
    const bass = [48, 55, 48, 52, 53, 48, 50, 55, 48, 55, 48, 52, 53, 48, 55, 48];
    const beat = 0.5;
    const length = bars.length * 4 * beat;

    async function renderSong() {
        const rate = 24000;
        const frames = length * rate;
        const score = new OfflineAudioContext(1, frames, rate);
        function chime(hz, start, duration, volume) {
            const tone = score.createOscillator();
            const envelope = score.createGain();
            tone.frequency.value = hz;
            envelope.gain.setValueAtTime(0, start);
            envelope.gain.linearRampToValueAtTime(volume, start + 0.012);
            envelope.gain.exponentialRampToValueAtTime(0.00001, start + duration);
            envelope.gain.linearRampToValueAtTime(0, start + duration + 0.01);
            tone.connect(envelope).connect(score.destination);
            tone.start(start);
            tone.stop(start + duration + 0.01);
        }
        bars.forEach((bar, i) => {
            let start = i * 4 * beat;
            const low = 440 * 2 ** ((bass[i] - 69) / 12);
            chime(low, start, 1.3, 0.052);
            chime(low * 1.5, start + 2 * beat, 0.9, 0.032);
            for (const note of bar.split(" ")) {
                const hz = pitches[note[0]];
                const duration = Number(note.slice(1)) * beat;
                chime(hz, start, Math.min(duration + 0.2, 1.8), 0.085);
                chime(hz * 3, start, Math.min(duration, 0.42), 0.018);
                start += duration;
            }
        });
        return score.startRendering();
    }

    const key = "aoc-jingle-bells";
    let enabled = false;
    let offset = 0;
    try {
        const saved = JSON.parse(sessionStorage.getItem(key));
        if (saved) {
            enabled = saved.enabled === true;
            if (Number.isFinite(saved.offset)) offset = Math.max(0, saved.offset) % length;
        }
    } catch { /* Music still works when storage is unavailable. */ }

    let context, song, source, startedAt;
    function remember() {
        const position = source ? (offset + context.currentTime - startedAt) % length : offset;
        try { sessionStorage.setItem(key, JSON.stringify({ enabled, offset: position })); } catch {}
    }
    function update() {
        const playing = Boolean(source && context.state === "running" && enabled);
        button.setAttribute("aria-pressed", String(playing));
        button.textContent = playing ? "♫ Pause music" : "♫ Play music";
    }
    async function play() {
        try {
            if (!context) {
                context = new AudioContext();
                context.onstatechange = update;
            }
            const resumed = context.resume();
            song ??= renderSong();
            const [, buffer] = await Promise.all([resumed, song]);
            if (!enabled || source) return;
            source = context.createBufferSource();
            source.buffer = buffer;
            source.loop = true;
            source.connect(context.destination);
            startedAt = context.currentTime;
            source.start(startedAt, offset);
            update();
            remember();
        } catch {
            enabled = false;
            song = null;
            update();
            remember();
        }
    }
    button.hidden = false;
    button.addEventListener("click", () => {
        if (enabled && source && context.state === "running") {
            enabled = false;
            offset = (offset + context.currentTime - startedAt) % length;
            source.stop();
            source.disconnect();
            source = null;
            update();
            remember();
        } else {
            enabled = true;
            play();
        }
    });
    // Keep the playing audio context alive while moving between puzzle pages.
    let request;
    let displayedPage = location.pathname + location.search;
    async function openPuzzle(url, push) {
        if (request) request.abort();
        const controller = new AbortController();
        request = controller;
        try {
            const response = await fetch(url, { signal: controller.signal });
            if (!response.ok) throw new Error("Page unavailable");
            const page = new DOMParser().parseFromString(await response.text(), "text/html");
            if (!page.documentElement.classList.contains("aoc-theme")) throw new Error("Other page");
            const main = page.querySelector("main");
            const crumbs = page.getElementById("cs_top_navigation");
            crumbs.querySelectorAll("button, script").forEach(el => el.remove());
            if (push) history.pushState(null, "", response.url);
            displayedPage = location.pathname + location.search;
            document.title = page.title;
            document.querySelector("main").replaceWith(main);
            document.getElementById("cs_top_navigation").replaceChildren(...crumbs.childNodes, button);
            main.querySelectorAll("pre code").forEach(el => window.hljs?.highlightBlock(el));
            window.catsoop?.render_all_math(main);
            main.tabIndex = -1;
            main.focus({ preventScroll: true });
            window.scrollTo(0, 0);
        } catch (error) {
            if (error.name !== "AbortError") location.assign(url);
        } finally {
            if (request === controller) request = null;
        }
    }
    document.addEventListener("click", event => {
        if (!enabled || !source || event.defaultPrevented || event.button !== 0 ||
            event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        const link = event.target.closest("a[href]");
        if (!link || link.target || link.hasAttribute("download")) return;
        const url = new URL(link.href);
        if (url.origin !== location.origin || !/^\/aoc(?:\/|$)/.test(url.pathname) || url.hash) return;
        event.preventDefault();
        openPuzzle(url, true);
    });
    window.addEventListener("popstate", () => {
        if (location.pathname + location.search !== displayedPage || request) openPuzzle(location.href, false);
    });
    window.addEventListener("pagehide", remember);
    if (enabled) play();
})();
