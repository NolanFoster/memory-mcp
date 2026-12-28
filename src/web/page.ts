/** The "My memories" page: one self-contained document, no external assets. */

const STYLE = String.raw`
@font-face { font-family:Geist; src:url(/memories/geist-1.woff2) format("woff2"); font-weight:100 900; font-display:swap; }
:root { color-scheme:light dark; --bg:#f5f5f7; --card:#fff; --ink:#1d1d1f; --muted:#66666b; --rule:rgb(0 0 0 / .09); --edge:#86868b; --fill:#e8e8ed; --fill-on:#dedee3; --hover:#fafafc; --thumb:#fff; --code:#f2f2f5;
  --glass:rgb(245 245 247 / .78); --go:#0071e3; --go-on:#0062c4; --accent:#0066cc; --tile:#e5f0fc; --stop:#d70015; --stop-on:#b80012; --danger:#c80014; --mark:#ffe58a; --add:#e3f6e8; --cut:#fdeaea; --warn:#8a4b00; }
@media (prefers-color-scheme:dark) { :root { --bg:#000; --card:#1c1c1e; --ink:#f5f5f7; --muted:#a1a1a6; --rule:rgb(255 255 255 / .12); --edge:#7c7c82; --fill:#2c2c2e; --fill-on:#3a3a3c; --hover:#242426; --thumb:#5a5a5f; --code:#2a2a2c;
  --glass:rgb(0 0 0 / .8); --go:#0071e3; --go-on:#1a7ee6; --accent:#5aaeff; --tile:#10294a; --danger:#ff8178; --mark:#665200; --add:#12351d; --cut:#431a1a; --warn:#ffb964; } }
@media (prefers-reduced-transparency:reduce) { :root { --glass:var(--bg); } }
@media (prefers-contrast:more) { :root { --edge:var(--ink); --rule:var(--ink); --muted:var(--ink); } }
* { box-sizing:border-box; min-width:0; }
[hidden] { display:none !important; }
html { background:var(--bg); scroll-padding-top:84px; -webkit-text-size-adjust:100%; }
body { margin:0; min-height:100vh; color:var(--ink); font:16px/1.5 Geist,system-ui,-apple-system,"Segoe UI",sans-serif; letter-spacing:-.006em; -webkit-font-smoothing:antialiased; -webkit-tap-highlight-color:transparent; }
.wrap { max-width:760px; margin:0 auto; padding-inline:max(20px,env(safe-area-inset-left)) max(20px,env(safe-area-inset-right)); }
a { color:var(--accent); text-underline-offset:3px; }
:focus-visible { outline:3px solid var(--accent); outline-offset:2px; }

/* Colour is kept for the one main action. Surfaces are flat; only bars that float
   over content are glass. */
button,input,textarea,select,.button { font:inherit; letter-spacing:inherit; color:inherit; }
button,.button { display:inline-flex; align-items:center; justify-content:center; min-height:44px; padding:8px 20px; border:0; border-radius:22px; background:var(--fill); font-weight:500; text-decoration:none; cursor:pointer; transition:background-color .2s ease,transform .2s ease; }
.primary { background:var(--go); color:#fff; }
.destroy { background:var(--stop); color:#fff; }
@media (hover:hover) { button:not(:disabled):hover,.button:hover { background:var(--fill-on); } .primary:not(:disabled):hover { background:var(--go-on); } .destroy:not(:disabled):hover { background:var(--stop-on); } }
button:not(:disabled):active,.button:active { transform:scale(.97); }
button:disabled { background:var(--fill); color:var(--muted); cursor:default; }
.quiet,.link { background:none; }
.quiet:not(:disabled):hover { background:var(--fill); }
input,textarea,select { width:100%; min-height:48px; padding:11px 15px; border:1px solid var(--edge); border-radius:12px; background:var(--card); }
input:focus,textarea:focus,select:focus { outline:2px solid var(--accent); outline-offset:-1px; border-color:var(--accent); }
input::placeholder { color:var(--muted); opacity:1; }
.nav { position:sticky; top:0; z-index:2; padding-top:env(safe-area-inset-top); background:var(--glass); -webkit-backdrop-filter:blur(20px) saturate(1.8); backdrop-filter:blur(20px) saturate(1.8); }
.top { display:flex; gap:12px; align-items:center; justify-content:space-between; min-height:60px; }
.home { display:inline-flex; align-items:center; gap:10px; min-height:44px; color:inherit; font-weight:600; letter-spacing:-.015em; text-decoration:none; }
.home .mark { width:28px; height:28px; }
.top button { min-height:44px; padding-inline:12px; background:none; color:var(--accent); font-size:.9375rem; }
.top button:last-child { margin-inline-end:-12px; }
.top button:not(:disabled):hover { background:var(--fill); }
.mark { flex:none; display:block; }
h1 { font-size:clamp(1.875rem,6vw,2.5rem); font-weight:650; line-height:1.1; letter-spacing:-.035em; margin:0; overflow-wrap:anywhere; text-wrap:balance; }
h2 { font-size:1.25rem; font-weight:600; line-height:1.3; letter-spacing:-.02em; margin:0; }
.muted { color:var(--muted); font-size:.875rem; margin:0; overflow-wrap:anywhere; text-wrap:pretty; }
mark { background:var(--mark); color:inherit; border-radius:4px; }
.note { color:var(--danger); overflow-wrap:anywhere; margin:12px 0 0; }
.note:empty { display:none; }
code,pre { font-family:ui-monospace,SFMono-Regular,Menlo,monospace; font-size:.875em; letter-spacing:0; }
.address { display:flex; flex-wrap:wrap; gap:8px; align-items:center; }
.address code { flex:1 1 240px; overflow-wrap:anywhere; background:var(--code); border-radius:12px; padding:12px 15px; text-align:start; }

/* Sign-in, empty and error states. */
.panel { max-width:460px; margin:0 auto; padding:clamp(56px,14vh,128px) 0 48px; text-align:center; }
.panel .mark { width:72px; height:72px; margin:0 auto 28px; }
.panel h1,.panel h2 { font-size:clamp(1.75rem,6vw,2.25rem); font-weight:650; line-height:1.12; letter-spacing:-.035em; text-wrap:balance; }
.panel p { margin:14px 0 28px; color:var(--muted); font-size:1.0625rem; text-wrap:pretty; }
.panel .button,.panel > button { min-height:50px; padding-inline:28px; border-radius:25px; }
main { padding-bottom:112px; }
.title { padding-top:28px; }
#account { display:flex; }
/* The search bar stays under the top bar and shares its glass. */
.search { position:sticky; top:calc(60px + env(safe-area-inset-top)); z-index:1; margin-top:10px; padding-block:8px 10px; background:var(--glass); -webkit-backdrop-filter:blur(20px) saturate(1.8); backdrop-filter:blur(20px) saturate(1.8); }
.search .wrap { position:relative; }
.search svg { position:absolute; top:15px; margin-inline-start:17px; width:20px; height:20px; color:var(--muted); pointer-events:none; }
.search input { min-height:50px; padding-inline:46px 18px; border-color:transparent; border-radius:25px; background:var(--card); box-shadow:0 0 0 1px var(--rule); }

/* Filters wrap, or scroll sideways on a phone. */
#types { display:flex; flex-wrap:wrap; gap:8px; margin-top:6px; }
@media (max-width:600px) { #types { flex-wrap:nowrap; margin:2px -20px 0; padding:4px 20px; overflow-x:auto; scrollbar-width:none; } }
#types button { flex:none; padding-inline:16px; font-size:.9375rem; }
#types button[aria-pressed=true],#types button[aria-pressed=true]:hover { background:var(--ink); color:var(--bg); }
#types span { margin-inline-start:7px; font-weight:400; font-variant-numeric:tabular-nums; }
#status { padding-block:18px 12px; }
#notice,#list li { background:var(--card); border-radius:20px; }
#notice { display:flex; flex-wrap:wrap; gap:12px 16px; align-items:center; justify-content:space-between; padding:16px 20px; margin-top:20px; }
#notice p { margin:0; flex:1 1 260px; }

#list { list-style:none; margin:0; padding:0; display:grid; gap:10px; }
#list li { padding:20px 20px 8px; scroll-margin-top:140px; }
#list li:focus { outline:none; }
.pin { width:14px; height:14px; margin-inline-end:4px; vertical-align:-2px; color:var(--accent); }
.content { white-space:pre-wrap; overflow-wrap:anywhere; margin:0; max-width:68ch; }
.clamp { display:-webkit-box; -webkit-box-orient:vertical; -webkit-line-clamp:6; overflow:hidden; }
.link,.link:not(:disabled):hover { padding:0; background:none; color:var(--accent); }
.foot { display:flex; flex-wrap:wrap; gap:0 16px; align-items:center; justify-content:space-between; min-height:52px; }
.foot .muted { flex:1 1 220px; overflow-wrap:anywhere; }
.acts { display:flex; flex-wrap:wrap; align-items:center; margin-inline:-12px; }
.acts .quiet { padding-inline:12px; color:var(--muted); font-size:.9375rem; }
.acts .quiet:not(:disabled):hover { color:var(--ink); }
.confirm,.save { display:flex; flex-wrap:wrap; gap:10px; align-items:center; padding-block:12px; }
.confirm { width:100%; }
.confirm span { flex:1 1 180px; font-weight:500; }
textarea { display:block; min-height:150px; padding:13px 15px; resize:vertical; }
.note { margin:8px 0 0; }
.note a { color:inherit; font-weight:600; }
.theirs { white-space:pre-wrap; overflow-wrap:anywhere; background:var(--code); border-radius:14px; padding:14px 16px; margin:12px 0 0; max-height:220px; overflow-y:auto; }
#more { margin-top:16px; width:100%; min-height:50px; border-radius:25px; }
#toast { position:fixed; z-index:3; inset-inline:0; bottom:max(24px,env(safe-area-inset-bottom)); display:flex; justify-content:center; pointer-events:none; padding-inline:20px; }
#toast span { background:rgb(29 29 31 / .86); color:#fff; border-radius:24px; padding:12px 22px; font-weight:500; box-shadow:0 0 0 1px rgb(255 255 255 / .12),0 10px 32px rgb(0 0 0 / .22); -webkit-backdrop-filter:blur(20px) saturate(1.8); backdrop-filter:blur(20px) saturate(1.8); animation:rise .28s cubic-bezier(.2,.8,.2,1); }
@keyframes rise { from { opacity:0; transform:translateY(12px); } }
#toast:empty { display:none; }
@media (prefers-reduced-motion:reduce) { *,::before { transition:none !important; animation:none !important; } }
@media (forced-colors:active) { #types button[aria-pressed=true] { forced-color-adjust:none; background:Highlight; color:HighlightText; } }
@supports not ((backdrop-filter:blur(1px)) or (-webkit-backdrop-filter:blur(1px))) { :root { --glass:var(--bg); } }
`;

