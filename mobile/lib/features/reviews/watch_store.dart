import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'link_parser.dart';

/// Same key as the server's product_keys.product_key(): "flipkart:ACCH...".
String? productKeyOf(String url) {
  final u = Uri.tryParse(url);
  final l = u == null ? null : identify(u);
  return l == null ? null : '${l.platform.name}:${l.productId}';
}

/// A short fingerprint of a review's words, to tell new reviews from ones
/// already seen (shops don't always give review ids).
String reviewKey(String text) {
  final t = text.toLowerCase().replaceAll(RegExp(r'read\s*more'), '').replaceAll(RegExp(r'[^a-z0-9]+'), '');
  return t.length > 60 ? t.substring(0, 60) : t;
}

/// The server joins a review's title and text ("Great. Works well"); the
/// phone reads them apart. Keys for both forms, so either is recognised.
Iterable<String> _corpusKeys(String t) sync* {
  yield reviewKey(t);
  final i = t.indexOf('. ');
  if (i > 0 && i < 80) yield reviewKey(t.substring(i + 2));
}

/// One product the user is watching.
class WatchItem {
  final String key, url, title, platform, image, category;
  final double? startPrice;

  /// Share of buyers per problem when watching started, so only a clear rise
  /// in a fault ("stopped working") triggers an alert.
  final Map<String, double> baseline;

  /// The price the user was last told about. A drop is measured from here,
  /// so one price drop doesn't notify every day.
  double? alertPrice;
  double? lastPrice;
  DateTime? lastChecked;
  final DateTime addedAt;

  /// The last thing HTH noticed, shown in the list ("Now ₹899 (was ₹999)").
  String lastNote;
  final List<String> seen;

  WatchItem({
    required this.key,
    required this.url,
    required this.title,
    required this.platform,
    this.image = '',
    this.category = 'general',
    this.startPrice,
    this.baseline = const {},
    this.alertPrice,
    this.lastPrice,
    this.lastChecked,
    DateTime? addedAt,
    this.lastNote = '',
    List<String>? seen,
  })  : addedAt = addedAt ?? DateTime.now(),
        seen = seen ?? [];

  static const maxSeen = 600;

  /// From a finished check. Null when the product link can't be watched.
  static WatchItem? fromResult(Map<String, dynamic> r) {
    final p = (r['product'] as Map?) ?? const {};
    final url = '${p['url'] ?? ''}';
    final key = productKeyOf(url);
    if (key == null) return null;
    final price = (p['price'] as num?)?.toDouble();
    return WatchItem(
      key: key,
      url: url,
      title: '${p['title'] ?? ''}'.trim().isEmpty ? 'Product' : '${p['title']}'.trim(),
      platform: '${p['platform'] ?? key.split(':').first}',
      image: '${p['image'] ?? ''}',
      category: '${(r['category'] as Map?)?['key'] ?? 'general'}',
      startPrice: price,
      alertPrice: price,
      lastPrice: price,
      lastChecked: DateTime.now(),
      baseline: {
        for (final x in ((r['problems'] as List?) ?? const []).whereType<Map>())
          '${x['key']}': ((x['share'] as num?) ?? 0).toDouble(),
      },
      seen: {
        for (final c in ((r['corpus'] as List?) ?? const []).whereType<Map>()) ..._corpusKeys('${c['t'] ?? ''}'),
      }.toList(),
    );
  }

  Map<String, dynamic> toJson() => {
        'key': key,
        'url': url,
        'title': title,
        'platform': platform,
        'image': image,
        'category': category,
        'start_price': startPrice,
        'baseline': baseline,
        'alert_price': alertPrice,
        'last_price': lastPrice,
        'last_checked': lastChecked?.toIso8601String(),
        'added_at': addedAt.toIso8601String(),
        'last_note': lastNote,
        'seen': seen,
      };

  /// The account copy (no per-phone state like seen reviews).
  Map<String, dynamic> toAccountJson() => {
        'key': key,
        'url': url,
        'title': title,
        'platform': platform,
        'image': image,
        'category': category,
        'start_price': startPrice,
        'baseline': baseline,
      };

  factory WatchItem.fromJson(Map<String, dynamic> j) => WatchItem(
        key: '${j['key']}',
        url: '${j['url']}',
        title: '${j['title'] ?? ''}',
        platform: '${j['platform'] ?? ''}',
        image: '${j['image'] ?? ''}',
        category: '${j['category'] ?? 'general'}',
        startPrice: (j['start_price'] as num?)?.toDouble(),
        baseline: {for (final e in ((j['baseline'] as Map?) ?? const {}).entries) '${e.key}': (e.value as num).toDouble()},
        alertPrice: (j['alert_price'] as num?)?.toDouble() ?? (j['start_price'] as num?)?.toDouble(),
        lastPrice: (j['last_price'] as num?)?.toDouble() ?? (j['start_price'] as num?)?.toDouble(),
        lastChecked: DateTime.tryParse('${j['last_checked'] ?? ''}'),
        addedAt: DateTime.tryParse('${j['added_at'] ?? j['created_at'] ?? ''}'),
        lastNote: '${j['last_note'] ?? ''}',
        seen: [for (final s in ((j['seen'] as List?) ?? const [])) '$s'],
      );
}

/// The watchlist, kept on the phone (the background check reads it there)
/// and mirrored to the account when signed in.
class WatchStore extends ChangeNotifier {
  static const prefKey = 'hth_watchlist_v1';
  static const lastRunKey = 'hth_watch_last_run_v1';
  static const max = 20; // same limit as the account (server MAX_WATCHES)

  final List<WatchItem> _items = [];
  List<WatchItem> get items => List.unmodifiable(_items);
  bool watching(String? key) => key != null && _items.any((w) => w.key == key);

  void Function(WatchItem w)? onAdded;
  void Function(String key)? onRemoved;

  Future<void> load() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.reload(); // the background check may have changed it
      final raw = prefs.getString(prefKey);
      _items
        ..clear()
        ..addAll(raw == null
            ? const []
            : (jsonDecode(raw) as List).map((e) => WatchItem.fromJson((e as Map).cast<String, dynamic>())));
    } catch (_) {
      // A broken store must never stop the app opening.
    }
    notifyListeners();
  }

  /// Returns a problem to show, or null when added.
  Future<String?> add(WatchItem w) async {
    if (!watching(w.key) && _items.length >= max) return 'You can watch up to $max products. Remove one first.';
    _items.removeWhere((x) => x.key == w.key);
    _items.insert(0, w);
    await save();
    onAdded?.call(w);
    return null;
  }

  Future<void> remove(String key) async {
    _items.removeWhere((x) => x.key == key);
    await save();
    onRemoved?.call(key);
  }

  /// Watched products from the account that this phone doesn't have yet.
  Future<void> mergeFromAccount(List<WatchItem> remote) async {
    for (final r in remote) {
      if (!watching(r.key) && _items.length < max) _items.add(r);
    }
    await save();
  }

  Future<void> clear() async {
    _items.clear();
    await save();
  }

  Future<void> save() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setString(prefKey, jsonEncode(_items.map((e) => e.toJson()).toList()));
    } catch (_) {}
    notifyListeners();
  }
}
