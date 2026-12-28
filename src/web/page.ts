/** The "My memories" page: one self-contained document, no external assets. */

const STYLE = String.raw`
:root { color-scheme: light dark; --bg:#f7f7f5; --card:#fff; --text:#1c1c1a; --muted:#65655f; --line:#dcdcd6; --accent:#1f5fbf; --on-accent:#fff; --danger:#b3261e; }
@media (prefers-color-scheme: dark) { :root { --bg:#161615; --card:#20201f; --text:#ececea; --muted:#a3a39c; --line:#3a3a37; --accent:#8ab4f8; --on-accent:#10203a; --danger:#f2a49e; } }
* { box-sizing:border-box; }
[hidden] { display:none !important; }
body { margin:0; background:var(--bg); color:var(--text); font:16px/1.5 system-ui,sans-serif; }
main { max-width:760px; margin:0 auto; padding:24px 16px 64px; }
header { display:flex; flex-wrap:wrap; gap:8px; align-items:center; justify-content:space-between; }
h1 { font-size:1.5rem; margin:0; }
.actions,.row { display:flex; flex-wrap:wrap; gap:8px; align-items:center; }
button,.button,input,select,textarea { font:inherit; color:inherit; border:1px solid var(--line); border-radius:8px; background:var(--card); padding:8px 12px; min-height:40px; }
button,.button { cursor:pointer; text-decoration:none; display:inline-block; }
button:disabled { opacity:.55; cursor:default; }
.primary { background:var(--accent); border-color:var(--accent); color:var(--on-accent); }
.danger { color:var(--danger); }
:focus-visible { outline:2px solid var(--accent); outline-offset:2px; }
.filters { display:flex; flex-wrap:wrap; gap:8px; margin:20px 0 8px; }
.filters input { flex:1 1 220px; min-width:0; }
.muted { color:var(--muted); font-size:.875rem; }
#list { list-style:none; margin:12px 0 0; padding:0; display:grid; gap:12px; }
#list li { background:var(--card); border:1px solid var(--line); border-radius:12px; padding:16px; min-width:0; }
.content { white-space:pre-wrap; overflow-wrap:anywhere; margin:0 0 8px; }
.message { overflow-wrap:anywhere; white-space:pre-wrap; margin:8px 0; }
textarea { width:100%; min-height:140px; resize:vertical; }
.row { margin-top:12px; }
#gate { margin-top:32px; }
`;

