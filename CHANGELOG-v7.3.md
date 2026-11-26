# v7.3 Offline pack batch install
- Added one-click sequential checks and requests for missing Telugu/Hindi/English on-device speech packs.
- Already-installed packs are skipped; unsupported engines/languages reported rather than claiming success.
- Android speech provider controls actual pack downloads; standalone bundled models are NOT included.
- Source tests: 31/31. No Android build or physical device validation performed.
