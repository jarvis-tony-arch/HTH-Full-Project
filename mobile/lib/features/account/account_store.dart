import 'dart:async';
import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';

import '../../services/api_service.dart';
import '../reviews/history_store.dart';
import '../reviews/watch_store.dart';

/// A signed-in HTH account.
class Account {
  final int id;
  final String name, email;
  const Account(this.id, this.name, this.email);
  factory Account.fromJson(Map<String, dynamic> j) => Account((j['id'] as num).toInt(), '${j['name']}', '${j['email']}');
  Map<String, dynamic> toJson() => {'id': id, 'name': name, 'email': email};
}

/// Sign up / log in with email + password, and keep the user's checks in
/// their account. The password goes only to HTH's server (which stores a
/// salted hash); the phone keeps just the sign-in token.
class AccountStore extends ChangeNotifier {
  final HistoryStore history;

  /// Watched products follow the account too (optional so older callers and
  /// tests that only use history keep working).
  final WatchStore? watches;
  AccountStore(this.history, [this.watches]);

  static const _tokenKey = 'hth_auth_token_v1';
  static const _userKey = 'hth_auth_user_v1';
  static const _timeout = Duration(seconds: 60); // Render may be waking up

  String? _token;
  Account? account;
  bool busy = false;
  bool get signedIn => _token != null && account != null;

  /// For other API clients that send the same sign-in (see ReviewApi.identity).
  String? get token => signedIn ? _token : null;

  Future<void> load() async {
    try {
      final p = await SharedPreferences.getInstance();
      _token = p.getString(_tokenKey);
      final u = p.getString(_userKey);
      account = u == null ? null : Account.fromJson((jsonDecode(u) as Map).cast<String, dynamic>());
    } catch (_) {}
    if (signedIn) {
      _hook();
      unawaited(sync());
    }
    notifyListeners();
  }

  /// Returns null on success, or a plain-language problem to show.
  Future<String?> signUp(String name, String email, String password) =>
      _enter('/auth/signup', {'name': name.trim(), 'email': email.trim(), 'password': password});

  Future<String?> logIn(String email, String password) =>
      _enter('/auth/login', {'email': email.trim(), 'password': password});

  Future<String?> _enter(String path, Map<String, dynamic> body) async {
    busy = true;
    notifyListeners();
    try {
      final r = await http
          .post(Uri.parse('${ApiService.baseUrl}$path'), headers: {'Content-Type': 'application/json'}, body: jsonEncode(body))
          .timeout(_timeout);
      final j = _json(r);
      if (r.statusCode != 200) return _detail(j) ?? 'Something went wrong. Please try again.';
      await _save('${j['token']}', Account.fromJson((j['user'] as Map).cast<String, dynamic>()));
      _hook();
      await sync();
      return null;
    } on TimeoutException {
      return "HTH's server is taking too long. Please try again in a minute.";
    } catch (_) {
      return "Couldn't reach HTH. Check your internet and try again.";
    } finally {
      busy = false;
      notifyListeners();
    }
  }

  /// Signs out on this phone. The checks stay in the account; they're
  /// removed from this phone so the next person doesn't see them.
  Future<void> signOut() async {
    _unhook();
    _token = null;
    account = null;
    try {
      final p = await SharedPreferences.getInstance();
      await p.remove(_tokenKey);
      await p.remove(_userKey);
    } catch (_) {}
    await history.clear();
    await watches?.clear();
    notifyListeners();
  }

  /// Deletes the account and everything saved in it.
  Future<String?> deleteAccount() async {
    try {
      final r = await http.delete(Uri.parse('${ApiService.baseUrl}/auth/me'), headers: _headers).timeout(_timeout);
      if (r.statusCode != 200 && r.statusCode != 401) return _detail(_json(r)) ?? "Couldn't delete the account. Please try again.";
    } catch (_) {
      return "Couldn't reach HTH. Check your internet and try again.";
    }
    await signOut();
    return null;
  }

