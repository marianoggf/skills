#!/usr/bin/python3 -I
"""Handle dailyrun:// links from the daily-run report.

dailyrun://chat?space=&name=&prompt=  open a Herdr tab running Claude with that message typed as a draft, not sent.
dailyrun://refresh?file=<report path>  re-read every section I can act on and rewrite the report's data:
                                       reviews no longer waiting on me, merged PRs, finished tickets and
                                       Linear comments I already posted drop out (see refresh()).
dailyrun://clean?file=<report path>    same as refresh (kept for older reports).
dailyrun://comments?file=<report path> fill each review row's "comments" with my pending review's inline comments.
dailyrun://todo-remove?file=&heading=   remove one entry from my personal todo list, as todo-list's "Removing" does:
                                       a copy goes to ~/daily-run/todo-removed.md first. An entry with a reminder
                                       (Aviso) is not touched: a Herdr tab opens with "/todo-list" typed instead.
dailyrun://review?file=&pr=&action=&body=  act on one review row, from its Actions buttons:
                                       approve (submit my pending review as an approval, comments included),
                                       comment (submit it as a comment, no approval) or approve-only (discard
                                       the pending comments and approve with the body alone). Never requests changes.
"""
import concurrent.futures, datetime, json, pathlib, re, subprocess, sys, tempfile, urllib.parse, urllib.request

HERDR = "/Users/mariano/.local/bin/herdr-app"
GH = "/opt/homebrew/bin/gh"
REPORTS = pathlib.Path("/Users/mariano/daily-run")
TODO = pathlib.Path("/Users/mariano/Projects/personal-todo.MD")
TODO_REMOVED = REPORTS / "todo-removed.md"
PREFILL = pathlib.Path(__file__).resolve().parent / "prefill.py"
ME = "marianoggf"
# Optional: a Linear personal API key in the login keychain lets the refresh read ticket states and my comments.
# Add it with: security add-generic-password -s daily-run-linear -a "$USER" -w <lin_api_...>
LINEAR_KEYCHAIN = "daily-run-linear"
DONE_TYPES = {"completed", "canceled", "duplicate"}


def chat(q):
    spaces = json.loads(subprocess.run([HERDR, "ls"], capture_output=True, text=True, check=True).stdout)["spaces"]
    want = q.get("space") or "Home"
    space = next((s for s in spaces if s["name"] == want), None) or next(s for s in spaces if s["name"] == "Home")
    # The prompt is typed into Claude's input as a draft (prefill.py), never sent: I read and send it myself.
    with tempfile.NamedTemporaryFile("w", suffix=".txt", prefix="dailyrun-draft-", delete=False) as f:
        f.write(q.get("prompt", ""))
    subprocess.run([HERDR, "do", "tab.new", "--space", space["id"], "--folder", space["folder"],
                    "--name", q.get("name", "Daily run"),
                    "--argv", json.dumps(["/usr/bin/python3", "-I", str(PREFILL), f.name,
                                          "claude", "--settings", "/Users/mariano/.claude/auto-prompt.json"])],
                   check=True)
    subprocess.run(["open", "-a", "Herdr"])


def my_teams():
    out = subprocess.run([GH, "api", "user/teams", "--paginate", "--jq", ".[] | .organization.login + \"/\" + .slug"],
                         capture_output=True, text=True)
    return set(out.stdout.split()) if out.returncode == 0 else set()


