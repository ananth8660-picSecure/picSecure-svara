# Vosk uses JNA reflection.
-keep class org.vosk.** { *; }
-keep class com.sun.jna.** { *; }
-dontwarn java.awt.**
# RNNoise JNI entry points are looked up by name.
-keep class in.picsecure.svara.voice.RnNoise { native <methods>; }
# Svara wake network JNI entry points are looked up by name.
-keep class in.picsecure.svara.voice.WakeNet { native <methods>; }
