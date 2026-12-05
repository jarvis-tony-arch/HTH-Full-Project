import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:provider/provider.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:hth_support/features/reviews/rtheme.dart';
import 'package:hth_support/providers/analysis_provider.dart';
import 'package:hth_support/providers/settings_provider.dart';
import 'package:hth_support/providers/tickets_provider.dart';
import 'package:hth_support/design/background.dart';
import 'package:hth_support/design/motion_gate.dart';
import 'package:hth_support/screens/main_shell.dart';

Widget _app() => MultiProvider(
      providers: [
        ChangeNotifierProvider(create: (_) => TicketsProvider()),
        ChangeNotifierProvider(create: (_) => AnalysisProvider()),
        ChangeNotifierProvider(create: (_) => SettingsProvider()),
      ],
      child: MaterialApp(
        theme: glassTheme(),
        home: Builder(
          builder: (context) => Scaffold(
            body: Center(
              child: TextButton(
                onPressed: () => Navigator.of(context).push(triageRoute(const MainShell())),
                child: const Text('HTH home'),
              ),
            ),
          ),
        ),
      ),
    );

/// Triage Home has a repeating pulse, so it never "settles": pump time instead.
Future<void> _settle(WidgetTester t) async {
  for (var i = 0; i < 10; i++) {
    await t.pump(const Duration(milliseconds: 100));
  }
}

void main() {
  setUpAll(() => GoogleFonts.config.allowRuntimeFetching = false);
  setUp(() => SharedPreferences.setMockInitialValues({}));

  testWidgets('triage mode has a visible way back to HTH', (tester) async {
    await tester.pumpWidget(_app());
    await tester.tap(find.text('HTH home'));
    await _settle(tester);
    expect(find.byTooltip('Back to HTH'), findsOneWidget);
    expect(find.text('Tickets'), findsOneWidget);
    await tester.tap(find.byTooltip('Back to HTH'));
    await _settle(tester);
    expect(find.text('HTH home'), findsOneWidget);
    expect(find.byType(MainShell), findsNothing);
  });

  testWidgets('Android back goes to the triage Home tab first, then to HTH', (tester) async {
    await tester.pumpWidget(_app());
    await tester.tap(find.text('HTH home'));
    await _settle(tester);
    MainShell.tab.value = 2;
    await _settle(tester);
    await tester.binding.handlePopRoute();
    await _settle(tester);
    expect(MainShell.tab.value, 0);
    expect(find.byType(MainShell), findsOneWidget);
    await tester.binding.handlePopRoute();
    await _settle(tester);
    expect(find.byType(MainShell), findsNothing);
    expect(find.text('HTH home'), findsOneWidget);
  });

  testWidgets('the reveal grows from what was tapped, then leaves no clip behind', (tester) async {
    await tester.pumpWidget(MaterialApp(
      navigatorObservers: [MotionGate.observer],
      home: Builder(
        builder: (context) => Scaffold(
          body: Align(
            alignment: Alignment.topLeft,
            child: TextButton(
              onPressed: () => Navigator.of(context).push(ModeSwitchRoute(
                origin: const Offset(40, 40),
                builder: (_) => const Scaffold(body: Text('triage')),
              )),
              child: const Text('open'),
            ),
          ),
        ),
      ),
    ));
    await tester.tap(find.text('open'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 120));
    // Mid-way: clipped to a circle, and ambient motion is paused.
    expect(find.byType(ClipPath), findsWidgets);
    expect(MotionGate.busy.value, 1);
    await tester.pumpAndSettle();
    expect(find.text('triage'), findsOneWidget);
    expect(find.ancestor(of: find.text('triage'), matching: find.byType(ClipPath)), findsNothing);
    expect(MotionGate.busy.value, 0);
    // Back: shrinks away, the gate holds and releases again. From the very
    // first frame the circle has its own background, so nothing shows through.
    tester.state<NavigatorState>(find.byType(Navigator)).pop();
    await tester.pump();
    expect(find.byType(AnimatedBackground), findsOneWidget);
    await tester.pump(const Duration(milliseconds: 100));
    expect(MotionGate.busy.value, 1);
    await tester.pumpAndSettle();
    expect(find.text('open'), findsOneWidget);
    expect(MotionGate.busy.value, 0);
  });
}
