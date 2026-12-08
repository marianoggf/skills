# Real samples, 2023 to July 2026

Written by Mariano himself, before he drafted with agents. Most are from
January to July 2026; the last section adds older ones (2023 to 2025). Copied as-is,
typos included: the typos are not to imitate, the rhythm is.

## Review summaries

- Looks great, Andy! I left a couple of non-blocking suggestions/questions. But 🚀
- Thanks for taking the time to make PRs so friendly with the clear descriptions and nice screenshots! LGTM! No blockers, just a couple of _nit_ comments and minor suggestions
- Looks good! Left some questions. Let me know what you think
- Looks pretty good! I think I found a small issue that breaks the **Customer Notifications → Edit** page. Otherwise, I left a few _nit_ comments, but it looks gooood. You know how much I love Glimmer components
- +1 on Vlad's comments. Everything else LGTM
- So neat! LGTM. I left a question
- LGTM, but I will refer the technical implementation review to the experts. I tested this locally using this [branch](https://…) and it's working great for me
- Thanks for the friendly PR description. I had to catch up a bit, but this looks great! Thanks for adding the `smile-admin` follow-up task
- Looks gooood / Looks great! / Nice clean-up! / Nice to see this go tbh / LGTM 👍 / 🚀 / 💯

## Praise and thanks

- Nice! Thanks for doing this 🫶
- Great fix! Thanks for addressing it 🫶
- @matt297 just wanted to leave a quick note to say the rate limiter is really well implemented!
- @vladucu TIL that there were built-in helpers for this (and hash, array, etc). Great change!
- Thanks for the example, helped me understand quickly the point of this. Good fix!
- 🫶 no more `mut`s
- Sweet! ToC component for free
- 🧹 🫶

## Questions

- Just curious, why add this?
- Just curious: Why switch to `LegacyCard`?
- Do we need this getter? This is only used in `this.full ? 100 : 50` in the template and it defaults to false
- Is this double nesting necessary? Just curious.
- Sorry if this is a stupid question, but would adding the month (01) here help in case we have another Free Plan in 2026? I see this is addressed in all other places
- In Languages like Japanese, do we want to use Latin characters for "Shopify"?
- I noticed that `@loyaltyEventWarning` and `@redemptionActionWarning` are never passed to this component. Is this implemented for the future or something like that? If that's the case, maybe you can add this later? Or maybe I'm missing something

Longer one, about behaviour:

> Question:
>
> Does `onFinish` still fire when a task finishes normally (200, not a 404)?
>
> It looks like it's only called from `notifyMaybeFinished` inside the `<Request>` `:content` block, but that block is gated by `{{#if this.shouldPoll}}`, which becomes `false` as soon as `finishedAt` is set. So when the finishing poll comes back, doesn't `<Request>` get torn down in the same render before `:content` can re-run and call `onFinish`? If so, callers like `toggle-with-banner` (hide banner) wouldn't fire on normal completion (only the 404 path would).
>
> Does this make sense, or am I missing something in how the render order plays out here?

## Nits

- _nit_ extra space
- Ditto
- _nit_ Totally optional nit, but we usually prefer the Text#text argument over sending a block for short values (+ suggestion block)
- _nit_ We usually prefer `@text` arg here for short args or strings. Reads pretty nice and it's usually shorter. Totally optional though!
- _nit_ Is the `?.` needed here? `isFinished` already guarantees `task` exists, so `this.args.task.downloadableFileUrl` should be safe.
- _nit_ Unrelated to your direct changes, but since glimmer components are so beautiful, can we replace this `isBlank` too?
- _nit_ This seems like AI forgetting to replace this ember util, since I noticed you consistently removed others in other files
- _super nit_ (+ suggestion block)

## Bugs and suggestions

> Nice cleanup in this file Vlad!
>
> One thing to flag here though: I think this breaks the notification preview at runtime. When `HandlebarsCompiler` compiles, it reads `this.sesh`, but `@service sesh` can't resolve in this case, cause `.create()` doesn't go through the container, so the instance has no owner, and you get *"Attempting to lookup an injected property on an object without a container."*
>
> The old code (and `render-handlebars.js` today) handled this by passing `sesh` in explicitly. I think we just need to re-inject `@service sesh` into the component and thread it through here: (+ snippet)

> Hey @tiakindele !
>
> The `@action` fix works! It binds `this` so the `(this.shouldShowTask task)` call in the template doesn't lose context. But it's not technically an `action`
>
> That said, a cleaner approach is a derived getter instead of a template-invoked method (matches our "prefer derived over stored state" style):
>
> For example (not tested) (+ snippet)
>
> This keeps the filtering logic reactive in one place and drops the need for `@action`. Functionally the current fix is fine though.

> I get the potential usefulness of these assertions, but do we need them?
>
> Since I started working here, I have seen these `assert`, but we never add them ourselves. I assumed it was a legacy thing to do.

> In case it's useful, I prefer less "obvious" code comments, like in `app/components/icon-box.gjs`. For me, that only adds noise. (+ snippet of a comment that says "Specify the background colour.")
>
> Yeah, no kidding

- I've never used `Web Components`, so I can be 100% wrong about this, but isn't [s-text](https://…). If not or if we are not at the point of using `s-text`, disregard this comment
- You could also use the brand (kinda) new `reloadRecord` too. (+ suggestion)
- I don't know if this is an issue too in the React version of this. But if not, I remember that I used `ember-animated` because I didn't find an easier way of porting the animations defined in the Shopify repo. I don't know if it's worth it now (probably not since it's now deprecated), but we can also try again at some point.

## Replies on his own PRs

- Good catch Andy! Thanks for looking into this. I improved that and removed the duplicated code
- Good call! Done
- Oversight! Fixed
- Good catch, wasn't needed
- Ah, thx!
- Good thinking. I added a banner for that: (+ screenshot)
- Yes, with all other options too. (+ screenshots)
- Totally, great call. I will clean that after I'm back.
- That's 💯 true, and I didn't think about that. Good catch.
- I agree. Your idea is cleaner. I'm planning on releasing this as-is only because I plan to keep the messy code for a very short period of time, but I will keep your approach in mind for next time. Thank you so much Matt.
- Thanks Matt, for putting all those thoughts on this and giving me that context 🫶 I agree. Closing this one.
- @diegonakamashi I think you meant to approve the PR and you commented, no? If so, don't worry, since it has happened to me before and more than once 🤣 This is karma
- lol agreed 🤷 And I was under that assumption too. Looks so clean as an inline arg if the code is short enough. Anyway, thanks for the reply!

## Slack, English

- Good morning :meow-wave:
- Hey team! Just a heads-up: I have an appointment to renew my passport on Monday, so I'll probably be away for most of the morning. I'll be back online as soon as I'm done :blob-join:
- Team, just FYI, I'll be OOO on Monday :palm_tree:
- Heey Matt! Just curious, did you try a fresh install? `rm -rf node_modules tmp dist && smile-cli run pnpm install`
- Ofc!
- Ditto: <PR link> :please:
- Thanks! :thankeanu:
- Whoops! Totally missed that :facepalm:
- Hey Diego! Sorry about that! Yes, and I just approved it :rocket:
- Hey Andy! I totally missed this message. Diego just let me know about this, and we approved the deploy. Sorry for the long wait
- Thanks for flagging this David!
- Thank you so much for your help Xavi, as always. I really appreciate it
- Thanks for taking the time to look into this, Xavi! Maybe I was misled by the Linear task and the mention of that env var. But I still don't understand why version 2019-02-19 was used in production before my release today. Do you have any idea how this could be possible?
- I'm working on updating ember-shopify-polaris (PR). This includes the jump to the final upstream Polaris (React v13.9.5, up from 12.23.0). Could one of you help me test the branch? Just click through your usual flows and flag anything that looks visually off. No rush, though. Thanks!

> Hey team :wave:
>
> I'm not sure if this is the correct procedure, but could you add one env var, STRIPE_ORDERS_ADD_ON_METER_ID, to each environment? If not, could you point me in the right direction?
>
> It's the Stripe Billing Meter ID for orders-add-on usage-based billing (not a secret, just a resource ID, and it differs per Stripe account). Config wiring is in <PR>. Safe to set anytime.
>
> (values per environment)
>
> Thanks! :thanks:

> Had a session with Lucas and Adriele where both shared how they use AI in their daily lives.
>
> For example, when I needed a new skill, I'd start a conversation with my agent laying out the details for it. That process used to take time and feel tedious. They, on the other hand, instead of starting from the general case, started from the specific one.
>
> Nowadays I use that methodology, which has made the process of creating skills much more enjoyable, faster, and frequent. The bad part is that now I'm addicted to creating skills :laughing:

## Slack, Spanish

Short lines, sent one after another, English mixed in:

- Estaría excelente
- Pero veremos qué se puede hacer
- Los turnos son para dentro de dos meses

## Older, 2023 to 2025

Reviews of others:

- Bulletproof 🚀
- Everything checks out, nicely done
- Awesome work as usual 🚀
- Clever! / Poetic! / Not bad! / LMAO! / 👏👏👏
- Beautiful cleanup! I love the readability of this
- I'm a big fan of this new Component ❤️ Great addition Diego 🦸
- This looks awesome @diegonakamashi! So many components! 😱 Left a couple of minor comments
- Another amazing PR. I've left a question, but it's nothing that would block approval
- Really impressive. I didn't find anything wrong. I didn't go through the tests because just reviewing this took some time, but 👍
- I reviewed less than 70% of the code and it's looking great! I will assume that the rest is also ok
- LGTM! Left a couple of suggestions but 💯
- +1 to Diego's comment, then 🚀
- Just out of curiosity, why do you import these two separately?
- I'm probably overthinking this, but what if, for instance, `@primaryFooterAction` is undefined while `@secondaryFooterActions` is not? Wouldn't this render an empty `group.Item`? Similarly, what about the other way around?
- You are probably already aware of this, but shouldn't we split this into two args?
- I don't see where this is used. Do we need it?
- Why was this added?
- Is the conditional operation needed at this point?
- Wouldn't it also be worth it to add it to the seeds?
- Thoughts on supporting numbers between 0 and -10% too?
- I love this! Thoughts on moving this to the table component and making it reusable? Conditionally, of course
- _nit_ thoughts on putting the modals together and the PageLifecycle component at the end?
- How do you feel about just adding `this.polaris.breakpoints.mdUp` here instead of creating a new getter? For me, having the inline code directly makes it faster to understand the condition (instead of looking for the definition of the method), and it saves some code. Thoughts?
- Can this be a helper? I think it would be a nice addition to `app/helpers/analytics/insights` unless it seems like overkill to you. I would love to use this logic in the cards I've worked on, but I don't like having the same code 4 times in different components
- idk if it's worth it or not, but this could be defined in its own helper?
- Same thing is happening in `referral-performance-card`. Can u update that too? Thx!
- If u want to save some extra CSS and extra import (`Image`), this can be an alternative: (+ snippet)
- This is not directly related to this issue, but while testing this, I noticed that when the program is "on" (yes, only when it's "on" 😆), the image is moved up the text in the button. idk if you want to fix that in here, too.
- I may be wrong here, but I think the main modal should be opened from outside, such as from the Pricing Plan menu.
- I think this is wrong, sorry about that.
- Maybe we can merge our suggestions together: `@title="Switch to {{@planName}}"` 🤣🤣
- Hey! That's how _I_ use console.logs 🤣
- I think this change was right on spot, sad to see it leave 😢
- I'm all for logic-first, JS up top, then the `<template>` at the end. For me: when I open the file, I see what the component does before seeing how it looks. ofc, I can get used to the other way around, but it's not my preference
- I agree with you, @diegonakamashi. Handling the canceled state in admin is very rough. My only concern is that saying "canceled" can be deceiving. Maybe for after BFCM? The code looks solid btw 🔥

> Great work, Nati!
>
> QQ:
>
> Since this new `upgrade-trigger-action` doesn't really provide anything related to a component (e.g., it doesn't render DOM elements or anything), why not use a service instead?
>
> I would avoid creating something like this that forces us to wrap template elements when plain old functions and variables can do the trick.
>
> What do you think?

Replies on his own PRs:

- Totally! / Yep, thanks / Done! / Done and noted! / Agree 💯 / You are 💯 right
- No, it's not 🧹
- Not really. I removed it 🗑️
- 🤦 fixed. Thanks for poiting it out
- Whoops! No, removed. Thanks for pointing it out
- Good call, I didn't think about it
- I should have thought about it! Thanks
- Thanks! I need to double-check this kind of stuff in the future
- Sorry for the console.log 👉 👈
- I don't know what got into me, I always do that for this project!
- lol no
- lmao 😆
- TIL! Thanks for sharing this
- Small unrelated bug fix 😃
- Closing this since it's a failed experiment 💀
- @diegonakamashi I'm so glad that I tagged you! That was a great idea. It allowed me to simplify the `data-box` a lot.
- @vladucu I cannot state how thankful I am for you taking the time to share such a detailed answer. You make some excellent points here, and you helped me understand better why `Primitive` won't add much value.
- As a bad non-native speaker who constantly mixes up things like 'color' and 'colour', I installed a US spell checker in Cursor to flag my typos, but this time it flagged this 🤷‍♂️ 😂
- I agree, readability is worse when using blocks. Honestly, I regret switching to blocks in most cases and I'm on board with switching back (when possible), but I don't want to spend too much more time on this. What do you think?

Slack:

- Hey Katrina! That is expected. It happens when the merchant has already visited the page to set up those items (e.g., the launcher or branding). In that case, we consider that step "completed," and we show the black checkmark and gray out the button.
- Hey Matt! The main problem is that the API key part and the createdAt part are translated as a single column. The layout looks good enough to me btw
- Matt!! Thanks for the heads-up.
- :facepalm: I just realized I shared that version of it. Thanks Simon :raised_hands:
- Hey Andy! I was just going to say that it happened to me twice today, and I also ended up pushing an empty commit (ref)
- Good morning :meow-wave: Similar to Natalia, I'm starting earlier today. I need to run some errands sometime this morning

> Hey MX team :wave:
>
> We're reviewing open Starter deals as part of the move in favor of the new plans and to prevent new Starter plan subscriptions.
>
> Could you please let us know if any of these deals are tied to active conversations with merchants? If so, could you reach out and let them know they have 7 days to accept?
>
> After that, we'll be closing all remaining Starter offers.
>
> Thanks a lot for the help, really appreciate it :pray:
