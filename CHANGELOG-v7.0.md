# Step 2 offline language pack lifecycle
- Fixes concurrent Telugu, Hindi and English language pack requests: each language retains its own Android speech recognizer, rather than destroying the previous request when another language is requested.
- Each recognizer is released when the plugin is destroyed; failed requests remove only their own language entry.
- Android on-device speech engine still supplies the models. No bundled Telugu/Hindi/English models are included; pack installation and offline recognition remain device-dependent.
- Source checks: 30/30 passed. Not Android-compiled or device-tested.
