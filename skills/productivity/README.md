# Productivity

Writing, answer formats, lists and terminal workspaces (Orca, Herdr).

## User-invoked

Run only when typed as `/<name>`; the model never reaches for them on intent.

- **[change-workspace-name](./change-workspace-name/SKILL.md)**: Rename the current Orca worktree card.
- **[close-tab-safe](./close-tab-safe/SKILL.md)**: Close a terminal tab in Orca or Herdr once nothing would be lost.
- **[close-worktree-safe](./close-worktree-safe/SKILL.md)**: Close the current worktree in Orca or Herdr once nothing would be lost.
- **[hand-over](./hand-over/SKILL.md)**: Pass this session to a fresh agent in a new tab, then close this one.
- **[qq](./qq/SKILL.md)**: Answer only what was asked, in one or two sentences, and change nothing.
- **[question](./question/SKILL.md)**: Answer-only mode: investigate and reply, change nothing.
- **[slack-format](./slack-format/SKILL.md)**: Send text to my Slack DM with its formatting intact, to forward from there.
- **[take-over](./take-over/SKILL.md)**: Pick up the work in a handoff document and carry on.
- **[tldr](./tldr/SKILL.md)**: Ultra-brief, plain-language answers, for one message or the whole session.
- **[tldr-my-required-actions](./tldr-my-required-actions/SKILL.md)**: Only the actions I must take now, or "Nothing needs you."

## Model-invoked

The model reaches for them when the task fits; they can also be typed.

- **[blixel-brb](./blixel-brb/SKILL.md)**: Catch me up on a Blixel call I stepped away from.
- **[draft-comment](./draft-comment/SKILL.md)**: Draft a new comment or message that opens a thread, on any platform.
- **[draft-reply](./draft-reply/SKILL.md)**: Draft a reply to a comment or message, on any platform.
- **[in-my-voice](./in-my-voice/SKILL.md)**: Rewrite a short message so it sounds like me.
- **[save-learning](./save-learning/SKILL.md)**: Save an idea or lesson to my learning library at `~/learning/`, one page per topic.
- **[squad-idea](./squad-idea/SKILL.md)**: Keep my list of ideas to improve the squad and bring them back at the right time.
- **[todo-list](./todo-list/SKILL.md)**: My list of pending things: add, edit, remove, read back, with calendar reminders.
- **[whatsapp-format](./whatsapp-format/SKILL.md)**: Reformat text so it pastes cleanly into WhatsApp.
- **[which-account](./which-account/SKILL.md)**: Say whether Claude Code is signed in with my personal or Smile account.
