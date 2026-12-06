import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:hth_support/features/intro/first_run.dart';
import 'package:shared_preferences/shared_preferences.dart';

void main() {
  setUp(() => SharedPreferences.setMockInitialValues({}));

  Widget host(void Function(BuildContext) onOpen) => MaterialApp(
        home: Builder(builder: (context) {
          WidgetsBinding.instance.addPostFrameCallback((_) => onOpen(context));
          return const Scaffold(body: Text('home'));
        }),
      );

  testWidgets('the intro shows once, walks three screens, and Skip closes it', (tester) async {
    await tester.pumpWidget(host((c) => FirstRun.showIfNew(c)));
    await tester.pumpAndSettle();
    expect(find.text('Share any product to HTH'), findsOneWidget);
    expect(find.textContaining('Tap More, then pin HTH'), findsOneWidget);

    await tester.tap(find.text('Next'));
    await tester.pumpAndSettle();
    expect(find.text('We read the reviews for you'), findsOneWidget);
    await tester.tap(find.text('Next'));
    await tester.pumpAndSettle();
    expect(find.text('Get a clear answer'), findsOneWidget);
    expect(find.textContaining('3 free checks'), findsOneWidget);
    expect(find.text('See a sample result'), findsOneWidget);

    await tester.tap(find.text('Start checking'));
    await tester.pumpAndSettle();
    expect(find.text('home'), findsOneWidget);

    // Second launch: no intro.
    await tester.pumpWidget(const SizedBox());
    await tester.pumpWidget(host((c) => FirstRun.showIfNew(c)));
    await tester.pumpAndSettle();
    expect(find.text('Share any product to HTH'), findsNothing);
  });

  testWidgets('Skip closes the intro', (tester) async {
    await tester.pumpWidget(host((c) => showIntro(c)));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Skip'));
    await tester.pumpAndSettle();
    expect(find.text('home'), findsOneWidget);
  });

  testWidgets('first-result tips show once, then "Got it" hides them', (tester) async {
    Future<void> show() async {
      await tester.pumpWidget(const MaterialApp(home: Scaffold(body: SingleChildScrollView(child: FirstResultTips(ask: true)))));
      await tester.pumpAndSettle();
    }

    await show();
    expect(find.text('YOUR FIRST RESULT'), findsOneWidget);
    expect(find.text('Ask your own question'), findsOneWidget);
    await tester.tap(find.text('Got it'));
    await tester.pumpAndSettle();
    expect(find.text('YOUR FIRST RESULT'), findsNothing);

    await tester.pumpWidget(const SizedBox());
    await show();
    expect(find.text('YOUR FIRST RESULT'), findsNothing);
  });

  testWidgets('the Check tab guide offers a sample and the share tip', (tester) async {
    await tester.pumpWidget(const MaterialApp(home: Scaffold(body: SingleChildScrollView(child: FirstCheckGuide()))));
    expect(find.text('See a sample result'), findsOneWidget);
    expect(find.textContaining('pin HTH'), findsOneWidget);
  });
}
