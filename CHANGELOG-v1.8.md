# v1.8 Android Clock alarm handoff and alarm retry
- Android SvaraAndroid plugin now opens the system Clock alarm setup via AlarmClock.ACTION_SET_ALARM, explicitly requiring user confirmation; no fake success and no restricted exact-alarm permission.
- Browser alarms still use best-effort local scheduler; failed due-alarm persistence retries in 60 seconds.
- Android Clock handoff is time-of-day only; users must verify the date and confirmation in the Clock app.
- Offline voice engine is device-dependent; screen-off wake-word, contacts, incoming call controls, Windows installer, production APK and physical device tests remain pending.