const SCRIPT = String.raw`
(function () {
  var TYPES = { procedural: "Rules and preferences", semantic: "Facts", episodic: "Past sessions", scratchpad: "Working notes" };
  var SCOPES = { personal: "Personal", project: "Project", session: "One session", run: "One run" };
  var ERRORS = {
    denied: "Sign-in was cancelled.",
    expired: "That sign-in expired. Please try again.",
    unavailable: "Sign-in isn't available right now. Please try again in a minute."
  };
  var $ = function (id) { return document.getElementById(id); };
  var memories = [], canWrite = false;

  function el(tag, text, cls) {
    var n = document.createElement(tag);
    if (text !== undefined) n.textContent = text;
    if (cls) n.className = cls;
    return n;
  }
  function button(text, cls, onClick) {
    var b = el("button", text, cls);
    b.type = "button";
    b.addEventListener("click", onClick);
    return b;
  }
  function date(ms) { return new Date(ms).toLocaleDateString(undefined, { dateStyle: "medium" }); }

  function gate(message, action) {
    $("app").hidden = true; $("account").hidden = true; $("gate").hidden = false;
    $("gate-text").textContent = message;
    $("signin").hidden = action !== "signin";
    $("retry").hidden = action !== "retry";
  }
  function signedOut() { gate("Your session ended. Sign in to continue.", "signin"); }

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
  function failure(r) {
    if (r.status === 403) return "You didn't allow changes when you signed in. Sign out, then sign in again with Write ticked.";
    if (r.status === 404 || r.status === 410) return "This memory no longer exists. Reload to see the current list.";
    if (r.status === 400) return "Enter some text, up to 32,768 characters.";
    return "That didn't save. Check your connection and try again.";
  }

  function load() {
    $("gate").hidden = false; $("gate-text").textContent = "Loading…";
    $("signin").hidden = true; $("retry").hidden = true;
    var found = [], seen = {};
    function next(offset) {
      return api("GET", "?offset=" + offset).then(function (r) {
        if (r.status === 401) {
          var code = new URLSearchParams(location.search).get("error");
          return gate(ERRORS[code] || "See, search, edit and delete what your AI apps have remembered about you.", "signin");
        }
        if (r.status === 403) return gate("You didn't allow reading when you signed in. Sign in again with Read ticked.", "signin");
        if (r.status !== 200) return gate("Your memories couldn't be loaded. Please try again.", "retry");
        r.data.memories.forEach(function (m) {
          if (!seen[m.id]) { seen[m.id] = true; found.push(m); }
        });
        canWrite = r.data.canWrite;
        if (r.data.hasMore && r.data.memories.length) return next(offset + r.data.memories.length);
        memories = found;
        history.replaceState(null, "", "/memories");
        $("gate").hidden = true; $("app").hidden = false; $("account").hidden = false;
        $("readonly").hidden = canWrite;
        render();
      });
    }
    next(0);
  }

  function matches(m) {
    var type = $("type").value;
    if (type === "pinned" ? !m.pinned : type && m.tier !== type) return false;
    var text = [m.content, m.scopeKey, m.namespace].join(" ").toLowerCase();
    return $("search").value.toLowerCase().split(/\s+/).every(function (w) { return text.indexOf(w) !== -1; });
  }

  function render() {
    var shown = memories.filter(matches);
    $("count").textContent = !memories.length
      ? "Nothing saved yet. Memories appear here once a connected app saves one."
      : shown.length === memories.length
        ? memories.length + (memories.length === 1 ? " memory" : " memories")
        : shown.length + " of " + memories.length + " memories";
    $("export").disabled = !memories.length;
    $("list").replaceChildren.apply($("list"), shown.map(card));
  }

  function replace(m) {
    memories = memories.map(function (x) { return x.id === m.id ? m : x; });
  }

  function card(m) {
    var li = el("li");
    view(li, m);
    return li;
  }

  function view(li, m, focus) {
    var info = [TYPES[m.tier] || m.tier, SCOPES[m.scope] || m.scope];
    if (m.scopeKey) info.push(m.scopeKey);
    if (m.namespace) info.push(m.namespace);
    info.push("Updated " + date(m.updatedAt));
    if (m.expiresAt) info.push("Expires " + date(m.expiresAt));
    if (m.pinned) info.unshift("Pinned");
    li.replaceChildren(el("p", m.content, "content"), el("div", info.join(" · "), "muted"));
    if (!canWrite) return;

    var row = el("div", undefined, "row");
    var note = el("p", "", "message danger");
    note.setAttribute("role", "alert");
    var editButton = button("Edit", "", function () { edit(li, m); });
    var pin = button(m.pinned ? "Unpin" : "Pin", "", function () {
      pin.disabled = true;
      api("PATCH", "/" + encodeURIComponent(m.id), { expectedVersion: m.version, pinned: !m.pinned }).then(function (r) {
        if (r.status === 401) return signedOut();
        if (r.status === 200) { replace(r.data.memory); return view(li, r.data.memory); }
        if (r.status === 409) { replace(r.data.memory); view(li, r.data.memory); return; }
        pin.disabled = false; note.textContent = failure(r);
      });
    });
    var del = button("Delete", "danger", function () {
      var yes = button("Delete", "danger", function () {
        yes.disabled = true;
        api("DELETE", "/" + encodeURIComponent(m.id)).then(function (r) {
          if (r.status === 401) return signedOut();
          if (r.status === 200 || r.status === 404) {
            memories = memories.filter(function (x) { return x.id !== m.id; });
            render(); $("search").focus(); return;
          }
          yes.disabled = false; note.textContent = failure(r);
        });
      });
      var no = button("Cancel", "", function () { view(li, m, true); });
      row.replaceChildren(el("span", "Delete this memory?"), yes, no);
      no.focus();
    });
    row.append(editButton, pin, del);
    li.append(row, note);
    if (focus) editButton.focus();
  }

  function edit(li, m) {
    var version = m.version, latest = m;
    var box = el("textarea");
    box.value = m.content; box.maxLength = 32768;
    box.setAttribute("aria-label", "Memory text");
    var note = el("p", "", "message danger");
    note.setAttribute("role", "alert");
    var save = button("Save", "primary", function () {
      save.disabled = true; note.textContent = "";
      api("PATCH", "/" + encodeURIComponent(m.id), { expectedVersion: version, content: box.value }).then(function (r) {
        if (r.status === 401) {
          note.textContent = "Your session ended. Copy your text, then reload the page to sign in.";
        } else if (r.status === 200) {
          replace(r.data.memory); return view(li, r.data.memory, true);
        } else if (r.status === 409) {
          latest = r.data.memory; version = latest.version; replace(latest);
          note.textContent = "An app changed this memory while you were editing. Save again to replace it with your text, or cancel to keep the new version:\n\n" + latest.content;
        } else {
          note.textContent = failure(r);
        }
        save.disabled = false;
      });
    });
    var row = el("div", undefined, "row");
    row.append(save, button("Cancel", "", function () { view(li, latest, true); }));
    li.replaceChildren(box, note, row);
    box.focus();
  }

  $("search").addEventListener("input", render);
  $("type").addEventListener("change", render);
  $("retry").addEventListener("click", load);
  $("export").addEventListener("click", function () {
    var a = el("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(memories, null, 2)], { type: "application/json" }));
    a.download = "my-memories.json";
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  });
  $("signout").addEventListener("click", function () {
    $("signout").disabled = true;
    fetch("/memories/logout", { method: "POST" }).then(function (res) {
      if (!res.ok) throw new Error();
      memories = []; $("list").replaceChildren();
      gate("You're signed out.", "signin");
    }).catch(function () {
      $("count").textContent = "Sign-out failed. Check your connection and try again.";
    }).then(function () { $("signout").disabled = false; });
  });
  load();
})();
`;