def pr_status(url, current, teams):
    out = subprocess.run([GH, "pr", "view", url, "--json", "state,title,assignees,reviews,reviewRequests,createdAt,author"],
                         capture_output=True, text=True)
    if out.returncode != 0:
        return None
    pr = json.loads(out.stdout)
    mine = [r for r in pr["reviews"] if r["author"]["login"] == ME and r["state"] != "PENDING"]
    status = current
    if pr["state"] == "MERGED":
        status = "merged"
    elif pr["state"] == "CLOSED":
        status = "closed"
    elif mine:
        status = {"APPROVED": "approved", "CHANGES_REQUESTED": "rejected",
                  "COMMENTED": "commented"}.get(mine[-1]["state"], current)
    reviewed = bool(mine)
    pending = any(r["author"]["login"] == ME and r["state"] == "PENDING" for r in pr["reviews"])
    names = ", ".join((a.get("name") or a["login"]) for a in pr["assignees"]) or "-"
    comments = pending_review(url)[2] if pending and pr["state"] == "OPEN" else None
    asked_me = any(r.get("login") == ME for r in pr["reviewRequests"])
    teams = teams.result() if hasattr(teams, "result") else teams  # a Future while refresh() fetches in parallel
    asked_team = any(r.get("slug") in teams for r in pr["reviewRequests"])
    # Waiting on me: open, and either a pending review of mine to submit, a review request to me
    # (a re-request after my review counts), or my team's request that I have not answered yet.
    waiting = pr["state"] == "OPEN" and (pending or asked_me or (asked_team and not reviewed))
    new = {"status": status, "title": pr["title"], "created": pr["createdAt"][:10], "assignee": names, "reviewed": reviewed,
           "pending": pending, "waiting": waiting,
           "renovate": any(b in pr["author"]["login"] for b in ("renovate", "dependabot"))}
    if comments is not None:
        new["comments"] = comments
    return new


PR_PARTS = re.compile(r"https://github\.com/([^/]+)/([^/]+)/pull/(\d+)")


def gql(query, **variables):
    args = [GH, "api", "graphql", "-f", "query=" + query]
    for k, v in variables.items():
        args += ["-F", f"{k}={v}"] if isinstance(v, int) else ["-f", f"{k}={v}"]
    out = subprocess.run(args, capture_output=True, text=True)
    if out.returncode != 0:
        raise RuntimeError((out.stderr or out.stdout).strip())
    return json.loads(out.stdout)["data"]


def pending_review(url):
    """(PR node id, my pending review's node id or None, its inline comments as the report stores them).

    Only the author sees a pending review, so the one GitHub returns here is mine."""
    owner, repo, number = PR_PARTS.fullmatch(url).groups()
    pr = gql("""query($o: String!, $r: String!, $n: Int!) { repository(owner: $o, name: $r) { pullRequest(number: $n) {
        id reviews(states: PENDING, first: 5) { nodes { id author { login }
        comments(first: 100) { nodes { path line startLine originalLine originalStartLine diffHunk body } } } } } } }""",
             o=owner, r=repo, n=int(number))["repository"]["pullRequest"]
    mine = next((v for v in pr["reviews"]["nodes"] if (v.get("author") or {}).get("login") == ME), None)
    comments = [{"path": c["path"], "line": c["line"] or c["originalLine"],
                 "start": c["startLine"] or c["originalStartLine"], "hunk": c["diffHunk"], "body": c["body"]}
                for c in (mine["comments"]["nodes"] if mine else [])]
    return pr["id"], mine and mine["id"], comments


def load_report(q):
    path = pathlib.Path(q.get("file", "")).resolve()
    if path.parent != REPORTS or path.suffix != ".html":
        sys.exit(f"not a daily-run report: {path}")
    html = path.read_text()
    m = re.search(r'(id="run-data">\n)(.*?)(\n</script>)', html, re.S)
    return path, html, m, json.loads(m.group(2))


def save_report(path, html, m, data):
    js = json.dumps(data, indent=1, ensure_ascii=False).replace("</", "<\\/")
    path.write_text(html[:m.start(2)] + js + html[m.end(2):])


def fill_comments(q):
    path, html, m, data = load_report(q)
    rows = data.get("reviews", [])
    with concurrent.futures.ThreadPoolExecutor(12) as pool:
        found = pool.map(lambda r: pending_review(r["pr"]["h"])[2] if PR_PARTS.fullmatch(r["pr"]["h"]) else None, rows)
        for row, comments in zip(rows, found):
            if comments is not None:
                row["comments"] = comments
    save_report(path, html, m, data)