  /// Two-way: bring the account's checks to this phone, then upload checks
  /// made on this phone that the account doesn't have yet.
  Future<void> sync() async {
    if (!signedIn) return;
    try {
      final r = await http.get(Uri.parse('${ApiService.baseUrl}/me/checks'), headers: _headers).timeout(_timeout);
      if (r.statusCode == 401) {
        await signOut(); // token expired or account deleted
        return;
      }
      if (r.statusCode != 200) return;
      final rows = (jsonDecode(utf8.decode(r.bodyBytes)) as List).cast<Map>();
      final remote = [
        for (final row in rows)
          SavedAnalysis(
            id: '${row['key']}',
            savedAt: _utc('${row['checked_at']}'),
            result: (row['result'] as Map).cast<String, dynamic>(),
            demo: row['demo'] == true,
          ),
      ];
      final have = remote.map((e) => e.id).toSet();
      final toUpload = history.items.where((x) => !have.contains(x.id)).toList();
      await history.mergeFromAccount(remote);
      for (final a in toUpload) {
        await _upload(a);
      }
    } catch (_) {
      // Offline: try again next time the app opens or a check is saved.
    }
    await _syncWatches();
  }

  /// Same two-way sync for the watchlist.
  Future<void> _syncWatches() async {
    final w = watches;
    if (w == null || !signedIn) return;
    try {
      final r = await http.get(Uri.parse('${ApiService.baseUrl}/me/watch'), headers: _headers).timeout(_timeout);
      if (r.statusCode != 200) return;
      final remote = [
        for (final row in (jsonDecode(utf8.decode(r.bodyBytes)) as List).whereType<Map>())
          WatchItem.fromJson(row.cast<String, dynamic>()),
      ];
      final have = remote.map((e) => e.key).toSet();
      final toUpload = w.items.where((x) => !have.contains(x.key)).toList();
      await w.mergeFromAccount(remote);
      for (final x in toUpload) {
        await _uploadWatch(x);
      }
    } catch (_) {}
  }

  Future<void> _uploadWatch(WatchItem x) async {
    try {
      await http
          .put(Uri.parse('${ApiService.baseUrl}/me/watch'),
              headers: {..._headers, 'Content-Type': 'application/json'}, body: jsonEncode(x.toAccountJson()))
          .timeout(_timeout);
    } catch (_) {}
  }

  Future<void> _removeWatch(String key) async {
    try {
      await http.delete(Uri.parse('${ApiService.baseUrl}/me/watch/${Uri.encodeComponent(key)}'), headers: _headers).timeout(_timeout);
    } catch (_) {}
  }

  void _hook() {
    history.onAdded = (a) => unawaited(_upload(a));
    history.onRemoved = (id) => unawaited(_remove(id));
    watches?.onAdded = (x) => unawaited(_uploadWatch(x));
    watches?.onRemoved = (k) => unawaited(_removeWatch(k));
  }

  void _unhook() {
    history.onAdded = null;
    history.onRemoved = null;
    watches?.onAdded = null;
    watches?.onRemoved = null;
  }

  Future<void> _upload(SavedAnalysis a) async {
    try {
      await http
          .put(Uri.parse('${ApiService.baseUrl}/me/checks'),
              headers: {..._headers, 'Content-Type': 'application/json'},
              body: jsonEncode({'key': a.id, 'result': a.result, 'demo': a.demo, 'checked_at': a.savedAt.toUtc().toIso8601String()}))
          .timeout(_timeout);
    } catch (_) {}
  }

  Future<void> _remove(String id) async {
    try {
      await http.delete(Uri.parse('${ApiService.baseUrl}/me/checks/${Uri.encodeComponent(id)}'), headers: _headers).timeout(_timeout);
    } catch (_) {}
  }

  Map<String, String> get _headers => {'Authorization': 'Bearer $_token'};

  Future<void> _save(String token, Account a) async {
    _token = token;
    account = a;
    try {
      final p = await SharedPreferences.getInstance();
      await p.setString(_tokenKey, token);
      await p.setString(_userKey, jsonEncode(a.toJson()));
    } catch (_) {}
  }

  static Map<String, dynamic> _json(http.Response r) {
    try {
      final j = jsonDecode(utf8.decode(r.bodyBytes));
      return j is Map ? j.cast<String, dynamic>() : {};
    } catch (_) {
      return {};
    }
  }

  /// The server stores UTC times without a zone marker.
  static DateTime _utc(String s) {
    final hasZone = s.endsWith('Z') || RegExp(r'[+-]\d\d:?\d\d$').hasMatch(s);
    return DateTime.tryParse(hasZone ? s : '${s}Z')?.toLocal() ?? DateTime.now();
  }

  static String? _detail(Map<String, dynamic> j) {
    final d = j['detail'];
    if (d is String) return d;
    return null;
  }
}
