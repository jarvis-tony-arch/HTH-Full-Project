import 'dart:async';
import 'dart:convert';
import 'package:http/http.dart' as http;

/// Shopping sites HTH knows about. The first three can be shared into the
/// app; the rest are only used when looking for the same product elsewhere.
enum Platform {
  amazon('Amazon'),
  flipkart('Flipkart'),
  myntra('Myntra'),
  ajio('AJIO'),
  nykaa('Nykaa'),
  croma('Croma'),
  reliance('Reliance Digital');

  final String label;
  const Platform(this.label);

  static Platform? byName(String? name) {
    for (final p in values) {
      if (p.name == name) return p;
    }
    return null;
  }
}

const shareablePlatforms = {Platform.amazon, Platform.flipkart, Platform.myntra, Platform.ajio};

/// One product listing identified from a URL.
class ProductLink {
  final Platform platform;

  /// Amazon ASIN, Flipkart pid (or itm id when no pid), Myntra style ID,
  /// or the platform's own product code for the others.
  final String productId;
  final Uri url;
  const ProductLink(this.platform, this.productId, this.url);

  /// A clean product page URL with tracking parameters removed.
  Uri get canonical => switch (platform) {
        Platform.amazon => Uri.https('www.amazon.in', '/dp/$productId'),
        Platform.myntra => Uri.https('www.myntra.com', '/$productId'),
        Platform.flipkart => _flipkartCanonical(),
        _ => url.replace(queryParameters: const {}, fragment: ''),
      };

  Uri _flipkartCanonical() {
    final pid = url.queryParameters['pid'];
    return Uri.https(url.host.isEmpty ? 'www.flipkart.com' : url.host, url.path,
        pid == null ? null : {'pid': pid});
  }

  Map<String, dynamic> toJson() =>
      {'platform': platform.name, 'product_id': productId, 'url': url.toString()};

  static ProductLink? fromJson(Map<String, dynamic> j) {
    final p = Platform.byName(j['platform'] as String?);
    final u = Uri.tryParse(j['url'] as String? ?? '');
    if (p == null || u == null) return null;
    return ProductLink(p, j['product_id'] as String, u);
  }

  @override
  String toString() => '${platform.label} $productId';
}

/// Shared text looks like "Check out this product on Amazon https://amzn.in/d/abc
/// Hurry!", so pull out the http(s) URLs. A message can hold more than one
/// link (an app or store link first), so the product link is preferred.
List<Uri> extractUrls(String sharedText) {
  final out = <Uri>[];
  for (final m in RegExp(r'''https?://[^\s<>"'()]+''', caseSensitive: false).allMatches(sharedText)) {
    final u = Uri.tryParse(_trimTail(m.group(0)!));
    if (u != null && u.host.isNotEmpty) out.add(u);
  }
  if (out.isEmpty) {
    // Some apps share "www.flipkart.com/..." without a scheme.
    final bare = RegExp(r'''\b(?:www\.|m\.)?(?:amazon\.in|flipkart\.com|myntra\.com|ajio\.com|ajiio\.in)/[^\s<>"']*''',
            caseSensitive: false)
        .firstMatch(sharedText);
    final u = bare == null ? null : Uri.tryParse('https://${_trimTail(bare.group(0)!)}');
    if (u != null) out.add(u);
  }
  return out;
}

/// The most likely product link in the shared text.
Uri? extractUrl(String sharedText) {
  final all = extractUrls(sharedText);
  if (all.isEmpty) return null;
  return all.firstWhere((u) => identify(u) != null,
      orElse: () => all.firstWhere((u) => isShortLink(u) || _isShop(u), orElse: () => all.first));
}

/// Worth opening on the phone when it couldn't be followed directly: a shop
/// short link or shop page, or any host that names one of the shops.
bool mightBeShopLink(Uri u) =>
    isShortLink(u) || _isShop(u) || RegExp(r'ajio|ajiio|amzn|amazon|flipkart|fkrt|myntr').hasMatch(u.host.toLowerCase());

