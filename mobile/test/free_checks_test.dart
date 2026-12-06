import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:hth_support/features/account/account_store.dart';
import 'package:hth_support/features/account/free_checks.dart';
import 'package:hth_support/features/reviews/analyse_screen.dart';
import 'package:hth_support/features/reviews/history_store.dart';
import 'package:hth_support/features/reviews/review_home.dart';
import 'package:provider/provider.dart';
import 'package:shared_preferences/shared_preferences.dart';

Map<String, dynamic> verdict(String label, [int? left]) => {
      'verdict': {'label': label},
      if (left != null) 'free_checks_left': left,
    };

void main() {
  setUp(() => SharedPreferences.setMockInitialValues({}));

  test('three different products are free, the fourth is not', () async {
    final f = FreeChecks();
    await f.load();
    expect(f.installId.length, 24);
    for (final k in ['amazon:A', 'amazon:B', 'amazon:C']) {
      expect(f.allows(k), isTrue);
      await f.noteResult(k, verdict('Good buy'), signedIn: false);
    }
    expect(f.left, 0);
    expect(f.allows('amazon:D'), isFalse);
    expect(f.allows('amazon:B'), isTrue, reason: 'checking the same product again stays free');
  });

  test('"Not enough reviews" and signed-in checks do not use one up', () async {
    final f = FreeChecks();
    await f.load();
    await f.noteResult('amazon:A', verdict(FreeChecks.noVerdict), signedIn: false);
    await f.noteResult('amazon:B', verdict('Avoid'), signedIn: true);
    expect(f.left, 3);
  });

  test("the server's count wins when it says fewer are left", () async {
    final f = FreeChecks();
    await f.load();
    await f.noteResult('amazon:A', verdict('Good buy', 0), signedIn: false);
    expect(f.left, 0);
    await f.usedUp();
    expect(f.allows('amazon:Z'), isFalse);
  });

  test('the install id and the count survive a restart', () async {
    final a = FreeChecks();
    await a.load();
    await a.noteResult('amazon:A', verdict('Good buy'), signedIn: false);
    final b = FreeChecks();
    await b.load();
    expect(b.installId, a.installId);
    expect(b.left, 2);
  });

  Widget wrap(FreeChecks f, Widget child) => MultiProvider(
        providers: [
          ChangeNotifierProvider.value(value: f),
          ChangeNotifierProvider(create: (_) => AccountStore(HistoryStore())),
        ],
        child: MaterialApp(home: Scaffold(body: child)),
      );

  testWidgets('the Check tab says how many free checks are left', (tester) async {
    final f = FreeChecks();
    await tester.runAsync(f.load);
    await tester.pumpWidget(wrap(f, const FreeChecksNote()));
    expect(find.textContaining('3 of 3 free checks left'), findsOneWidget);
    await tester.runAsync(() => f.noteResult('amazon:A', verdict('Good buy'), signedIn: false));
    await tester.pump();
    expect(find.textContaining('2 of 3 free checks left'), findsOneWidget);
  });

  testWidgets('when they are used up, the check asks to sign in', (tester) async {
    var tapped = false;
    await tester.pumpWidget(MaterialApp(home: Scaffold(body: SignInToContinue(onSignIn: () => tapped = true))));
    expect(find.text("You've used your 3 free checks"), findsOneWidget);
    await tester.tap(find.text('Sign in or create account'));
    expect(tapped, isTrue);
  });
}
