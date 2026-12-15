#!/bin/bash
# git-freeze.sh — PreToolUse hook for the Bash tool.
# While the Git freeze is on, refuses any command that could change Git state.
# It only READS the command text (and the git config files, as text). It never runs git.
# Exit 0 = allow.  Exit 2 = block (the message on stderr is shown to Claude).
# To lift the freeze: remove this hook from .claude/settings.json (needs the user's approval).

INPUT=$(cat)
command -v python3 >/dev/null 2>&1 || {
  echo "Git freeze: python3 is missing, so Bash commands cannot be checked and are blocked." >&2; exit 2; }

GF_INPUT="$INPUT" python3 -I -c '
import json, os, re, shlex, sys

try:
    data = json.loads(os.environ["GF_INPUT"])
    cmd = (data.get("tool_input") or {}).get("command") or ""
    cwd = data.get("cwd") or os.getcwd()
except Exception:
    sys.exit(0)                      # not a Bash payload we understand
if not cmd:
    sys.exit(0)

# --- what is allowed --------------------------------------------------------------
READ_ONLY = set("""status diff log show ls-files ls-tree rev-parse rev-list describe blame cat-file
merge-base for-each-ref show-ref count-objects fsck shortlog grep help version name-rev diff-tree
diff-index diff-files check-ignore check-attr var whatchanged""".split())
# Words that, as a git subcommand, change state. Used for the interpreter heuristic only.
MUTATING = set("""add commit reset checkout switch restore clean rebase merge cherry-pick revert push pull
rm mv apply am init gc prune update-index update-ref symbolic-ref worktree submodule filter-branch
commit-tree read-tree checkout-index replace notes bisect fetch clone commit-graph repack pack-refs
maintenance stash tag branch config remote reflog""".split())
RESERVED = {"{", "}", "!", "if", "then", "else", "elif", "do", "while", "until", "coproc", "function"}
WRAPPERS = set("""env command builtin sudo doas nohup time nice ionice exec stdbuf setsid timeout xargs
watch strace ltrace unbuffer chronic""".split())
SHELLS = {"bash", "sh", "zsh", "dash", "ksh", "ash", "fish"}
INTERPRETERS = {"python", "python3", "node", "nodejs", "perl", "ruby", "php", "lua", "deno", "bun"}
SPLITTERS = {";", "&&", "||", "|", "&", "|&", "(", ")", "\n"}

def block(why):
    sys.stderr.write("Git freeze: " + why + " Git is the last step and needs the user'"'"'s explicit approval. "
                     "Read-only git (diff, log, show, ls-files, rev-parse, listing branches/tags) is allowed. "
                     "git status is allowed only as: GIT_OPTIONAL_LOCKS=0 git status (plain git status rewrites .git/index).\n")
    sys.exit(2)

# --- git aliases: read the config files as text ------------------------------------
def alias_names():
    names, files = set(), []
    home = os.path.expanduser("~")
    files += [os.environ.get("GIT_CONFIG_GLOBAL") or os.path.join(home, ".gitconfig"),
              os.path.join(os.environ.get("XDG_CONFIG_HOME") or os.path.join(home, ".config"), "git", "config"),
              "/etc/gitconfig"]
    d = cwd
    while d and d != "/":
        p = os.path.join(d, ".git", "config")
        if os.path.isfile(p):
            files.append(p); break
        d = os.path.dirname(d)
    for f in files:
        try:
            section = ""
            for line in open(f, errors="ignore"):
                line = line.strip()
                m = re.match(r"\[\s*([A-Za-z0-9.-]+)", line)
                if m: section = m.group(1).lower(); continue
                if section == "alias":
                    m = re.match(r"([A-Za-z0-9_-]+)\s*=", line)
                    if m: names.add(m.group(1).lower())
        except OSError:
            pass
    return names
ALIASES = None

