import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:hth_support/features/reviews/analysis_job.dart';
import 'package:hth_support/features/reviews/cross_platform.dart';
import 'package:hth_support/features/reviews/link_parser.dart';
import 'package:hth_support/features/reviews/models.dart';
import 'package:hth_support/features/reviews/rtheme.dart';
import 'package:hth_support/features/reviews/shop_orbit.dart';

final _flipkart = identify(Uri.parse('https://www.flipkart.com/x/p/itm1?pid=ACCHGG7NBBMK5GGJ'))!;

AnalysisJob _job({SourceState state = SourceState.reading, int reviews = 0}) {
  final job = AnalysisJob('https://www.flipkart.com/x/p/itm1?pid=ACCHGG7NBBMK5GGJ')..link = _flipkart;
  final s = SourceReviews(_flipkart)..state = state;
  s.addAll([
    for (var i = 0; i < reviews; i++) Review(platform: 'flipkart', text: 'Review number $i, sound is good', rating: 5),
  ]);
  job.sources.add(s);
  return job;
}

Widget _app(Widget child, {bool reduceMotion = false}) => MaterialApp(
      theme: glassTheme(),
      home: MediaQuery(
        data: MediaQueryData(disableAnimations: reduceMotion),
        child: Scaffold(body: Center(child: child)),
      ),
    );

void main() {
  setUpAll(() => GoogleFonts.config.allowRuntimeFetching = false);

  group('which shops are where', () {
    test('the shared shop first, then searched shops in order', () {
      final job = _job(reviews: 12)
        ..shopSearch['amazon'] = ShopSearch.searching
        ..shopSearch['myntra'] = ShopSearch.notFound
        ..shopSearch['ajio'] = ShopSearch.failed;
      final shops = orbitShops(job);
      expect(shops.map((s) => s.platform), ['flipkart', 'amazon', 'myntra', 'ajio']);
      expect(shops.map((s) => s.state), [OrbitState.reading, OrbitState.searching, OrbitState.gone, OrbitState.gone]);
      expect(shops[0].reviews, 12);
      expect(shops[2].note, 'not sold there');
      expect(shops[3].note, "couldn't check");
    });

    test('a finished shop carries its count; a found shop waits for the comparison', () {
      final job = _job(reviews: 1, state: SourceState.done)
        ..shopSearch['amazon'] = ShopSearch.found
        ..shopSearch['croma'] = ShopSearch.found;
      var shops = orbitShops(job);
      expect(shops[0].state, OrbitState.done);
      expect(shops[0].note, '1 review');
      expect(shops[1].state, OrbitState.searching); // not compared yet

      Listing l(String p) => Listing(platform: p, title: 'x', url: 'https://$p.example/x');
      job
        ..matches = [MatchResult('no_match', 0.1, const [], l('amazon')), MatchResult('possible', 0.6, const [], l('croma'))]
        ..matchSummary = 'Not found elsewhere';
      shops = orbitShops(job);
      expect(shops[1].state, OrbitState.gone);
      expect(shops[1].note, 'not the same product');
      expect(shops[2].state, OrbitState.searching); // waiting for "same product?"

      job.matches.last.userSaysSame = true;
      expect(orbitShops(job)[2].state, OrbitState.done);
    });

    test("comparison couldn't run", () {
      final job = _job()
        ..shopSearch['amazon'] = ShopSearch.found
        ..matchSummary = "Couldn't check other shops right now";
      expect(orbitShops(job)[1].note, "couldn't compare");
    });

    test('a shop is listed once even if it was searched too', () {
      final job = _job()..shopSearch['flipkart'] = ShopSearch.found;
      expect(orbitShops(job).length, 1);
    });
  });

  testWidgets('orbit: badges circle the centre, the reading shop shows its count', (tester) async {
    const shops = [
      OrbitShop('flipkart', OrbitState.reading, reviews: 42),
      OrbitShop('amazon', OrbitState.searching),
      OrbitShop('myntra', OrbitState.done, note: '10 reviews'),
    ];
    await tester.pumpWidget(_app(const ShopOrbit(shops: shops, center: Text('centre'))));
    expect(find.text('centre'), findsOneWidget);
    expect(find.text('F'), findsOneWidget);
    expect(find.text('a'), findsOneWidget);
    expect(find.text('M'), findsNothing); // done shops leave the orbit
    expect(find.text('42'), findsOneWidget);

    // Badges move.
    final before = tester.getCenter(find.text('a'));
    await tester.pump(const Duration(seconds: 1));
    expect(tester.getCenter(find.text('a')), isNot(before));

    // Reading ends: the orbit folds into the centre.
    await tester.pumpWidget(_app(const ShopOrbit(shops: shops, center: Text('centre'), collapse: true)));
    await tester.pump(const Duration(milliseconds: 800));
    final centre = tester.getCenter(find.text('centre'));
    expect((tester.getCenter(find.text('a')) - centre).distance, lessThan(30));

    await tester.pumpWidget(const SizedBox()); // disposes the looping controller
  });

  testWidgets('reduce motion: a still row, nothing moving', (tester) async {
    const shops = [OrbitShop('flipkart', OrbitState.reading), OrbitShop('amazon', OrbitState.searching)];
    await tester.pumpWidget(_app(const ShopOrbit(shops: shops, center: Text('centre')), reduceMotion: true));
    final at = tester.getCenter(find.text('a'));
    await tester.pump(const Duration(seconds: 2));
    expect(tester.getCenter(find.text('a')), at);
    expect(tester.hasRunningAnimations, isFalse);
  });

  testWidgets('done row: ticks for finished shops, a note for the others', (tester) async {
    const shops = [
      OrbitShop('flipkart', OrbitState.done, reviews: 88, note: '88 reviews'),
      OrbitShop('myntra', OrbitState.gone, note: 'not sold there'),
      OrbitShop('amazon', OrbitState.reading),
    ];
    await tester.pumpWidget(_app(const OrbitDoneRow(shops: shops)));
    expect(find.text('Flipkart · 88 reviews'), findsOneWidget);
    expect(find.text('Myntra · not sold there'), findsOneWidget);
    expect(find.byIcon(Icons.check_rounded), findsOneWidget);
    expect(find.textContaining('Amazon'), findsNothing);
  });
}