bool _isShop(Uri u) =>
    RegExp(r'(^|\.)(amazon\.in|amazon\.com|flipkart\.com|myntra\.com|ajio\.com)$').hasMatch(u.host.toLowerCase());

String _trimTail(String s) => s.replaceFirst(RegExp(r'[.,;:!?\]]+$'), '');

const _shortHosts = {
  'amzn.in', 'amzn.to', 'amzn.eu', 'a.co',
  'dl.flipkart.com', 'fkrt.it', 'fkrt.cc', 'fkrt.co',
  'myntr.it', 'myntr.in',
  'ajiio.in', 'ajio.page.link', 'ajio.app.link', 'ajio.onelink.me', 'ajio.link',
};

bool isShortLink(Uri u) => _shortHosts.contains(u.host.toLowerCase());

String _host(Uri u) => u.host.toLowerCase().replaceFirst(RegExp(r'^(www|m)\.'), '');

/// Identify platform + product ID from a full (already expanded) URL.
ProductLink? identify(Uri u) {
  final host = _host(u);
  final path = u.path;

  if (host == 'amazon.in' || host == 'amazon.com' || host.endsWith('.amazon.in')) {
    final m = RegExp(r'/(?:dp|gp/product|gp/aw/d|product-reviews|gp/offer-listing)/([A-Z0-9]{10})(?:[/?]|$)',
            caseSensitive: false)
        .firstMatch(path);
    final asin = m?.group(1) ?? u.queryParameters['asin'];
    if (asin != null && RegExp(r'^[A-Z0-9]{10}$', caseSensitive: false).hasMatch(asin)) {
      return ProductLink(Platform.amazon, asin.toUpperCase(), u);
    }
    return null;
  }

  if (host == 'flipkart.com' || host.endsWith('.flipkart.com')) {
    final pid = u.queryParameters['pid'];
    if (pid != null && RegExp(r'^[A-Z0-9]{16}$', caseSensitive: false).hasMatch(pid)) {
      return ProductLink(Platform.flipkart, pid.toUpperCase(), u);
    }
    // Product pages always carry an "itm..." id in /p/ or /product-reviews/.
    final m = RegExp(r'/(?:p|product-reviews)/(itm[a-z0-9]+)', caseSensitive: false).firstMatch(path);
    if (m != null) return ProductLink(Platform.flipkart, m.group(1)!, u);
    return null;
  }

  if (host == 'myntra.com') {
    // /tshirts/roadster/roadster-men-.../12345678/buy  or  /12345678
    final m = RegExp(r'/(\d{6,10})(?:/buy)?/?$').firstMatch(path) ??
        RegExp(r'/reviews/(\d{6,10})').firstMatch(path);
    if (m != null) return ProductLink(Platform.myntra, m.group(1)!, u);
    return null;
  }

  // www., m., luxe. and other AJIO storefronts share the same product codes.
  if (host == 'ajio.com' || host.endsWith('.ajio.com')) {
    final m = RegExp(r'/p/([a-z0-9_-]+)', caseSensitive: false).firstMatch(path) ??
        RegExp(r'^(\d{9}(?:_[a-z0-9]+)?)$', caseSensitive: false).firstMatch(u.queryParameters['productCode'] ?? '');
    return m == null ? null : ProductLink(Platform.ajio, m.group(1)!, u);
  }
  if (host == 'nykaa.com' || host == 'nykaafashion.com') {
    final m = RegExp(r'/p/(\d+)').firstMatch(path);
    return m == null ? null : ProductLink(Platform.nykaa, m.group(1)!, u);
  }
  if (host == 'croma.com') {
    final m = RegExp(r'/p/(\d+)').firstMatch(path);
    return m == null ? null : ProductLink(Platform.croma, m.group(1)!, u);
  }
  if (host == 'reliancedigital.in') {
    final m = RegExp(r'/p/(\d+)').firstMatch(path) ?? RegExp(r'/(\d{6,})/?$').firstMatch(path);
    return m == null ? null : ProductLink(Platform.reliance, m.group(1)!, u);
  }
  return null;
}

