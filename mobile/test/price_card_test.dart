import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:hth_support/features/reviews/price_card.dart';

Widget _host(Widget w) => MaterialApp(home: Scaffold(body: SingleChildScrollView(child: w)));

Map<String, dynamic> _price(String status, String? advice, {List<Map<String, dynamic>> history = const [], Map? elsewhere}) => {
      'current': 1299,
      'platform': 'flipkart',
      'status': status,
      'advice': advice,
      'headline': 'Headline for $status',
      'detail': 'Detail for $status',
      'history': history,
      'elsewhere': elsewhere,
      'note': 'Prices are the ones shown on the shop page.',
    };

void main() {
  setUpAll(() => GoogleFonts.config.allowRuntimeFetching = false);

  test('rupees uses Indian digit grouping like the server', () {
    expect(rupees(999), '₹999');
    expect(rupees(1299.4), '₹1,299');
    expect(rupees(129999), '₹1,29,999');
    expect(rupees(12345678), '₹1,23,45,678');
  });

  test('the card is hidden when there is no price on the page', () {
    expect(PriceCard.shows({'current': null, 'status': 'unknown'}), isFalse);
    expect(PriceCard.shows(_price('collecting', null)), isTrue);
  });

  testWidgets('first check: says tracking has started, no chart', (tester) async {
    await tester.pumpWidget(_host(PriceCard(price: _price('collecting', null, history: [
      {'date': '2026-12-02', 'price': 1299}
    ]))));
    expect(find.text('₹1,299'), findsOneWidget);
    expect(find.text('on Flipkart today'), findsOneWidget);
    expect(find.text('Headline for collecting'), findsOneWidget);
    expect(find.byType(PriceChart), findsNothing);
  });

  testWidgets('with history: chart with low and high, and a cheaper shop', (tester) async {
    await tester.pumpWidget(_host(PriceCard(
      price: _price('above_usual', 'wait', history: [
        {'date': '2026-11-01', 'price': 1199},
        {'date': '2026-11-15', 'price': 1299},
        {'date': '2026-12-02', 'price': 1499},
      ], elsewhere: {'label': 'Amazon', 'price': 999, 'saving': 300, 'url': 'https://www.amazon.in/dp/B09N3ZNHTY'}),
    )));
    expect(find.byType(PriceChart), findsOneWidget);
    expect(find.text('Low ₹1,199 · High ₹1,499'), findsOneWidget);
    expect(find.text('Since 1 Nov'), findsOneWidget);
    expect(find.text('₹300 cheaper on Amazon: ₹999'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('a flat price history still draws', (tester) async {
    await tester.pumpWidget(_host(PriceCard(price: _price('stable', 'fair', history: [
      {'date': '2026-11-01', 'price': 999},
      {'date': '2026-12-02', 'price': 999},
    ]))));
    expect(tester.takeException(), isNull);
    expect(find.text('Low ₹999 · High ₹999'), findsOneWidget);
  });
}