def review(q):
    """One click on a review row's Actions. The event is APPROVE or COMMENT only: never REQUEST_CHANGES."""
    path, html, m, data = load_report(q)
    url, action, body = q.get("pr", ""), q.get("action"), q.get("body", "").strip()
    row = next((r for r in data.get("reviews", []) if r["pr"]["h"] == url), None)
    if not PR_PARTS.fullmatch(url) or action not in ("approve", "comment", "approve-only") or row is None:
        sys.exit(f"bad review action: {action} {url}")
    try:
        pr_id, pending, comments = pending_review(url)
        if action == "approve-only" and pending:
            gql("mutation($id: ID!) { deletePullRequestReview(input: { pullRequestReviewId: $id }) { clientMutationId } }",
                id=pending)
            pending, comments = None, []
        event = "COMMENT" if action == "comment" else "APPROVE"
        if action == "comment" and not pending and not body:
            raise RuntimeError("Nothing to send: no pending comments and no message.")
        if pending:
            gql("""mutation($id: ID!, $e: PullRequestReviewEvent!, $b: String) {
                submitPullRequestReview(input: { pullRequestReviewId: $id, event: $e, body: $b }) { clientMutationId } }""",
                id=pending, e=event, b=body)
        else:
            gql("""mutation($pr: ID!, $e: PullRequestReviewEvent!, $b: String) {
                addPullRequestReview(input: { pullRequestId: $pr, event: $e, body: $b }) { clientMutationId } }""",
                pr=pr_id, e=event, b=body)
        data["reviews"].remove(row)  # sent: the PR no longer waits on me, so it leaves the report
    except Exception as e:
        row["error"] = str(e)[:300]
    row["acted_at"] = datetime.datetime.now().isoformat(timespec="seconds")  # the page waits for the file to change
    save_report(path, html, m, data)


def pr_state(url):
    out = subprocess.run([GH, "pr", "view", url, "--json", "state,title,assignees"], capture_output=True, text=True)
    if out.returncode != 0:
        return None
    pr = json.loads(out.stdout)
    pr["assignee"] = ", ".join((a.get("name") or a["login"]) for a in pr["assignees"]) or "-"
    return pr


def linear_key():
    out = subprocess.run(["/usr/bin/security", "find-generic-password", "-s", LINEAR_KEYCHAIN, "-w"],
                         capture_output=True, text=True)
    return out.stdout.strip() if out.returncode == 0 else None


def linear_gql(key, query):
    req = urllib.request.Request("https://api.linear.app/graphql", json.dumps({"query": query}).encode(),
                                 {"Content-Type": "application/json", "Authorization": key})
    return json.load(urllib.request.urlopen(req, timeout=20))["data"]


PR_URL = re.compile(r"https://github\.com/[^/]+/[^/]+/pull/\d+")


def linear_read(ids, since):
    """(tickets, ongoing) from Linear, or ({}, None) without a key or on any error.

    tickets: {id: {state, type, assignee, commented}} for each id the report names.
    ongoing: every ticket assigned to me whose state type is started, as
             {id, url, title, created, state, prs}, prs being its GitHub PR attachments."""
    key = linear_key()
    if not key:
        return {}, None
    try:
        fields = ("identifier state { name type } assignee { id name } comments(filter: "
                  "{ user: { isMe: { eq: true } }, createdAt: { gt: \"%s\" } }) { nodes { id } }" % since)
        data = linear_gql(key, "query { viewer { id } " + " ".join(
            't%d: issue(id: "%s") { %s }' % (i, t, fields) for i, t in enumerate(ids)) + " }")
        me = data["viewer"]["id"]
        tickets = {}
        for k, v in data.items():
            if k != "viewer" and v:
                a = v.get("assignee") or {}
                tickets[v["identifier"]] = {"state": v["state"]["name"], "type": v["state"]["type"],
                                            "assignee": "You" if a.get("id") == me else (a.get("name") or "-"),
                                            "commented": bool(v["comments"]["nodes"])}
        ongoing, after = [], None
        while True:
            page = linear_gql(key, """query { viewer { assignedIssues(first: 100%s,
                filter: { state: { type: { eq: "started" } } }) {
                nodes { identifier url title createdAt state { name } attachments { nodes { url } } }
                pageInfo { hasNextPage endCursor } } } }""" % (', after: "%s"' % after if after else ""))
            issues = page["viewer"]["assignedIssues"]
            for v in issues["nodes"]:
                ongoing.append({"id": v["identifier"], "url": v["url"].split("/issue/")[0] + "/issue/" + v["identifier"],
                                "title": v["title"], "created": v["createdAt"][:10], "state": v["state"]["name"],
                                "prs": [a["url"] for a in v["attachments"]["nodes"] if PR_URL.fullmatch(a["url"])]})
            if not issues["pageInfo"]["hasNextPage"]:
                return tickets, ongoing
            after = issues["pageInfo"]["endCursor"]
    except Exception:
        return {}, None