export function memoriesPage(nonce: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>My memories</title>
<style nonce="${nonce}">${STYLE}</style>
</head>
<body>
<main>
<header>
<h1>My memories</h1>
<div class="actions" id="account" hidden>
<button type="button" id="export">Export</button>
<button type="button" id="signout">Sign out</button>
</div>
</header>
<section id="gate" aria-live="polite">
<p id="gate-text">Loading…</p>
<a class="button primary" id="signin" href="/memories/login" hidden>Sign in with email</a>
<button type="button" id="retry" hidden>Try again</button>
</section>
<section id="app" hidden>
<div class="filters">
<input type="search" id="search" placeholder="Search memories" aria-label="Search memories">
<select id="type" aria-label="Show">
<option value="">All types</option>
<option value="pinned">Pinned</option>
<option value="procedural">Rules and preferences</option>
<option value="semantic">Facts</option>
<option value="episodic">Past sessions</option>
<option value="scratchpad">Working notes</option>
</select>
</div>
<p class="muted" id="readonly" hidden>View only. To edit or delete, sign out and sign in again with Write ticked.</p>
<p class="muted" id="count" role="status"></p>
<ul id="list"></ul>
</section>
</main>
<noscript>This page needs JavaScript.</noscript>
<script nonce="${nonce}">${SCRIPT}</script>
</body>
</html>`;
}