const SCRIPT = String.raw`
(function () {
  var TYPES = {
    procedural: ["Preferences", "How you like things done, and rules your apps should follow."],
    semantic: ["Facts", "Lasting facts about you, your work and your projects."],
    episodic: ["Past sessions", "Summaries of what happened in earlier conversations."],
    scratchpad: ["Working notes", "Short-lived notes on a task in progress. Most expire by themselves."]
  };
  var SCOPES = { project: "Project", session: "One session only", run: "One task only" };
  var ERRORS = {
    denied: ["Sign-in was cancelled", "Nothing was shared. You can try again whenever you like."],
    expired: ["That sign-in expired", "Sign in again to continue."],
    unavailable: ["Sign-in isn't available right now", "Please try again in a minute."]
  };
  var WELCOME = ["See what your AI apps remember about you", "Search, correct or delete anything they've saved. Use the same email you used when connecting your apps."];
  var STEP = 50;
  var $ = function (id) { return document.getElementById(id); };
  var memories = [], canWrite = false, type = "", limit = STEP, toastTimer;
  // Open editors, by memory id. They survive searching and filtering.
  var editing = new Map();

  function el(tag, text, cls) {
    var n = document.createElement(tag);
    if (text !== undefined) n.textContent = text;
    if (cls) n.className = cls;
    return n;
  }
  function button(text, cls, onClick, about) {
    var b = el("button", text, cls);
    b.type = "button";
    if (about) b.setAttribute("aria-label", text + ": " + about.content.slice(0, 60));
    b.addEventListener("click", onClick);
    return b;
  }
  function alertNote() {
    var n = el("p", "", "note");
    n.setAttribute("role", "alert");
    return n;
  }
  function toast(text) {
    clearTimeout(toastTimer);
    $("toast").replaceChildren(el("span", text));
    toastTimer = setTimeout(function () { $("toast").replaceChildren(); }, 4000);
  }
  function fullDate(ms) { return new Date(ms).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }); }
  function day(ms) {
    var d = new Date(ms), a = new Date();
    d.setHours(0, 0, 0, 0); a.setHours(0, 0, 0, 0);
    var days = Math.round((d - a) / 864e5);
    if (Math.abs(days) < 7) return new Intl.RelativeTimeFormat(undefined, { numeric: "auto" }).format(days, "day");
    return new Date(ms).toLocaleDateString(undefined, { dateStyle: "medium" });
  }
  function when(label, ms) {
    var t = el("time", label + " " + day(ms));
    t.dateTime = new Date(ms).toISOString();
    t.title = fullDate(ms);
    return t;
  }

  function gate(text, action) {
    $("app").hidden = $("title").hidden = $("account").hidden = true; $("search-bar").hidden = true; $("gate").hidden = false;
    $("gate-title").textContent = text[0]; $("gate-text").textContent = text[1];
    $("signin").hidden = action !== "signin";
    $("retry").hidden = action !== "retry";
  }
  function signedOut() { gate(["Your session ended", "Sign in to continue."], "signin"); }

  function api(method, path, body) {
    return fetch("/memories/api/memories" + path, {
      method: method,
      headers: body ? { "content-type": "application/json" } : {},
      body: body ? JSON.stringify(body) : undefined
    }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) {
        return { status: res.status, data: data };
      });
    }, function () { return { status: 0, data: {} }; });
  }
  function change(m, method, body) { return api(method, "/" + encodeURIComponent(m.id), body); }
  function failure(r) {
    if (r.status === 403) return "You didn't allow changes when you signed in. Sign out, then sign in again with Write ticked.";
    if (r.status === 404 || r.status === 410) return "This memory no longer exists. Reload the page to see the current list.";
    if (r.status === 400) return "Enter some text, up to 32,768 characters.";
    return "That didn't work. Check your connection and try again.";
  }

  function load() {
    gate(["Loading your memories…", ""]);
    var found = [], seen = new Set();
    function next(offset) {
      return api("GET", "?offset=" + offset).then(function (r) {
        if (r.status === 401) return gate(ERRORS[new URLSearchParams(location.search).get("error")] || WELCOME, "signin");
        if (r.status === 403) return gate(["Reading wasn't allowed", "Sign in again and keep Read ticked to see your memories."], "signin");
        if (r.status !== 200) return gate(["Your memories couldn't be loaded", "Check your connection and try again."], "retry");
        r.data.memories.forEach(function (m) {
          if (!seen.has(m.id)) { seen.add(m.id); found.push(m); }
        });
        canWrite = r.data.canWrite;
        if (r.data.hasMore && r.data.memories.length) {
          $("gate-text").textContent = found.length + " of " + r.data.total;
          return next(offset + r.data.memories.length);
        }
        memories = found;
        history.replaceState(null, "", "/memories");
        $("gate").hidden = true; $("app").hidden = $("title").hidden = $("account").hidden = false;
        $("notice").hidden = canWrite;
        render();
      });
    }
    next(0);
  }

  function words() { return $("search").value.toLowerCase().split(/\s+/).filter(Boolean); }
  function inType(m, t) { return !t || (t === "pinned" ? m.pinned : m.tier === t); }

  function render() {
    var terms = words();
    var hits = memories.filter(function (m) {
      var text = [m.content, m.scopeKey, m.namespace].join(" ").toLowerCase();
      return terms.every(function (w) { return text.indexOf(w) !== -1; });
    });
    if (type && !memories.some(function (m) { return inType(m, type); })) type = "";
    var shown = hits.filter(function (m) { return inType(m, type); });
    var matches = shown.length;
    memories.forEach(function (m) { if (editing.has(m.id) && shown.indexOf(m) === -1) shown.unshift(m); });

    var any = memories.length > 0;
    $("search-bar").hidden = !any; $("types").hidden = !any; $("export").hidden = !any;
    $("empty").hidden = any;
    $("nomatch").hidden = !any || shown.length > 0;
    $("status").hidden = !any;
    $("types").replaceChildren.apply($("types"), [["", "All"], ["pinned", "Pinned"]].concat(Object.keys(TYPES).map(function (t) {
      return [t, TYPES[t][0]];
    })).filter(function (t) {
      return !t[0] || memories.some(function (m) { return inType(m, t[0]); });
    }).map(function (t) {
      var b = button(t[1], "", function () {
        type = t[0]; limit = STEP; render();
        $("types").querySelector("[aria-pressed=true]").focus();
      });
      b.setAttribute("aria-pressed", String(type === t[0]));
      b.append(el("span", String(hits.filter(function (m) { return inType(m, t[0]); }).length)));
      return b;
    }));
    $("status").textContent = terms.length
      ? matches + (matches === 1 ? " match" : " matches")
      : TYPES[type] ? TYPES[type][1] : type ? "Kept at the top of your list." : "Pinned first, then most recently updated.";
    $("list").replaceChildren.apply($("list"), shown.slice(0, limit).map(function (m) {
      return editing.get(m.id) || card(m, terms);
    }));
    $("more").hidden = shown.length <= limit;
  }

  function update(m) { memories = memories.map(function (x) { return x.id === m.id ? m : x; }); }

  function highlight(node, text, terms) {
    if (!terms.length) { node.textContent = text; return; }
    var re = new RegExp("(" + terms.map(function (w) { return w.replace(/[.*+?^{}()|[\]\\$]/g, "\\$&"); }).join("|") + ")", "gi");
    text.split(re).forEach(function (part, i) { node.append(i % 2 ? el("mark", part) : part); });
  }

  function card(m, terms) {
    var li = el("li");
    li.tabIndex = -1;
    view(li, m, terms || words());
    return li;
  }

  function view(li, m, terms) {
    li.className = (m.pinned ? "pinned " : "") + (m.tier === "scratchpad" ? "sticky" : "");
    var content = el("p", undefined, "content");
    highlight(content, m.content, terms);
    var parts = [content];
    if (!terms.length && (m.content.length > 480 || m.content.split("\n").length > 7)) {
      content.classList.add("clamp");
      var toggle = button("Show more", "link", function () {
        var open = !content.classList.toggle("clamp");
        toggle.textContent = open ? "Show less" : "Show more";
        toggle.setAttribute("aria-expanded", String(open));
      });
      toggle.setAttribute("aria-expanded", "false");
      parts.push(toggle);
    }

    var info = el("div", undefined, "muted");
    var bits = [m.pinned && "Pinned", TYPES[m.tier] ? TYPES[m.tier][0] : m.tier, SCOPES[m.scope], m.scopeKey, m.namespace,
      when("updated", m.updatedAt), m.expiresAt && when("expires", m.expiresAt)].filter(Boolean);
    if (m.pinned) {
      var pinIcon = $("pin-icon").cloneNode(true);
      pinIcon.removeAttribute("id"); info.append(pinIcon);
    }
    bits.forEach(function (b, i) { if (i) info.append(" · "); info.append(b); });
    var foot = el("div", undefined, "foot");
    foot.append(info);
    li.replaceChildren.apply(li, parts.concat(foot));
    if (!canWrite) return;

    var note = alertNote();
    var acts = el("div", undefined, "acts");
    var editButton = button("Edit", "quiet", function () { edit(li, m); }, m);
    var pin = button(m.pinned ? "Unpin" : "Pin", "quiet", function () {
      pin.disabled = true; note.textContent = "";
      change(m, "PATCH", { expectedVersion: m.version, pinned: !m.pinned }).then(function (r) {
        if (r.status === 401) return signedOut();
        if (r.status !== 200 && r.status !== 409) { pin.disabled = false; note.textContent = failure(r); return; }
        update(r.data.memory);
        // Redraw for the counts; the memory keeps its place until the next visit.
        var at = Array.prototype.indexOf.call($("list").children, li);
        render();
        if ($("list").children[at]) $("list").children[at].focus();
        toast(r.status === 409 ? "An app just changed this memory. Showing the latest version." : m.pinned ? "Unpinned" : "Pinned");
      });
    }, m);
    var del = button("Delete", "quiet", function () {
      var yes = button("Delete", "destroy", function () {
        yes.disabled = true; note.textContent = "";
        change(m, "DELETE").then(function (r) {
          if (r.status === 401) return signedOut();
          if (r.status !== 200 && r.status !== 404) { yes.disabled = false; note.textContent = failure(r); return; }
          var at = Array.prototype.indexOf.call($("list").children, li);
          memories = memories.filter(function (x) { return x.id !== m.id; });
          render(); toast("Memory deleted");
          var list = $("list").children, near = list[Math.min(at, list.length - 1)];
          if (near) near.focus();
        });
      });
      var keep = button("Keep", "outline", function () { view(li, m, words()); li.focus(); });
      var ask = el("div", undefined, "confirm");
      ask.append(el("span", "Delete this memory for all your apps?"), keep, yes);
      foot.replaceChildren(ask);
      keep.focus();
    }, m);
    acts.append(editButton, pin, del);
    foot.append(acts);
    li.append(note);
  }

  function edit(li, m) {
    var latest = m;
    var box = el("textarea");
    box.value = m.content; box.maxLength = 32768;
    box.setAttribute("aria-label", "Memory text");
    var note = alertNote(), theirs = el("div", undefined, "theirs");
    theirs.hidden = true;
    function close(saved) {
      editing.delete(m.id);
      if (saved) update(saved);
      view(li, saved || latest, words());
      li.focus();
    }
    function submit() {
      if (save.disabled) return;
      if (box.value === latest.content) return close();
      save.disabled = true; save.textContent = "Saving…"; note.textContent = "";
      change(m, "PATCH", { expectedVersion: latest.version, content: box.value }).then(function (r) {
        save.disabled = false; save.textContent = "Save";
        if (r.status === 200) { close(r.data.memory); return toast("Saved"); }
        if (r.status === 409) {
          latest = r.data.memory; update(latest);
          note.textContent = "An app changed this memory while you were editing. Its new text is below. Save to replace it with yours, or cancel to keep it.";
          theirs.textContent = latest.content; theirs.hidden = false;
          save.textContent = "Replace with mine";
        } else if (r.status === 401) {
          var a = el("a", "Sign in in a new tab");
          a.href = "/memories/login"; a.target = "_blank"; a.rel = "noopener";
          note.replaceChildren("Your session ended, but your text is still here. ", a, ", then come back and save.");
        } else {
          note.textContent = failure(r);
        }
      });
    }
    var save = button("Save", "primary", submit);
    var row = el("div", undefined, "save");
    row.append(save, button("Cancel", "outline", function () { close(); }));
    box.addEventListener("keydown", function (e) {
      if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); submit(); }
      if (e.key === "Escape" && box.value === m.content) close();
    });
    li.dirty = function () { return box.value !== latest.content; };
    editing.set(m.id, li);
    li.replaceChildren(box, note, theirs, row);
    box.focus();
  }

  function unsaved() { return Array.from(editing.values()).some(function (li) { return li.dirty(); }); }
  addEventListener("beforeunload", function (e) { if (unsaved()) e.preventDefault(); });
  addEventListener("keydown", function (e) {
    if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey || $("search-bar").hidden || /^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return;
    e.preventDefault(); $("search").focus();
  });
  $("search").addEventListener("input", function () { limit = STEP; render(); });
  $("clear").addEventListener("click", function () { $("search").value = ""; type = ""; render(); $("search").focus(); });
  $("more").addEventListener("click", function () {
    var first = limit;
    limit += STEP; render();
    if ($("list").children[first]) $("list").children[first].focus();
  });
  $("retry").addEventListener("click", load);
  $("address").textContent = location.origin + "/mcp";
  $("copy").addEventListener("click", function () {
    navigator.clipboard.writeText($("address").textContent).then(function () { toast("Address copied"); }, function () { toast("Copy failed. Select the address instead."); });
  });
  $("export").addEventListener("click", function () {
    var a = el("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(memories, null, 2)], { type: "application/json" }));
    a.download = "my-memories.json";
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
    toast("Downloaded " + memories.length + (memories.length === 1 ? " memory" : " memories"));
  });
  function signOut() {
    if (unsaved()) { toast("Save or cancel your edit before signing out"); return; }
    $("signout").disabled = $("again").disabled = true;
    fetch("/memories/logout", { method: "POST" }).then(function (res) {
      if (!res.ok) throw new Error();
      memories = []; editing.clear(); type = ""; $("search").value = ""; $("list").replaceChildren();
      gate(["You're signed out", "Sign in to see your memories again."], "signin");
    }).catch(function () {
      toast("Sign-out failed. Check your connection and try again.");
    }).then(function () { $("signout").disabled = $("again").disabled = false; });
  }
  $("signout").addEventListener("click", signOut);
  $("again").addEventListener("click", signOut);
  load();
})();
`;

