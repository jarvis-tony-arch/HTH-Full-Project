import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter/scheduler.dart';

/// Frame-timing log for measuring transitions. Off unless the app is built
/// with --dart-define=PERF_LOG=true, so normal builds carry no cost.
///
/// Every second with frames, logs one line: "HTH perf: 58 frames, worst build
/// 6ms, worst raster 9ms, slow 0", where slow = frames over the 60 Hz budget
/// of 16.7 ms (build + raster, the user-visible jank).
class PerfLog {
  static const enabled = bool.fromEnvironment('PERF_LOG');
  static final _batch = <FrameTiming>[];

  static void start() {
    if (!enabled) return;
    SchedulerBinding.instance.addTimingsCallback(_batch.addAll);
    Timer.periodic(const Duration(seconds: 1), (_) => _flush());
  }

  static void _flush() {
    if (_batch.isEmpty) return;
    final frames = List.of(_batch);
    _batch.clear();
    int ms(Duration d) => d.inMicroseconds ~/ 1000;
    final build = frames.map((f) => ms(f.buildDuration)).reduce((a, b) => a > b ? a : b);
    final raster = frames.map((f) => ms(f.rasterDuration)).reduce((a, b) => a > b ? a : b);
    final slow = frames.where((f) => f.buildDuration + f.rasterDuration > const Duration(microseconds: 16700)).length;
    debugPrint('HTH perf: ${frames.length} frames, worst build ${build}ms, worst raster ${raster}ms, slow $slow');
  }
}
