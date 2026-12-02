import 'dart:async';
import 'dart:convert';
import 'dart:ui' show DartPluginRegistrant;

import 'package:flutter/foundation.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';
import 'package:workmanager/workmanager.dart';

import '../../services/api_service.dart';
import 'collector.dart';
import 'link_parser.dart';
import 'models.dart';
import 'page_reader.dart';
import 'selectors.dart';
import 'watch_store.dart';

/// Watched products are re-read on the phone about twice a day, by
/// Android's WorkManager (only with a network and enough battery), and also
/// when HTH is opened if the last check was long ago. Each check reads the
/// product page (price) and the newest reviews, exactly like a normal check,
/// never signing in or solving anything, and asks the server whether there
/// is something worth a notification (see watch_service.py).
const watchTask = 'hth-watch';
const watchEvery = Duration(hours: 12);

@pragma('vm:entry-point')
void watchDispatcher() {
  Workmanager().executeTask((task, input) async {
    WidgetsFlutterBinding.ensureInitialized();
    DartPluginRegistrant.ensureInitialized();
    try {
      await ApiService.load();
      await runWatchChecks();
    } catch (e) {
      debugPrint('HTH watch failed: $e');
    }
    return true; // never retried in a loop; the next periodic run tries again
  });
}

Future<void> initWatching() async {
  try {
    await Workmanager().initialize(watchDispatcher);
  } catch (e) {
    debugPrint('HTH workmanager init failed: $e');
  }
  await WatchNotifier.init();
}

/// Turns the periodic check on while anything is watched, off otherwise.
Future<void> scheduleWatchChecks(bool anyWatched) async {
  try {
    if (anyWatched) {
      await Workmanager().registerPeriodicTask(
        watchTask,
        watchTask,
        frequency: watchEvery,
        constraints: Constraints(networkType: NetworkType.connected, requiresBatteryNotLow: true),
        // Re-registering keeps the schedule but applies changed settings.
        existingWorkPolicy: ExistingPeriodicWorkPolicy.update,
      );
    } else {
      await Workmanager().cancelByUniqueName(watchTask);
    }
  } catch (e) {
    debugPrint('HTH schedule failed: $e');
  }
}

/// What one check found, for the item and for notifications.
class WatchFinding {
  final double? price;
  final Map<String, dynamic>? priceDrop;
  final List<Map> newProblems;
  final List<String> newKeys;
  const WatchFinding({this.price, this.priceDrop, this.newProblems = const [], this.newKeys = const []});
}

/// Applies a finding to the item. Returns the notifications to show.
List<({String title, String body})> applyFinding(WatchItem w, WatchFinding f, DateTime now) {
  final out = <({String title, String body})>[];
  w.lastChecked = now;
  if (f.price != null) w.lastPrice = f.price;
  w.seen.addAll(f.newKeys.where((k) => !w.seen.contains(k)));
  if (w.seen.length > WatchItem.maxSeen) w.seen.removeRange(0, w.seen.length - WatchItem.maxSeen);
  final shop = Platform.byName(w.platform)?.label ?? '';
  final drop = f.priceDrop;
  if (drop != null) {
    // Next time, a drop is measured from this price, so it's said only once.
    w.alertPrice = (drop['to'] as num).toDouble();
    w.lastNote = '${drop['text']}';
    out.add((title: 'Price drop${shop.isEmpty ? '' : ' on $shop'}', body: '${w.title}: ${drop['text']}'));
  }
  for (final p in f.newProblems.take(2)) {
    w.lastNote = '${p['text']}';
    out.add((title: 'New complaints: ${'${p['label']}'.toLowerCase()}', body: '${w.title}: ${p['text']}'));
  }
  if (drop == null && f.newProblems.isEmpty) {
    w.lastNote = f.price == null ? "Couldn't read the price this time" : 'No price drop or new complaints';
  }
  return out;
}

