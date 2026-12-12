# Web brand assets

The supplied Orderparthy wordmark and blue/green symbol are used on the owner workspace and system status page. The original source was a 1600×533 JPEG on a black background. For use on the existing light header, its black backdrop was made transparent, the three logo colors were normalized to the dominant sampled colors, small JPEG artifacts were cleaned, and surrounding empty space was cropped. The source is otherwise unchanged in layout and proportions. The browser favicon is the symbol cropped from that same logo.

- `public/assets/orderparthy-logo.png` — transparent 480×130 PNG, 3,469 bytes.
- `public/assets/orderparthy-icon.png` — transparent 64×64 PNG, 961 bytes.
- `public/brand.css` — responsive logo sizing and focus indicator.

The previously supplied opening animation and backend are unchanged. The existing site remains light-themed. The logo image has explicit dimensions and accessible alt text. Automated tests verify asset identities and references; device-specific rendering still requires a visual check.
