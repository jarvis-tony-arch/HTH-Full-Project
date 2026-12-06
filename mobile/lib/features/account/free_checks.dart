import 'dart:math';

import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// Three free checks before sign-in.
///
/// Someone who hasn't signed in can check [limit] different products. Checking
/// the same product again, a check that fails, and a "Not enough reviews"
/// answer don't use one up. The server keeps the same count against a random
/// install id ([installId], no personal data); this copy lets the app ask
/// *before* reading pages. Clearing the app's data or reinstalling makes a
/// new install id, so it starts again at [limit]: this is a nudge to sign
/// in, not a hard wall.
class FreeChecks extends ChangeNotifier {
  static const limit = 3;
  static const _idKey = 'hth_install_id_v1';
  static const _usedKey = 'hth_free_checks_used_v1';
  static const _serverKey = 'hth_free_checks_server_left_v1';
  static const noVerdict = 'Not enough reviews';

  String installId = '';
  final Set<String> _used = {};
  int? _serverLeft;

  /// Free checks left on this phone (the server's count when it says fewer).
  int get left {
    final local = max(0, limit - _used.length);
    return _serverLeft == null ? local : min(local, _serverLeft!);
  }

  Future<void> load() async {
    try {
      final p = await SharedPreferences.getInstance();
      installId = p.getString(_idKey) ?? '';
      if (installId.isEmpty) {
        final r = Random.secure();
        installId = List.generate(24, (_) => r.nextInt(16).toRadixString(16)).join();
        await p.setString(_idKey, installId);
      }
      _used
        ..clear()
        ..addAll(p.getStringList(_usedKey) ?? const []);
      _serverLeft = p.getInt(_serverKey);
    } catch (_) {}
    notifyListeners();
  }

  /// May this product be checked without signing in?
  bool allows(String key) => _used.contains(key) || left > 0;

  /// A finished check. [result] is the server's answer.
  Future<void> noteResult(String key, Map<String, dynamic> result, {required bool signedIn}) async {
    if (signedIn) return;
    final label = (result['verdict'] as Map?)?['label'];
    if (label != noVerdict) _used.add(key);
    final server = result['free_checks_left'];
    if (server is int) _serverLeft = server;
    await _save();
  }

  /// The server said the free checks are used up.
  Future<void> usedUp() async {
    _serverLeft = 0;
    await _save();
  }

  Future<void> _save() async {
    notifyListeners();
    try {
      final p = await SharedPreferences.getInstance();
      await p.setStringList(_usedKey, _used.toList());
      if (_serverLeft != null) await p.setInt(_serverKey, _serverLeft!);
    } catch (_) {}
  }
}
