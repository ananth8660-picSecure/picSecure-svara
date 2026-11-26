# v7.7 Offline model provisioning hardening

- Model installer accepts both extracted directories and model ZIP archives (`en.zip`, `hi.zip`, `te.zip`).
- Rejects archive traversal, symlinks, missing model directories and oversized archives.
- Supports `--require-all` for strict release builds, and stages models before replacing Android assets.
- Does not claim Telugu model availability or Android build success; actual model archives and device tests are still required.