def pr_ref(url):
    """https://github.com/smile-io/smile-core/pull/16110 -> core#16110, as the report writes PRs."""
    repo, number = url.split("/")[-3], url.split("/")[-1]
    repo = "extensions" if repo == "smile-shopify-app-extensions" else repo.removeprefix("smile-")
    return {"t": f"{repo}#{number}", "h": url}


def refresh(q):
    path, html, m, data = load_report(q)
    since = path.stem[:10] + "T00:00:00-03:00"

    def gh_url(link):
        return link["h"] if link and "github.com/" in link.get("h", "") else None

    reviews = data.get("reviews", [])
    links = [r.get("pr") for k in ("merges", "tickets", "linear") for r in data.get(k, [])]
    links += [r.get("ref") for r in data.get("pending", [])]
    urls = sorted({u for u in map(gh_url, links) if u})
    ticket_ids = sorted({r["ticket"]["t"] for k in ("tickets", "linear", "support")
                         for r in data.get(k, []) if r.get("ticket")})

    # Every gh call is a few seconds of network wait, so they all run at once (the page reloads after 12s).
    # Linear answers fast; its ongoing tickets add their PR attachments to the gh calls.
    with concurrent.futures.ThreadPoolExecutor(24) as pool:
        teams = pool.submit(my_teams)
        rev = pool.map(lambda r: pr_status(r["pr"]["h"], r.get("status"), teams), reviews)
        tickets, ongoing = linear_read(ticket_ids, since)
        urls = sorted(set(urls) | {u for o in ongoing or [] for u in o["prs"]})
        prs = pool.map(pr_state, urls)
        rev, prs = list(rev), dict(zip(urls, prs))

    def pr_done(link):
        pr = prs.get(gh_url(link))
        return bool(pr) and pr["state"] in ("MERGED", "CLOSED")

    def ticket(row):
        return tickets.get((row.get("ticket") or {}).get("t"))

    def t_done(row):
        t = ticket(row)
        return bool(t) and t["type"] in DONE_TYPES

    # Reviews: drop every PR no longer waiting on my review.
    kept = []
    for row, new in zip(reviews, rev):
        if new:
            row.update(new)
        if not new or row.pop("waiting"):
            kept.append(row)
    data["reviews"] = kept

    # Merge status: drop the PRs merged or closed since; keep title and assignee current.
    for row in data.get("merges", []):
        pr = prs.get(gh_url(row["pr"]))
        if pr:
            row.update(title=pr["title"], assignee=pr["assignee"])
    data["merges"] = [r for r in data.get("merges", []) if not pr_done(r["pr"])]

    # Triage tickets: drop the ones done or canceled, or whose PR merged; keep the assignee current.
    for row in data.get("tickets", []):
        if ticket(row):
            row["assignee"] = ticket(row)["assignee"]
    data["tickets"] = [r for r in data.get("tickets", [])
                       if not (t_done(r) or (r.get("pr") and pr_done(r["pr"])))]

    # Support: a Closing row goes once its ticket is done. Replies stay: their action is in Slack.
    data["support"] = [r for r in data.get("support", []) if not (r.get("kind") == "Closing" and t_done(r))]

    # Linear: drop a ticket now done or canceled, and an Update whose comment I posted since the report's day.
    def linear_gone(row):
        t, kind = ticket(row), row.get("kind")
        if t and kind == "Ongoing":
            row["state"] = t["state"]
        return (t_done(row) or (kind == "Update" and bool(t) and t["commented"])
                or (ongoing is None and kind == "Ongoing" and row.get("pr") and pr_done(row["pr"])))
    rows = [r for r in data.get("linear", []) if not linear_gone(r)]
    if ongoing is not None:
        # With Linear read, the Ongoing rows are rebuilt from every started ticket of mine, as step 4 builds
        # them: none for a ticket with an action row, titles kept as the run shortened them, and the PR the
        # row had while it is open, else the first open PR attached to the ticket.
        actions = [r for r in rows if r.get("kind") != "Ongoing"]
        before = {r["ticket"]["t"]: r for r in rows if r.get("kind") == "Ongoing"}
        has_action = {r["ticket"]["t"] for r in actions}
        fresh = []
        for o in ongoing:
            if o["id"] in has_action:
                continue
            old = before.get(o["id"], {})
            open_prs = [u for u in [gh_url(old.get("pr"))] + o["prs"]
                        if u and (prs.get(u) or {}).get("state") == "OPEN"]
            fresh.append({"kind": "Ongoing", "created": o["created"], "ticket": {"t": o["id"], "h": o["url"]},
                          "title": old.get("title") or o["title"], "problem": None, "text": None, "open": None,
                          "after": None, "state": o["state"], "pr": pr_ref(open_prs[0]) if open_prs else None})
        rows = actions + sorted(fresh, key=lambda r: r["created"])
    data["linear"] = rows

    # Pending list: an entry no longer in the todo file (removed with /todo-list since) leaves the report.
    headings = set(todo_blocks(TODO.read_text())[1]) if TODO.exists() else None
    if headings is not None:
        data["pending"] = [r for r in data.get("pending", []) if not r.get("heading") or r["heading"] in headings]

    # Pending list: an entry whose PR merged or closed looks done. Never removed: I remove it with /todo-list.
    for row in data.get("pending", []):
        if pr_done(row.get("ref")):
            row.update(state="looks done", tone="")

    data["refreshed"] = datetime.datetime.now().strftime("%H:%M")
    data["refreshed_at"] = datetime.datetime.now().isoformat(timespec="seconds")  # the page waits for the file to change
    save_report(path, html, m, data)