/// Follows redirects by hand (max 8 hops) so we can see the final URL of
/// short links like amzn.in/d/xyz. Stops early once a product is recognised.
Future<Uri> expandShortLink(Uri u, {http.Client? client}) async {
  final c = client ?? http.Client();
  var current = u;
  try {
    for (var hop = 0; hop < 8; hop++) {
      if (identify(current) != null && !isShortLink(current)) return current;
      final req = http.Request('GET', current)
        ..followRedirects = false
        ..headers['User-Agent'] =
            'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36';
      final res = await c.send(req).timeout(const Duration(seconds: 10));
      final loc = res.headers['location'];
      if (res.isRedirect || (res.statusCode >= 300 && res.statusCode < 400 && loc != null)) {
        await res.stream.drain<void>();
        if (loc == null) break;
        current = current.resolve(loc);
        continue;
      }
      // Some short links answer with a small page that redirects by script
      // or names the product in a canonical/og:url tag.
      final body = await res.stream
          .take(64)
          .fold<List<int>>(<int>[], (a, b) => a..addAll(b))
          .timeout(const Duration(seconds: 5), onTimeout: () => <int>[]);
      final found = productUrlIn(utf8.decode(body, allowMalformed: true));
      if (found != null) return found;
      break;
    }
  } on TimeoutException {
    // Use what we have; the webview can still follow JS redirects later.
  } catch (_) {
    // Network errors: same.
  } finally {
    if (client == null) c.close();
  }
  return current;
}

/// A shop product URL written inside a page (redirect pages, canonical tags).
Uri? productUrlIn(String html) {
  final text = html.replaceAll(r'\/', '/').replaceAll('&amp;', '&');
  for (final m in RegExp(r'''https?://[^\s<>"'()\\]+''', caseSensitive: false).allMatches(text)) {
    final u = Uri.tryParse(_trimTail(m.group(0)!));
    if (u != null && identify(u) != null && !isShortLink(u)) return u;
  }
  return null;
}

/// The result of reading a shared message.
class LinkResult {
  final ProductLink? link;
  final String? problem; // friendly message when link is null
  const LinkResult.ok(ProductLink this.link) : problem = null;
  const LinkResult.fail(String this.problem) : link = null;
}

const unsupportedMessage = 'Share a product from Amazon, Flipkart, Myntra or AJIO';

/// Shop error pages ("Page Not Found", "404", "Sorry, we couldn't find…")
/// that a link can open instead of a product. Their title must never be
/// treated as a product name.
final _missingPage = RegExp(
  // A short title that is only the error, maybe after the shop name
  // ("Amazon.in: Page Not Found", "404 - Page not found"). Product titles
  // that merely mention "404" or "not found" are longer and don't match.
  r"(^|[:|–-]\s*)(page not found|not found|error 404|404)(\s*[:|–-].{0,30})?$"
  r"|\bpage (could not|couldn'?t|cannot|can'?t) be (found|displayed)\b"
  r"|\b(sorry|oops)\b.{0,40}\b(could ?n[o']?t|cannot|can'?t|unable to) find\b"
  r"|\b(page|product|item) (does ?n[o']?t|no longer) exists?\b"
  r"|^something went wrong",
  caseSensitive: false,
);

bool looksLikeMissingPage(String title) => _missingPage.hasMatch(title.trim());

String missingPageMessage(String shop) => "This product page couldn't be found on $shop";

/// Shared text → supported product link, or a friendly problem message.
Future<LinkResult> readSharedText(String text, {http.Client? client}) async {
  final url = extractUrl(text);
  if (url == null) return const LinkResult.fail(unsupportedMessage);
  final full = isShortLink(url) || identify(url) == null ? await expandShortLink(url, client: client) : url;
  final link = identify(full);
  if (link == null || !shareablePlatforms.contains(link.platform)) {
    return const LinkResult.fail(unsupportedMessage);
  }
  return LinkResult.ok(link);
}
