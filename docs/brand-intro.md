# Opening brand animation

The opening clip is derived from the owner-supplied 6.016-second portrait logo video. The web version retains the actual visual sequence, including its blue mark and green accent, with H.264 video, 320×568 dimensions, 10 fps, silent playback and fast-start MP4. The source upload was not placed in the repository; the optimized version is `public/assets/orderparthy-intro.mp4` (10,128 bytes; Git blob `bc41bc90f5975acd1636c086d8554ffd9d01c1d0`).

The first page visit per browser-tab session attempts one muted inline playback. Skip, Escape, playback end, errors, a 1.6-second startup timeout and a 7.6-second overall timeout all release the workspace. Automatic playback is disabled for reduced-motion, save-data, slow-2g/2g, hidden page or inaccessible session storage. The footer Replay intro button gives users explicit playback control. The independent workspace session boot continues under the native modal. No backend changes or new dependencies are needed.

Automated tests cover eligibility, skip/replay, session storage, timeout, failure and accessibility escape paths. Physical-device playback/autoplay support still needs browser testing.
