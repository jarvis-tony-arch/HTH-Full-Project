import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:hth_support/features/reviews/link_parser.dart';

void main() {
  group('extractUrl', () {
    test('finds the URL inside Amazon share text', () {
      final u = extractUrl('Check this out: boAt Airdopes 141 https://amzn.in/d/2xYzAbc Hurry!');
      expect(u.toString(), 'https://amzn.in/d/2xYzAbc');
    });
    test('drops trailing punctuation', () {
      expect(extractUrl('see https://www.myntra.com/123456789.').toString(), 'https://www.myntra.com/123456789');
    });
    test('handles a bare www link', () {
      expect(extractUrl('www.flipkart.com/x/p/itmabc?pid=ABCDEFGHIJKLMNOP')?.host, 'www.flipkart.com');
    });
    test('null when there is no link', () {
      expect(extractUrl('hello there'), isNull);
    });
  });

  group('identify', () {
    test('Amazon /dp/ ASIN', () {
      final l = identify(Uri.parse('https://www.amazon.in/boAt-Airdopes-141/dp/B09N3ZNHTY/ref=sr_1_1?th=1'))!;
      expect(l.platform, Platform.amazon);
      expect(l.productId, 'B09N3ZNHTY');
      expect(l.canonical.toString(), 'https://www.amazon.in/dp/B09N3ZNHTY');
    });
    test('Amazon gp/aw/d mobile link', () {
      expect(identify(Uri.parse('https://m.amazon.in/gp/aw/d/B0CHX1W1XY'))!.productId, 'B0CHX1W1XY');
    });
    test('Flipkart pid', () {
      final l = identify(Uri.parse(
          'https://www.flipkart.com/boat-airdopes/p/itm8f1c2d3e4f5a6?pid=ACCG6UFDFGHTZB8J&lid=x&marketplace=FLIPKART'))!;
      expect(l.platform, Platform.flipkart);
      expect(l.productId, 'ACCG6UFDFGHTZB8J');
      expect(l.canonical.queryParameters.keys, ['pid']);
    });
    test('Flipkart without pid falls back to itm id', () {
      expect(identify(Uri.parse('https://dl.flipkart.com/s/p/itmabc123'))!.productId, 'itmabc123');
    });
    test('Myntra style ID', () {
      final l = identify(Uri.parse('https://www.myntra.com/tshirts/roadster/roadster-men-black-tshirt/12345678/buy'))!;
      expect(l.platform, Platform.myntra);
      expect(l.productId, '12345678');
    });
    test('Amazon search page is not a product', () {
      expect(identify(Uri.parse('https://www.amazon.in/s?k=earbuds')), isNull);
    });
    test('unknown site', () {
      expect(identify(Uri.parse('https://example.com/p/123')), isNull);
    });
  });

  group('readSharedText', () {
    test('expands a short link by following redirects', () async {
      final client = MockClient((req) async {
        if (req.url.host == 'amzn.in') {
          return http.Response('', 301, headers: {'location': 'https://www.amazon.in/dp/B09N3ZNHTY?ref=share'});
        }
        return http.Response('ok', 200);
      });
      final r = await readSharedText('Look https://amzn.in/d/abc', client: client);
      expect(r.link?.productId, 'B09N3ZNHTY');
    });
    test('friendly message for a non-product link', () async {
      final r = await readSharedText('https://www.youtube.com/watch?v=x',
          client: MockClient((_) async => http.Response('', 200)));
      expect(r.link, isNull);
      expect(r.problem, unsupportedMessage);
    });
    test('AJIO share text is accepted', () async {
      final r = await readSharedText('Check out this product on AJIO https://www.ajio.com/x/p/469123456_black?',
          client: MockClient((_) async => http.Response('', 200)));
      expect(r.problem, isNull);
      expect(r.link!.platform, Platform.ajio);
      expect(r.link!.productId, '469123456_black');
    });
    test('AJIO short link that redirects', () async {
      final client = MockClient((req) async {
        if (req.url.host == 'ajiio.in') {
          return http.Response('', 302, headers: {'location': 'https://www.ajio.com/netplay-shirt/p/444007099_navy'});
        }
        return http.Response('ok', 200);
      });
      final r = await readSharedText('Hey, check this out on AJIO! https://ajiio.in/AbC123', client: client);
      expect(r.link!.platform, Platform.ajio);
      expect(r.link!.productId, '444007099_navy');
    });
    test('short link page that names the product in its HTML', () async {
      final client = MockClient((req) async => http.Response(
          '<html><head><link rel="canonical" href="https://www.ajio.com/x/p/700976832_green"></head></html>', 200));
      final r = await readSharedText('https://ajio.page.link/xyz', client: client);
      expect(r.link!.productId, '700976832_green');
    });
    test('the product link wins over another link in the message', () {
      expect(extractUrl('Get the AJIO app https://ajio.com/app Product: https://www.ajio.com/x/p/444007099_navy')
          .toString(), 'https://www.ajio.com/x/p/444007099_navy');
    });
    test('AJIO Luxe and mobile hosts', () {
      expect(identify(Uri.parse('https://luxe.ajio.com/hugo-shirt/p/469581234_white'))!.productId, '469581234_white');
      expect(identify(Uri.parse('https://m.ajio.com/x/p/469581234_white'))!.platform, Platform.ajio);
    });
    test('Nykaa is recognised but not shareable yet', () async {
      final r = await readSharedText('https://www.nykaa.com/x/p/1234567',
          client: MockClient((_) async => http.Response('', 200)));
      expect(r.problem, unsupportedMessage);
    });
  });

  group('missing product pages', () {
    test('shop error pages are recognised', () {
      for (final t in [
        'Page Not Found',
        'Amazon.in: Page Not Found',
        '404 - Page not found',
        'Not Found',
        'Sorry! We could not find the page you were looking for',
        "Oops! We couldn't find that page",
        'This page could not be found',
        'The product does not exist',
        'Something went wrong',
      ]) {
        expect(looksLikeMissingPage(t), isTrue, reason: t);
      }
    });

    test('real product titles are not', () {
      for (final t in [
        'boAt Airdopes 141 Gen 2, 4 Mics ENx Tech,48H Battery',
        'Roadster Women Solid Relaxed Fit T-shirt',
        'Apple iPhone 15 (128 GB) - Black',
        'Lost and Found Graphic Print Hoodie',
        'Samsung Galaxy S24 FE 5G (Blue, 8GB, 256GB)',
        'Error 404 Not Found Funny Programmer T-Shirt for Men',
      ]) {
        expect(looksLikeMissingPage(t), isFalse, reason: t);
      }
    });

    test('message names the shop', () {
      expect(missingPageMessage('Amazon'), "This product page couldn't be found on Amazon");
    });
  });
}
