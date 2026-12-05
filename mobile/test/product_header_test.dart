import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:hth_support/features/reviews/price_card.dart';
import 'package:hth_support/features/reviews/product_header.dart';
import 'package:hth_support/features/reviews/rtheme.dart';

Widget _host(Widget w) => MaterialApp(theme: glassTheme(), home: Scaffold(body: Padding(padding: const EdgeInsets.all(16), child: w)));

void main() {
  setUpAll(() => GoogleFonts.config.allowRuntimeFetching = false);

  testWidgets('product header shows the name and shop, price and rating chips', (tester) async {
    await tester.pumpWidget(_host(const ProductHeaderCard(product: {
      'title': 'Samsung Galaxy S24 FE 5G (Blue, 128 GB)',
      'platform': 'flipkart',
      'price': 39999,
      'rating': 4.5,
      'rating_count': 77673,
      'image': '',
    })));
    expect(find.text('Samsung Galaxy S24 FE 5G (Blue, 128 GB)'), findsOneWidget);
    expect(find.text('Flipkart'), findsOneWidget);
    expect(find.text('₹39,999'), findsOneWidget);
    expect(find.text('4.5 · 77,673'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('a product with only a name still looks right', (tester) async {
    await tester.pumpWidget(_host(const ProductHeaderCard(product: {'title': ''})));
    expect(find.text('Product'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('touching the price line shows that day', (tester) async {
    await tester.pumpWidget(_host(const SizedBox(
      width: 300,
      child: PriceChart(points: [
        {'date': '2026-11-01', 'price': 1199},
        {'date': '2026-11-15', 'price': 1299},
        {'date': '2026-12-02', 'price': 1499},
      ]),
    )));
    await tester.pumpAndSettle();
    expect(find.text('Since 1 Nov'), findsOneWidget);
    final chart = tester.getRect(find.byType(CustomPaint).last);
    await tester.tapAt(Offset(chart.left + chart.width / 2, chart.center.dy));
    await tester.pump();
    expect(find.text('15 Nov · ₹1,299'), findsOneWidget);
    await tester.dragFrom(Offset(chart.left + chart.width / 2, chart.center.dy), const Offset(140, 0));
    await tester.pump();
    expect(find.text('2 Dec · ₹1,499'), findsOneWidget);
  });
}
