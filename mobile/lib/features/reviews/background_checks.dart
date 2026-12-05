import 'dart:async';

import 'analysis_job.dart';
import 'history_store.dart';
import 'watch_runner.dart';

/// "Notify me when it's ready": the check keeps going after the user leaves
/// the waiting screen. Shop pages are read the same way (a web view doesn't
/// need to be on screen; the Watch checks run like this with HTH closed).
/// When it finishes, the result is saved to History and a notification
/// opens it. Anything that would need the user (a sign-in page) is skipped,
/// since nobody is looking.
class BackgroundChecks {
  BackgroundChecks._();

  static final _running = <AnalysisJob>{};
  static int get running => _running.length;

  /// Notification payload that opens a saved result.
  static const payloadPrefix = 'check:';

  static String idOf(AnalysisJob job) => '${job.link?.platform.name}_${job.link?.productId}';

  static void adopt(AnalysisJob job, HistoryStore history) {
    if (!_running.add(job)) return;
    late final void Function() onChange;
    void finish() {
      job.removeListener(onChange);
      _running.remove(job);
      // Not inside the job's own notification.
      scheduleMicrotask(job.dispose);
    }

    onChange = () {
      for (final h in List.of(job.handoffs)) {
        h.skip();
      }
      if (job.stage == JobStage.done && job.analysis != null) {
        final r = job.analysis!;
        final id = idOf(job);
        history.add(SavedAnalysis(id: id, savedAt: DateTime.now(), result: r));
        final v = (r['verdict'] as Map?) ?? const {};
        final title = '${(r['product'] as Map?)?['title'] ?? 'Your product'}';
        WatchNotifier.show('${v['label'] ?? 'Your check is ready'}', '$title: ${v['sentence'] ?? 'Tap to see the result.'}',
            payload: '$payloadPrefix$id');
        finish();
      } else if (job.stage == JobStage.failed) {
        WatchNotifier.show("Couldn't finish the check", job.problem ?? job.analysisError ?? 'Please try sharing the product again.');
        finish();
      }
    };
    job.addListener(onChange);
    onChange();
  }
}
