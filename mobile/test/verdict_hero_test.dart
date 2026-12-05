import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:hth_support/features/reviews/rtheme.dart';
import 'package:hth_support/features/reviews/verdict_hero.dart';

Map<String, dynamic> _r({Map<String, dynamic> extra = const {}}) => {
      'verdict': {'label': 'Good buy', 'color': 'green', 'score': 74, 'sentence': 'Most buyers are happy.', 'reasons': []},
      'confidence': {'level': 'high', 'text': "We're fairly confident in this result."},
      'reviews_analysed': 88,
      'stats': {'per_platform': {'flipkart': 70, 'amazon': 18}},
      'product': {'rating': 4.2, 'rating_count': 120000},
      ...extra,
    };

void main() {
  setUpAll(() => GoogleFonts.config.allowRuntimeFetching = false);

  group('3 things to know', () {
    test('a serious fault comes first, then the price, then likes', () {
      final k = keyPoints(_r(extra: {
        'problems': [
          {'label': 'Stopped working', 'share': 0.06, 'count': 5, 'severity': 'high'},
        ],
        'price': {'advice': 'good_time', 'headline': 'Lowest price HTH has seen'},
        'details': [
          {'label': 'Sound quality', 'positive': 40, 'negative': 5, 'positive_share': 0.88, 'mentions': 45},
        ],
      }));
      expect(k.map((x) => x.text), [
        '6% of buyers report: stopped working',
        'Lowest price HTH has seen',
        'Buyers like the sound quality (88% happy)',
      ]);
      expect(k.first.tone, Tone.bad);
    });

    test('at most one point of each kind, at most three', () {
      final k = keyPoints(_r(extra: {
        'details': [
          {'label': 'Bass', 'positive': 2, 'negative': 8, 'positive_share': 0.2, 'mentions': 10},
          {'label': 'Mic', 'positive': 3, 'negative': 7, 'positive_share': 0.3, 'mentions': 10},
          {'label': 'Sound', 'positive': 9, 'negative': 1, 'positive_share': 0.9, 'mentions': 10},
        ],
        'not_as_shown': {'share': 0.2},
        'trust': {'level': 'low'},
      }));
      expect(k, hasLength(3));
      expect(k.where((x) => x.kind == 'weak'), hasLength(1));
      expect(k.first.text, "20% say it isn't like the photo");
    });

    test('nothing to say without a verdict', () {
      expect(keyPoints({'verdict': {'label': 'Not enough reviews', 'score': null}}), isEmpty);
    });

    test('falls back to the star rating', () {
      expect(keyPoints(_r()).single.text, 'Rated 4.2★ by 1,20,000 buyers');
    });
  });

  testWidgets('the ring fills, the score counts up, and one haptic tap lands', (tester) async {
    final haptics = <String>[];
    tester.binding.defaultBinaryMessenger.setMockMethodCallHandler(SystemChannels.platform, (call) async {
      if (call.method == 'HapticFeedback.vibrate') haptics.add('${call.arguments}');
      return null;
    });
    await tester.pumpWidget(MaterialApp(theme: glassTheme(), home: Scaffold(body: VerdictHero(result: _r()))));
    expect(find.text('0'), findsOneWidget); // not started yet
    await tester.pump(const Duration(milliseconds: 300));
    await tester.pump(const Duration(milliseconds: 1200));
    expect(find.text('74'), findsOneWidget);
    expect(find.text('Good buy'), findsOneWidget);
    expect(find.text('Based on 88 reviews from Flipkart, Amazon. We\'re fairly confident in this result.'), findsOneWidget);
    expect(haptics, ['HapticFeedbackType.lightImpact']);
  });

  testWidgets('no verdict: an empty ring and a dash, no haptic', (tester) async {
    final haptics = <String>[];
    tester.binding.defaultBinaryMessenger.setMockMethodCallHandler(SystemChannels.platform, (call) async {
      if (call.method == 'HapticFeedback.vibrate') haptics.add('${call.arguments}');
      return null;
    });
    final r = _r()..['verdict'] = {'label': 'Not enough reviews', 'color': 'grey', 'score': null, 'sentence': 'Only 4.'};
    await tester.pumpWidget(MaterialApp(theme: glassTheme(), home: Scaffold(body: VerdictHero(result: r))));
    await tester.pumpAndSettle();
    expect(find.text('—'), findsOneWidget);
    expect(haptics, isEmpty);
  });

  testWidgets('the key points card counts its points', (tester) async {
    await tester.pumpWidget(MaterialApp(
      theme: glassTheme(),
      home: Scaffold(body: KeyPointsCard(points: keyPoints(_r(extra: {'price': {'advice': 'wait', 'headline': 'Higher than usual, consider waiting'}})))),
    ));
    expect(find.text('Two things to know'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });
}
