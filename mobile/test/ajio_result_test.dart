import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:hth_support/features/reviews/result_screen.dart';
import 'package:hth_support/features/reviews/rtheme.dart';

Map<String, dynamic> _result() => {
      'product': {'title': 'Men Slim Fit Cotton Shirt', 'platform': 'ajio', 'url': 'https://www.ajio.com/x/p/444007099_navy', 'price': 509},
      'reviews_analysed': 5,
      'stats': {'per_platform': {'ajio': 5}, 'notes': []},
      'verdict': {
        'label': 'Avoid',
        'color': 'red',
        'score': 40,
        'basis': 'ratings',
        'sentence': 'Many buyers rate it poorly.',
        'reasons': ['Rated 3.2★ by 68 buyers', 'Only 5 written reviews, so there\'s no detail on what buyers like or dislike'],
      },
      'confidence': {'level': 'low', 'basis': 'ratings', 'text': 'Only 5 written reviews, so this verdict comes from the star ratings of 68 buyers.'},
      'not_as_shown': {'share': 0.2, 'level': 'high', 'types': []},
      'aspects': {},
      'trust': {'score': null, 'level': 'unknown'},
      'trend': {'status': 'unknown', 'text': ''},
      'cross_platform': {'shops': [], 'independent': {}},
      'size_advice': {
        'advice': "Most buyers say it fits well (70%), but 23% found it tight: if you're between sizes, go one size up.",
        'detail': 'AJIO survey of 24 buyers: Perfect 70% · Loose 5% · Tight 23%',
        'basis': 'survey',
      },
      'survey': [
        {'shop': 'AJIO', 'kind': 'fit', 'count': 24, 'counts': true, 'question': 'How was the Product fit?', 'answers': [
          {'text': 'Perfect', 'share': 0.7}, {'text': 'Tight', 'share': 0.23},
        ]},
        {'shop': 'AJIO', 'kind': 'quality', 'count': 24, 'counts': true, 'question': 'How was the Product Quality?', 'answers': [
          {'text': 'Excellent', 'share': 0.3}, {'text': 'Very Bad', 'share': 0.17},
        ]},
      ],
      'quotes': [],
    };

void main() {
  setUpAll(() => GoogleFonts.config.allowRuntimeFetching = false);

  testWidgets('AJIO ratings-based result: survey and size advice, no review-only sections', (tester) async {
    tester.view.physicalSize = const Size(1080, 8000);
    tester.view.devicePixelRatio = 3;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(MaterialApp(theme: glassTheme(), home: ResultScreen(result: _result(), demo: true)));
    await tester.pumpAndSettle();
    expect(find.text('Avoid'), findsOneWidget);
    expect(find.textContaining('Based on 5 reviews'), findsNothing);
    expect(find.textContaining('comes from the star ratings of 68 buyers'), findsOneWidget);
    expect(find.text('AJIO buyer survey'), findsOneWidget);
    expect(find.text('24 buyers answered after delivery'), findsOneWidget);
    expect(find.text('How was the Product fit?'), findsOneWidget);
    expect(find.text('70%'), findsOneWidget);
    expect(find.text('AJIO survey of 24 buyers: Perfect 70% · Loose 5% · Tight 23%'), findsOneWidget);
    // 5 reviews say nothing about photos, trust or trends: those cards are hidden.
    expect(find.text('Is it like the photo?'), findsNothing);
    expect(find.text('Can you trust these reviews?'), findsNothing);
    expect(find.text('Lately'), findsNothing);
    expect(tester.takeException(), isNull);
  });
}