/// Reads one watched product on the phone and asks the server about it.
Future<WatchFinding?> checkWatched(WatchItem w, SelectorConfig cfg) async {
  final link = identify(Uri.parse(w.url));
  final pc = link == null ? null : cfg.platform(link.platform.name);
  if (link == null || pc == null) return null;
  final quick = Map<String, dynamic>.of(pc)..remove('critical'); // newest reviews only
  final source = SourceReviews(link);
  final reader = PageReader();
  try {
    await SourceCollector(
      source: source,
      reader: reader,
      cfg: quick,
      onProgress: () {},
      onNeedsUser: (h) => h.skip(),
      target: 20,
      budget: const Duration(seconds: 30),
      interactive: false,
    ).run().timeout(const Duration(seconds: 75));
  } catch (_) {
    // Use whatever was read.
  } finally {
    reader.dispose();
  }
  final price = source.meta?.price;
  final fresh = [
    for (final r in source.reviews)
      if (!w.seen.contains(reviewKey(r.text)) && !w.seen.contains(reviewKey('${r.title}. ${r.text}'))) r,
  ];
  if (price == null && source.reviews.isEmpty) return null; // page didn't load: try next time
  try {
    final res = await http
        .post(Uri.parse('${ApiService.baseUrl}/watch-check'),
            headers: {'Content-Type': 'application/json'},
            body: jsonEncode({
              'product': {'platform': link.platform.name, 'url': w.url, 'price': price, 'title': w.title},
              'reviews': fresh.take(200).map((r) => r.toJson()).toList(),
              'category': w.category,
              'baseline': w.baseline,
              'alert_price': w.alertPrice,
            }))
        .timeout(const Duration(seconds: 60));
    if (r200(res)) {
      final j = jsonDecode(utf8.decode(res.bodyBytes)) as Map<String, dynamic>;
      return WatchFinding(
        price: price,
        priceDrop: (j['price_drop'] as Map?)?.cast<String, dynamic>(),
        newProblems: ((j['new_problems'] as List?) ?? const []).whereType<Map>().toList(),
        newKeys: [for (final r in source.reviews) reviewKey(r.text)],
      );
    }
  } catch (_) {}
  return null;
}

bool r200(http.Response r) => r.statusCode == 200;

bool _running = false;

/// Checks every watched product due for a check. [force] checks all now.
Future<int> runWatchChecks({WatchStore? store, bool force = false}) async {
  if (_running) return 0;
  _running = true;
  var checked = 0;
  try {
    final s = store ?? WatchStore();
    await s.load();
    if (s.items.isEmpty) return 0;
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(WatchStore.lastRunKey, DateTime.now().toIso8601String());
    final cfg = await SelectorConfig.load();
    for (final w in s.items) {
      final due = force || w.lastChecked == null || DateTime.now().difference(w.lastChecked!) > const Duration(hours: 10);
      if (!due) continue;
      final f = await checkWatched(w, cfg);
      if (f == null) continue;
      checked++;
      for (final n in applyFinding(w, f, DateTime.now())) {
        await WatchNotifier.show(n.title, n.body, payload: w.url);
      }
      await s.save();
    }
  } finally {
    _running = false;
  }
  return checked;
}

/// In-app top-up: Android may delay background work, so opening HTH runs
/// the check if the last one was long ago.
Future<void> checkWatchedIfStale(WatchStore store) async {
  try {
    final prefs = await SharedPreferences.getInstance();
    final last = DateTime.tryParse(prefs.getString(WatchStore.lastRunKey) ?? '');
    if (store.items.isEmpty || (last != null && DateTime.now().difference(last) < watchEvery)) return;
    await runWatchChecks(store: store);
  } catch (_) {}
}

/// Android notifications for watched products.
class WatchNotifier {
  static final _plugin = FlutterLocalNotificationsPlugin();
  static bool _ready = false;

  /// Set by the app: open a product (a tapped notification).
  static void Function(String url)? onOpen;

  static Future<void> init() async {
    if (_ready) return;
    try {
      await _plugin.initialize(
        settings: const InitializationSettings(android: AndroidInitializationSettings('@drawable/ic_launcher_monochrome')),
        onDidReceiveNotificationResponse: (r) {
          final url = r.payload;
          if (url != null && url.isNotEmpty) onOpen?.call(url);
        },
      );
      _ready = true;
    } catch (e) {
      debugPrint('HTH notifications init failed: $e');
    }
  }

  /// The product a notification opened HTH with, if any.
  static Future<String?> launchUrl() async {
    try {
      final d = await _plugin.getNotificationAppLaunchDetails();
      return d?.didNotificationLaunchApp == true ? d?.notificationResponse?.payload : null;
    } catch (_) {
      return null;
    }
  }

  /// Android 13+ asks the user once. Returns false if they said no.
  static Future<bool> askPermission() async {
    try {
      final a = _plugin.resolvePlatformSpecificImplementation<AndroidFlutterLocalNotificationsPlugin>();
      return await a?.requestNotificationsPermission() ?? true;
    } catch (_) {
      return false;
    }
  }

  static var _id = DateTime.now().millisecondsSinceEpoch % 100000;

  static Future<void> show(String title, String body, {String? payload}) async {
    await init();
    try {
      await _plugin.show(
        id: _id++,
        title: title,
        body: body,
        payload: payload,
        notificationDetails: NotificationDetails(
          android: AndroidNotificationDetails(
            'hth_watch',
            'Watched products',
            channelDescription: 'Price drops and new complaints for products you watch',
            importance: Importance.defaultImportance,
            styleInformation: BigTextStyleInformation(body),
          ),
        ),
      );
    } catch (e) {
      debugPrint('HTH notification failed: $e');
    }
  }
}
