import 'dart:convert';
import 'dart:io';
import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:hth_support/features/reviews/share_card.dart';

Map<String, dynamic> _result({List<Map<String, dynamic>> problems = const [], String title = 'boAt Rockerz 255 Pro+'}) => {
      'product': {'title': title, 'platform': 'flipkart', 'price': 1299, 'image': '', 'url': 'https://www.flipkart.com/x/p/itm1?pid=ABC'},
      'reviews_analysed': 88,
      'stats': {'collected_on': '2026-12-02', 'per_platform': {'flipkart': 70, 'amazon': 18}},
      'verdict': {
        'label': 'Good buy',
        'color': 'green',
        'score': 74,
        'sentence': 'Most buyers are happy and the reviews look genuine.',
        'reasons': ['Rated 4.2★ by 1,20,000 buyers', 'Buyers like the sound (82% positive)', 'Buyers like the battery', 'Fourth reason'],
      },
      'problems': problems,
    };

void main() {
  setUpAll(() => GoogleFonts.config.allowRuntimeFetching = false);

  group('ShareCardData', () {
    test('takes only what the result says', () {
      final d = ShareCardData.from(_result());
      expect(d.label, 'Good buy');
      expect(d.score, 74);
      expect(d.reasons, hasLength(3)); // at most three reasons fit
      expect(d.shops, ['Flipkart', 'Amazon']);
      expect(d.checkedOn, DateTime(2026, 12, 2));
      expect(d.topProblem, isNull);
    });

    test('a problem counted by the verdict (3+ reviews) goes on the card', () {
      final d = ShareCardData.from(_result(problems: [
        {'label': 'Stopped working', 'share': 0.034, 'count': 3},
      ]));
      expect(d.topProblem, '3% of buyers report: stopped working');
    });

    test('a problem from only 1-2 reviews stays off the card', () {
      final d = ShareCardData.from(_result(problems: [
        {'label': 'Stopped working', 'share': 0.011, 'count': 1},
      ]));
      expect(d.topProblem, isNull);
    });

    test('tiny shares read "<1%", not "0%"', () {
      final d = ShareCardData.from(_result(problems: [
        {'label': 'Connection dropping', 'share': 0.004, 'count': 3},
      ]));
      expect(d.topProblem, startsWith('<1% of buyers'));
    });

    test('text version has the verdict, reasons and link', () {
      final t = ShareCardData.from(_result()).text;
      expect(t, contains('Good buy (74/100)'));
      expect(t, contains('• Buyers like the sound'));
      expect(t, endsWith('https://www.flipkart.com/x/p/itm1?pid=ABC'));
    });

    test('a result with no verdict score still makes a card', () {
      final r = _result()..['verdict'] = {'label': 'Not enough reviews', 'color': 'grey', 'score': null, 'sentence': 'Only 4 reviews.', 'reasons': []};
      final d = ShareCardData.from(r);
      expect(d.score, isNull);
      expect(d.text, contains('Not enough reviews: Only 4 reviews.'));
    });
  });

  Widget host(Widget child) => MaterialApp(home: Scaffold(body: Center(child: child)));

  testWidgets('card fits long titles, reasons and a problem without overflowing', (tester) async {
    final r = _result(
      title: 'A very long product title that keeps going and going with model numbers XYZ-1234 and colour names',
      problems: [{'label': 'Stopped working after a few weeks of normal daily use', 'share': 0.08, 'count': 7}],
    );
    (r['verdict'] as Map)['reasons'] = List.filled(3, 'A long reason that needs more than one line to explain what buyers said about it');
    await tester.pumpWidget(host(VerdictShareCard(ShareCardData.from(r))));
    expect(tester.takeException(), isNull);
    expect(tester.getSize(find.byType(VerdictShareCard)), VerdictShareCard.size);
  });

  testWidgets('real demo results make a card', (tester) async {
    for (final f in ['assets/demo/myntra_1753418.json', 'assets/demo/flipkart_ACCHGG7NBBMK5GGJ.json']) {
      final r = (jsonDecode(File(f).readAsStringSync()) as Map).cast<String, dynamic>();
      await tester.pumpWidget(host(VerdictShareCard(ShareCardData.from(r))));
      expect(tester.takeException(), isNull, reason: f);
      expect(find.text(r['verdict']['label'] as String), findsOneWidget);
    }
  });

  testWidgets('card is captured as a 1080×1350 PNG', (tester) async {
    final key = GlobalKey();
    await tester.pumpWidget(host(RepaintBoundary(key: key, child: VerdictShareCard(ShareCardData.from(_result())))));
    final png = (await tester.runAsync(() => cardPng(key)))!;
    // PNG signature, then width and height in the IHDR chunk.
    expect(png.sublist(0, 4), [0x89, 0x50, 0x4E, 0x47]);
    final bd = ByteData.sublistView(png);
    expect(bd.getUint32(16), 1080);
    expect(bd.getUint32(20), 1350);
  });

  testWidgets('share sheet shows the preview and both options', (tester) async {
    await tester.pumpWidget(MaterialApp(home: Scaffold(body: ShareSheet(data: ShareCardData.from(_result())))));
    expect(find.byType(VerdictShareCard), findsOneWidget);
    expect(find.text('Share picture'), findsOneWidget);
    expect(find.text('Share as text'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });
}
