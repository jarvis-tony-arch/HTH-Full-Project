import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:hth_support/design/glass.dart';
import 'package:hth_support/design/haptics.dart';
import 'package:hth_support/features/reviews/ask_card.dart';
import 'package:hth_support/features/reviews/rtheme.dart';

List<String> _recordHaptics(WidgetTester tester) {
  final out = <String>[];
  tester.binding.defaultBinaryMessenger.setMockMethodCallHandler(SystemChannels.platform, (call) async {
    if (call.method == 'HapticFeedback.vibrate') out.add('${call.arguments}');
    return null;
  });
  return out;
}

void main() {
  setUpAll(() => GoogleFonts.config.allowRuntimeFetching = false);

  testWidgets('switching tabs ticks once; tapping the current tab does not', (tester) async {
    final haptics = _recordHaptics(tester);
    var index = 0;
    await tester.pumpWidget(MaterialApp(
      theme: glassTheme(),
      home: Scaffold(
        body: StatefulBuilder(
          builder: (context, set) => NavPill(
            items: const [NavItem(Icons.home_rounded, 'Check'), NavItem(Icons.history_rounded, 'History')],
            index: index,
            onSelect: (i) => set(() => index = i),
          ),
        ),
      ),
    ));
    await tester.tap(find.text('Check'));
    await tester.tap(find.text('History'));
    await tester.pumpAndSettle();
    expect(haptics, ['HapticFeedbackType.selectionClick']);
    expect(index, 1);
  });

  testWidgets('pill buttons tick on tap', (tester) async {
    final haptics = _recordHaptics(tester);
    var tapped = false;
    await tester.pumpWidget(MaterialApp(theme: glassTheme(), home: Scaffold(body: Center(child: PillButton('Go', onPressed: () => tapped = true)))));
    await tester.tap(find.text('Go'));
    await tester.pumpAndSettle();
    expect(tapped, isTrue);
    expect(haptics, ['HapticFeedbackType.selectionClick']);
  });

  testWidgets('a question shows a shimmering answer while it is answered', (tester) async {
    final answer = Completer<Map<String, dynamic>?>();
    await tester.pumpWidget(MaterialApp(
      theme: glassTheme(),
      home: Scaffold(
        body: SingleChildScrollView(
          child: AskCard(
            result: const {'corpus': [{'t': 'Bass is great', 'r': 5}], 'category': {'key': 'audio'}},
            ask: (q, c, k) => answer.future,
          ),
        ),
      ),
    ));
    await tester.enterText(find.byType(TextField), 'bass?');
    await tester.testTextInput.receiveAction(TextInputAction.search);
    await tester.pump();
    expect(find.byType(GlassSkeleton), findsOneWidget);
    answer.complete({'headline': 'Mostly positive', 'answer': 'About 90% are happy.', 'quotes': {}, 'basis': ''});
    await tester.pumpAndSettle();
    expect(find.byType(GlassSkeleton), findsNothing);
    expect(find.text('Mostly positive'), findsOneWidget);
  });

  testWidgets('the empty-state illustration draws', (tester) async {
    await tester.pumpWidget(const MaterialApp(home: Scaffold(body: Center(child: GlassArt(Icons.inventory_2_rounded)))));
    expect(find.byIcon(Icons.inventory_2_rounded), findsOneWidget);
    expect(tester.takeException(), isNull);
  });
}
