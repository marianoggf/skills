#!/usr/bin/python3 -I
"""Run a program in a terminal and type a draft into it without pressing Enter.

prefill.py <text file> <program> [args...]

The text file is read and deleted. Its text is typed as one line once the program
has gone quiet after starting, so it sits in the input box as a draft until a person
sends it. Typing a key first cancels the draft.
"""
import fcntl, os, pty, select, signal, sys, termios, time, tty

path, argv = sys.argv[1], sys.argv[2:]
try:
    with open(path) as f:
        draft = " ".join(f.read().split()).encode()
    os.unlink(path)
except OSError:
    draft = b""

pid, fd = pty.fork()
if pid == 0:
    os.execvp(argv[0], argv)


def sync_size(*_):
    try:
        fcntl.ioctl(fd, termios.TIOCSWINSZ, fcntl.ioctl(0, termios.TIOCGWINSZ, b"\0" * 8))
    except OSError:
        pass


sync_size()
signal.signal(signal.SIGWINCH, sync_size)
saved = None
if os.isatty(0):
    saved = termios.tcgetattr(0)
    tty.setraw(0)

start, last_out, seen = time.monotonic(), time.monotonic(), False
try:
    while True:
        try:
            ready, _, _ = select.select([0, fd], [], [], 0.02)
        except InterruptedError:
            continue
        if fd in ready:
            try:
                data = os.read(fd, 65536)
            except OSError:
                break
            if not data:
                break
            os.write(1, data)
            seen, last_out = True, time.monotonic()
        if 0 in ready:
            data = os.read(0, 65536)
            if not data:
                break
            if data[:1] != b"\x1b":  # a key, not the terminal answering the program's queries
                draft = b""
            os.write(fd, data)
        now = time.monotonic()
        if draft and ((seen and now - last_out > 1.5) or now - start > 20):
            os.write(fd, draft[:24])
            draft = draft[24:]
finally:
    if saved:
        termios.tcsetattr(0, termios.TCSAFLUSH, saved)

_, status = os.waitpid(pid, 0)
sys.exit(os.waitstatus_to_exitcode(status))
