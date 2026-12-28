/** The "My memories" page: one self-contained document, no external assets. */

const STYLE = String.raw`
@font-face { font-family:Geist; src:url(/memories/geist-1.woff2) format("woff2"); font-weight:100 900; font-display:swap; }
:root { color-scheme:light dark; --bg:#e5ebf8; --a:#bccffa; --b:#dccdf5; --c:#c6e6f3; --ink:#11131a; --muted:#444b5c; --line:rgb(255 255 255 / .75); --rule:rgb(25 40 90 / .16); --edge:#687087;
  --paper:rgb(255 255 255 / .66); --clear:rgb(255 255 255 / .42); --hover:rgb(255 255 255 / .72); --well:rgb(255 255 255 / .6); --code:rgb(25 40 90 / .07); --drop:rgb(25 40 90 / .14); --sink:rgb(25 40 90 / .2);
  --band:rgb(24 58 160 / .84); --band-solid:#1b3b9f; --band-edge:rgb(255 255 255 / .35); --go:rgb(34 78 205 / .9); --go-on:rgb(26 64 178 / .94); --go-edge:rgb(24 58 160 / .6); --glow:rgb(24 58 160 / .28); --accent:#1a41b5; --danger:#a51f14; --stop:rgb(184 40 28 / .92); --stop-on:rgb(168 32 22 / .96); --stop-edge:#a3221a; --mark:#ffe58a;
  --sticky:rgb(255 236 160 / .72); --float:rgb(255 255 255 / .82);
  --rim:inset 0 1px 1px rgb(255 255 255 / .95),inset 1px 0 1px rgb(255 255 255 / .55),inset -1px -1px 1px rgb(255 255 255 / .45),inset 0 -8px 14px -10px rgb(255 255 255 / .8);
  --tint-rim:inset 0 1px 1px rgb(255 255 255 / .65),inset 1px 0 1px rgb(255 255 255 / .22),inset -1px -1px 1px rgb(255 255 255 / .28),inset 0 -10px 16px -12px rgb(255 255 255 / .7); }
@media (prefers-color-scheme:dark) { :root { --bg:#090c14; --a:#152a5e; --b:#2d1c4d; --c:#0c3140; --ink:#eceef4; --muted:#b5bccb; --line:rgb(255 255 255 / .14); --rule:rgb(255 255 255 / .12); --edge:#8a92a6;
  --paper:rgb(24 29 42 / .66); --clear:rgb(255 255 255 / .09); --hover:rgb(255 255 255 / .15); --well:rgb(0 0 0 / .3); --code:rgb(255 255 255 / .08); --drop:rgb(0 0 0 / .35); --sink:rgb(0 0 0 / .5);
  --band:rgb(28 52 130 / .84); --band-solid:#1c3482; --band-edge:rgb(255 255 255 / .2); --go-edge:rgb(150 180 255 / .5); --glow:rgb(0 0 0 / .4); --accent:#a3bcff; --danger:#ffa198; --stop:rgb(184 40 28 / .92); --stop-on:rgb(168 32 22 / .96); --stop-edge:#e8604f; --mark:#665200;
  --sticky:rgb(94 78 20 / .6); --float:rgb(24 29 42 / .88);
  --rim:inset 0 1px 1px rgb(255 255 255 / .28),inset 1px 0 1px rgb(255 255 255 / .1),inset -1px -1px 1px rgb(255 255 255 / .1),inset 0 -8px 14px -10px rgb(255 255 255 / .16); } }
@media (prefers-reduced-transparency:reduce) { :root { --paper:#fcfdff; --clear:#fff; --well:#fff; --hover:#eef1f9; --band:#1b3b9f; --go:#224ecd; --stop:#b8281c; --sticky:#fff3c4; --float:#fff; } }
@media (prefers-reduced-transparency:reduce) and (prefers-color-scheme:dark) { :root { --paper:#1a1f2c; --clear:#2a3040; --well:#0c0f17; --hover:#353c4e; --band:#1c3482; --sticky:#2c2818; --float:#1a1f2c; } }
@media (prefers-contrast:more) { :root { --edge:var(--ink); --line:var(--ink); --muted:var(--ink); } }
* { box-sizing:border-box; min-width:0; }
[hidden] { display:none !important; }
html { background:var(--bg); scroll-padding-top:96px; }
body { margin:0; min-height:100vh; color:var(--ink); font:16px/1.55 Geist,system-ui,-apple-system,"Segoe UI",sans-serif; -webkit-tap-highlight-color:transparent; }
/* Glass needs something to look through: a soft wash of colour behind everything.
   A fixed layer, because iOS ignores background-attachment. */
body::before { content:""; position:fixed; inset:0; z-index:-1; background:radial-gradient(60vmax 50vmax at 8% 0%,var(--a),transparent),radial-gradient(55vmax 50vmax at 100% 25%,var(--b),transparent),radial-gradient(50vmax 45vmax at 30% 100%,var(--c),transparent); }
.wrap { max-width:820px; margin:0 auto; padding-inline:max(20px,env(safe-area-inset-left)) max(20px,env(safe-area-inset-right)); }
a { color:var(--accent); }
:focus-visible { outline:3px solid var(--accent); outline-offset:2px; }

/* Three kinds of glass. Floating bars blur what scrolls beneath them. Controls are
   clear or tinted, with a bright rim. Sheets that hold text are frosted. Only the
   bars use backdrop-filter: the wash behind the rest is already smooth. */
button,input,textarea,select,.button { font:inherit; color:inherit; }
button,.button,select { border:1px solid var(--line); border-radius:24px; background:var(--clear); box-shadow:var(--rim),0 3px 10px var(--drop); cursor:pointer; transition:box-shadow .18s ease,transform .18s ease,background-color .18s ease; }
button,.button { display:inline-flex; align-items:center; justify-content:center; min-height:44px; padding:8px 18px; font-weight:600; text-decoration:none; }
.primary { background:var(--go); border-color:var(--go-edge); color:#fff; box-shadow:var(--tint-rim),0 4px 14px var(--glow); }
.destroy { background:var(--stop); border-color:var(--stop-edge); color:#fff; box-shadow:var(--tint-rim),0 4px 14px rgb(170 30 20 / .3); }
@media (hover:hover) { button:not(:disabled):hover,.button:hover,select:hover { background-color:var(--hover); } .primary:not(:disabled):hover { background-color:var(--go-on); } .destroy:not(:disabled):hover { background-color:var(--stop-on); } }
button:not(:disabled):active,.button:active { transform:scale(.97); box-shadow:var(--rim),0 1px 3px var(--drop); }
.primary:not(:disabled):active,.destroy:not(:disabled):active { box-shadow:var(--tint-rim),0 1px 3px var(--drop); }
button:disabled { opacity:.55; cursor:default; }
.quiet,.link,button.quiet:not(:disabled):active,button.link:not(:disabled):active { background:none; border-color:transparent; box-shadow:none; }
.quiet:not(:disabled):hover { background:var(--hover); }
input,textarea { width:100%; min-height:48px; padding:10px 18px; border:1px solid var(--edge); border-radius:24px; background:var(--well); box-shadow:inset 0 1px 4px var(--sink); }
textarea { border-radius:20px; }
input::placeholder { color:var(--muted); opacity:1; }
.top { background:var(--band); color:#fff; border:1px solid var(--band-edge); box-shadow:var(--tint-rim),0 8px 24px var(--glow); -webkit-backdrop-filter:blur(18px) saturate(1.8); backdrop-filter:blur(18px) saturate(1.8); }
.top :focus-visible { outline-color:#fff; }
.top button { background:rgb(255 255 255 / .1); border-color:rgb(255 255 255 / .3); box-shadow:inset 0 1px 1px rgb(255 255 255 / .5); padding-inline:16px; }
.top button:not(:disabled):hover { background:rgb(255 255 255 / .04); }
header.band { padding:max(10px,env(safe-area-inset-top)) 12px 0; }
.top { display:flex; flex-wrap:wrap; gap:8px 16px; align-items:center; justify-content:space-between; min-height:72px; max-width:796px; padding:12px 13px 12px 22px; border-radius:32px; }
h1 { font-size:clamp(1.5rem,5vw,2rem); line-height:1.1; letter-spacing:-.02em; margin:0; }
#account { display:flex; gap:8px; }
/* The search field floats over the list. */
.search { position:sticky; top:max(10px,env(safe-area-inset-top)); z-index:1; margin-top:12px; }
.search .wrap { padding-inline:12px; max-width:820px; }
.search input { background:var(--float); border-color:var(--edge); min-height:52px; padding-inline:22px; border-radius:26px; box-shadow:var(--rim),0 8px 24px var(--drop); -webkit-backdrop-filter:blur(18px) saturate(1.8); backdrop-filter:blur(18px) saturate(1.8); }

/* Filters: the chosen one fills with colour. */
#types { display:flex; flex-wrap:wrap; gap:8px; padding-top:20px; }
#types button { border-radius:22px; }
#types button[aria-pressed=true],#types button[aria-pressed=true]:hover { background:var(--go); border-color:var(--go-edge); color:#fff; box-shadow:var(--tint-rim),0 4px 14px var(--glow); }
#types span { margin-inline-start:7px; font-weight:400; font-variant-numeric:tabular-nums; }
.muted { color:var(--muted); font-size:.875rem; margin:0; }
#status { padding-block:14px 10px; }
#notice,#list li,.panel { background:var(--paper); border:1px solid var(--line); border-radius:24px; box-shadow:var(--rim),0 6px 22px var(--drop); }
#notice { display:flex; flex-wrap:wrap; gap:8px 16px; align-items:center; justify-content:space-between; padding:10px 16px; margin-top:20px; }
#notice p { margin:0; flex:1 1 260px; }

/* Each memory is a frosted card. Working notes are tinted amber; pinned ones carry a glass bead. */
#list { list-style:none; margin:0; padding:0; display:grid; gap:12px; }
#list li { position:relative; padding:18px 20px 8px; scroll-margin-top:96px; }
#list li:focus { outline:none; }
#list li.sticky { background:var(--sticky); }
#list li.pinned { padding-inline-end:48px; }
#list li.pinned::before { content:""; position:absolute; top:10px; right:18px; width:16px; height:16px; border-radius:50%; background:radial-gradient(circle at 50% 24%,#fff 0 9%,rgb(255 120 104 / .9) 24%,rgb(206 44 30 / .92) 62%,rgb(255 150 130 / .95)); box-shadow:0 0 0 1px rgb(120 20 10 / .35),0 4px 9px rgb(170 30 20 / .4); }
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
.theirs { white-space:pre-wrap; overflow-wrap:anywhere; background:var(--code); border:1px solid var(--rule); border-radius:18px; padding:12px 14px; margin:8px 0; max-height:220px; overflow-y:auto; }
.panel { max-width:600px; margin-top:28px; padding:28px clamp(18px,5vw,32px) 32px; }
.panel h2 { font-size:1.375rem; line-height:1.25; margin:0 0 8px; }
.panel p { margin:0 0 20px; }
#gate::before { content:""; display:block; width:74px; height:48px; margin:0 0 28px 2px; border-radius:13px;
  background:linear-gradient(rgb(255 255 255 / .9),rgb(255 255 255 / .9)) 14px 15px/32px 5px no-repeat,linear-gradient(rgb(255 255 255 / .55),rgb(255 255 255 / .55)) 14px 27px/46px 5px no-repeat,rgb(52 98 232 / .8);
  box-shadow:inset 0 1px 1px rgb(255 255 255 / .8),inset -1px -1px 1px rgb(255 255 255 / .4),7px 7px 0 -1px rgb(52 98 232 / .38),14px 14px 0 -2px rgb(52 98 232 / .2),0 10px 18px var(--drop); }
.address { display:flex; flex-wrap:wrap; gap:8px; align-items:center; }
.address code { flex:1 1 240px; overflow-wrap:anywhere; background:var(--code); border-radius:22px; padding:10px 18px; font-size:.875rem; }
#more { margin-block:16px 0; width:100%; }
main { padding-bottom:96px; }
#toast { position:fixed; z-index:2; inset-inline:0; bottom:max(20px,env(safe-area-inset-bottom)); display:flex; justify-content:center; pointer-events:none; padding-inline:20px; }
#toast span { background:rgb(14 20 24 / .8); color:#fff; border:1px solid rgb(255 255 255 / .25); border-radius:24px; padding:12px 20px; font-weight:600; box-shadow:inset 0 1px 1px rgb(255 255 255 / .45),0 8px 24px rgb(0 0 0 / .3); -webkit-backdrop-filter:blur(18px) saturate(1.8); backdrop-filter:blur(18px) saturate(1.8); }
#toast:empty { display:none; }
@media (prefers-reduced-motion:reduce) { *,::before { transition:none !important; } }
@media (forced-colors:active) { #types button[aria-pressed=true] { forced-color-adjust:none; background:Highlight; color:HighlightText; } #list li.pinned::before { background:Highlight; forced-color-adjust:none; } }
@supports not ((backdrop-filter:blur(1px)) or (-webkit-backdrop-filter:blur(1px))) { :root { --band:var(--band-solid); --float:var(--bg); } }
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
<link rel="preload" href="/memories/geist-1.woff2" as="font" type="font/woff2" crossorigin>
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
