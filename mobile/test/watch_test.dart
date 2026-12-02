import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:provider/provider.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:hth_support/features/reviews/watch_runner.dart';
import 'package:hth_support/features/reviews/watch_store.dart';
import 'package:hth_support/features/reviews/watch_ui.dart';

const _url = 'https://www.flipkart.com/boat-airdopes-141-gen-2/p/itm619afae0c5b89?pid=ACCHGG7NBBMK5GGJ';

Map<String, dynamic> _result({String url = _url}) => {
      'product': {'title': 'boAt Airdopes 141', 'platform': 'flipkart', 'url': url, 'price': 999, 'image': ''},
      'category': {'key': 'audio', 'label': 'Earphones & speakers'},
      'problems': [
        {'key': 'stopped_working', 'share': 0.012, 'count': 1},
      ],
      'corpus': [
        {'t': 'Excellent. Very nice product READ MORE', 'r': 5},
        {'t': 'Sound is good', 'r': 4},
      ],
    };

WatchItem _item({String key = 'flipkart:ACCHGG7NBBMK5GGJ'}) =>
    WatchItem(key: key, url: _url, title: 'boAt Airdopes 141', platform: 'flipkart', startPrice: 999, alertPrice: 999, lastPrice: 999);

void main() {
  setUpAll(() => GoogleFonts.config.allowRuntimeFetching = false);
  setUp(() => SharedPreferences.setMockInitialValues({}));

  group('watch item', () {
    test('built from a result: same key as the server, baseline problems, seen reviews', () {
      final w = WatchItem.fromResult(_result())!;
      expect(w.key, 'flipkart:ACCHGG7NBBMK5GGJ');
      expect(w.category, 'audio');
      expect(w.startPrice, 999);
      expect(w.alertPrice, 999);
      expect(w.baseline, {'stopped_working': 0.012});
      // The phone reads "Very nice product" without the title: still recognised.
      expect(w.seen, contains(reviewKey('Very nice product')));
      expect(w.seen, contains(reviewKey('Sound is good')));
    });

    test('a link HTH can\'t identify can\'t be watched', () {
      expect(WatchItem.fromResult(_result(url: 'https://example.com/x')), isNull);
    });

    test('review keys ignore case, punctuation and "read more"', () {
      expect(reviewKey('Very nice product!! READ MORE'), reviewKey('very nice product'));
    });

    test('survives a save and load', () {
      final w = WatchItem.fromResult(_result())!..lastNote = 'Now ₹899 (was ₹999, 10% less)';
      final back = WatchItem.fromJson(w.toJson());
      expect(back.toJson(), w.toJson());
    });
  });

  group('applying what a check found', () {
    test('a price drop notifies once and moves the alert price', () {
      final w = _item();
      final n = applyFinding(
          w,
          const WatchFinding(price: 899, priceDrop: {'from': 999, 'to': 899, 'text': 'Now ₹899 (was ₹999, 10% less)'}),
          DateTime(2026, 12, 2));
      expect(n.single.title, 'Price drop on Flipkart');
      expect(n.single.body, 'boAt Airdopes 141: Now ₹899 (was ₹999, 10% less)');
      expect(w.alertPrice, 899);
      expect(w.lastPrice, 899);
      expect(w.lastNote, 'Now ₹899 (was ₹999, 10% less)');
    });

    test('new complaints notify', () {
      final w = _item();
      final n = applyFinding(
          w,
          const WatchFinding(price: 999, newProblems: [
            {'label': 'Stopped working', 'text': '3 of 12 new reviews say: stopped working'},
          ]),
          DateTime(2026, 12, 2));
      expect(n.single.title, 'New complaints: stopped working');
      expect(w.alertPrice, 999);
    });

    test('nothing new: no notification, and the list says so', () {
      final w = _item();
      expect(applyFinding(w, const WatchFinding(price: 999), DateTime(2026, 12, 2)), isEmpty);
      expect(w.lastNote, 'No price drop or new complaints');
      expect(w.lastChecked, DateTime(2026, 12, 2));
    });

    test('remembers reviews it has seen, up to a limit', () {
      final w = _item();
      applyFinding(w, WatchFinding(newKeys: [for (var i = 0; i < WatchItem.maxSeen + 50; i++) 'k$i']), DateTime(2026, 12, 2));
      expect(w.seen.length, WatchItem.maxSeen);
      expect(w.seen.last, 'k${WatchItem.maxSeen + 49}');
    });
  });

  group('watch store', () {
    test('add, persist, remove', () async {
      final s = WatchStore();
      await s.load();
      expect(await s.add(_item()), isNull);
      final again = WatchStore();
      await again.load();
      expect(again.watching('flipkart:ACCHGG7NBBMK5GGJ'), isTrue);
      await again.remove('flipkart:ACCHGG7NBBMK5GGJ');
      expect(again.items, isEmpty);
    });

    test('has the same limit as the account', () async {
      final s = WatchStore();
      for (var i = 0; i < WatchStore.max; i++) {
        expect(await s.add(_item(key: 'amazon:B0000000$i')), isNull);
      }
      expect(await s.add(_item()), contains('up to ${WatchStore.max}'));
    });

    test('account items merge in without duplicates', () async {
      final s = WatchStore();
      await s.add(_item());
      await s.mergeFromAccount([_item(), _item(key: 'amazon:B09N3ZNHTY')]);
      expect(s.items.map((w) => w.key), ['flipkart:ACCHGG7NBBMK5GGJ', 'amazon:B09N3ZNHTY']);
    });
  });

  testWidgets('watching list shows the price against the start and the last note', (tester) async {
    final s = WatchStore();
    final w = _item()
      ..lastPrice = 899
      ..lastChecked = DateTime.now().subtract(const Duration(hours: 3))
      ..lastNote = 'Now ₹899 (was ₹999, 10% less)';
    await s.add(w);
    await tester.pumpWidget(ChangeNotifierProvider<WatchStore?>.value(
      value: s,
      child: const MaterialApp(home: Scaffold(body: SingleChildScrollView(child: WatchingSection()))),
    ));
    expect(find.text('WATCHING'), findsOneWidget);
    expect(find.text('Flipkart · ₹899 now · ₹100 less than when you started · checked 3 h ago'), findsOneWidget);
    expect(find.text('Now ₹899 (was ₹999, 10% less)'), findsOneWidget);
  });

  testWidgets('watch button toggles watching for a real product', (tester) async {
    final s = WatchStore();
    await tester.pumpWidget(ChangeNotifierProvider<WatchStore?>.value(
      value: s,
      child: MaterialApp(home: Scaffold(appBar: AppBar(actions: [WatchButton(result: _result())]))),
    ));
    expect(find.byTooltip('Watch price and new complaints'), findsOneWidget);
    await s.add(WatchItem.fromResult(_result())!);
    await tester.pump();
    expect(find.byTooltip('Stop watching'), findsOneWidget);
  });
}
