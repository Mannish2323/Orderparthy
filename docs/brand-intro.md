# Opening brand animation

The current opening clip is a silent fast-start MP4 remux of the owner-supplied 1080×1920 H.264, 24 fps video. The original encoded video stream is retained without re-encoding. All 144 decoded video frames matched the original using FFmpeg frame checksums. Video duration: 6 seconds. File: `public/assets/orderparthy-intro-hd.mp4` (696,245 bytes; Git blob `03e4ed000c5607676a48654d4f0cb20a8d064438`). The old 320×568, 10 fps version is no longer referenced by the page.

The versioned asset URL and per-tab session key prevent replaying the old cached asset and allow the corrected intro to play once for returning visitors. Skip, Escape, playback end, errors, a 2.5-second startup timeout and a 9-second overall timeout release the workspace. Automatic playback remains disabled for reduced-motion, save-data, slow-2g/2g, hidden page or inaccessible session storage. Replay remains available. The workspace loads independently and no backend changes or new dependencies are needed.

Tests cover exact asset identity, markup, skip/replay, session storage, timeout and failure paths. Physical-device playback and network-specific visual behaviour still require browser testing.