# --- checking one git invocation ----------------------------------------------------
def check_git(args, env=None):
    global ALIASES
    env = env or {}
    i = 0
    while i < len(args):
        a = args[i]
        if a in ("-C", "--git-dir", "--work-tree", "--namespace", "--exec-path", "--super-prefix"): i += 2; continue
        if a == "-c":
            kv = args[i + 1] if i + 1 < len(args) else ""
            if kv.lower().startswith("alias."): block("a one-off alias (git -c alias....) is refused.")
            i += 2; continue
        if a.startswith("--config-env"): block("--config-env is refused.")
        if a in ("--version", "--help", "-h", "-v"): return
        if a.startswith("-"): i += 1; continue
        break
    if i >= len(args): return
    sub, rest = args[i].lower(), args[i + 1:]
    if ALIASES is None: ALIASES = alias_names()
    if sub in ALIASES:
        block("'"'"'git %s'"'"' is a configured git alias, and an alias can hide any command." % sub)
    first = rest[0] if rest else ""
    # Plain git status refreshes and rewrites .git/index. It is allowed only with the
    # variable set to 0 on this same command (VAR=0 git status, or env VAR=0 git status).
    if sub == "status" and env.get("GIT_OPTIONAL_LOCKS") != "0":
        block("plain git status rewrites .git/index (use GIT_OPTIONAL_LOCKS=0 git status).")
    if sub in READ_ONLY: return
    if sub == "branch":
        for a in rest:
            if a in ("-a", "-r", "-v", "-vv", "--list", "-l", "--show-current", "--all", "--remotes", "--verbose") or a.startswith(("--contains", "--merged", "--no-merged", "--points-at", "--sort", "--format")): continue
            block("git branch with %s would create, move or delete a branch." % a)
        return
    if sub == "tag":
        if not rest or first in ("-l", "--list", "-n", "-v", "--verify") or first.startswith(("--contains", "--points-at", "--sort", "--format", "-n")): return
        block("git tag would create or delete a tag.")
    if sub == "stash":
        if first in ("list", "show"): return
        block("git stash changes the working tree.")
    if sub == "config":
        if any(a in ("--get", "--get-all", "--get-regexp", "--list", "-l", "--show-origin", "--show-scope") for a in rest): return
        block("git config would write configuration.")
    if sub == "remote":
        if not rest or first in ("-v", "--verbose", "get-url"): return
        block("git remote %s changes remotes." % first)
    if sub == "reflog":
        if not rest or first in ("show", "exists"): return
        block("git reflog %s deletes history." % first)
    if sub == "worktree":
        if first == "list": return
        block("git worktree changes the working tree.")
    if sub == "submodule":
        if first in ("status", "summary"): return
        block("git submodule changes the working tree.")
    if sub == "notes":
        if first in ("list", "show"): return
        block("git notes changes history.")
    block("'"'"'git %s'"'"' is not on the read-only list (it may change Git state, or it may be an alias)." % sub)

# --- walking a command line -----------------------------------------------------------
ASSIGN = re.compile(r"^[A-Za-z_][A-Za-z0-9_]*=")
def analyse(text, depth=0):
    if depth > 6: block("command nesting is too deep to check.")
    # command substitutions and backticks are examined on their own
    for m in re.finditer(r"\$\(([^()]*)\)", text): analyse(m.group(1), depth + 1)
    for m in re.finditer(r"`([^`]*)`", text): analyse(m.group(1), depth + 1)
    lex = shlex.shlex(text.replace("\n", " ; "), posix=True, punctuation_chars=True)
    lex.whitespace_split = True
    toks = list(lex)
    cmds, cur = [], []
    for t in toks:
        if t in SPLITTERS or set(t) <= set(";&|()"):
            if cur: cmds.append(cur); cur = []
        else: cur.append(t)
    if cur: cmds.append(cur)
    for c in cmds: simple(c, depth)

def simple(c, depth):
    i = 0
    env = {}                                                 # VAR=value words seen before the command
    while i < len(c):
        w = os.path.basename(c[i]).lower()
        if c[i] in RESERVED:                                 # { ... }, then/do
            i += 1; continue
        if ASSIGN.match(c[i]):                               # leading VAR=value
            k, v = c[i].split("=", 1); env[k] = v
            i += 1; continue
        if w in WRAPPERS:
            i += 1
            while i < len(c) and (c[i].startswith("-") or ASSIGN.match(c[i]) or re.fullmatch(r"[0-9.]+[smhd]?", c[i])):
                if ASSIGN.match(c[i]):
                    k, v = c[i].split("=", 1); env[k] = v
                elif c[i] in ("-i", "--ignore-environment", "-"):   # env -i: starts from an empty environment
                    env.clear()
                i += 1
            continue
        break
    if i >= len(c): return
    w, rest = os.path.basename(c[i]).lower(), c[i + 1:]
    if w == "git" or w == "git.exe": check_git(rest, env); return
    if w.startswith("git-"):                                 # git-commit and friends
        check_git([w[4:]] + rest, env); return
    if w in SHELLS or w == "eval":
        for k, a in enumerate(rest):
            if w == "eval": analyse(" ".join(rest), depth + 1); break
            if re.fullmatch(r"-[A-Za-z]*c[A-Za-z]*", a) and k + 1 < len(rest):
                analyse(rest[k + 1], depth + 1); break
        return
    if w == "find":
        for k, a in enumerate(rest):
            if a in ("-exec", "-execdir", "-ok", "-okdir"):
                simple(rest[k + 1:], depth + 1)
        return
    if w in INTERPRETERS:
        blob = " ".join(rest)
        for m in re.finditer(r"git\W+(?:\W*[a-z-]+\W+)*?(" + "|".join(sorted(MUTATING, key=len, reverse=True)) + r")\b", blob, re.I):
            block("an interpreter one-liner that calls git %s." % m.group(1))
        return
    if c[i].startswith(("$", "`")) or "${" in c[i]:             # a variable used as the command word
        if any(a.lower() in MUTATING for a in rest):
            block("a command held in a variable is followed by a git-changing word.")

# --- whole-line guards ------------------------------------------------------------------
if re.search(r"GIT_CONFIG\w*\s*=|GIT_EXEC_PATH\s*=", cmd):
    block("setting GIT_CONFIG_* or GIT_EXEC_PATH could inject an alias or a different git.")
try:
    analyse(cmd)
except SystemExit:
    raise
except Exception:
    block("this command could not be parsed, so it cannot be shown to be safe.")
sys.exit(0)
'
exit $?