export function memoriesPage(nonce: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex">
<title>My memories</title>
<link rel="preload" href="/memories/geist-1.woff2" as="font" type="font/woff2" crossorigin>
<style nonce="${nonce}">${STYLE}</style>
</head>
<body>
<header class="nav">
<div class="wrap top">
<a class="home" href="/memories"><svg class="mark" viewBox="0 0 48 48" aria-hidden="true"><rect width="48" height="48" rx="13" fill="var(--go)"/><path d="M24 11.5 37 18.6 24 25.7 11 18.6z" fill="#fff"/><path d="m11 24.6 13 7.1 13-7.1M11 30.6l13 7.1 13-7.1" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>Memory MCP</a>
<div id="account" hidden>
<button type="button" id="export">Download all</button>
<button type="button" id="signout">Sign out</button>
</div>
</div>
</header>
<div class="wrap title" id="title" hidden><h1>My memories</h1></div>
<div class="band search" id="search-bar" role="search" hidden>
<div class="wrap"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M16.5 16.5 21 21M18.5 11a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0z"/></svg><input type="search" id="search" placeholder="Search memories" aria-label="Search memories" autocomplete="off"></div>
</div>
<main class="wrap">
<section class="panel" id="gate" aria-live="polite">
<svg class="mark" viewBox="0 0 48 48" aria-hidden="true"><rect width="48" height="48" rx="13" fill="var(--go)"/><path d="M24 11.5 37 18.6 24 25.7 11 18.6z" fill="#fff"/><path d="m11 24.6 13 7.1 13-7.1M11 30.6l13 7.1 13-7.1" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>
<h1 id="gate-title">Loading your memories…</h1>
<p id="gate-text"></p>
<a class="button primary" id="signin" href="/memories/login" hidden>Sign in with email</a>
<button type="button" class="primary" id="retry" hidden>Try again</button>
</section>
<section id="app" hidden>
<div id="notice" hidden>
<p>You can look but not change anything, because Write was unticked when you signed in.</p>
<button type="button" class="outline" id="again">Sign out to change this</button>
</div>
<div id="types" role="group" aria-label="Show"></div>
<p class="muted" id="status" role="status"></p>
<ul id="list"></ul>
<button type="button" class="outline" id="more" hidden>Show more</button>
<div class="panel" id="nomatch" hidden>
<h2>No matching memories</h2>
<p>Try fewer or different words, or look in all types.</p>
<button type="button" class="outline" id="clear">Clear search and filters</button>
</div>
<div class="panel" id="empty" hidden>
<h2>Nothing saved yet</h2>
<p>Connect an AI app to this address, sign in with this same email, then ask it to remember something.</p>
<div class="address"><code id="address"></code><button type="button" class="outline" id="copy">Copy</button></div>
</div>
</section>
</main>
<div id="toast" role="status"></div>
<div hidden><svg id="pin-icon" class="pin" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 2h8a1 1 0 0 1 .7 1.7L15 5.4V11l3.6 3.2A1.6 1.6 0 0 1 17.5 17H13v5a1 1 0 0 1-2 0v-5H6.5a1.6 1.6 0 0 1-1.1-2.8L9 11V5.4L7.3 3.7A1 1 0 0 1 8 2z"/></svg></div>
<noscript><p class="wrap">This page needs JavaScript.</p></noscript>
<script nonce="${nonce}">${SCRIPT}</script>
</body>
</html>`;
}