def todo_blocks(text):
    """(lines, {heading: (start, end)}) for every level-two entry of a todo file; end is exclusive."""
    lines = text.splitlines(keepends=True)
    starts = [i for i, l in enumerate(lines) if l.startswith("## ")]
    blocks = {}
    for n, i in enumerate(starts):
        heading = lines[i][3:].strip()
        blocks.setdefault(heading, []).append((i, starts[n + 1] if n + 1 < len(starts) else len(lines)))
    return lines, blocks


def todo_remove(q):
    """The × on a Todo list row. Deletes the whole entry and nothing else, after copying it aside."""
    path, html, m, data = load_report(q)
    heading = q.get("heading", "").strip()
    row = next((r for r in data.get("pending", []) if r.get("heading") == heading), None)
    if not heading or row is None:
        sys.exit(f"no such todo row: {heading}")
    try:
        lines, blocks = todo_blocks(TODO.read_text())
        found = blocks.get(heading, [])
        if len(found) != 1:
            raise RuntimeError("Not found in the todo file." if not found else "Two entries share this title.")
        start, end = found[0]
        block = "".join(lines[start:end])
        if "**Aviso:**" in block:
            chat({"name": "Todo list", "prompt": "/todo-list borrá la entrada \"" + heading + "\" (tiene un aviso, sacalo también)"})
            raise RuntimeError("It has a reminder: opened /todo-list in Herdr to remove both.")
        stamp = datetime.datetime.now().isoformat(timespec="seconds")
        with TODO_REMOVED.open("a") as f:
            f.write(f"<!-- removed {stamp} from the daily-run report -->\n{block.rstrip()}\n\n")
        rest = "".join(lines[:start] + lines[end:])
        TODO.write_text(rest.rstrip("\n") + "\n")
        data["pending"].remove(row)
    except Exception as e:
        row["error"] = str(e)[:300]
    data["acted_at"] = datetime.datetime.now().isoformat(timespec="seconds")  # the page waits for the file to change
    save_report(path, html, m, data)


url = urllib.parse.urlparse(sys.argv[1])
q = {k: v[0] for k, v in urllib.parse.parse_qs(url.query, keep_blank_values=True).items()}
{"chat": chat, "refresh": refresh, "clean": refresh, "comments": fill_comments, "review": review, "todo-remove": todo_remove}[url.netloc](q)
