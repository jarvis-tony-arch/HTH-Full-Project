import 'dart:async';
import 'dart:convert';
import 'package:http/http.dart' as http;
import '../../services/api_service.dart';

/// Backend calls for the review analyser. All return null on failure;
/// the screens explain what's missing instead of guessing.
class ReviewApi {
  ReviewApi._();

  /// Sign-in token and install id, set once at start-up (see main.dart), so
  /// the server can tell signed-in users from free checks.
  static Map<String, String> Function() identity = () => const {};

  /// What /analyze-reviews answers when the free checks are used up.
  static const signInRequired = {'signin_required': true};

  static Future<http.Response?> _send(String path, Object body, Duration timeout) async {
    try {
      return await http
          .post(Uri.parse('${ApiService.baseUrl}$path'),
              headers: {'Content-Type': 'application/json', ...identity()}, body: jsonEncode(body))
          .timeout(timeout);
    } catch (_) {
      return null;
    }
  }

  static Map<String, dynamic>? _json(http.Response? r) {
    if (r == null || r.statusCode != 200) return null;
    try {
      return jsonDecode(utf8.decode(r.bodyBytes)) as Map<String, dynamic>;
    } catch (_) {
      return null;
    }
  }

  static Future<Map<String, dynamic>?> _post(String path, Object body, {Duration timeout = const Duration(seconds: 45)}) async =>
      _json(await _send(path, body, timeout));

  /// Wakes the Render server while the phone is still reading pages.
  static void wake() {
    http.get(Uri.parse('${ApiService.baseUrl}/health')).timeout(const Duration(seconds: 60)).catchError((_) => http.Response('', 0));
  }

  static Future<Map<String, dynamic>?> matchProducts(Map<String, dynamic> product, List<Map<String, dynamic>> candidates) =>
      _post('/match-products', {'product': product, 'candidates': candidates}, timeout: const Duration(seconds: 30));

  static Future<Map<String, dynamic>?> independentOpinions(String query) =>
      _post('/independent-opinions', {'query': query}, timeout: const Duration(seconds: 30));

  /// The verdict; [signInRequired] when the free checks are used up.
  static Future<Map<String, dynamic>?> analyzeReviews(Map<String, dynamic> body) async {
    final r = await _send('/analyze-reviews', body, const Duration(seconds: 60));
    if (r != null && r.statusCode == 403) {
      try {
        final detail = (jsonDecode(utf8.decode(r.bodyBytes)) as Map)['detail'];
        if (detail is Map && detail['code'] == 'signin_required') return signInRequired;
      } catch (_) {}
    }
    return _json(r);
  }

  /// "Ask about this product": answered from the result's own reviews.
  static Future<Map<String, dynamic>?> ask(String question, List corpus, String category) =>
      _post('/ask-reviews', {'question': question, 'corpus': corpus, 'category': category},
          timeout: const Duration(seconds: 30));
}
