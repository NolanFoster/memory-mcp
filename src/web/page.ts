/** The "My memories" page: one self-contained document, no external assets. */

const STYLE = String.raw`
:root { color-scheme:light dark; --bg:#e6e9f1; --paper:#fdfdff; --ink:#14161c; --muted:#4f5565; --line:#cdd2df; --edge:#747b8d; --hover:#eef1f8; --well:#f4f6fb;
  --key-a:#fff; --key-b:#e4e8f1; --hi:#fff; --lo:rgb(25 35 70 / .1); --drop:rgb(25 35 70 / .2); --sink:rgb(25 35 70 / .16); --press:rgb(25 35 70 / .3);
  --band-a:#2a52cf; --band-b:#1b3b9f; --go-a:#2f5fe0; --go-b:#1b43b4; --go-edge:#143488; --accent:#1d4ed8; --danger:#b42318; --stop-edge:#7d1610; --mark:#ffe58a; --sticky-a:#fffbe6; --sticky-b:#fff3c4; }
@media (prefers-color-scheme:dark) { :root { --bg:#0e1118; --paper:#1b202b; --ink:#e9ebf1; --muted:#a8afbf; --line:#323846; --edge:#7a8295; --hover:#242a37; --well:#11151d;
  --key-a:#363d4c; --key-b:#262c39; --hi:rgb(255 255 255 / .1); --lo:rgb(0 0 0 / .3); --drop:rgb(0 0 0 / .5); --sink:rgb(0 0 0 / .5); --press:rgb(0 0 0 / .6);
  --band-a:#223a87; --band-b:#152555; --go-a:#2f5fe0; --go-b:#1b43b4; --go-edge:#5c82ec; --accent:#93b1ff; --danger:#ffa198; --stop-edge:#e8604f; --mark:#665200; --sticky-a:#35311f; --sticky-b:#2c2818; } }
@media (prefers-contrast:more) { :root { --edge:var(--ink); --line:var(--edge); --muted:var(--ink); } }
* { box-sizing:border-box; min-width:0; }
[hidden] { display:none !important; }
body { margin:0; background:var(--bg); color:var(--ink); font:16px/1.55 system-ui,-apple-system,"Segoe UI",sans-serif; -webkit-tap-highlight-color:transparent; }
.wrap { max-width:820px; margin:0 auto; padding-inline:max(20px,env(safe-area-inset-left)) max(20px,env(safe-area-inset-right)); }
a { color:var(--accent); }
:focus-visible { outline:3px solid var(--accent); outline-offset:2px; }

/* Material. Light comes from above: raised parts catch it on their top edge and
   cast a short shadow, wells are shaded at the top. Every control keeps a real
   border, so it still reads without shadows. */
.band { background:var(--band-b); color:#fff; }
header.band { background:linear-gradient(var(--band-a),var(--band-b)); box-shadow:inset 0 1px 0 rgb(255 255 255 / .22),inset 0 -1px 0 rgb(0 0 0 / .25),0 2px 5px var(--drop); position:relative; }
.band :focus-visible { outline-color:#fff; }
button,input,textarea,select,.button { font:inherit; color:inherit; }
button,.button,select { border:1px solid var(--edge); border-radius:10px; background:linear-gradient(var(--key-a),var(--key-b)); box-shadow:inset 0 1px 0 var(--hi),inset 0 -1px 0 var(--lo),0 2px 3px var(--drop); cursor:pointer; transition:box-shadow .12s ease,transform .12s ease,filter .12s ease; }
button,.button { display:inline-flex; align-items:center; justify-content:center; min-height:44px; padding:8px 16px; font-weight:600; text-decoration:none; }
.primary { background:linear-gradient(var(--go-a),var(--go-b)); border-color:var(--go-edge); color:#fff; }
.destroy { background:linear-gradient(#c9352a,#a3221a); border-color:var(--stop-edge); color:#fff; }
.primary,.destroy { box-shadow:inset 0 1px 0 rgb(255 255 255 / .35),inset 0 -1px 0 rgb(0 0 0 / .22),0 2px 3px var(--drop); }
@media (hover:hover) { button:not(:disabled):hover,.button:hover,select:hover { filter:brightness(1.05); } }
button:not(:disabled):active,.button:active { transform:translateY(1px); background:linear-gradient(var(--key-b),var(--key-a)); box-shadow:inset 0 2px 4px var(--press); }
.primary:not(:disabled):active { background:linear-gradient(var(--go-b),var(--go-a)); }
.destroy:not(:disabled):active { background:linear-gradient(#a3221a,#c9352a); }
button:disabled { opacity:.55; cursor:default; box-shadow:none; }
.band button { background:linear-gradient(rgb(255 255 255 / .1),rgb(255 255 255 / .02)); border-color:rgb(0 0 0 / .4); box-shadow:inset 0 1px 0 rgb(255 255 255 / .28),0 1px 2px rgb(0 0 0 / .25); padding-inline:14px; }
.band button:not(:disabled):active { background:rgb(0 0 0 / .18); box-shadow:inset 0 2px 4px rgb(0 0 0 / .4); }
.quiet,.link,button.quiet:not(:disabled):active,button.link:not(:disabled):active { background:none; border-color:transparent; box-shadow:none; }
.quiet:not(:disabled):hover { background:var(--hover); filter:none; }
input,textarea { width:100%; min-height:48px; padding:10px 14px; border:1px solid var(--edge); border-radius:10px; background:var(--well); box-shadow:inset 0 2px 3px var(--sink),0 1px 0 var(--hi); }
input::placeholder { color:var(--muted); opacity:1; }
.top { display:flex; flex-wrap:wrap; gap:12px 16px; align-items:center; justify-content:space-between; padding-block:20px; }
.top:has(#account:not([hidden])) { padding-bottom:8px; }
h1 { font-size:clamp(1.75rem,5vw,2.25rem); line-height:1.1; letter-spacing:-.02em; margin:0; text-shadow:0 -1px 0 rgb(0 0 0 / .3); }
#account { display:flex; gap:8px; }
.search { position:sticky; top:0; z-index:1; padding-block:12px 18px; box-shadow:inset 0 -1px 0 rgb(0 0 0 / .25),0 2px 5px var(--drop); }
.search input { border-color:rgb(0 0 0 / .45); color:var(--ink); box-shadow:inset 0 2px 4px var(--press),0 1px 0 rgb(255 255 255 / .25); }

/* Filters are keys that stay down. */
#types { display:flex; flex-wrap:wrap; gap:8px; padding-top:20px; }
#types button { border-radius:22px; }
#types button[aria-pressed=true],#types button[aria-pressed=true]:active { background:linear-gradient(var(--go-b),var(--go-a)); border-color:var(--go-edge); color:#fff; box-shadow:inset 0 2px 4px rgb(0 0 0 / .4),0 1px 0 var(--hi); }
#types span { margin-inline-start:7px; font-weight:400; font-variant-numeric:tabular-nums; }
.muted { color:var(--muted); font-size:.875rem; margin:0; }
#status { padding-block:14px 10px; }
#notice,#list li,.panel { background:var(--paper); border:1px solid var(--line); border-radius:14px; box-shadow:inset 0 1px 0 var(--hi),0 2px 3px var(--drop); }
#notice { display:flex; flex-wrap:wrap; gap:8px 16px; align-items:center; justify-content:space-between; padding:10px 16px; margin-top:20px; }
#notice p { margin:0; flex:1 1 260px; }

/* Each memory is an index card. Working notes are sticky notes; pinned ones carry a pin. */
#list { list-style:none; margin:0; padding:0; display:grid; gap:12px; }
#list li { position:relative; padding:18px 20px 8px; scroll-margin-top:96px; }
#list li:focus { outline:none; }
#list li.sticky { background:linear-gradient(var(--sticky-a),var(--sticky-b)); border-radius:4px; }
#list li.pinned { padding-inline-end:48px; }
#list li.pinned::before { content:""; position:absolute; top:10px; right:18px; width:16px; height:16px; border-radius:50%; background:radial-gradient(circle at 50% 28%,#ffb3a9 0 12%,#d8402f 45%,#96241a); box-shadow:0 0 0 1px rgb(0 0 0 / .2),0 5px 4px -1px var(--press); }
.content { white-space:pre-wrap; overflow-wrap:anywhere; margin:0; max-width:68ch; }
.clamp { display:-webkit-box; -webkit-box-orient:vertical; -webkit-line-clamp:6; overflow:hidden; }
mark { background:var(--mark); color:inherit; border-radius:3px; }
.link { padding:0; color:var(--accent); }
.foot { display:flex; flex-wrap:wrap; gap:0 16px; align-items:center; justify-content:space-between; min-height:44px; }
.foot .muted { flex:1 1 220px; overflow-wrap:anywhere; }
.acts { display:flex; flex-wrap:wrap; gap:4px; align-items:center; margin-inline:-10px; }
#list li.pinned .acts { margin-inline-end:-38px; }
.acts .quiet { padding-inline:10px; color:var(--muted); font-size:.9375rem; }
.acts .quiet:hover { color:var(--ink); }
.confirm,.save { display:flex; flex-wrap:wrap; gap:10px; align-items:center; padding-block:10px; }
.confirm span { flex:1 1 180px; font-weight:600; }
textarea { display:block; min-height:150px; padding:12px 14px; resize:vertical; }
.note { color:var(--danger); overflow-wrap:anywhere; margin:8px 0 0; }
.note:empty { display:none; }
.note a { color:inherit; font-weight:600; }
.theirs { white-space:pre-wrap; overflow-wrap:anywhere; background:var(--well); border:1px solid var(--line); border-radius:10px; box-shadow:inset 0 2px 3px var(--sink); padding:12px 14px; margin:8px 0; max-height:220px; overflow-y:auto; }
.panel { max-width:600px; margin-top:28px; padding:28px clamp(18px,5vw,32px) 32px; }
.panel h2 { font-size:1.375rem; line-height:1.25; margin:0 0 8px; }
.panel p { margin:0 0 20px; }
#gate::before { content:""; display:block; width:76px; height:50px; margin:0 0 26px 2px; border-radius:5px; transform:rotate(-3deg);
  background:linear-gradient(#d8402f,#d8402f) 10px 13px/56px 1px no-repeat,repeating-linear-gradient(#0000 0 7px,#9db4ee 7px 8px) 10px 14px/56px 28px no-repeat,linear-gradient(#fff,#eef1f8);
  box-shadow:0 0 0 1px rgb(25 35 70 / .3),5px 5px 0 -1px #f3f5fb,5px 5px 0 0 rgb(25 35 70 / .3),10px 10px 0 -1px #e6eaf5,10px 10px 0 0 rgb(25 35 70 / .3),11px 14px 8px var(--drop); }
.address { display:flex; flex-wrap:wrap; gap:8px; align-items:center; }
.address code { flex:1 1 240px; overflow-wrap:anywhere; background:var(--well); border:1px solid var(--line); border-radius:10px; box-shadow:inset 0 2px 3px var(--sink); padding:11px 14px; font-size:.875rem; }
#more { margin-block:16px 0; width:100%; }
main { padding-bottom:96px; }
#toast { position:fixed; z-index:2; inset-inline:0; bottom:max(20px,env(safe-area-inset-bottom)); display:flex; justify-content:center; pointer-events:none; padding-inline:20px; }
#toast span { background:linear-gradient(#3a4150,#20242e); color:#fff; border:1px solid #0b0d12; border-radius:12px; padding:12px 18px; font-weight:600; box-shadow:inset 0 1px 0 rgb(255 255 255 / .2),0 6px 16px rgb(0 0 0 / .35); }
#toast:empty { display:none; }
@media (prefers-reduced-motion:reduce) { * { transition:none !important; } }
@media (forced-colors:active) { #types button[aria-pressed=true] { forced-color-adjust:none; background:Highlight; color:HighlightText; } #list li.pinned::before { background:Highlight; forced-color-adjust:none; } }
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
    $("app").hidden = true; $("account").hidden = true; $("search-bar").hidden = true; $("gate").hidden = false;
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
        $("gate").hidden = true; $("app").hidden = false; $("account").hidden = false;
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
<style nonce="${nonce}">${STYLE}</style>
</head>
<body>
<header class="band">
<div class="wrap top">
<h1>My memories</h1>
<div id="account" hidden>
<button type="button" id="export">Download all</button>
<button type="button" id="signout">Sign out</button>
</div>
</div>
</header>
<div class="band search" id="search-bar" role="search" hidden>
<div class="wrap"><input type="search" id="search" placeholder="Search memories" aria-label="Search memories" autocomplete="off"></div>
</div>
<main class="wrap">
<section class="panel" id="gate" aria-live="polite">
<h2 id="gate-title">Loading your memories…</h2>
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
<noscript><p class="wrap">This page needs JavaScript.</p></noscript>
<script nonce="${nonce}">${SCRIPT}</script>
</body>
</html>`;
}
