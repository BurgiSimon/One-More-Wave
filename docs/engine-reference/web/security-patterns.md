# Web — Security Patterns

Last verified: 2027-01-02 | Engine: Web (any library; static page, GitHub Pages)

What to search for in a browser game, and what to ask of every hit. This is
the pattern list for `/security-audit` when `engine.name` is `Web`: each
heading names the category of that skill it serves. A name with no hit is only
good news if the search was right, so the search lines are written out.

**Grades:** **[S]** sourced — read in the named primary source on the date
above; **[M]** measured on that date; **[J]** judgment.

## Kept entries (Category 1, save and serialization)

Search: `localStorage|sessionStorage|indexedDB|document\.cookie|getItem|setItem|JSON\.parse|atob\(|Object\.assign|__proto__`

- Nothing read from storage is to be trusted. Every page of an origin shares
  one `localStorage`; a path cannot keep it apart. On GitHub Pages all
  projects of one owner sit under `<owner>.github.io/<repository>`, so they
  share it. **[S]** (1, 2, 3); **[J]** for the last step.
- Reading can throw, and so can writing: `localStorage` itself
  (`SecurityError`), `setItem` (`QuotaExceededError`), `JSON.parse`
  (`SyntaxError`), `atob` (`InvalidCharacterError`). **[S]** (2, 4, 5, 6)
- `JSON.parse` checks the grammar only. Ask of each field: type, range,
  **length of text and of lists**, whole number or not. **[J]**
- A `__proto__` key in JSON does nothing until the object is merged with
  `Object.assign()` or a `for...in` loop; spreading is safe. A kept text used
  as a key in a plain object also finds `constructor` and its like: use
  `Object.hasOwn()` or a `Map`. **[S]** (7)
- The `storage` event brings what another tab wrote: same checks. **[S]** (8)

## Text that becomes HTML (Category 3, input)

Search: `innerHTML|outerHTML|insertAdjacentHTML|document\.write|HTMLUnsafe|srcdoc|createContextualFragment|parseFromString|execCommand|setAttribute\(['"](on|href|src|style)`

- These take a string and make a page of it. Ask where the string comes from;
  a fixed drawing in the code is fine, anything kept, typed or from the
  address is not. **[S]** (9, 10)
- Safe instead: `textContent`, `createElement`, and `setAttribute` for
  attributes that run no code. **[S]** (9)

## Text that becomes code (Categories 1 and 3)

Search: `\beval\(|new Function|Function\(|AsyncFunction|setTimeout\(['"\x60]|setInterval\(['"\x60]|importScripts|new Worker|SharedWorker|serviceWorker|import\(`

- `eval`, the function constructors, and `setTimeout` or `setInterval` with a
  string run it. The address given to a worker, a service worker or a
  script's `src` loads code. None of them may see outside text. **[S]** (9, 10)

## The address (Category 3)

Search: `location|URLSearchParams|searchParams|document\.referrer|window\.name|window\.open`

- Anybody can send a player a link. `search`, `hash`, `pathname` and `href`
  are outside text; `URLSearchParams` decodes it and checks nothing.
  **[S]** for the decoding (11, 12); **[J]** for the rest.
- Ask of each option: what does `abc`, `-1`, `1e999`, an empty value do, and
  **what does the link change that stays after the tab is closed**? **[J]**
- Setting `location.href`, `assign()` or `replace()` from outside text sends
  the player away. **[S]** (11)

## Messages between windows (Category 3)

Search: `addEventListener\(['"\x60]message|onmessage|postMessage|BroadcastChannel|MessageChannel`

- A page that expects no messages adds no `message` listener. **[S]** (13)
- One that does compares `event.origin` exactly, checks the form of
  `event.data`, and never sends to `*`. **[S]** (1, 13)

## Keys, pointer, gamepad (Category 3)

Search: `\.code\b|\.key\b|getLayoutMap|isTrusted|setPointerCapture|getGamepads|\.axes|gamepadconnected`

- `code` and `key` are names, not text to run. Script can send events of its
  own; `isTrusted` is then `false`. **[S]** (14, 15)
- `getLayoutMap()` is missing in some browsers and can be refused.
  `setPointerCapture()` throws for a pointer that is gone. **[S]** (16, 17)
- `getGamepads()` can hold `null` and can throw `SecurityError`. `axes` are
  -1 to 1: clamp all the same. `id` is the device's own text. **[S]** (18, 19,
  20); **[J]** for the clamp.

## Files the game gives out (Category 3)

Search: `\.download\b|createObjectURL|revokeObjectURL|navigator\.share|toBlob|toDataURL`

