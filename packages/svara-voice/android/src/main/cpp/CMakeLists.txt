# Neural noise filter for listening in traffic, on a bike, in crowds. RNNoise v0.1.1 (BSD-3-Clause, rnnoise/COPYING).
# Svara's own "Hey Svara" wake-word network (wakenet/): openWakeWord feature models (Apache-2.0) + Svara's classifier.
cmake_minimum_required(VERSION 3.18.1)
project(svara_denoise C)
add_library(svara_denoise SHARED
    svara_denoise_jni.c
    rnnoise/denoise.c rnnoise/rnn.c rnnoise/rnn_data.c rnnoise/rnn_reader.c
    rnnoise/pitch.c rnnoise/kiss_fft.c rnnoise/celt_lpc.c
    svara_wakenet_jni.c wakenet/wakenet.c)
target_include_directories(svara_denoise PRIVATE rnnoise wakenet)
target_compile_options(svara_denoise PRIVATE -O2 -fvisibility=hidden -Wno-unused-parameter)
# The wake network runs every 80 ms while someone speaks: fully optimised (vectorised loops).
set_source_files_properties(wakenet/wakenet.c PROPERTIES COMPILE_OPTIONS "-O3;-ffast-math")
# Android 15+ devices with 16 KB memory pages.
target_link_options(svara_denoise PRIVATE "-Wl,-z,max-page-size=16384")
target_link_libraries(svara_denoise m)
