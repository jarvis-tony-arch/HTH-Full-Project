import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:hth_support/features/reviews/ask_card.dart';

final _result = <String, dynamic>{
  'category': {'key': 'audio', 'label': 'Earphones & speakers'},
  'corpus': [
    {'t': 'Bass is great', 'r': 5, 'p': 'flipkart', 'w': 1.0}
  ],
  'details': [
    {'key': 'sound', 'label': 'Sound quality', 'mentions': 12},
    {'key': 'bass', 'label': 'Bass', 'mentions': 2},
  ],
  'aspects': {
    'value': {'label': 'Value for money', 'mentions': 14},
  },
};

Map<String, dynamic> _answer(String status, {double? share}) => {
      'question': 'q',
      'status': status,
      'headline': status == 'few' ? 'Too few buyers mention this' : 'Mostly positive',
      'answer': 'About 83% of buyers who mention bass are happy with it (6 of 26 reviews mention it).',
      'positive_share': share,
      'note': '',
      'figures': {'text': 'Buyers mention 7–10 hours (typically 8.5, from 4 reviews)'},
      'quotes': status == 'few'
          ? {'positive': [], 'negative': [], 'all': [{'text': 'Bass is weak.', 'rating': 2, 'platform': 'flipkart'}]}
          : {
              'positive': [{'text': 'Bass is deep and punchy.', 'rating': 5, 'platform': 'flipkart'}],
              'negative': [{'text': 'Bass is weak.', 'rating': 2, 'platform': 'amazon'}],
            },
      'suggestions': ['Sound quality'],
      'basis': 'HTH only counts and quotes what buyers wrote.',
    };

Widget _host(Widget w) => MaterialApp(home: Scaffold(body: SingleChildScrollView(child: w)));

void main() {
  setUpAll(() => GoogleFonts.config.allowRuntimeFetching = false);

  test('shown only when the result carries its reviews', () {
    expect(AskCard.shows(_result), isTrue);
    expect(AskCard.shows({'verdict': {}}), isFalse);
  });

  test('starter questions are the most-discussed details, 3+ mentions', () {
    expect(AskCard.starters(_result), ['How is the value for money?', 'How is the sound quality?']);
  });

  testWidgets('asking shows the counted answer and both kinds of quotes', (tester) async {
    String? asked, cat;
    await tester.pumpWidget(_host(AskCard(
      result: _result,
      ask: (q, corpus, category) async {
        asked = q;
        cat = category;
        return _answer('answer', share: 0.83);
      },
    )));
    await tester.enterText(find.byType(TextField), 'Is the bass good?');
    await tester.testTextInput.receiveAction(TextInputAction.search);
    await tester.pumpAndSettle();
    expect(asked, 'Is the bass good?');
    expect(cat, 'audio');
    expect(find.text('Mostly positive'), findsOneWidget);
    expect(find.text('Praise'), findsOneWidget);
    expect(find.text('Complaints'), findsOneWidget);
    expect(find.text('“Bass is weak.”'), findsOneWidget);
    expect(find.text('2★ · Amazon'), findsOneWidget);
    expect(find.textContaining('Buyers mention 7–10 hours'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('a starter chip asks its question', (tester) async {
    String? asked;
    await tester.pumpWidget(_host(AskCard(result: _result, ask: (q, c, k) async {
      asked = q;
      return _answer('answer', share: 0.9);
    })));
    await tester.tap(find.text('How is the sound quality?'));
    await tester.pumpAndSettle();
    expect(asked, 'How is the sound quality?');
  });

  testWidgets('few mentions: no verdict bar, just what they wrote', (tester) async {
    await tester.pumpWidget(_host(AskAnswer(answer: _answer('few'))));
    expect(find.text('Too few buyers mention this'), findsOneWidget);
    expect(find.byType(LinearProgressIndicator), findsNothing);
    expect(find.text('What they wrote'), findsOneWidget);
    expect(find.text('Buyers do talk about: Sound quality'), findsOneWidget);
  });

  testWidgets('server unreachable: says so', (tester) async {
    await tester.pumpWidget(_host(AskCard(result: _result, ask: (q, c, k) async => null)));
    await tester.enterText(find.byType(TextField), 'battery?');
    await tester.testTextInput.receiveAction(TextInputAction.search);
    await tester.pumpAndSettle();
    expect(find.textContaining("Couldn't reach HTH's server"), findsOneWidget);
  });
}