- The browser turns `/` and `\` in a file name into `_` and may change more.
  Build the name from a short list of letters all the same. **[S]** (21);
  **[J]** for the list.
- Each `createObjectURL()` needs its `revokeObjectURL()`. **[S]** (22)

## Requests (Category 2, network)

Search the code **and the built page**: `fetch\(|fetchLater|XMLHttpRequest|WebSocket|EventSource|sendBeacon|RTCPeerConnection|WebTransport|\bping=|(https?|wss?)://`

- The first six are what `connect-src` governs, with the `ping` attribute.
  **[S]** (23) The next two are added here. **[J]**
- Follow every address in the built page: a name space or a licence text is
  never loaded, a font or a script from another host is. **[J]**

## Third-party code (Category 6)

- A script or style from another host carries `integrity` and `crossorigin`,
  or better, is bundled. **[S]** (24)
- `npm audit --package-lock-only` reads the lockfile; `npm audit signatures`
  checks where the installed packages come from. **[S]** (25)
- Workflows: read-only `GITHUB_TOKEN`, no `pull_request_target` without need,
  no text from a pull request in a shell line. Actions are fixed by a lockfile
  or a full commit; a tag only from a creator you trust. **[S]** (26)

## Exposure (Category 4)

Search: `console\.|debugger|sourceMappingURL`, and the skill's own list for
keys and secrets, which fits every engine. **[J]**

## Headers and Content Security Policy on GitHub Pages

- The answer has `strict-transport-security`, and `access-control-allow-origin: *`.
  It has no `content-security-policy`, `x-frame-options`,
  `x-content-type-options`, `referrer-policy` or `permissions-policy`. **[M]**
  Nothing in the two GitHub pages read here offers a way to add one. **[S]**
  (3, 27)
- A policy can stand in the page instead:
  `<meta http-equiv="Content-Security-Policy" content="…">`, before the first
  script. Not every directive works there: `frame-ancestors`, `sandbox` and
  reports do not. **[S]** (28, 29, 30); **[J]** for the place.
- With `default-src` or `script-src`, inline scripts and `eval` stop. A build
  in one file needs the hash of its script, and a new one each time it
  changes. **[S]** (28, 30)
- `X-Frame-Options` in a `<meta>` does nothing, and MDN warns against other
  security headers there. So on GitHub Pages nobody can stop another site
  from framing the game. **[S]** (31, 32); **[J]** for the conclusion.
- GitHub logs the address of every visitor, and says Pages is not for
  passwords or card numbers. **[S]** (3, 27)

## Not covered

Accounts, servers, chat, purchases, and saves the player can load from a file.
A game that gets one of these needs its own page here first.

## Sources

All read on 2027-01-02.

1. https://cheatsheetseries.owasp.org/cheatsheets/HTML5_Security_Cheat_Sheet.html (Web Messaging, Storage APIs)
2. https://developer.mozilla.org/en-US/docs/Web/API/Window/localStorage
3. https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages
4. https://developer.mozilla.org/en-US/docs/Web/API/Storage/setItem
5. https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/JSON/parse
6. https://developer.mozilla.org/en-US/docs/Web/API/Window/atob
7. https://developer.mozilla.org/en-US/docs/Web/Security/Attacks/Prototype_pollution
8. https://developer.mozilla.org/en-US/docs/Web/API/Window/storage_event
9. https://cheatsheetseries.owasp.org/cheatsheets/DOM_based_XSS_Prevention_Cheat_Sheet.html
10. https://developer.mozilla.org/en-US/docs/Web/API/Trusted_Types_API (the list of injection sinks)
11. https://developer.mozilla.org/en-US/docs/Web/API/Location
12. https://developer.mozilla.org/en-US/docs/Web/API/URLSearchParams
13. https://developer.mozilla.org/en-US/docs/Web/API/Window/postMessage (Security concerns)
14. https://developer.mozilla.org/en-US/docs/Web/API/KeyboardEvent/code
15. https://developer.mozilla.org/en-US/docs/Web/API/Event/isTrusted
16. https://developer.mozilla.org/en-US/docs/Web/API/Keyboard/getLayoutMap
17. https://developer.mozilla.org/en-US/docs/Web/API/Element/setPointerCapture
18. https://developer.mozilla.org/en-US/docs/Web/API/Navigator/getGamepads
19. https://developer.mozilla.org/en-US/docs/Web/API/Gamepad/axes
20. https://developer.mozilla.org/en-US/docs/Web/API/Gamepad
21. https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/a (the `download` attribute)
22. https://developer.mozilla.org/en-US/docs/Web/API/URL/createObjectURL_static
23. https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/connect-src
24. https://developer.mozilla.org/en-US/docs/Web/Security/Subresource_Integrity
25. https://docs.npmjs.com/cli/v11/commands/npm-audit
26. https://docs.github.com/en/actions/reference/security/secure-use
27. https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits
28. https://cheatsheetseries.owasp.org/cheatsheets/Content_Security_Policy_Cheat_Sheet.html
29. https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/frame-ancestors
30. https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CSP
31. https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/X-Frame-Options
32. https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/meta/http-equiv
