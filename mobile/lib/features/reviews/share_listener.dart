import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import '../../design/tokens.dart';
import 'rtheme.dart';
import 'analyse_screen.dart';
import 'background_checks.dart';
import 'history_store.dart';
import 'result_screen.dart';
import 'watch_runner.dart';
import 'watch_store.dart';
import 'package:provider/provider.dart';

/// App-wide navigator, so a share can open the analyser from anywhere.
final appNavigatorKey = GlobalKey<NavigatorState>();

/// Android hands "Share -> HTH" links over on this channel (see
/// ShareActivity.kt / MainActivity.kt). The phone keeps the latest link
/// until the app takes it, so a share is never lost while HTH starts up.
const _shareChannel = MethodChannel('hth/share');

/// Listens for "Share -> HTH" from other apps (cold start, while running,
/// and after Android shut HTH down in the background) and opens the
/// analyser with the shared text.
class ShareListener extends StatefulWidget {
  final Widget child;
  const ShareListener({super.key, required this.child});
  @override
  State<ShareListener> createState() => _ShareListenerState();
}

class _ShareListenerState extends State<ShareListener> with WidgetsBindingObserver {
  /// A share that arrives before Home is on screen waits here.
  static String? pending;

  /// Same for a finished background check opened from its notification.
  static String? pendingResult;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _shareChannel.setMethodCallHandler((call) async {
      if (call.method == 'shared') await _take();
    });
    _take();
    // A tapped watch notification opens a fresh check of that product.
    WatchNotifier.onOpen = openFromNotification;
    WatchNotifier.launchUrl().then((payload) {
      if (payload != null) openFromNotification(payload);
    });
    _watchSoon();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    // Belt and braces: check for a waiting link whenever HTH comes back.
    if (state == AppLifecycleState.resumed) {
      _take();
      _watchSoon();
    }
  }

  /// Android may hold background work back for a long time; if watched
  /// products haven't been checked for a while, check them now (after the
  /// app has settled, so it never slows down opening).
  void _watchSoon() {
    Future<void>.delayed(const Duration(seconds: 20), () {
      if (!mounted) return;
      final store = context.read<WatchStore?>();
      if (store != null) checkWatchedIfStale(store);
    });
  }

  Future<void> _take() async {
    try {
      final text = await _shareChannel.invokeMethod<String>('take');
      if (text != null && text.trim().isNotEmpty) openAnalyser(text);
    } catch (_) {
      // Not available (tests, desktop): sharing simply doesn't work there.
    }
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _shareChannel.setMethodCallHandler(null);
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => widget.child;
}

/// Called by Home once it's visible: opens a share that launched the app.
void takePendingShare() {
  _homeReady = true;
  final text = _ShareListenerState.pending;
  _ShareListenerState.pending = null;
  if (text != null) openAnalyser(text);
  final id = _ShareListenerState.pendingResult;
  _ShareListenerState.pendingResult = null;
  if (id != null) openFromNotification('${BackgroundChecks.payloadPrefix}$id');
}

bool _homeReady = false;

/// A tapped notification: a finished background check opens its saved
/// result; a watched product opens a fresh check.
void openFromNotification(String payload) {
  if (!payload.startsWith(BackgroundChecks.payloadPrefix)) {
    openAnalyser(payload);
    return;
  }
  final id = payload.substring(BackgroundChecks.payloadPrefix.length);
  final nav = appNavigatorKey.currentState;
  final ctx = appNavigatorKey.currentContext;
  if (nav == null || ctx == null || !_homeReady) {
    _ShareListenerState.pendingResult = id;
    return;
  }
  final saved = ctx.read<HistoryStore>().items.where((h) => h.id == id).firstOrNull;
  if (saved == null) return;
  AppIntro.ready.value = true;
  nav.popUntil((r) => r.isFirst);
  nav.push(reviewRoute(ResultScreen(result: saved.result)));
}

void openAnalyser(String sharedText) {
  final nav = appNavigatorKey.currentState;
  if (nav == null || !_homeReady) {
    _ShareListenerState.pending = sharedText;
    return;
  }
  // A share skips the rest of the splash: let screens reveal straight away.
  AppIntro.ready.value = true;
  // Back from the result returns to Home, not to an older analysis.
  nav.popUntil((r) => r.isFirst);
  nav.push(reviewRoute(AnalyseScreen(sharedText: sharedText)));
}
